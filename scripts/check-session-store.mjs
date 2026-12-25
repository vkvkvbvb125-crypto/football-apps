// 로그인 세션을 봉인해 두는지, 고장·중단·재설치에도 되살아나거나 새지 않는지: node scripts/check-session-store.mjs
// sessionStore 와 expo-crypto 의 AES(웹 구현)는 진짜, AsyncStorage 와 보안 저장소는 가짜다. 실제 Keychain/Keystore 는 보지 않는다.
import './no-match-load.mjs';
import assert from 'node:assert/strict';
import { secure, storage } from './screen-harness.mjs';
import { newKey, seal, SERVICE, unseal } from './sealed.mjs';

const N = 'sb-server-auth-token', K = SERVICE + N;
const S = globalThis.__secure, A = globalThis.__storage, S0 = { ...S }, A0 = { ...A };
let n = 0, skew = 0;
const clock = Date.now; Date.now = () => clock() + skew;
/** 앱을 새로 켠다 — 저장소만 남는다 */
const boot = async () => { const m = await import(`../src/lib/sessionStore.ts?boot=${++n}`); return { ...m.sessionStore, trouble: () => m.sessionTrouble(N), lost: () => m.sessionTrouble(N) === 'lost' }; };
const heal = () => { Object.assign(S, S0); Object.assign(A, A0); };
const boom = async () => { throw new Error('locked'); };
const text = (id, tag, extra = {}) => JSON.stringify({ access_token: `access-${tag}`, refresh_token: `refresh-${tag}`, user: { id, ...extra } });
const X = text('u1', 'old'), Y = text('u1', 'new'), Z = text('u2', 'other');
const BIG = text('u1', 'big', { user_metadata: { full_name: '홍길동 ⚽', bio: '가나다라마바사'.repeat(3000) } });
const disk = () => unseal(N, storage.get(N), secure.get(K));
/** 지금까지 AsyncStorage 에 적힌 모든 것에 토큰이 없다 */
let written = [];
const clean = (why = '') => { for (const v of [...written, ...storage.values()]) assert.ok(!/access-|refresh-|full_name/.test(v), `${why} 글 그대로 적힘`); for (const v of secure.values()) assert.ok(!/access-|refresh-/.test(v) && v.length < 100, '보안 저장소에 본문이 들어감'); };
const later = () => { skew += 10_001; };

const blocks = {
  async '큰 세션도 그대로 돌아오고, 기기에는 봉인된 것과 짧은 열쇠만 남는다'() {
    assert.ok(Buffer.byteLength(BIG) > 60_000);
    let app = await boot();
    for (const v of [X, BIG, Y, BIG]) { await app.setItem(N, v); assert.equal(await app.getItem(N), v); assert.equal(disk(), v, '표준 AES-256-GCM 으로 열리지 않음'); }
    clean(); assert.deepEqual([...secure.keys()], [K]); assert.equal(Buffer.from(secure.get(K), 'base64').length, 32);
    app = await boot(); assert.equal(await app.getItem(N), BIG);
    const a = storage.get(N); await app.setItem(N, BIG); assert.notEqual(storage.get(N), a, '같은 nonce 를 다시 씀');
  },
  async '보안 저장소에 늘 같은 자리, 이 기기에만 두는 설정으로 묻는다'() {
    const seen = []; for (const k of Object.keys(S0)) if (typeof S0[k] === 'function') S[k] = (...a) => { seen.push(a.at(-1)); return S0[k](...a); };
    const app = await boot(); await app.setItem(N, X); await app.getItem(N); await app.removeItem(N);
    assert.ok(seen.length >= 4); for (const o of seen) assert.deepEqual(o, { keychainService: 'kickday.session', keychainAccessible: S.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  },
  async '예전 버전의 글 그대로인 세션: 어떤 고장에서도 돌려주지 않고 지운다. 못 지우면 켤 때마다 다시 지운다'() {
    const off = async () => {}, body = (f) => { A.setItem = f; A.removeItem = f; }, erasable = { '정상': () => {}, '열쇠 적기 오류': () => { S.setItemAsync = boom; }, '보안 저장소 전체 오류': () => { S.getItemAsync = S.setItemAsync = S.deleteItemAsync = boom; }, '덮기 오류': () => { A.setItem = boom; }, '덮기가 조용히 안 됨': () => { A.setItem = off; }, '지우기 오류': () => { A.removeItem = boom; } };
    const jammed = { '덮기·지우기 오류': () => body(boom), '덮기·지우기가 조용히 안 됨': () => body(off) };
    for (const v of [X, BIG]) for (const [why, jam] of Object.entries({ ...erasable, ...jammed })) {
      storage.clear(); secure.clear(); written = []; storage.set(N, v); jam(); const stuck = why in jammed;
      for (let i = 0; i < 3; i++) { // 고장 난 채 거듭 켠다
        const app = await boot(); for (let r = 0; r < 3; r++) { assert.equal(await app.getItem(N), null, `${why}: 글 그대로인 세션을 돌려줌`); later(); }
        assert.equal(storage.get(N) === v, stuck, why); if (!i || stuck || why !== '덮기 오류' && why !== '덮기가 조용히 안 됨') assert.equal(app.trouble(), stuck ? 'stuck' : 'old', why);
        if (stuck) await assert.rejects(app.removeItem(N), '지우지 못했는데 지웠다고 함');
      }
      assert.equal(secure.size, 0, '예전 세션의 열쇠를 만듦'); heal();
      const app = await boot(); assert.equal(await app.getItem(N), null); clean(`${why} 돌아온 뒤`); if (stuck) assert.equal(app.trouble(), 'old');
      await app.setItem(N, Y); assert.equal(app.trouble(), null); const cold = await boot(); assert.equal(await cold.getItem(N), Y); assert.equal(cold.trouble(), null);
    }
  },
  async '글 그대로인 세션이 남은 채로 로그인: 봉인하면 덮고, 덮지 못하면 저장했다고 하지 않는다'() {
    storage.set(N, X); let app = await boot(); await app.setItem(N, Z); assert.equal(disk(), Z); clean();
    storage.set(N, X); S.setItemAsync = boom; app = await boot(); await app.setItem(N, Z); assert.equal(await app.getItem(N), Z); clean(); heal();
    storage.set(N, X); A.setItem = A.removeItem = boom; app = await boot(); await app.getItem(N); await assert.rejects(app.setItem(N, Z)); assert.equal(await app.getItem(N), null); assert.equal(await (await boot()).getItem(N), null);
  },
  async '지우기·저장이 어느 단계에서 꺼져도: 글 그대로인 것은 끝내 돌아오지 않고, 봉인된 것은 옛것 아니면 새것이다'() {
    for (const plain of [true, false]) for (let stop = 1; ; stop++) {
      storage.clear(); secure.clear(); written = [];
      if (plain) storage.set(N, X); else await (await boot()).setItem(N, X);
      let dead = false, died = false;
      for (let again = 0; again < (plain ? 3 : 1); again++) { // 같은 데서 거듭 꺼진다
        let calls = 0; dead = false; const cut = (f) => (...a) => { if (dead || ++calls >= stop) { dead = true; return new Promise(() => {}); } return f(...a); };
        const app = await boot(); if (!plain) await app.getItem(N);
        for (const k of ['getItemAsync', 'setItemAsync', 'deleteItemAsync']) S[k] = cut(S0[k]);
        for (const k of ['getItem', 'setItem', 'removeItem']) A[k] = cut(A0[k]);
        const got = await Promise.race([plain ? app.getItem(N) : app.setItem(N, Y), new Promise((ok) => setTimeout(ok, 40))]); heal();
        died ||= dead; if (plain) assert.ok(!got);
      }
      const got = await (await boot()).getItem(N);
      if (plain) assert.equal(got, null, `${stop}번째에서 꺼짐: 되살아남`); else assert.ok(got === X || got === Y, `${stop}번째에서 꺼짐: 로그인을 잃음`);
      clean(); if (!died) { assert.ok(stop > (plain ? 3 : 4)); break; }
    }
  },
  async '잠깐 열리지 않으면 로그아웃이 아니라 오류다. 세션은 그대로이고 풀리면 이어진다'() {
    await (await boot()).setItem(N, X); const body = storage.get(N);
    S.getItemAsync = boom; const app = await boot();
    await assert.rejects(app.getItem(N)); assert.equal(app.lost(), false); assert.equal(storage.get(N), body);
    heal(); assert.equal(await app.getItem(N), X);
    A.getItem = boom; await assert.rejects(app.getItem(N)); heal(); assert.equal(await app.getItem(N), X);
  },
  async '계속 열리지 않으면 갇히지 않고 다시 로그인하게 하되 지우지는 않는다'() {
    await (await boot()).setItem(N, X); const body = storage.get(N); S.getItemAsync = boom; const app = await boot();
    await assert.rejects(app.getItem(N)); skew += 19_000; await assert.rejects(app.getItem(N)); assert.equal(app.lost(), false);
    skew += 2_000; assert.equal(await app.getItem(N), null); assert.ok(app.lost()); assert.equal(storage.get(N), body);
    heal(); assert.equal(await app.getItem(N), X); assert.equal(app.lost(), false);
    S.getItemAsync = boom; const b = await boot(); await assert.rejects(b.getItem(N), '한 번 풀렸으면 처음부터 다시 센다');
    skew += 21_000; await b.getItem(N); await b.setItem(N, Z); assert.equal(await b.getItem(N), Z); heal(); assert.equal(await (await boot()).getItem(N), null); clean();
  },
  async '갱신한 토큰을 봉인하지 못하면 메모리에 두었다가 풀리면 적는다'() {
    const app = await boot(); await app.setItem(N, X); const body = storage.get(N);
    S.getItemAsync = S.setItemAsync = boom; await app.setItem(N, Y);
    assert.equal(await app.getItem(N), Y); assert.equal(storage.get(N), body, '같은 계정의 봉인된 옛 세션을 버림');
    later(); assert.equal(await app.getItem(N), Y); heal(); later(); assert.equal(await app.getItem(N), Y);
    assert.equal(disk(), Y); assert.equal(await (await boot()).getItem(N), Y); clean();
  },
  async '다른 계정으로 로그인했는데 봉인하지 못하면 앞 사람 세션을 남기지 않는다'() {
    for (const jam of [boom, async () => null]) {
      const app = await boot(); await app.setItem(N, X); S.getItemAsync = S.setItemAsync = jam; await app.setItem(N, Z);
      assert.equal(await app.getItem(N), Z); heal(); const cold = await boot(); assert.equal(await cold.getItem(N), null); assert.ok(cold.lost()); clean();
      A.setItem = boom; const b = await boot(); storage.set(N, seal(N, X, secure.get(K) ?? secure.set(K, newKey()).get(K))); await b.getItem(N);
      await assert.rejects(b.setItem(N, Z), '저장하지 못했는데 로그인했다고 함'); heal();
    }
  },
  async '열쇠가 없어지거나 상하면 까닭을 남기고, 다시 로그인하면 새 열쇠로 이어진다'() {
    const ruin = {
      '열쇠 없음': () => secure.delete(K), '다른 열쇠': () => secure.set(K, newKey()), '상한 열쇠': () => secure.set(K, 'AAAA'), '열쇠가 아닌 글': () => secure.set(K, '%%%'),
      '본문 한 글자': () => { const b = storage.get(N), i = b.length >> 1; storage.set(N, b.slice(0, i) + (b[i] === 'A' ? 'B' : 'A') + b.slice(i + 1)); },
      '본문 잘림': () => storage.set(N, storage.get(N).slice(0, 60)), '본문 빔': () => storage.set(N, 'kd1:'), '본문이 글자': () => storage.set(N, 'kd1:%%'),
      '다른 자리의 본문': () => storage.set(N, seal(`${N}-user`, X, secure.get(K))),
    };
    for (const [why, break_] of Object.entries(ruin)) {
      await (await boot()).setItem(N, X); break_(); const app = await boot();
      assert.equal(await app.getItem(N), null, why); assert.ok(app.lost(), why); assert.ok((await boot().then(async (a) => { await a.getItem(N); return a.lost(); })), `${why}: 다시 켜면 까닭이 사라짐`);
      let on = true; const again = app.getItem(N).then(() => { on = false; }); while (on) { assert.ok(app.lost(), `${why}: 다시 읽는 사이에 까닭이 사라짐`); await Promise.resolve(); await new Promise(setImmediate); } await again;
      await app.setItem(N, Y); assert.equal(app.lost(), false, why); assert.equal(await (await boot()).getItem(N), Y, why); clean(why);
    }
  },
  async '재설치: iOS 는 열쇠만, Android 복원은 본문만 남아도 옛 로그인이 살아나지 않는다'() {
    await (await boot()).setItem(N, X); const old = secure.get(K), body = storage.get(N);
    storage.clear(); let app = await boot(); assert.deepEqual([await app.getItem(N), app.lost()], [null, false]);
    await app.setItem(N, Y); assert.notEqual(secure.get(K), old, '지난 설치의 열쇠를 이음'); assert.equal(await (await boot()).getItem(N), Y);
    storage.set(N, body); secure.clear(); app = await boot(); assert.deepEqual([await app.getItem(N), app.lost()], [null, true]);
  },
  async '로그아웃: 본문이나 열쇠 하나라도 지워지면 되살아나지 않고 다시 켜도 고장이라 하지 않는다. 둘 다 못 지우면 실패라고 한다'() {
    const quiet = async () => {}, noBody = (f) => { A.removeItem = f; A.setItem = f; }, noKey = (f) => { S.deleteItemAsync = f; S.setItemAsync = f; };
    // [고장, 로그아웃이 됐다고 하는가, 다시 켰을 때 까닭]
    for (const f of [boom, quiet]) for (const [why, jam, ok, told] of [['다 됨', () => {}, true, null], ['열쇠만 못 지움', () => noKey(f), true, null], ['지우기만 안 됨', () => { A.removeItem = f; noKey(f); }, true, null], ['본문을 못 지움', () => noBody(f), true, null], ['본문을 못 지우고 열쇠는 지우기만 됨', () => { noBody(f); S.setItemAsync = f; }, true, 'lost'], ['본문을 못 지우고 열쇠는 덮기만 됨', () => { noBody(f); S.deleteItemAsync = f; }, true, null], ['둘 다', () => { noBody(f); noKey(f); }, false], ['읽지도 못함', () => { noBody(f); noKey(f); A.getItem = boom; }, false]]) {
      storage.clear(); secure.clear(); const app = await boot(); await app.setItem(N, X);
      jam(); const said = await app.removeItem(N).then(() => true, () => false);
      assert.equal(said, ok, why);
      if (ok) for (let i = 0; i < 3; i++) { if (i === 2) heal(); const cold = await boot(); assert.equal(await cold.getItem(N), null, `${why}: 다시 켜니 살아남`); assert.equal(cold.trouble(), told, `${why}: 다시 켰을 때 까닭`); }
      heal(); if (told === null) assert.ok(!storage.has(N) || storage.get(N) === 'kd1.gone', `${why}: 남은 본문을 마저 지우지 않음`);
      await app.removeItem(N); assert.deepEqual([storage.has(N), secure.has(K)], [false, false], `${why}: 다시 지우기`);
      await app.setItem(N, Z); assert.equal(await (await boot()).getItem(N), Z);
    }
  },
  async '옮기거나 적는 도중에 로그아웃해도 뒤늦게 살아나지 않는다'() {
    for (const plain of [true, false]) {
      storage.clear(); secure.clear(); if (plain) storage.set(N, X); const app = await boot();
      const jobs = [plain ? app.getItem(N) : app.setItem(N, X), app.removeItem(N)]; await Promise.all(jobs);
      assert.deepEqual([await app.getItem(N), storage.has(N), secure.has(K)], [null, false, false]);
      S.setItemAsync = boom; await app.setItem(N, X); await app.removeItem(N); heal(); later(); // 메모리에만 있던 것도
      assert.equal(await app.getItem(N), null); assert.equal(await (await boot()).getItem(N), null); assert.ok(!storage.has(N));
    }
  },
};

let bad = 0;
for (const [name, run] of Object.entries(blocks)) {
  heal(); storage.clear(); secure.clear(); written = [];
  A0.setItem = async (k, v) => { written.push(v); storage.set(k, v); }; heal();
  await run().then(() => console.log('PASS', name), (e) => { bad++; console.log('FAIL', name, '·', e.message.replace(/\s+/g, ' ').slice(0, 200), e.stack.match(/check-session-store\.mjs:\d+/g)?.slice(0, 2).join(' ')); });
}
process.exit(bad ? 1 : 0);
