// 주소 → 활동 지역 '서울 성동구' · '경기 성남시 분당구'. 점검: scripts/check-region.ts
const SHORT: Record<string, string> = {
  서울특별시: '서울', 부산광역시: '부산', 대구광역시: '대구', 인천광역시: '인천', 광주광역시: '광주', 대전광역시: '대전', 울산광역시: '울산', 세종특별자치시: '세종',
  경기도: '경기', 강원도: '강원', 강원특별자치도: '강원', 충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전북특별자치도: '전북', 전라남도: '전남', 경상북도: '경북', 경상남도: '경남', 제주도: '제주', 제주특별자치도: '제주',
};

export function regionOf(address: string | null | undefined): string | null {
  const [head = '', city = '', gu = ''] = (address ?? '').trim().split(/\s+/);
  const wide = SHORT[head] ?? head;
  if (!Object.values(SHORT).includes(wide)) return null;
  if (wide === '세종') return wide; // 시·군·구가 없는 곳
  if (!/[시군구]$/.test(city)) return null;
  return [wide, city, /시$/.test(city) && /구$/.test(gu) ? gu : ''].filter(Boolean).join(' ');
}

export interface Region { name: string; latitude: number; longitude: number }
/** 장소 목록에서 지역만 뽑는다. 이름이 검색어와 맞는 지역이 있으면 그것만 */
export function regionsFrom(places: { address: string | null; latitude: number | null; longitude: number | null }[], query = ''): Region[] {
  const seen = new Map<string, Region>();
  for (const p of places) {
    const name = regionOf(p.address);
    if (name && p.latitude != null && p.longitude != null && !seen.has(name)) seen.set(name, { name, latitude: p.latitude, longitude: p.longitude });
  }
  const all = [...seen.values()];
  const words = query.trim().split(/\s+/).map((w) => SHORT[w] ?? w).filter(Boolean);
  const exact = all.filter((r) => words.every((w) => r.name.includes(w)));
  return exact.length ? exact : all;
}

/** 팀 머리에 적는 지역 — 예전에 구장으로 등록한 팀은 그 주소의 지역 */
export const teamRegion = (t: { home_place_name: string | null; home_address: string | null }) => regionOf(t.home_address) ?? t.home_place_name;
