/*
  scripts/celebrate.check.ts — **마감 축하가 조용히 망가지는 네 자리.**

  ── 왜 이 검사가 있나 ──────────────────────────────────────────────
  컨페티는 **보이는 것**이라 안 보이면 금방 안다. 문제는 그 반대쪽이다 —
  **안 보이는 채로 남아서 화면을 막는 것**과 **엉뚱한 자리에 붙어 안 뜨는 것**은
  둘 다 「아무 일도 안 일어난 것」처럼 보인다.

      ⑴ pointerEvents="none"이 빠진다   화면 전체를 덮은 투명한 판이 탭을 먹는다.
                                        끝나고 언마운트되면 1.4초, 안 되면 **영영**.
      ⑵ 끝났다고 안 알린다              오버레이가 안 걷힌다. ⑴과 겹치면 치명적이다.
      ⑶ 상세 시트 **안**에 붙는다       마감이 성공하면 시트가 닫힌다
                                        (2026-10-01에 고친 자리) — 축하가 같이 사라진다.
                                        ⚠ **빌드해서 봐도 「안 뜨네」로만 보인다.**
      ⑷ 마감 성공에서 방아쇠가 빠진다   `.then`에서 한 줄만 지워도 영영 안 뜬다.

  ⚠ 「동작 줄이기」 갈래도 같이 본다. 이건 사용자 지시고(2026-10-01),
    빠뜨리면 **그 설정을 켠 사람에게만** 떨어진다 — 내 기기에서는 영원히 안 보인다.

  ── 이 검사가 못 보는 것 ──────────────────────────────────────────
  **입자가 실제로 보이는지는 안 본다.** 색이 배경과 같거나 화면 밖으로 떨어지는 것은
  여기서 못 가른다 — 그건 기기에서 영상으로 잡는다(서랍 「짧은 움직임을 영상으로」).
*/
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const NL = String.fromCharCode(10);

/*
  ⚠ **주석을 벗기고 본다.** 처음엔 안 벗겼더니 `pointerEvents="none"`을 JSX에서
    지워도 통과했다 — 이 파일들의 **머리말이 자기가 지키는 규칙을 그대로 적어 둬서**
    검사가 그 문장을 읽고 「있다」고 답했다. 변이 시험이 잡았다.
    주석이 좋을수록 이 함정이 커진다.
*/
const strip = (s: string) =>
  s
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const C = 'src/components/Confetti.tsx';
const S = 'src/features/settlement/screens/SettlementScreen.tsx';
const confetti = strip(readFileSync(C, 'utf8'));
const screen = strip(readFileSync(S, 'utf8'));

/* ── ⑴ 탭을 막지 않는다 ── */
assert.ok(
  /pointerEvents=["']none["']/.test(confetti),
  `${C}에 pointerEvents="none"이 없다 — 화면을 덮은 오버레이가 탭을 먹는다`
);

/*
  ── ⑵ 끝났다고 알린다 (부모가 언마운트할 수 있게) ──
  ⚠ **`onDone(`과 `finished`를 따로 세면 안 된다.** 따로 보면 완료 콜백을 통째로
    지워도 통과한다 — 「동작 줄이기」 갈래의 `onDone()`과 `start(({ finished })`의
    구조 분해가 각각 남아 **둘 다 「있다」로 읽힌다**(변이 시험이 잡았다).
    **같은 콜백 안에** 있는지를 본다.
*/
assert.ok(
  /start\(\(\{\s*finished\s*\}\)\s*=>\s*\{[^}]*onDone\(\)/.test(confetti),
  `${C}의 애니메이션 완료 콜백이 onDone을 안 부른다 — 오버레이가 안 걷힌다. ` +
    `끝까지 간 것만 알려야 하므로 start(({ finished }) => { if (finished) onDone(); }) 꼴이어야 한다`
);

/* ── 「동작 줄이기」면 안 그린다 ── */
assert.ok(
  /useReduceMotion/.test(confetti) && /reduceMotion\) return null/.test(confetti),
  `${C}에 「동작 줄이기」 갈래가 없다 — 그 설정을 켠 사람에게만 떨어진다`
);

/* ── ⑶ 화면의 **마지막 자식**이다 (상세 시트 안이 아니다) ── */
const uses = screen.split('<Confetti').length - 1;
assert.equal(uses, 1, `${S}의 <Confetti> 사용이 ${uses}곳이다 — 한 곳이어야 한다`);

const lines = screen.split(NL);
const at = lines.findIndex((l) => l.includes('<Confetti'));
/* 바로 다음 줄이 화면의 닫는 태그여야 한다. 시트 안이면 여기가 아니다 */
const next = lines.slice(at + 1).find((l) => l.trim() !== '');
assert.ok(
  next !== undefined && next.includes('</ScreenGradient>'),
  `${S}:${at + 1}의 <Confetti> 다음 줄이 «${(next ?? '').trim()}»이다 — ` +
    `</ScreenGradient> 바로 앞이어야 위에 그려진다. 상세 시트 안에 두면 ` +
    `마감 성공이 시트를 닫으면서 축하도 같이 지운다`
);

/* ── ⑷ 마감이 성공한 자리에서 방아쇠를 당긴다 ── */
const then = screen.indexOf('completeSettlement(');
assert.notEqual(then, -1, `${S}에서 completeSettlement 호출을 못 찾았다 — 이름이 바뀌었으면 이 검사도 고쳐라`);
const block = screen.slice(then, then + 400);
assert.ok(
  /setCelebrate\(/.test(block) && /setDetailTarget\(null\)/.test(block),
  `${S}의 completeSettlement 성공 분기에 setCelebrate가 없다 — 마감해도 축하가 안 뜬다`
);

/* ── 한 번만: 저장소에 안 남긴다 ── */
assert.ok(
  !/AsyncStorage/.test(confetti),
  `${C}가 AsyncStorage를 쓴다 — 「한 번만」은 화면 상태로 충분하다(마감은 되돌릴 수 없다)`
);

console.log('celebrate ✓ 컨페티가 탭을 안 막고 · 스스로 걷히고 · 화면 위에 뜨고 · 마감에서 돈다');
