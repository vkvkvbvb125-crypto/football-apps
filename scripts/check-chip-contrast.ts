// 칩 글자 대비 점검: node scripts/check-chip-contrast.ts  (Node 22.6+ 타입 스트리핑)
// 칩 그라데이션의 두 끝 색 모두에서 글자가 WCAG AA(4.5:1) 이상인지, 비선택 칩이 시트·모달 면과 구분되는지 본다.
import assert from 'node:assert/strict';
import { chipTones, colors, gradients } from '../src/theme.ts';

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const rows: string[] = [];
const { offAccent, ...fills } = chipTones;
for (const [name, fg] of Object.entries(offAccent)) {
  for (const bg of chipTones.off.fill) {
    const r = ratio(fg, bg);
    rows.push(`offAccent.${name} ${bg}: 글자 ${r.toFixed(2)}`);
    assert.ok(r >= 4.5, `offAccent.${name} 대비 ${r.toFixed(2)} < 4.5 (${bg})`);
  }
}
for (const [name, t] of Object.entries(fills)) {
  for (const bg of t.fill) {
    const r = ratio(t.text, bg);
    const s = ratio(t.sub, bg);
    rows.push(`${name} ${bg}: 글자 ${r.toFixed(2)} · 보조 ${s.toFixed(2)}`);
    assert.ok(r >= 4.5, `${name} 글자 대비 ${r.toFixed(2)} < 4.5 (${bg})`);
    assert.ok(s >= 4.5, `${name} 보조 글자 대비 ${s.toFixed(2)} < 4.5 (${bg})`);
  }
}
// 비선택 칩 면이 시트(card)·모달(modal) 면보다 밝아야 묻히지 않는다
for (const surface of [colors.card, colors.modal]) {
  assert.ok(lum(chipTones.off.fill[1]) > lum(surface), `비선택 칩이 ${surface} 면보다 어둡다`);
}
// 선택 칩은 비선택 칩과 1초 안에 구분돼야 한다 — 면 또는 테두리가 비선택 면과 3:1 이상 (WCAG 1.4.11)
const sel = Math.max(ratio(chipTones.green.fill[1], chipTones.off.fill[0]), ratio(chipTones.green.line, chipTones.off.fill[0]));
assert.ok(sel >= 3, `선택/비선택 면 대비 ${sel.toFixed(2)} < 3`);
// 알약형 입력칸(Field): 입력 글자·placeholder 4.5:1, 포커스 테두리는 면과 3:1 이상 (WCAG 1.4.11)
for (const bg of [colors.fieldBg, colors.fieldBgFocus]) {
  for (const [name, fg] of [['text', colors.text], ['placeholder', colors.placeholder]] as const) {
    const r = ratio(fg, bg);
    rows.push(`field ${bg}: ${name} ${r.toFixed(2)}`);
    assert.ok(r >= 4.5, `입력칸 ${name} 대비 ${r.toFixed(2)} < 4.5 (${bg})`);
  }
}
// 입력칸 테두리는 시안 값(장식). 빈 체크 칸은 테두리가 유일한 표시라 3:1 이상 (WCAG 1.4.11)
assert.equal(colors.fieldLine.toLowerCase(), '#303739');
for (const bg of [colors.modalRaised, colors.modal]) {
  const r = ratio(colors.checkLine, bg);
  rows.push(`check line vs ${bg}: ${r.toFixed(2)}`);
  assert.ok(r >= 3, `체크 칸 테두리 대비 ${r.toFixed(2)} < 3 (${bg})`);
}
// 주 버튼: 진한 초록 면 위 글자 4.5:1, 버튼 면이 화면·카드·모달 면과 3:1 이상
const btn = ratio(colors.onGreen, colors.greenFill);
rows.push(`button ${colors.greenFill}: 글자 ${btn.toFixed(2)}`);
assert.ok(btn >= 4.5, `버튼 글자 대비 ${btn.toFixed(2)} < 4.5`);
// 그라데이션 양 끝 모두에서 버튼 글자 4.5:1, 강조 글자는 화면 바탕·초록 카드 위에서 4.5:1
for (const face of gradients.button) assert.ok(ratio(colors.onGreen, face) >= 4.5, `버튼 글자 대비 ${ratio(colors.onGreen, face).toFixed(2)} < 4.5 (${face})`);
for (const bg of [colors.bgScreen, colors.heroTop, '#144331']) {
  for (const ink of gradients.accent) {
    rows.push(`accent ${ink} vs ${bg}: ${ratio(ink, bg).toFixed(2)}`);
    assert.ok(ratio(ink, bg) >= 4.5, `강조 글자 ${ink} 대비 ${ratio(ink, bg).toFixed(2)} < 4.5 (${bg})`);
  }
}
for (const bg of [colors.bgScreen, colors.card, colors.modal]) {
  const r = ratio(colors.greenFill, bg);
  rows.push(`button face vs ${bg}: ${r.toFixed(2)}`);
  assert.ok(r >= 3, `버튼 면 대비 ${r.toFixed(2)} < 3 (${bg})`);
}
// 빛나는 초록 글자(강조 숫자·링크)는 어두운 면 위 4.5:1 이상
for (const bg of [colors.bgScreen, colors.card, colors.modalRaised]) assert.ok(ratio(colors.green, bg) >= 4.5, `강조 초록 글자 대비 < 4.5 (${bg})`);
const focus = ratio(colors.green, colors.fieldBgFocus);
assert.ok(focus >= 3, `입력칸 포커스 테두리 대비 ${focus.toFixed(2)} < 3`);
// 달력 주말 글자(토 파랑·일 빨강)·오늘(초록): 달력이 놓이는 화면 배경·카드 면에서 4.5:1 이상
for (const [name, fg] of Object.entries({ saturday: colors.saturday, sunday: colors.sunday, today: colors.green })) {
  for (const bg of [colors.bgRoot, colors.bgScreen, colors.card]) {
    const r = ratio(fg, bg);
    rows.push(`달력 ${name} ${bg}: 글자 ${r.toFixed(2)}`);
    assert.ok(r >= 4.5, `달력 ${name} 대비 ${r.toFixed(2)} < 4.5 (${bg})`);
  }
}
console.log(rows.join('\n'));
console.log(`선택/비선택 면 대비 ${sel.toFixed(2)} · chip contrast ok`);
