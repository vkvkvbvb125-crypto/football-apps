// 경기 날씨를 화면 문구로 — D-3 이내는 단기예보(시각별), D-4~D-10 은 중기예보(오전·오후)
import { weatherLabel, type MatchWeather } from '../services/weatherService';

export function weatherSummary(w: MatchWeather): { text: string; wet: boolean } | null {
  if (!w.available) return null;
  if (w.range === 'mid') {
    const parts = [w.amWeather, w.pmWeather].filter(Boolean).join(' ');
    return {
      text: [w.pmWeather || w.amWeather || '흐림', `${w.minTemp ?? '-'}~${w.maxTemp ?? '-'}°`].join(' · '),
      wet: /비|눈/.test(parts),
    };
  }
  const pty = w.precipitationType ?? '0';
  return { text: [weatherLabel(pty, w.sky ?? '1'), `${w.temperature ?? '-'}°`].join(' · '), wet: pty !== '0' };
}

/**
 * '비 올 확률 60%' — 홈과 경기 상세가 함께 쓴다. 기온·하늘과 같은 예보 시각의 단기예보 POP 이고, 보여 줄 값이 없으면 null.
 * 중기예보(오전·오후 통째 값)는 경기 시각의 값이 아니라 쓰지 않는다. 0 은 실제 값이다.
 */
export function rainChance(w: MatchWeather | null | undefined, matchDateIso: string, now = Date.now()): string | null {
  if (!w?.available || w.range !== 'short') return null;
  // slotMatched 를 주지 않는 예전 서버는 맞는 예보 시각이 없으면 다른 시각 값을 준다. 그 시각이 반드시 있는 때(시작 전 72시간)만 믿는다
  const hours = (Date.parse(matchDateIso) - now) / 3_600_000;
  if (!(w.slotMatched ?? (hours > 0 && hours <= 72))) return null;
  const pop = String(w.precipitationChance ?? '').trim();
  return /^\d{1,3}$/.test(pop) && Number(pop) <= 100 ? `비 올 확률 ${Number(pop)}%` : null;
}

/** 실내구장을 권하는 때 — 실외 구장, 3일 이내(단기예보), 비·눈 */
export function shouldSuggestIndoor(p: { weather: MatchWeather | null; isOutdoor: boolean; daysUntil: number }) {
  return !!p.weather?.available && p.weather.range === 'short' && p.isOutdoor && p.daysUntil >= 0 && p.daysUntil <= 3 && !!weatherSummary(p.weather)?.wet;
}
