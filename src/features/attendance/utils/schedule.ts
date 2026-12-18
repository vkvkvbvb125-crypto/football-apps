// src/features/attendance/utils/schedule.ts — 일정 화면 순수 함수
import type { CreateMatchPayload } from '../components/CreateMatchSheet';
import type { CreateMatchInput } from '../services/attendanceService';

export const dateKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** 이번 달 기준 몇 달 뒤인지 (MonthNavigator offset) */
export function monthOffsetFor(date: Date): number {
  const now = new Date();
  return (date.getFullYear() - now.getFullYear()) * 12 + (date.getMonth() - now.getMonth());
}

/**
 * 경기 만들기 시트 입력 → 만들 경기 목록.
 * 매주 반복이면 7일 간격으로 repeatCount개를 만들고, 투표 마감은 첫 경기와 같은 간격을 유지한다.
 */
export function buildMatchInputs(payload: CreateMatchPayload): Omit<CreateMatchInput, 'teamId' | 'createdBy'>[] {
  const base = {
    location: payload.locationPending ? '' : (payload.locationText ?? ''),
    address: payload.locationPending ? null : payload.address,
    latitude: payload.locationPending ? null : payload.latitude,
    longitude: payload.locationPending ? null : payload.longitude,
    placeCategory: payload.locationPending ? null : payload.placeCategory,
    quarterMinutes: payload.quarterMinutes,
    locationPending: payload.locationPending,
  };

  if (!(payload.repeatWeekly && payload.repeatCount > 1)) {
    return [{ ...base, matchDate: payload.matchDate, voteDeadline: payload.voteDeadline }];
  }

  const firstMatchDate = new Date(payload.matchDate);
  const deadlineOffsetMs = payload.voteDeadline
    ? firstMatchDate.getTime() - new Date(payload.voteDeadline).getTime()
    : null;

  return Array.from({ length: payload.repeatCount }, (_, i) => {
    const d = new Date(firstMatchDate);
    d.setDate(d.getDate() + i * 7);
    return {
      ...base,
      matchDate: d.toISOString(),
      voteDeadline: deadlineOffsetMs != null ? new Date(d.getTime() - deadlineOffsetMs).toISOString() : null,
    };
  });
}
