/*
  **`profiles`를 임베드할 때 어느 관계인지 명시하는가.**

  ── 왜 이 검사가 있나 ──────────────────────────────────────────────
  2026-09-29에 H(강퇴 재참여 차단)가 `team_members.removed_by`를 더했다.
  그 컬럼도 `profiles(id)`를 참조하므로 **`team_members → profiles` 경로가 둘**이 됐고,
  PostgREST는 어느 쪽인지 못 정하면 **거부한다**:

      Could not embed because more than one relationship was found
      for 'team_members' and 'profiles'

  **그때부터 정산 화면의 쿼리가 조용히 실패하고 있었다.** 2026-09-30에 심사 데이터를
  만들다 같은 오류를 스크립트에서 먼저 밟고서야 앱 코드를 훑어 찾았다.

  ⚠ **마이그레이션이 FK를 더하면 그 테이블을 임베드로 읽던 곳이 깨진다.**
    스키마는 통과하고, 타입도 통과하고, 화면만 빈다 —
    이 저장소가 반복해 만나는 「실패와 성공의 출력이 같다」의 또 한 자리다.

  ── 이 검사가 보는 것 ─────────────────────────────────────────────
  `profiles (` 형태로 임베드하면서 **`!제약이름` 힌트가 없는 곳**을 잡는다.

  ⚠ **뷰를 읽는 곳은 예외다.** `team_members_active` 뷰에는 `removed_by`가 없어
    관계가 하나뿐이라 힌트가 필요 없다(`memberProfileService`가 그 경우다).
    「조회는 전부 뷰를 탄다」는 규칙이 거기서 우연히 방패가 됐다.

  ⚠ **이 검사가 막는 것은 `profiles` 하나뿐이다.** 다른 테이블에 FK가 둘 생기면
    같은 일이 또 난다 — 그건 서랍의 규칙(「스키마를 바꾸면 그 테이블을 읽는 곳을
    전부 훑는다」)이 맡는다. 검사는 이미 겪은 모양만 붙든다.
*/
import { code } from './lib/anchor';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.tsx?$/.test(f)) out.push(p);
  }
  return out;
}

const strip = (s: string) =>
  s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** 뷰를 읽으면 관계가 하나뿐이라 힌트가 필요 없다 */
const VIEW_OK = ['team_members_active', 'team_members_removed', 'ACTIVE_MEMBERS', 'REMOVED_MEMBERS'];

const NL = String.fromCharCode(10);
const offenders: string[] = [];

for (const file of walk(root)) {
  const src = strip(code(file));
  /* `profiles (` 또는 `profiles(` — 단, `.from('profiles')`는 임베드가 아니다 */
  const re = /profiles\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const before = src.slice(Math.max(0, m.index - 30), m.index);
    if (/from\(\s*['"]$/.test(before)) continue; // .from('profiles')
    if (/!/.test(before.slice(-40))) continue; // 이미 힌트가 붙었다
    /* 같은 select 문자열 안에 뷰 이름이 있으면 관계가 하나다 */
    const around = src.slice(Math.max(0, m.index - 400), m.index + 100);
    if (VIEW_OK.some((v) => around.includes(v))) continue;
    const line = src.slice(0, m.index).split(NL).length;
    offenders.push(`${file.replace(root, 'src')}:${line}`);
  }
}

assert.deepEqual(
  offenders,
  [],
  `profiles를 임베드하면서 어느 관계인지 안 적었다 — team_members에는 profiles로 가는 FK가 ` +
    `**둘**이라(user_id · removed_by) PostgREST가 거부한다. ` +
    `\`profiles!team_members_user_id_fkey ( … )\`처럼 적어라:${NL}  ` + offenders.join(NL + '  ')
);

console.log('embedhint ✓ profiles 임베드가 어느 관계인지 밝힌다');
