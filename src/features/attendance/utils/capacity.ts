// src/features/attendance/utils/capacity.ts
// 정원·대기자 로직 — 홈/일정/명단이 같은 숫자를 쓰도록 한 곳에서 계산한다.
import type { AttendanceStatus } from '../../../types/database';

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
 * - 선착순: updated_at 오름차순. updated_at은 "상태가 바뀐 시각"이어야 한다
 *   (20261219000100_vote_order_realtime.sql 트리거). 트리거가 없으면 불참→참석으로 바꾼 사람이
 *   처음 투표 시각 그대로 남아 앞사람을 대기로 밀어낸다.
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
      // 같은 시각이면 id 순 — 기기마다 DB 응답 순서가 달라도 대기 순번이 같게
      return ta - tb || (a.team_member_id < b.team_member_id ? -1 : a.team_member_id > b.team_member_id ? 1 : 0);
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

/** 참석 버튼 라벨 — 정원이 찼으면 대기 신청/대기 N번으로 바뀐다 */
export function attendButtonLabel(cap: CapacityResult, myVote?: AttendanceStatus | null) {
  if (cap.myWaitPosition > 0) return `대기 ${cap.myWaitPosition}번`;
  if (cap.isFull && myVote !== 'attend') return '대기 신청';
  return '참석';
}

/** 참석자가 취소했을 때 자동 승격 대상 (대기 1번) */
export function nextPromotion(cap: CapacityResult) {
  return cap.waitlist[0] ?? null;
}

/**
 * 내 투표가 바뀌면서 정원 안으로 새로 들어온 사람 (대기자 승격 알림 대상).
 * 참석 → 불참/미정으로 바꿀 때만 생긴다. 나 자신은 빼고 돌려준다.
 */
export function promotedByVoteChange(
  votes: VoteLike[],
  capacity: number,
  myMemberId: string,
  nextStatus: AttendanceStatus
): string[] {
  const before = new Set(settlementTargetIds(votes, capacity));
  const after = settlementTargetIds(
    votes.map((v) => (v.team_member_id === myMemberId ? { ...v, status: nextStatus } : v)),
    capacity
  );
  return after.filter((id) => !before.has(id) && id !== myMemberId);
}

/**
 * 정산 대상 = 정원 안 확정 참석자 (대기자 제외).
 * 예약 시트 1인당 금액 미리보기와 정산 만들기(대상 목록·create_settlement p_targets)가 이 함수 하나를 같이 써서
 * 미리보기 인원과 실제 정산 인원이 어긋나지 않게 한다.
 */
export function settlementTargetIds(votes: VoteLike[], capacity: number): string[] {
  return resolveCapacity(votes, capacity, 0).confirmed;
}
