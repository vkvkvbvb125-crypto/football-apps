/** '#RRGGBB' 색들을 고르게 늘어놓은 띠에서 t(0~1) 자리의 색. 점검: node scripts/check-primary-button.mjs */
export function mixAt(stops: readonly string[], t: number) {
  const at = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(at));
  const part = (hex: string, k: number) => parseInt(hex.slice(k, k + 2), 16);
  return `#${[1, 3, 5].map((k) => Math.round(part(stops[i], k) + (part(stops[i + 1], k) - part(stops[i], k)) * (at - i)).toString(16).padStart(2, '0')).join('')}`;
}
