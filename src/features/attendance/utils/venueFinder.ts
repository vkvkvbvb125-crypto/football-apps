// 구장 찾기: 거리 계산·정렬·실내 판별·날씨 지역 묶기 (순수 함수 — scripts/check-venue-finder.ts 로 점검)

export interface Coords {
  latitude: number;
  longitude: number;
}

/** 두 좌표 사이 직선거리(km) — 하버사인 */
export function distanceKm(a: Coords, b: Coords): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** "0.8km" / "12km" */
export function formatKm(km: number): string {
  return km < 10 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`;
}

/** 위치가 있으면 가까운 순으로 정렬하고 distanceKm 를 붙인다. 위치가 없으면 원래 순서 그대로(거리 없음). */
export function sortByDistance<T extends Coords>(places: T[], from: Coords | null): (T & { distanceKm: number | null })[] {
  if (!from) return places.map((p) => ({ ...p, distanceKm: null }));
  return places
    .map((p) => ({ ...p, distanceKm: distanceKm(from, p) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

// ponytail: 카카오 장소 검색은 실내 여부를 안 주므로 이름·분류의 키워드로 판별한다. 구장 DB(venues.is_indoor)와 연결되면 그 값을 쓴다.
export function isIndoorPlace(p: { name: string; category?: string | null }): boolean {
  return /실내|체육관|인도어|indoor|돔/i.test(`${p.name} ${p.category ?? ''}`);
}

/** 날씨 조회 지역 단위 — 기상청 격자(5km)와 비슷하게 좌표를 0.05° 로 반올림한다. 같은 지역은 같은 키·좌표로 한 번만 조회. */
export function weatherRegion(c: Coords): Coords {
  const r = (v: number) => Math.round(v * 20) / 20;
  return { latitude: r(c.latitude), longitude: r(c.longitude) };
}

/** 기상청 예보가 있는 범위(경기 3시간 전 ~ 10일 뒤)인지 — 범위 밖이면 요청하지 않는다 */
export function isForecastRange(matchDateIso: string, now = Date.now()): boolean {
  const hours = (new Date(matchDateIso).getTime() - now) / 3_600_000;
  return hours <= 240 && hours >= -3;
}
