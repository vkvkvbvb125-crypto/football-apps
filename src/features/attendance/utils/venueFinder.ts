// 구장 찾기: 거리 계산·정렬·실내 판별·날씨 지역 묶기 (순수 함수 — scripts/check-venue-finder.mjs 로 점검)

export interface Coords {
  latitude: number;
  longitude: number;
}

/** 좌표 후보 — 서버·DB 값이라 위도·경도가 비었거나 숫자가 아닐 수 있다 */
export type MaybeCoords = { latitude?: number | null; longitude?: number | null } | null | undefined;

/**
 * 좌표 유효성 공용 판단 — 위도·경도가 유한수이고 정확히 (0,0)이 아닐 때만 Coords 를 돌려준다.
 * (0,0)은 빈 좌표 문자열이 0 으로 바뀐 경우라 "좌표 없음"으로 본다. 거리·정렬·날씨 키가 모두 이것을 거친다.
 */
export function validCoords(c: MaybeCoords): Coords | null {
  const lat = c?.latitude;
  const lon = c?.longitude;
  if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat === 0 && lon === 0) return null;
  return { latitude: lat, longitude: lon };
}

/** 두 좌표 사이 직선거리(km) — 하버사인. 어느 한쪽 좌표라도 무효면 계산하지 않고 null. */
export function distanceKm(from: MaybeCoords, to: MaybeCoords): number | null {
  const a = validCoords(from);
  const b = validCoords(to);
  if (!a || !b) return null;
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

/** 카드에 보일 거리 문구 — 거리가 없으면(좌표 무효·내 위치 없음) null 이라 숨긴다 */
export function distanceLabel(km: number | null | undefined): string | null {
  return typeof km === 'number' && Number.isFinite(km) ? formatKm(km) : null;
}

/**
 * 내 위치가 있으면 가까운 순으로 정렬하고 distanceKm 를 붙인다. 좌표가 무효인 구장은 distanceKm=null 로
 * 유효 구장 전부 뒤에 원래 순서대로 둔다(안정 정렬). 내 위치가 없거나 무효면 원래 순서 그대로(거리 없음).
 */
export function sortByDistance<T extends MaybeCoords & object>(places: T[], from: MaybeCoords): (T & { distanceKm: number | null })[] {
  const withKm = places.map((p) => ({ ...p, distanceKm: distanceKm(from, p) }));
  return withKm.sort((a, b) => {
    if (a.distanceKm == null || b.distanceKm == null) return (a.distanceKm == null ? 1 : 0) - (b.distanceKm == null ? 1 : 0);
    return a.distanceKm - b.distanceKm;
  });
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

/**
 * 구장 카드 날씨 매칭 키 — 각 구장 좌표의 지역(0.05° 격자)+경기 시각. 좌표가 없으면 null(날씨를 붙이지 않는다).
 * 응답은 이 키로만 저장·조회하므로 늦게 온 이전 검색 응답이 다른 지역 구장에 붙지 않는다.
 */
export function weatherKey(c: MaybeCoords, matchDateIso: string): string | null {
  const v = validCoords(c);
  if (!v) return null;
  const r = weatherRegion(v);
  return `${r.latitude}|${r.longitude}|${matchDateIso}`;
}

/** 현재 위치 확인 결과 — 권한 거부(설정 필요 여부 포함)와 GPS 일시 실패를 구분한다 */
export type LocationOutcome =
  | { kind: 'ok'; coords: Coords }
  | { kind: 'denied'; canAskAgain: boolean }
  | { kind: 'unavailable'; servicesOff: boolean };

interface PermissionLike {
  granted: boolean;
  canAskAgain: boolean;
}
/** expo-location 중 쓰는 부분만 (점검 스크립트에서 가짜로 바꿔 끼운다) */
export interface LocationApi {
  getForegroundPermissionsAsync(): Promise<PermissionLike>;
  requestForegroundPermissionsAsync(): Promise<PermissionLike>;
  hasServicesEnabledAsync(): Promise<boolean>;
  getCurrentPositionAsync(options: object): Promise<{ coords: Coords }>;
}

/**
 * 매번 권한을 새로 확인한다(이전 결과 캐시 안 씀). ask=true 면 다시 물을 수 있을 때만 권한 요청 창을 띄운다.
 * 권한이 지금 허용돼 있고 이미 받은 좌표(cached)가 있으면 GPS 를 다시 켜지 않는다.
 */
export async function resolveLocation(
  api: LocationApi,
  { ask, cached = null, timeoutMs = 15_000 }: { ask: boolean; cached?: Coords | null; timeoutMs?: number }
): Promise<LocationOutcome> {
  let perm: PermissionLike;
  try {
    perm = await api.getForegroundPermissionsAsync();
    if (!perm.granted && ask && perm.canAskAgain) perm = await api.requestForegroundPermissionsAsync();
  } catch {
    return { kind: 'unavailable', servicesOff: false };
  }
  if (!perm.granted) return { kind: 'denied', canAskAgain: perm.canAskAgain };
  if (cached) return { kind: 'ok', coords: cached };
  const servicesOn = await api.hasServicesEnabledAsync().catch(() => true);
  if (!servicesOn) return { kind: 'unavailable', servicesOff: true };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const pos = await Promise.race([
      api.getCurrentPositionAsync({}),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
      }),
    ]);
    return { kind: 'ok', coords: { latitude: pos.coords.latitude, longitude: pos.coords.longitude } };
  } catch {
    return { kind: 'unavailable', servicesOff: false };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 지도 화면 좌표 변환 — 주어진 좌표들이 w×h 상자(가장자리 pad 여백) 안에 모두 들어오게 맞춘다.
 * 경도는 위도 cos 로 줄여 가로·세로 축척을 같게 하고(모양 유지), 남는 쪽은 가운데 정렬. 북쪽이 위.
 * 무효 좌표는 맞추기에서 빠지고 변환 결과도 null. 점이 하나뿐이면 가운데.
 */
export function fitToBox(points: MaybeCoords[], w: number, h: number, pad: number): (c: MaybeCoords) => { x: number; y: number } | null {
  const valid = points.map(validCoords).filter((c): c is Coords => !!c);
  if (!valid.length) return () => null;
  const lats = valid.map((c) => c.latitude);
  const lons = valid.map((c) => c.longitude);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const k = Math.cos((midLat * Math.PI) / 180);
  const minX = Math.min(...lons) * k, maxX = Math.max(...lons) * k;
  const minY = Math.min(...lats), maxY = Math.max(...lats);
  const spanX = maxX - minX, spanY = maxY - minY;
  const scale = Math.min(spanX ? (w - 2 * pad) / spanX : Infinity, spanY ? (h - 2 * pad) / spanY : Infinity);
  const s = Number.isFinite(scale) ? scale : 0;
  const offX = (w - spanX * s) / 2, offY = (h - spanY * s) / 2;
  return (c) => {
    const v = validCoords(c);
    return v ? { x: offX + (v.longitude * k - minX) * s, y: offY + (maxY - v.latitude) * s } : null;
  };
}
