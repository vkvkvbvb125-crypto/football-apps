// 경기 날씨를 화면 문구로 — D-3 이내는 단기예보(시각별), D-4~D-10 은 중기예보(오전·오후)
import { weatherLabel, type MatchWeather } from '../services/weatherService';

export function weatherSummary(w: MatchWeather): { text: string; wet: boolean } | null {
  if (!w.available) return null;
  if (w.range === 'mid') {
    const parts = [w.amWeather, w.pmWeather].filter(Boolean).join(' ');
    return {
      text: [w.pmWeather || w.amWeather || '흐림', `${w.minTemp ?? '-'}~${w.maxTemp ?? '-'}°`, `비 올 확률 ${Math.max(Number(w.amPop ?? 0), Number(w.pmPop ?? 0))}%`].join(' · '),
      wet: /비|눈/.test(parts),
    };
  }
  const pty = w.precipitationType ?? '0';
  return { text: [weatherLabel(pty, w.sky ?? '1'), `${w.temperature ?? '-'}°`, `비 올 확률 ${w.precipitationChance ?? '-'}%`].join(' · '), wet: pty !== '0' };
}

/** 실내구장을 권하는 때 — 실외 구장, 3일 이내(단기예보), 비·눈 */
export function shouldSuggestIndoor(p: { weather: MatchWeather | null; isOutdoor: boolean; daysUntil: number }) {
  return !!p.weather?.available && p.weather.range === 'short' && p.isOutdoor && p.daysUntil >= 0 && p.daysUntil <= 3 && !!weatherSummary(p.weather)?.wet;
}
