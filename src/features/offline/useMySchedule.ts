import { useEffect } from 'react';
import { loadSchedule, useSavedSchedule, type SavedSchedule } from '../../lib/savedSchedule';
import { useAuthStore } from '../auth/stores/authStore';
import { useTeamStore } from '../team/stores/teamStore';

/**
 * 기기에 보관한 일정이 '지금 로그인한 사람'의 '지금 속한 팀' 것일 때만 돌려준다. 확인할 수 없으면 null.
 *  · 사람: 세션. 연결이 없어 세션을 새로 받지 못하는 동안에는 기기에 남아 있는 로그인의 계정 번호(서버가 거절하거나 로그아웃하면 사라진다)
 *  · 소속: 불러온 팀 목록. 연결이 없어 아직 못 불러왔으면, 이 일정을 저장할 때 서버가 확인해 준 소속까지만 믿는다 — 다음에 연결되면 다시 맞춰 보고 다르면 지운다
 * undefined = 아직 확인하는 중
 */
export function useMySchedule(): SavedSchedule | null | undefined {
  const saved = useSavedSchedule((s) => s.saved);
  const userId = useAuthStore((s) => s.session?.user.id ?? (s.initialized && !s.unreachable ? null : s.lastUserId));
  const memberships = useTeamStore((s) => s.memberships);
  const known = useTeamStore((s) => s.memberships.length > 0 || (s.loaded && !s.membershipsFailed));
  useEffect(() => {
    void loadSchedule();
  }, []);
  if (saved === undefined || userId === undefined) return undefined;
  if (!saved || saved.userId !== userId) return null;
  return !known || memberships.some((m) => m.team.id === saved.teamId && m.membershipId === saved.membershipId) ? saved : null;
}
