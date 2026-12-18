// src/features/attendance/utils/capacity.ts
// 정원·대기자 로직 — 홈/일정/명단이 같은 숫자를 쓰도록 한 곳에서 계산한다.
import type { AttendanceStatus } from '../../../types/database';

/** matches.capacity가 없을 때 쓰는 기본 정원 (DB 기본값과 같음) */
export const DEFAULT_CAPACITY = 12;

export interface VoteLike {
  team_member_id: string;
  status: AttendanceStatus;
  updated_at?: string | null;
}

export interface CapacityResult {
  /** 정원 내 확정 참석자 (선착순) */
  confirmed: string[];
  /** 정원을 넘겨 대기로 밀린 사람 (순번 순서) */
  waitlist: string[];
  /** 화면에 쓰는 확정 참석 인원 — 절대 정원을 넘지 않는다 */
  attendCount: number;
  absentCount: number;
  /** 아직 투표하지 않은 인원 */
  pendingCount: number;
  isFull: boolean;
  /** 내 대기 순번 (1부터). 대기가 아니면 0 */
  myWaitPosition: number;
}

/**
 * 참석 투표를 정원 기준으로 확정/대기로 나눈다.
 * - 선착순: updated_at 오름차순 (없으면 배열 순서)
 * - attendCount는 항상 min(참석 투표 수, capacity)
 */
export function resolveCapacity(
  votes: VoteLike[],
  capacity: number,
  memberCount: number,
  myMemberId?: string | null
): CapacityResult {
  const attendVotes = votes
    .filter((v) => v.status === 'attend')
    .sort((a, b) => {
      const ta = a.updated_at ? new Date(a.updated_at).getTime() : 0;
      const tb = b.updated_at ? new Date(b.updated_at).getTime() : 0;
      return ta - tb;
    });

  const confirmed = attendVotes.slice(0, capacity).map((v) => v.team_member_id);
  const waitlist = attendVotes.slice(capacity).map((v) => v.team_member_id);
  const absentCount = votes.filter((v) => v.status === 'absent').length;

  const myWaitIndex = myMemberId ? waitlist.indexOf(myMemberId) : -1;

  return {
    confirmed,
    waitlist,
    attendCount: confirmed.length,
    absentCount,
    pendingCount: Math.max(0, memberCount - confirmed.length - waitlist.length - absentCount),
    isFull: confirmed.length >= capacity,
    myWaitPosition: myWaitIndex >= 0 ? myWaitIndex + 1 : 0,
  };
}
