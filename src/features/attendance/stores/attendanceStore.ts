import { errorText } from '../../../lib/useLock';
import { create } from 'zustand';
import type { AttendanceStatus } from '../../../types/database';
import { isOffline } from '../../auth/authErrors';
import { isMatchOver } from '../../matchday/utils/matchday';
import { matchWhen } from '../utils/matchWhen';
import { isActiveTeam, useTeamStore } from '../../team/stores/teamStore';
import { useAuthStore } from '../../auth/stores/authStore';
import { notifyPromotion, notifyTeamOrTell } from '../../notifications/services/pushService';
import {
  castVote as castVoteRequest,
  createMatch as createMatchRequest,
  deleteMatch as deleteMatchRequest,
  fetchMatches,
  updateMatch as updateMatchRequest,
  updateMatchStatus as updateMatchStatusRequest,
  type CancelledMatch,
  type CreateMatchInput,
  type MatchWithVotes,
  type UpdateMatchInput,
} from '../services/attendanceService';
import type { MatchStatus } from '../../../types/database';
import { saveSchedule, toSaved } from '../../../lib/savedSchedule';

interface AttendanceState {
  /** matches 가 어느 팀 것인지 — 활성 팀이 바뀌면 비운다 */
  teamId: string | null;
  matches: MatchWithVotes[];
  loaded: boolean;
  loading: boolean;
  error: string | null;
  loadMatches: () => Promise<void>;
  /** 만든 경기 id 들 (실패하면 빈 배열, 오류는 error 에) */
  createMatch: (input: Omit<CreateMatchInput, 'teamId' | 'createdBy'>) => Promise<string[]>;
  /** 반복 생성 등 여러 경기를 한 번에 만들 때 — 알림은 한 번만 보낸다 */
  createMatches: (inputs: Omit<CreateMatchInput, 'teamId' | 'createdBy'>[]) => Promise<string[]>;
  /** 저장됐으면 true (실패하면 오류는 error 에) */
  updateMatch: (matchId: string, input: UpdateMatchInput) => Promise<boolean>;
  /** 바뀌었으면 true (실패하면 오류는 error 에) */
  updateMatchStatus: (matchId: string, status: MatchStatus) => Promise<boolean>;
  /** 취소됐으면 true. 이 기기가 취소했으면 팀원에게 알린다 */
  deleteMatch: (matchId: string) => Promise<boolean>;
  vote: (matchId: string, status: AttendanceStatus) => Promise<void>;
}

// 요청을 보낸 팀이 아직 활성 팀인지 — 팀을 바꾼 뒤 늦게 온 이전 팀 응답(일정·오류·로딩 해제)이 새 팀 화면을 덮지 않게
// (teamStore.isActiveTeam)
// 성공 뒤 다시 불러오기도 요청을 시작한 팀이 아직 활성 팀일 때만 — 아니면 새 팀 조회를 한 번 더 하거나 새 팀 로딩·오류를 건드리게 된다 (M-4)

/**
 * 지금 활성 팀 일정에 있는 경기인지 — 렌더 시점 값이 아니라 store 에서 바로 읽는다.
 * 팀 전환 뒤 남은 화면·메뉴·확인 창(이전 클로저)으로 이전 팀 경기를 열거나 수정·취소하지 않게 (M-3)
 */
export function isActiveTeamMatch(matchId: string) {
  const teamId = useTeamStore.getState().activeTeam?.team.id;
  return !!teamId && useAttendanceStore.getState().matches.some((m) => m.id === matchId && m.team_id === teamId);
}

/**
 * 경기 취소 알림 — 나를 뺀 팀원 전원에게. 참석·보류·대기·미응답은 구장에 올 수 있고, 불참도 투표 뒤 마음을 바꿨을 수 있다.
 * 누가 어떻게 답했는지는 취소와 함께 지워져 나중에 확인할 수도 없다. 새 경기·일정 변경 알림을 받은 사람과 같은 사람들이다.
 * 끝난 경기는 기록을 지우는 것이라 알리지 않는다.
 */
function tellCancelled(team: { id: string; name: string }, m: CancelledMatch) {
  if (isMatchOver({ id: '', ...m }, Date.now())) return;
  const when = matchWhen(m.match_date);
  const place = m.location && !m.location_pending ? ` · ${m.location}` : '';
  notifyTeamOrTell(team.id, `${team.name} 경기 취소`, `${when.date} ${when.time}${place} 경기가 취소됐어요`, useAuthStore.getState().session?.user.id, undefined, 'Attendance', '경기는 취소됐지만 알림을 보내지 못했어요');
}
/**
 * 연결이 끊겨 취소됐는지 답을 못 들은 경기. 다시 불러왔을 때 사라졌으면 그때 알린다.
 * ponytail: 앱을 켜 둔 동안만 기억한다. 그 전에 앱을 끄면 알림이 가지 않는다 — 확실히 하려면 서버가 삭제와 알림을 함께 처리해야 한다
 */
const unsure = new Map<string, { team: { id: string; name: string }; match: CancelledMatch }>();

export const useAttendanceStore = create<AttendanceState>((set, get) => ({
  teamId: null,
  matches: [],
  loaded: false,
  loading: false,
  error: null,
  loadMatches: async () => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam) return;
    const teamId = activeTeam.team.id;
    // 응답 사이 활성 팀이 바뀌었으면 이전 팀 결과(일정·오류·로딩 해제)를 새 팀 화면에 쓰지 않는다
    const stillActive = () => isActiveTeam(teamId);
    set({ loading: true, error: null });
    try {
      const matches = await fetchMatches(teamId);
      // 활성 팀 경기만 쓴다
      if (!stillActive()) return;
      const mine = matches.filter((m) => m.team_id === teamId);
      set({ teamId, matches: mine, loaded: true });
      for (const [id, c] of unsure) {
        if (c.team.id !== teamId || mine.some((m) => m.id === id)) continue;
        unsure.delete(id);
        tellCancelled(c.team, c.match);
      }
      const userId = useAuthStore.getState().session?.user.id;
      if (userId) void saveSchedule(toSaved({ userId, teamId, teamName: activeTeam.team.name, membershipId: activeTeam.membershipId }, mine)); // 오프라인에서 볼 일정
    } catch (err) {
      if (stillActive()) set({ error: errorText(err, '일정을 불러오지 못했습니다.'), loaded: true });
    } finally {
      if (stillActive()) set({ loading: false });
    }
  },
  createMatch: async (input) => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam) return [];
    set({ loading: true, error: null });
    try {
      const id = await createMatchRequest({ ...input, teamId: activeTeam.team.id, createdBy: activeTeam.membershipId });
      if (isActiveTeam(activeTeam.team.id)) await get().loadMatches();

      const matchDate = new Date(input.matchDate);
      const dateLabel = matchDate.toLocaleString('ko-KR', {
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const myUserId = useAuthStore.getState().session?.user.id;
      notifyTeamOrTell(
        activeTeam.team.id,
        `${activeTeam.team.name} 새 경기`,
        `${dateLabel}${input.location ? ` · ${input.location}` : ''}에 경기가 등록됐어요`,
        myUserId,
        undefined,
        'Attendance'
      );
      return [id];
    } catch (err) {
      // 생성 대기 중 다른 팀으로 바꿨으면 이전 팀 실패를 새 팀 화면(오류·로딩)에 쓰지 않는다
      if (isActiveTeam(activeTeam.team.id)) set({ error: errorText(err, '경기 생성에 실패했습니다.'), loading: false });
      return [];
    }
  },
  createMatches: async (inputs) => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam || inputs.length === 0) return [];
    set({ loading: true, error: null });
    const ids: string[] = [];
    try {
      for (const input of inputs) {
        ids.push(await createMatchRequest({ ...input, teamId: activeTeam.team.id, createdBy: activeTeam.membershipId }));
      }
      if (isActiveTeam(activeTeam.team.id)) await get().loadMatches();

      const first = inputs[0];
      const dateLabel = new Date(first.matchDate).toLocaleString('ko-KR', { month: 'long', day: 'numeric' });
      const myUserId = useAuthStore.getState().session?.user.id;
      notifyTeamOrTell(
        activeTeam.team.id,
        `${activeTeam.team.name} 새 경기 ${inputs.length}건`,
        `${dateLabel}부터 매주 경기가 등록됐어요`,
        myUserId,
        undefined,
        'Attendance'
      );
    } catch (err) {
      if (isActiveTeam(activeTeam.team.id)) set({ error: errorText(err, '경기 생성에 실패했습니다.'), loading: false });
    }
    return ids; // 중간에 실패해도 이미 만든 경기 id 는 돌려준다
  },
  updateMatch: async (matchId, input) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    set({ loading: true, error: null });
    try {
      await updateMatchRequest(matchId, input);
      if (isActiveTeam(teamId)) await get().loadMatches();
      return true;
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: errorText(err, '경기 수정에 실패했습니다.'), loading: false });
      return false;
    }
  },
  updateMatchStatus: async (matchId, status) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    try {
      await updateMatchStatusRequest(matchId, status);
      if (isActiveTeam(teamId)) {
        set((s) => ({ matches: s.matches.map((m) => (m.id === matchId ? { ...m, status } : m)) })); // 다시 불러오기가 실패해도 바뀐 것은 보이게
        await get().loadMatches();
      }
      return true;
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: errorText(err, '경기 상태 변경에 실패했습니다.') });
      return false;
    }
  },
  deleteMatch: async (matchId) => {
    const team = useTeamStore.getState().activeTeam?.team;
    if (!team) return false;
    const teamId = team.id;
    const last = get().matches.find((m) => m.id === matchId);
    set({ loading: true, error: null });
    try {
      const gone = await deleteMatchRequest(matchId);
      if (gone) {
        unsure.delete(matchId);
        tellCancelled(team, gone);
        if (isActiveTeam(teamId)) {
          set((s) => ({ matches: s.matches.filter((m) => m.id !== matchId) })); // 다시 불러오기가 실패해도 취소한 경기는 남지 않게
          void get().loadMatches(); // 기다리지 않는다 — '취소했어요'가 뒤늦게 떠서 알림 실패 안내를 덮지 않게
        }
        return true;
      }
      if (isActiveTeam(teamId)) await get().loadMatches();
      if (get().matches.some((m) => m.id === matchId)) throw new Error('경기를 취소하지 못했어요. 새로 고친 뒤 확인해 주세요'); // 지운 것이 없고 경기도 그대로다
      return true;
    } catch (err) {
      if (last && isOffline(err)) {
        unsure.set(matchId, { team, match: last });
        if (isActiveTeam(teamId)) await get().loadMatches();
        if (!unsure.has(matchId)) return true; // 답만 못 들었고 취소는 됐다
      }
      if (isActiveTeam(teamId)) set({ error: errorText(err, '경기 취소에 실패했습니다.'), loading: false });
      return false;
    }
  },
  vote: async (matchId, status) => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam) return;
    const match = get().matches.find((m) => m.id === matchId);
    const current = match?.votes.find((v) => v.team_member_id === activeTeam.membershipId)?.status;
    if (current === status) return; // 같은 버튼을 다시 눌러도 대기 순번이 바뀌지 않게
    try {
      await castVoteRequest(matchId, activeTeam.membershipId, status);
      // 참석을 취소했으면 서버에 승격 알림을 부탁한다. 누구에게 보낼지는 서버 기록(waitlist_promotions)이 정한다.
      if (current === 'attend') {
        notifyPromotion({ matchId }).catch(() => {
          // 알림 실패는 조용히 무시 (투표 자체는 이미 성공)
        });
      }
      if (isActiveTeam(activeTeam.team.id)) await get().loadMatches();
    } catch (err) {
      if (isActiveTeam(activeTeam.team.id)) set({ error: errorText(err, '투표에 실패했습니다.') });
    }
  },
}));

// 활성 팀이 바뀌는 순간 이전 팀 일정을 비운다 — 새 팀 조회가 늦거나 실패해도 이전 팀 경기가 새 팀 화면(예약 시트 등)에 남지 않게
useTeamStore.subscribe((s) => {
  const id = s.activeTeam?.team.id ?? null;
  if (useAttendanceStore.getState().teamId !== id) {
    useAttendanceStore.setState({ teamId: id, matches: [], loaded: false, loading: false, error: null });
  }
});
