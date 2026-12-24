// src/lib/sport.ts — 종목별 기본값은 여기 한 곳에서만 정의한다.
// 종목은 팀 단위로 고정(teams.sport). 마이그레이션 전 서버나 기존 팀은 sport 가 없으니 풋살로 본다.
import type { Tone } from '../theme';

export type Sport = 'futsal' | 'football';

export interface SportConfig {
  label: string;
  desc: string;
  /** 한 팀 경기 인원 */
  playersPerSide: number;
  /** 새 일정 정원 기본값 = 양 팀 합계 */
  capacity: number;
  /** 새 일정의 쿼터(조기축구는 전후반) 한 구간 시간(분) */
  periodMinutes: number;
  /** 골키퍼 포지션 이름 (서버 set_my_skill 도 같은 이름을 적는다) */
  keeper: string;
  /** 포지션 이름 → 칩 색 (team_members.position 값이 이 이름과 같을 때만 색을 입힌다) */
  positionTones: Record<string, Tone>;
}

export const SPORTS: Record<Sport, SportConfig> = {
  futsal: {
    label: '풋살',
    desc: '5~6명이 한 팀 · 쿼터 10분',
    playersPerSide: 6,
    capacity: 12,
    periodMinutes: 10,
    keeper: '골레이로',
    positionTones: { 피보: 'amber', 아라: 'purple', 픽소: 'green', 골레이로: 'blue' },
  },
  football: {
    label: '조기축구',
    desc: '11명이 한 팀 · 전후반 25분',
    playersPerSide: 11,
    capacity: 22,
    periodMinutes: 25,
    keeper: '골키퍼',
    positionTones: { 공격: 'amber', 미드: 'purple', 수비: 'green', 골키퍼: 'blue' },
  },
};

export const sportOf = (team?: { sport?: Sport | null } | null): SportConfig => SPORTS[team?.sport ?? 'futsal'];
export const isKeeper = (position: string | null | undefined) => Object.values(SPORTS).some((s) => s.keeper === position?.trim());
