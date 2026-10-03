import { supabase } from '../../../lib/supabase';

export interface MatchWeather {
  available: boolean;
  range?: 'short' | 'mid';
  temperature?: string;
  precipitationChance?: string;
  precipitationType?: string;
  sky?: string;
  humidity?: string;
  amWeather?: string;
  amPop?: string;
  pmWeather?: string;
  pmPop?: string;
  minTemp?: string;
  maxTemp?: string;
}

const MAX_CONCURRENT_REQUESTS = 3;
let activeRequestCount = 0;
const requestQueue: (() => void)[] = [];

function acquireSlot(): Promise<void> {
  return new Promise((resolve) => {
    if (activeRequestCount < MAX_CONCURRENT_REQUESTS) {
      activeRequestCount++;
      resolve();
    } else {
      requestQueue.push(() => {
        activeRequestCount++;
        resolve();
      });
    }
  });
}

function releaseSlot() {
  activeRequestCount--;
  const next = requestQueue.shift();
  if (next) next();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchMatchWeatherUncached(
  latitude: number,
  longitude: number,
  matchDateIso: string
): Promise<MatchWeather> {
  await acquireSlot();
  try {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await delay(attempt * 500);
      const { data, error } = await supabase.functions.invoke('fetch-weather', {
        body: { latitude, longitude, matchDateIso },
      });
      if (!error) return data as MatchWeather;
      lastError = error;
    }
    throw lastError;
  } finally {
    releaseSlot();
  }
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, { promise: Promise<MatchWeather>; timestamp: number }>();

function cacheKey(latitude: number, longitude: number, matchDateIso: string): string {
  return `${latitude}|${longitude}|${matchDateIso}`;
}

// 한 화면에서 날씨 조회가 여러 개(캘린더 최대 10일치 + 경기 카드마다) 동시에 나가면
// 기상청 API가 순간적으로 몰린 요청을 거부하는 경우가 있어, 동시 3개로 제한하고
// 실패 시 짧게 대기 후 재시도한다. 같은 위치/시각 조회 결과는 세션 내에서 캐싱해서
// 탭을 옮겼다 돌아와도 재조회하지 않고 바로 보여준다.
export function fetchMatchWeather(
  latitude: number,
  longitude: number,
  matchDateIso: string
): Promise<MatchWeather> {
  const key = cacheKey(latitude, longitude, matchDateIso);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.promise;
  }

  const promise = fetchMatchWeatherUncached(latitude, longitude, matchDateIso);
  cache.set(key, { promise, timestamp: Date.now() });
  promise.catch(() => cache.delete(key));
  return promise;
}

export function weatherEmoji(pty: string, sky: string): string {
  if (pty === '1' || pty === '4' || pty === '5') return '🌧️';
  if (pty === '2' || pty === '6') return '🌨️';
  if (pty === '3' || pty === '7') return '❄️';
  if (sky === '1') return '☀️';
  if (sky === '3') return '⛅';
  return '☁️';
}

export function weatherLabel(pty: string, sky: string): string {
  if (pty === '1' || pty === '4' || pty === '5') return '비';
  if (pty === '2' || pty === '6') return '비/눈';
  if (pty === '3' || pty === '7') return '눈';
  if (sky === '1') return '맑음';
  if (sky === '3') return '구름많음';
  return '흐림';
}

/**
 * 「10~10%」처럼 **양끝이 같으면 한 값으로** 적는다.
 *
 * 범위가 아닌데 범위 꼴이면 읽는 사람이 **없는 폭을 찾는다** — 「오전 10, 오후 10」이
 * 아니라 그냥 10이다. 중기예보는 오전·오후 확률이 같은 날이 흔해서 자주 그렇게 보였다.
 *
 * ⚠ **한 곳에 둔다.** 같은 모양이 네 자리(기온 셋 · 강수 둘)에 흩어져 있었고,
 *   한 자리만 고치면 나머지가 그대로 남는다 — 이 저장소가 반복한 모양이다
 *   (서랍 「판정이 닿지 않는 범위」의 네 번째 축).
 * ⚠ 값이 없으면 `-`다. 둘 다 없으면 「-~-」가 아니라 **「-」** 하나가 된다.
 */
export function rangeLabel(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
  unit = ''
): string {
  const x = String(a ?? '-');
  const y = String(b ?? '-');
  return x === y ? `${x}${unit}` : `${x}~${y}${unit}`;
}
