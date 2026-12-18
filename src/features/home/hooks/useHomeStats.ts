// src/features/home/hooks/useHomeStats.ts — 홈 타일 숫자: 이번 달 참석률, 회비
import { useMemo } from 'react';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { useSettlementStore } from '../../settlement/stores/settlementStore';

export interface HomeStats {
  monthRate: number;
  dues: { value: string; unit: string; label: string };
}

export function useHomeStats(isAdmin: boolean, membershipId: string | undefined): HomeStats {
  const members = useTeamStore((s) => s.members);
  const matches = useAttendanceStore((s) => s.matches);
  const current = useSettlementStore((s) => s.current);

  // 이번 달 참석률 (내 기준 / 총무는 팀 평균)
  const monthRate = useMemo(() => {
    const thisMonth = matches.filter((m) => {
      const d = new Date(m.match_date);
      const t = new Date();
      return d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth();
    });
    if (thisMonth.length === 0) return 0;
    if (isAdmin) {
      const sum = thisMonth.reduce(
        (acc, m) => acc + m.votes.filter((v) => v.status === 'attend').length / Math.max(1, members.length),
        0
      );
      return Math.round((sum / thisMonth.length) * 100);
    }
    const mine = thisMonth.filter((m) =>
      m.votes.some((v) => v.team_member_id === membershipId && v.status === 'attend')
    ).length;
    return Math.round((mine / thisMonth.length) * 100);
  }, [matches, isAdmin, members.length, membershipId]);

  // 회비: 총무는 미입금 인원, 멤버는 내 미납액 — 지금 진행 중인 정산(current) 기준
  const dues = useMemo(() => {
    if (isAdmin) {
      const unpaid = current ? current.shares.filter((s) => !s.paid).length : 0;
      return { value: String(unpaid), unit: '명', label: '미입금' };
    }
    const mine = current?.shares.find((s) => s.isMe);
    const amount = mine && !mine.paid ? mine.amount : 0;
    return { value: amount.toLocaleString(), unit: '원', label: '내 미납 회비' };
  }, [current, isAdmin]);

  return { monthRate, dues };
}
