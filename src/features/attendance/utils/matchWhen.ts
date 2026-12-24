// 경기 일시 표기 한 벌 — '12월 26일 (토)' · '20:00'
export function matchWhen(iso: string) {
  const d = new Date(iso);
  const monthDay = `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return {
    monthDay,
    date: `${monthDay} (${'일월화수목금토'[d.getDay()]})`,
    time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  };
}
