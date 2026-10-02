/*
  scripts/mutate.mjs — **검사가 실제로 무는가**를 사본에서 잰다.

  ── 왜 저장소 도구인가 ────────────────────────────────────────────
  변이 시험을 스크래치패드 일회용 스크립트로 하다가 2026-10-02에 당했다:
  사본에 `node_modules`가 없어 검사가 **import부터 죽었고**, 그래서
  **변이를 뭘 넣든 rc=1**이었다 — 출력은 「변이 셋 전부 잡았다」였다.

      사본 그대로            rc=1   ← 이게 신호였는데 보고도 넘어갔다
      변이 A                rc=1   잡았다
      변이 B                rc=1   잡았다

  ⚠ **「통과했는데 아무것도 안 봤다」와 같은 식구다.** 거기서는 단언이 0번 돌았고
    여기서는 검사가 0번 돌았다. 둘 다 **출력이 그럴듯해서** 안 보인다.

  그래서 가드를 도구에 박는다: **변이를 넣기 전에 사본 그대로가 PASS인지 확인하고,
  아니면 끊는다.** 글로 적으면 다음에 또 잊는다(서랍 네 번째 축).

  ── 쓰는 법 ───────────────────────────────────────────────────────
      node scripts/mutate.mjs <검사이름> <변이목록.json>

      변이목록.json — 배열. 각 항목:
        { "name": "사람이 읽을 이름", "file": "src/...", "old": "...", "new": "..." }

      예: node scripts/mutate.mjs uidetail /tmp/muts.json

  ⚠ `old`가 **정확히 한 번** 나와야 한다. 둘이면 어느 자리를 바꿨는지 알 수 없고,
    0이면 **변이가 안 들어간 채로** 「검사가 통과했다」가 나온다 — 또 거짓 통과다.
  ⚠ 변이는 **사본에만** 들어간다. 본 저장소는 안 건드린다.
*/
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const NL = String.fromCharCode(10);
const [check, listPath] = process.argv.slice(2);
if (!check || !listPath) {
  console.error('쓰는 법: node scripts/mutate.mjs <검사이름> <변이목록.json>');
  process.exit(2);
}

const ROOT = process.cwd();
const CHECK = join('scripts', `${check}.check.ts`);
if (!existsSync(join(ROOT, CHECK))) {
  console.error(`x 검사를 못 찾았다: ${CHECK}`);
  process.exit(2);
}
const muts = JSON.parse(readFileSync(listPath, 'utf8'));

const MUT = mkdtempSync(join(tmpdir(), 'kdmut-'));
const fresh = () => {
  rmSync(MUT, { recursive: true, force: true });
  /*
    ⚠ **검사가 읽는 것을 다 복사한다.** 처음엔 src·scripts만 복사했더니
      app.json을 읽는 검사(storeready)는 사본에서 ENOENT로 죽어 **아예 못 쟀다** —
      가드가 끊어 주긴 하지만, 끊긴 검사는 변이 시험을 못 받는다는 뜻이다.
      빠뜨리면 「그 검사만 조용히 시험 밖」이 된다.
  */
  for (const d of ['src', 'scripts', 'web', 'supabase', 'assets']) {
    if (existsSync(join(ROOT, d))) cpSync(join(ROOT, d), join(MUT, d), { recursive: true });
  }
  for (const f of ['app.json', 'eas.json', 'package.json', 'App.tsx', 'tsconfig.json']) {
    if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(MUT, f));
  }
  /*
    ⚠ node_modules를 빌린다. 없으면 검사가 import에서 죽고 **모든 변이가 「잡혔다」로
      읽힌다** — 이 도구가 생긴 이유다. 윈도에서는 정션(/J)이 관리자 권한 없이 된다.
  */
  const link = join(MUT, 'node_modules');
  const src = join(ROOT, 'node_modules');
  const r = process.platform === 'win32'
    ? spawnSync('cmd', ['/c', 'mklink', '/J', link, src], { encoding: 'utf8' })
    : spawnSync('ln', ['-s', src, link], { encoding: 'utf8' });
  if (r.status !== 0) console.error('⚠ node_modules를 못 빌렸다: ' + (r.stderr ?? '').trim());
};

const run = () => {
  const r = spawnSync('npx', ['tsx', CHECK], { cwd: MUT, encoding: 'utf8', shell: true });
  return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() };
};

try {
  /* ── 가드. 이 도구의 전부다 ── */
  fresh();
  const base = run();
  if (base.code !== 0) {
    console.error('x **사본 그대로가 PASS가 아니다 — 변이 시험을 할 수 없다.**');
    console.error('  이 상태로 돌리면 변이를 뭘 넣든 실패해서 「전부 잡았다」가 나온다.');
    console.error(NL + base.out.split(NL).slice(0, 12).map((l) => '  ' + l).join(NL));
    process.exit(1);
  }
  console.log(`사본 그대로  ok  (${base.out.split(NL)[0]})`);

  const missed = [];
  for (const m of muts) {
    fresh();
    const p = join(MUT, m.file);
    const src = readFileSync(p, 'utf8');
    const n = src.split(m.old).length - 1;
    if (n !== 1) {
      console.error(`x ${m.name}: 겨눈 자리가 ${n}개다(1개여야 한다) — 변이가 안 들어갔다`);
      missed.push(m.name + ' (자리 못 찾음)');
      continue;
    }
    writeFileSync(p, src.replace(m.old, m.new));
    const r = run();
    console.log(`${m.name.padEnd(24)} ${r.code !== 0 ? '잡았다' : 'x 못 잡았다'}`);
    if (r.code === 0) missed.push(m.name);
  }

  console.log(NL + (missed.length ? `x 못 잡은 변이: ${missed.join(', ')}` : '못 잡은 변이: 없다'));
  process.exit(missed.length ? 1 : 0);
} finally {
  rmSync(MUT, { recursive: true, force: true });
}
