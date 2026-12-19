import { supabase } from '../../../lib/supabase';
import { isForecastRange, weatherRegion, type Coords } from '../utils/venueFinder';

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

/**
 * 구장 찾기 화면의 공통 날씨 칩용 — 구장마다가 아니라 지역(0.05° 격자) 단위로 한 번만 조회한다.
 * 같은 지역·경기 시각이면 위 캐시가 진행 중 요청까지 공유하므로 중복 요청이 나가지 않고,
 * 예보 범위 밖 날짜는 아예 요청하지 않는다.
 */
export function fetchRegionWeather(at: Coords, matchDateIso: string): Promise<MatchWeather> {
  if (!isForecastRange(matchDateIso)) return Promise.resolve({ available: false });
  const r = weatherRegion(at);
  return fetchMatchWeather(r.latitude, r.longitude, matchDateIso);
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
