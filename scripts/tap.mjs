// scripts/tap.mjs — **기기에서 「보이는 것」을 누른다. 좌표를 손으로 쓰지 않는다.**
//
// ── 왜 이 도구가 있나 ─────────────────────────────────────────────
// 「내가 본 화면과 탭이 닿은 화면이 다르다」가 **세 번** 났다:
//
//   ① 백스택에 남은 설정 액티비티 — BACK이 앱 밖으로 나갔고 그 위에 탭을 보냈다
//   ② 앱이 백그라운드인 채로 탭을 보냈다
//   ③ 「튜토리얼 다시 보기」 — 앞 단계 덤프의 좌표를 재사용했다.
//      **없는 결함을 하나 만들어낼 뻔했다**(기능은 멀쩡했다)
//
// 세 번 다 「다음엔 조심한다」로 끝났고 **세 번 다 다시 났다.**
// 공통 원인은 하나다: **좌표를 사람이 손으로 썼다.** 그 경로를 없앤다.
//
// ⚠ **버튼은 단계마다 움직인다.** 1단계에서 읽은 좌표는 2단계에서 틀린 좌표다.
//   스크린샷을 눈으로 읽어 좌표를 적는 것은 **늘 한 프레임 낡은 값**이다.
//
// ── 쓰는 법 ───────────────────────────────────────────────────────
//     node scripts/tap.mjs --screen kickday --text "튜토리얼 다시 보기"
//     node scripts/tap.mjs --screen kickday --desc "비밀번호 보기"
//     node scripts/tap.mjs --screen kickday --id com.kickday.app:id/foo
//     node scripts/tap.mjs --screen kickday --text "확인" --dry   (안 누르고 자리만 본다)
//
// --screen은 **지금 맨 앞 창**에 들어 있어야 하는 문자열이다. 아니면 **즉시 선다** —
// 그게 ①②가 났던 자리다.
//
// ⚠ **못 보는 것: 덤프와 탭 사이에 화면이 움직이는 것.** 전환 애니메이션 중이면
//   그 사이에도 어긋날 수 있다. 지금은 「덤프 직후에 바로 누른다」로만 줄인다 —
//   ping: 같은 노드를 두 번 재서 bounds가 같을 때까지 기다리는 방법이 있는데,
//   세 번의 사고가 전부 **낡은 좌표**였지 전환 중이 아니었으므로 안 넣었다.
//   전환 중에 어긋나는 일이 실제로 나면 그때 넣어라.
import { execFileSync } from 'node:child_process';

const NL = String.fromCharCode(10);
const REMOTE = '/sdcard/kd-tap.xml';

/* ⚠ execFileSync는 셸을 안 거친다 — Git Bash의 /sdcard 경로 변환(MSYS_NO_PATHCONV)이
   아예 일어나지 않는다. adb를 셸로 부르면 그 함정이 돌아온다. */
const adb = (...args) =>
  execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 26 });

const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const screen = opt('screen');
const want = { text: opt('text'), desc: opt('desc'), id: opt('id') };
const dry = argv.includes('--dry');
const key = Object.keys(want).find((k) => want[k] != null);

if (!screen || !key) {
  console.error('쓰는 법: node scripts/tap.mjs --screen <앞창에 있어야 하는 문자열> --text|--desc|--id <값> [--dry]');
  process.exit(2);
}

/* ── ① 지금 맨 앞 창이 기대한 화면인가 ───────────────────────────── */
/* ⚠ `grep -m1`을 쓰지 마라 — grep이 파이프를 먼저 닫아 dumpsys가
   「Failed to write … Broken pipe」를 stderr로 뱉는다. 결과는 맞는데
   **오류처럼 읽힌다.** 다 읽고 첫 줄은 여기서 고른다. */
const focus = (adb('shell', 'dumpsys window | grep mCurrentFocus').split(NL)[0] ?? '').trim();
if (!focus.toLowerCase().includes(screen.toLowerCase())) {
  console.error('x 앞에 있는 창이 기대한 화면이 아니다.');
  console.error(`  기대: ${screen}`);
  console.error(`  지금: ${focus || '(못 읽었다)'}`);
  console.error('  ⚠ 여기서 탭을 보내면 **엉뚱한 앱이 눌린다.** 세 번 그랬다.');
  process.exit(1);
}
/* ⚠ **맞을 때도 찍는다.** 결함 보고에 「①에서 확인한 맨 앞 창」을 첨부해야 하는데
   (서랍 「기기 결함 보고에 증거 셋을 붙인다」), 실패할 때만 찍으면 성공한 조작에는
   붙일 것이 없다. 증거는 **일이 잘 풀렸을 때 남겨야** 나중에 쓸 수 있다. */
console.log(`앞창  ${focus}`);

/* ── ② 계층을 뜬다 ───────────────────────────────────────────────── */
adb('shell', 'uiautomator', 'dump', REMOTE);
const xml = adb('exec-out', 'cat', REMOTE);
if (!xml.includes('<node')) {
  console.error('x 계층을 못 읽었다 — uiautomator dump가 비었다');
  process.exit(1);
}

/* 스택으로 부모를 달아 둔다. clickable 조상을 거슬러 올라가야 한다 */
const nodes = [];
const stack = [];
const TAG = /<node\b([^>]*?)(\/?)>|<\/node>/g;
const ATTR = /([\w-]+)="([^"]*)"/g;
for (let m; (m = TAG.exec(xml)); ) {
  if (m[0] === '</node>') {
    stack.pop();
    continue;
  }
  const attrs = {};
  for (let a; (a = ATTR.exec(m[1])); ) attrs[a[1]] = a[2];
  const node = { attrs, parent: stack[stack.length - 1] ?? null };
  nodes.push(node);
  if (m[2] !== '/') stack.push(node);
}

/* ── ③ 노드를 찾는다 ─────────────────────────────────────────────── */
const FIELD = { text: 'text', desc: 'content-desc', id: 'resource-id' };
const field = FIELD[key];
const needle = want[key];
const valueOf = (n) => n.attrs[field] ?? '';

let hits = nodes.filter((n) => valueOf(n) === needle);
let how = '정확히 같은 값';
if (hits.length === 0) {
  hits = nodes.filter((n) => valueOf(n).includes(needle));
  how = '값에 포함';
}

if (hits.length === 0) {
  console.error(`x ${field}="${needle}"인 노드가 없다.`);
  const seen = [...new Set(nodes.map((n) => valueOf(n).trim()).filter(Boolean))].slice(0, 30);
  console.error('  지금 화면에 보이는 후보:');
  for (const s of seen) console.error('    ' + s.slice(0, 50));
  process.exit(1);
}
if (hits.length > 1) {
  console.error(`x ${field}="${needle}"가 ${hits.length}개다(${how}) — 어느 것인지 못 가른다.`);
  for (const h of hits) console.error(`    "${valueOf(h)}"  ${h.attrs.bounds}`);
  console.error('  ⚠ 더 좁은 값을 주거나 --id를 써라.');
  process.exit(1);
}

/* ── ④ clickable인가. 아니면 조상을 거슬러 올라간다 ───────────────── */
let target = hits[0];
let climbed = 0;
while (target && target.attrs.clickable !== 'true') {
  target = target.parent;
  climbed += 1;
}
if (!target) {
  console.error(`x "${needle}"를 찾았지만 **누를 수 있는 조상이 없다.**`);
  console.error(`    ${hits[0].attrs.bounds}  clickable=${hits[0].attrs.clickable}`);
  process.exit(1);
}

/* ── ⑤ 그 bounds 중앙을 누른다 ───────────────────────────────────── */
const b = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(target.attrs.bounds ?? '');
if (!b) {
  console.error('x bounds를 못 읽었다: ' + target.attrs.bounds);
  process.exit(1);
}
const [x0, y0, x1, y1] = b.slice(1).map(Number);
if (x1 <= x0 || y1 <= y0) {
  console.error(`x 넓이가 0이다(${target.attrs.bounds}) — 아직 안 그려졌거나 화면 밖이다`);
  process.exit(1);
}
const cx = ((x0 + x1) / 2) | 0;
const cy = ((y0 + y1) / 2) | 0;

const where = climbed ? `(조상 ${climbed}단계 위)` : '';
console.log(`찾음  ${field}="${needle}"  ${how}  bounds=${target.attrs.bounds} ${where}`);
if (dry) {
  console.log(`--dry — 누르지 않았다. 눌렀다면 (${cx}, ${cy})`);
  process.exit(0);
}
adb('shell', 'input', 'tap', String(cx), String(cy));
console.log(`눌렀다  (${cx}, ${cy})`);
