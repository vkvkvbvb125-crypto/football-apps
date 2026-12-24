import { useEffect, useState } from 'react';
import { searchPlaces } from '../attendance/services/placeService';
import { regionsFrom, type Region } from './utils/region';

/** 시·군·구 검색 — 입력이 잠깐 멈추면 찾는다. 늦게 온 이전 검색 결과는 버린다 */
export function useRegionSearch(query: string) {
  const asked = query.trim();
  const [found, setFound] = useState<Region[] | 'loading' | 'failed'>([]);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!asked) return;
    let live = true;
    setFound('loading');
    const timer = setTimeout(() => {
      searchPlaces(asked)
        .then((places) => live && setFound(regionsFrom(places, asked)))
        .catch(() => live && setFound('failed'));
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [asked, tries]);
  return { asked, found, retry: () => setTries((n) => n + 1) };
}
