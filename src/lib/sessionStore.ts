// 로그인 세션(토큰)을 두는 곳. 휴대폰에서는 글 그대로 저장하지 않는다.
// 세션마다 만든 무작위 열쇠(AES-256)만 기기 보안 저장소(Keychain/Keystore)에 두고, 본문은 expo-crypto 의 AES-GCM 으로 봉인해 AsyncStorage 에 둔다.
// 본문까지 보안 저장소에 넣지 않는 까닭: 소셜 세션은 2KB 를 넘을 수 있고, 큰 값은 기기가 거절할 수 있다 (docs.expo.dev/versions/v57.0.0/sdk/securestore).
// 예전 버전이 글 그대로 적어 둔 세션은 누구 것이든 쓰지 않고 지운다 — 한 번 다시 로그인한다. 옮기다 실패하거나 꺼진 것을 다시 쓰는 길도, 남이 적어 넣은 것을 들이는 길도 없다.
// 봉인하지 못하면 글 그대로 적는 대신 켜져 있는 동안 메모리에만 두고, 그 사이 되면 봉인해 적는다. 웹은 보안 저장소가 없어 전과 같다.
// 점검: node scripts/check-session-store.mjs
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';

const SEALED = 'kd1:';
/** 본문 자리에 적는 표시. LOST: 로그인이 있었지만 열 수 없다. OLD: 글 그대로이던 세션을 지웠다. GONE: 로그아웃했는데 자리를 지우지 못했다(본문이 남으면 열쇠 자리에 적는다) */
const LOST = 'kd1.lost';
const OLD = 'kd1.old';
const GONE = 'kd1.gone';
const RETRY_MS = 10_000;
const GIVE_UP_MS = 20_000;
// 화면이 잠긴 채 깨어나도 읽히고, 백업으로 다른 기기에 옮겨지지 않게
const options = { keychainService: 'kickday.session', keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

/** 이 기기에서 연 세션. body 가 지금 저장된 것과 같을 때만 쓴다. retryAt: 아직 봉인해 적지 못했다 */
const open = new Map<string, { body: string | null; value: string; retryAt?: number }>();
/** 저장된 로그인을 쓰지 못하는 까닭 — 다시 로그인해야 한다. lost: 열쇠가 없어졌거나 내용이 상했다. old: 글 그대로이던 것이라 지웠다. stuck: 그것을 지우지 못했다(쓰지는 않는다) */
export type Trouble = 'lost' | 'old' | 'stuck';
const troubles = new Map<string, Trouble>();
let failingSince = 0; // 보안 저장소가 답하지 않기 시작한 때
export const sessionTrouble = (name: string) => troubles.get(name) ?? null;
/** 토큰이 든 본문인가 (표시가 아니라) */
const isSession = (body: string | null) => !!body && body !== LOST && body !== OLD && body !== GONE;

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
  await put(name, sealed);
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
    // 같은 계정의 봉인된 옛 세션은 둔다. 그 밖의 것은 남기지 않는다 — 봉인하기 전에 꺼지면 다시 로그인한다
    if (!(left?.startsWith(SEALED) && was?.body === left && owner(value) && owner(was.value) === owner(value))) {
      if (left !== LOST) await put(name, LOST);
      left = LOST;
    }
    open.set(name, { body: left, value, retryAt: Date.now() + RETRY_MS });
  }
  troubles.delete(name);
}
/** 글 그대로인 세션을 지운다. 못 지웠으면 다음에 읽을 때 다시 지운다 */
async function discard(name: string) {
  const gone = await put(name, OLD).catch(() => AsyncStorage.removeItem(name)).then(() => AsyncStorage.getItem(name)).then((left) => !isSession(left)).catch(() => false);
  troubles.set(name, gone ? 'old' : 'stuck');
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
    // 지우다 표시를 적지 못한 것(old)은 앱을 끌 때까지 까닭을 남긴다
    if (troubles.get(name) !== 'old') troubles.delete(name);
    return null;
  }
  if (body === OLD) {
    troubles.set(name, 'old');
    return null;
  }
  if (isSession(body) && !body.startsWith(SEALED)) {
    await discard(name);
    return null;
  }
  const key = body === LOST ? null : await readKey(name);
  if (key === GONE) { // 로그아웃했는데 본문이 남았다 — 고장이 아니다. 다시 지운다
    await remove(name).catch(() => {});
    return null;
  }
  const value = key && (await unseal(name, body, key).catch(() => null));
  if (!value) {
    troubles.set(name, 'lost');
    return null;
  }
  troubles.delete(name); // 결과가 정해진 뒤에 바꾼다 — 다시 읽는 사이에 까닭이 사라져 보이지 않게
  open.set(name, { body, value });
  return value;
}
/** 본문이 사라졌거나, 본문이 남았어도 열쇠가 사라졌으면 지워진 것이다. 둘 다 아니면 던진다 */
async function remove(name: string) {
  open.delete(name);
  await AsyncStorage.removeItem(name).catch(() => {});
  let body = await AsyncStorage.getItem(name).catch(() => 'unknown');
  if (body && body !== GONE) body = await put(name, GONE).then(() => null, () => body);
  const plain = isSession(body) && body !== 'unknown' && !body!.startsWith(SEALED);
  const readBack = () => SecureStore.getItemAsync(name, options);
  // 본문이 남으면 열쇠를 '로그아웃함'으로 덮는다 — 열쇠만 지우면 다시 켤 때 고장으로 보인다
  let key = isSession(body) && !plain ? await SecureStore.setItemAsync(name, GONE, options).then(readBack).catch(() => 'unknown') : 'unknown';
  if (key !== GONE) key = await SecureStore.deleteItemAsync(name, options).then(readBack).catch(() => 'unknown');
  if (plain) troubles.set(name, 'stuck');
  else troubles.delete(name);
  if (plain || body === 'unknown' || (isSession(body) && key && key !== GONE)) throw new Error('login still stored');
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
