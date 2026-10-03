/*
  scripts/greenstack.check.ts — **가라앉은 초록 면 위에 CTA 강조색을 올렸는가.**

  ── 왜 이 검사가 있나 ──────────────────────────────────────────────
  2026-10-03에 팀 탭의 핀 타일이 그 모양이었다. 픽셀로 재 보니:

      타일 면    rgb(14, 46, 26)    = greenTrack   ← 승인된 토큰
      타일 테두리 rgb(29, 90, 51)   = greenLine    ← 승인된 토큰
      타일 안 핀  rgb(34, 197, 94)  = **colors.green — CTA 강조색**

  스펙 §02의 목적은 「배경이 초록이면 **강조해야 할 CTA의 초록이 바탕에 섞인다**」이고,
  `FormationView`가 그 자리에서 셋을 못 박았다 — 면 greenTrack · 선 greenLine ·
  **안에 놓는 것은 중립색**. 핀 타일은 앞의 둘을 지키고 셋째를 어겼다.

  ⚠ **토큰을 하나씩 보면 셋 다 옳다.** 그래서 「면은 greenTrack이니 맞다」로 넘어갔다.
    규칙이 보는 것은 색 하나가 아니라 **쌓인 결과**인데, 쌓인 결과는 토큰 이름으로 안 보인다.

  ── 이 검사가 보는 것 — **좁은 한 모양만** ────────────────────────
  `backgroundColor`가 `greenTrack`·`greenDeep`인 스타일을 쓴 요소의 **자식** 안에서
  `colors.green`(정확히 그것, greenLine·greenCore 따위는 아니다)을 쓰는 자리.

  ⚠ **규칙 전체를 기계화하려는 것이 아니다.** 「채도 높은 초록이 몇 개인가」도
    「그게 강조할 값인가」도 여기서 못 본다 — 그건 화면을 봐야 안다.
    이 검사가 말하는 것은 **「그 모양이 새로 생겼다」** 하나뿐이고,
    정보인지 장식인지는 **사람이 판단한다.**

  ── 못 보는 것 (알고 둔다) ────────────────────────────────────────
    ⑴ **형제로 겹쳐 그리는 면.** 팀 히어로의 코트는 `absoluteFill`로 깔리고 엠블럼은
       그 **형제**다 — 화면에서는 초록 면 위의 초록 링인데 트리에서는 부모·자식이 아니다.
       (핀 타일은 핀이 **자식**이었으므로 이 검사가 잡았을 것이다.)
    ⑵ **children으로 들어오는 것.** `FormationView`의 `Pitch`는 칩을 prop으로 받는다 —
       이 파일만 봐서는 안에 무엇이 오는지 모른다. 거기는 `formation.check`가 따로 본다.
    ⑶ **변수로 건너오는 색.** `color={tone}` 꼴이면 토큰 이름이 그 자리에 없다.

  ── 왜 「있으면 FAIL」이 아니라 **정확한 수**인가 ──────────────────
  지금 둘은 **정당하다**(아래 ALLOWED). 있으면 무조건 막으면 그 둘이 매번 걸려
  검사가 소음이 되고, 소음이 된 검사는 다음 사람이 단언을 지운다.
  **수가 달라지면 양쪽 다 FAIL**로 둔다 — 새로 생기면 「정보인가 장식인가」를
  그 자리에서 묻게 되고, 그게 이번에 놓친 질문이다.
*/
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import ts from 'typescript';
import { code } from './lib/anchor';

const NL = String.fromCharCode(10);
/** 정확히 colors.green — greenLine·greenCore·greenTrack 따위는 아니다 */
const GREEN = /colors\.green(?![A-Za-z])/;
const SURFACE = /backgroundColor:\s*colors\.(greenTrack|greenDeep)\b/;

const walk = (d: string, out: string[] = []): string[] => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (n.endsWith('.tsx')) out.push(p);
  }
  return out;
};

const files = walk('src');
assert.ok(files.length > 50, `src를 못 훑었다(${files.length}개) — 경로가 바뀌었나`);

const found: string[] = [];
let surfaces = 0;

for (const file of files) {
  const src = code(file);
  if (!SURFACE.test(src)) continue;
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  /* ── 스타일 이름 → 그 정의가 가진 성질 ── */
  const isSurface = new Set<string>();
  const usesGreen = new Set<string>();
  const collectStyles = (n: ts.Node) => {
    if (ts.isPropertyAssignment(n) && ts.isObjectLiteralExpression(n.initializer)) {
      const name = n.name.getText();
      const body = n.initializer.getText();
      if (SURFACE.test(body)) isSurface.add(name);
      if (GREEN.test(body)) usesGreen.add(name);
    }
    ts.forEachChild(n, collectStyles);
  };
  collectStyles(sf);
  surfaces += isSurface.size;
  if (isSurface.size === 0) continue;

  /* ── 면을 쓴 요소의 **자식**에서 강조색을 찾는다 ── */
  const styleText = (el: ts.JsxOpeningElement | ts.JsxSelfClosingElement) => {
    const a = el.attributes.properties.find(
      (x) => ts.isJsxAttribute(x) && x.name.getText() === 'style'
    ) as ts.JsxAttribute | undefined;
    return a?.initializer?.getText() ?? '';
  };
  const greenIn = (n: ts.Node, out: string[] = []): string[] => {
    const open = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
    if (open) {
      const t = open.getText();
      const hit = GREEN.test(t) || [...usesGreen].some((s) => styleText(open).includes(`styles.${s}`));
      /*
        ⚠ **줄 번호를 안 적는다.** 처음엔 적었는데, 같은 파일 **위쪽을 고치자**
          줄이 밀려 검사가 떴다 — 이 모양과 **상관없는 편집**에 깨진다.
          깨지는 검사는 다음 사람이 단언을 무르게 만든다. 자리는 「어느 면 안의 무엇」으로 충분하다.
      */
      if (hit) out.push(open.tagName.getText());
    }
    ts.forEachChild(n, (c) => greenIn(c, out));
    return out;
  };
  const visit = (n: ts.Node) => {
    if (ts.isJsxElement(n)) {
      const mine = styleText(n.openingElement);
      const surf = [...isSurface].find((s) => mine.includes(`styles.${s}`));
      if (surf) {
        const hits: string[] = [];
        n.children.forEach((c) => greenIn(c, hits));
        for (const h of hits) {
          found.push(`${file.split(sep).join('/')}  ${surf} 안의 ${h}`);
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

assert.ok(surfaces >= 3, `greenTrack·greenDeep 면을 ${surfaces}개밖에 못 찾았다 — 이름이 바뀌었나`);

/*
  지금 있는 둘. **둘 다 정당하다** — 그래서 막지 않고 수만 붙든다.

    avatarTextMe   「내 이름을 목록에서 눈으로 찾는다」. 초록이 **정보**다(이게 나다)
    progressFill   진행바의 채움. 초록이 **값**이다(얼마나 찼나)

  ⚠ 새로 늘면 **그 자리에서 물어라**: 이 초록이 정보를 말하는가, 자리를 채우는가.
    핀 타일은 뒤쪽이었다 — 정보가 0인 장식에 CTA 강조색을 썼다.
  ⚠ 줄어도 FAIL이다. 「없어졌다」는 좋은 일일 수 있지만 **여기 적힌 근거와 함께**
    지워져야 한다 — 수만 조용히 줄면 다음 사람이 이 목록을 믿을 수 없다.
*/
const ALLOWED = [
  'src/features/assignment/screens/AssignmentScreen.tsx  avatarMe 안의 Text',
  'src/features/home/screens/HomeScreen.tsx  progressTrack 안의 View',
];

assert.deepEqual(
  found.sort(),
  ALLOWED.slice().sort(),
  `가라앉은 초록 면 위의 CTA 강조색이 달라졌다 — 새로 생겼으면 「이 초록이 정보를 ` +
    `말하는가, 자리를 채우는가」를 묻고, 정당하면 ALLOWED에 근거와 함께 적어라:${NL}  ` +
    found.join(NL + '  ')
);

console.log(`greenstack ✓ 가라앉은 초록 면 ${surfaces}곳 · 그 위의 강조색 ${found.length}곳(전부 근거 있음)`);
