// 로그인 세션(토큰)을 두는 곳. 휴대폰에서는 글 그대로 저장하지 않는다.
// 세션마다 만든 무작위 열쇠(AES-256)만 기기 보안 저장소(Keychain/Keystore)에 두고, 본문은 expo-crypto 의 AES-GCM 으로 봉인해 AsyncStorage 에 둔다.
// 본문까지 보안 저장소에 넣지 않는 까닭: 소셜 세션은 2KB 를 넘을 수 있고, 큰 값은 기기가 거절할 수 있다 (docs.expo.dev/versions/v57.0.0/sdk/securestore).
// 봉인하지 못하면 글 그대로 적는 대신 켜져 있는 동안 메모리에만 두고, 그 사이 되면 봉인해 적는다. 웹은 보안 저장소가 없어 전과 같다.
// 점검: node scripts/check-session-store.mjs
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';

const SEALED = 'kd1:';
/** 본문 자리에 적는 표시. LOST: 로그인이 있었지만 열 수 없다. GONE: 로그아웃했는데 자리를 지우지 못했다 */
const LOST = 'kd1.lost';
const GONE = 'kd1.gone';
const RETRY_MS = 10_000;
const GIVE_UP_MS = 20_000;
// 화면이 잠긴 채 깨어나도 읽히고, 백업으로 다른 기기에 옮겨지지 않게
const options = { keychainService: 'kickday.session', keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

/** 이 기기에서 연 세션. body 가 지금 저장된 것과 같을 때만 쓴다. retryAt: 아직 봉인해 적지 못했다 */
const open = new Map<string, { body: string | null; value: string; retryAt?: number }>();
const lost = new Set<string>();
let failingSince = 0; // 보안 저장소가 답하지 않기 시작한 때
/** 저장된 로그인이 있었지만 열쇠가 없어졌거나 내용이 상해 열 수 없다 — 다시 로그인해야 한다 */
export const sessionLost = (name: string) => lost.has(name);

const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const label = (name: string) => new TextEncoder().encode(SEALED + name); // 다른 자리의 본문을 옮겨 넣지 못하게
async function seal(name: string, value: string, key: string) {
  const sealed = await aesEncryptAsync(new TextEncoder().encode(value), await AESEncryptionKey.import(key, 'base64'), { additionalData: label(name) });
  return SEALED + (await sealed.combined('base64'));
}
async function unseal(name: string, body: string, key: string) {
  const sealed = AESSealedData.fromCombined(bytes(body.slice(SEALED.length))); // Android 는 여기서 글자를 받지 않는다
  return new TextDecoder().decode(await aesDecryptAsync(sealed, await AESEncryptionKey.import(key, 'base64'), { additionalData: label(name) }));
}

/** 적고, 다시 읽어 확인한다 */
async function put(name: string, body: string) {
  await AsyncStorage.setItem(name, body);
  if ((await AsyncStorage.getItem(name)) !== body) throw new Error('session not stored');
}
async function persist(name: string, value: string, body: string | null) {
  // 이번에 연 본문이면 그 열쇠를 잇고, 아니면 새로 만든다 — iOS 는 앱을 지워도 열쇠가 남고, 상한 열쇠를 이으면 끝내 저장하지 못한다
  let key = body?.startsWith(SEALED) && open.get(name)?.body === body ? await SecureStore.getItemAsync(name, options) : null;
  if (!key) {
    key = await (await AESEncryptionKey.generate()).encoded('base64');
    await SecureStore.setItemAsync(name, key, options);
    if ((await SecureStore.getItemAsync(name, options)) !== key) throw new Error('session key not stored');
  }
  const sealed = await seal(name, value, key);
  if ((await unseal(name, sealed, key)) !== value) throw new Error('session not sealed');
  await put(name, sealed); // 예전 버전이 글 그대로 적어 둔 것도 같은 자리라 한 번에 덮인다
  return sealed;
}
const owner = (value: string) => { try { return JSON.parse(value)?.user?.id; } catch { return undefined; } };
async function write(name: string, value: string) {
  const body = await AsyncStorage.getItem(name);
  try {
    open.set(name, { body: await persist(name, value, body), value });
  } catch {
    const was = open.get(name);
    let left = await AsyncStorage.getItem(name);
    // 옮기려던 예전 세션은 봉인해 확인할 때까지 그대로 두고, 같은 계정의 봉인된 옛 세션도 둔다.
    // 그 밖의 것(글 그대로인 지난 토큰, 다른 사람 것)은 남기지 않는다 — 봉인하기 전에 꺼지면 다시 로그인한다
    if (left !== value && !(left?.startsWith(SEALED) && was?.body === left && owner(value) && owner(was.value) === owner(value))) {
      if (left !== LOST) await put(name, LOST);
      left = LOST;
    }
    open.set(name, { body: left, value, retryAt: Date.now() + RETRY_MS });
  }
  lost.delete(name);
}
/** 보안 저장소가 잠깐 답하지 않으면 던진다 — 로그아웃한 것이 아니다.
 * 계속 그러면 '다시 시도'에 갇히지 않게 다시 로그인하게 한다. 저장된 것은 지우지 않아, 로그인하기 전에 풀리면 이어진다 */
const readKey = (name: string) => SecureStore.getItemAsync(name, options).then((key) => { failingSince = 0; return key; }, (e) => {
  failingSince ||= Date.now();
  if (Date.now() - failingSince < GIVE_UP_MS) throw e;
  return null;
});
async function read(name: string): Promise<string | null> {
  const body = await AsyncStorage.getItem(name);
  const known = open.get(name);
  if (known && known.body === body) {
    if (known.retryAt && Date.now() >= known.retryAt) await write(name, known.value).catch(() => {});
    return known.value;
  }
  open.delete(name);
  if (!body || body === GONE) {
    lost.delete(name);
    return null;
  }
  if (body !== LOST && !body.startsWith(SEALED)) { // 예전 버전이 글 그대로 적어 둔 것
    await write(name, body);
    return body;
  }
  const key = body === LOST ? null : await readKey(name);
  const value = key && (await unseal(name, body, key).catch(() => null));
  if (!value) {
    lost.add(name);
    return null;
  }
  lost.delete(name); // 결과가 정해진 뒤에 바꾼다 — 다시 읽는 사이에 까닭이 사라져 보이지 않게
  open.set(name, { body, value });
  return value;
}
/** 본문이 사라졌거나, 본문이 남았어도 열쇠가 사라졌으면 지워진 것이다. 둘 다 아니면 던진다 */
async function remove(name: string) {
  open.delete(name);
  lost.delete(name);
  await AsyncStorage.removeItem(name).catch(() => {});
  let body = await AsyncStorage.getItem(name).catch(() => 'unknown');
  if (body && body !== GONE) body = await put(name, GONE).then(() => null, () => body);
  const kept = await SecureStore.deleteItemAsync(name, options).then(() => SecureStore.getItemAsync(name, options)).catch(() => 'unknown');
  if (body && body !== GONE && body !== LOST && (kept || !body.startsWith(SEALED))) throw new Error('login still stored');
}

// 부른 순서대로 — 옮겨 적는 중에 로그아웃해도 뒤늦게 되살아나지 않게
let queue: Promise<unknown> = Promise.resolve();
const inOrder = <T,>(job: () => Promise<T>): Promise<T> => {
  const done = queue.then(job);
  queue = done.catch(() => {});
  return done;
};

export const sessionStore = Platform.OS === 'web' ? AsyncStorage : {
  getItem: (name: string) => inOrder(() => read(name)),
  setItem: (name: string, value: string) => inOrder(() => write(name, value)),
  removeItem: (name: string) => inOrder(() => remove(name)),
};
