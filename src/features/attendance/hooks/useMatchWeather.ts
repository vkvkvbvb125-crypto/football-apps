// src/features/attendance/hooks/useMatchWeather.ts — 경기 날씨 조회 (홈·일정 공용)
import { useEffect, useState } from 'react';
import { fetchMatchWeather, weatherEmoji, type MatchWeather } from '../services/weatherService';
import type { MatchWithVotes } from '../services/attendanceService';

/** 예보가 있는 구간: 경기 3시간 전 지난 것 ~ 10일 뒤 */
function hasForecast(m: Pick<MatchWithVotes, 'latitude' | 'longitude' | 'match_date'>) {
  if (m.latitude == null || m.longitude == null) return false;
  const hours = (new Date(m.match_date).getTime() - Date.now()) / 3600000;
  return hours <= 240 && hours >= -3;
}

/** 여러 경기의 상세 날씨 (일정 화면의 MatchDetailCard/ScheduleRow용) */
export function useMatchWeatherMap(matches: MatchWithVotes[]) {
  const [weatherById, setWeatherById] = useState<Record<string, MatchWeather>>({});
  const [weatherLoading, setWeatherLoading] = useState(false);

  useEffect(() => {
    const targets = matches.filter(hasForecast);
    if (targets.length === 0) {
      setWeatherById({});
      setWeatherLoading(false);
      return;
    }
    let cancelled = false;
    let pending = targets.length;
    setWeatherById({});
    setWeatherLoading(true);
    targets.forEach((m) => {
      fetchMatchWeather(m.latitude as number, m.longitude as number, m.match_date)
        .then((weather) => {
          if (cancelled || !weather.available) return;
          setWeatherById((prev) => ({ ...prev, [m.id]: weather }));
        })
        .catch(() => {})
        .finally(() => {
          pending -= 1;
          if (pending === 0 && !cancelled) setWeatherLoading(false);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [matches]);

  return { weatherById, weatherLoading };
}

/** 경기 하나의 날씨 한 줄 ("☀️ 27°C", 중기예보면 "⛅ 18~25°C") */
export function useMatchWeatherText(match?: MatchWithVotes | null) {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    setText(null);
    if (!match || !hasForecast(match)) return;

    let cancelled = false;
    fetchMatchWeather(match.latitude as number, match.longitude as number, match.match_date)
      .then((weather) => {
        if (cancelled || !weather.available) return;
        if (weather.range === 'mid') {
          const rain = weather.amWeather?.includes('비') || weather.pmWeather?.includes('비');
          setText(`${rain ? '🌧️' : '⛅'} ${weather.minTemp}~${weather.maxTemp}°C`);
        } else {
          const emoji = weatherEmoji(weather.precipitationType ?? '0', weather.sky ?? '1');
          setText(`${emoji} ${weather.temperature}°C`);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [match?.id, match?.latitude, match?.longitude, match?.match_date]);

  return text;
}
