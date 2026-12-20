// src/features/matchday/stores/matchdayStore.ts
// 매치데이에 띄운 경기 하나의 기록(체크인·득점·쿼터·MVP) + 팀 누적 기록.
// 서버에 기록 테이블이 없으면(마이그레이션 전) available=false 로 두고 기기 안에서만 기록한다 — 화면은 그대로 동작.
// 기기 안 기록은 팀·경기 단위 키(AsyncStorage)에 보관 → 앱 재시작·경기/팀 전환 뒤에도 복원되고,
// 테이블이 생긴 뒤 load()/retry() 때, 그리고 앱 시작·매치데이 진입 때 flushStoredRecords() 로 전체를 서버로 올린 다음 지운다. 올리다 실패하면 지우지 않고 기기 기록을 유지한다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { useTeamStore } from '../../team/stores/teamStore';
import {
  RecordsUnavailableError,
  castMvpVote,
  deleteGoal,
  fetchMatchRecords,
  fetchMemberRecords,
  insertGoal,
  saveQuarter,
  setCheckin,
  uploadGoal,
  type CheckinRow,
  type GoalRow,
  type MemberRecord,
  type MvpVoteRow,
  type QuarterRow,
} from '../services/matchdayService';
import type { NewGoal } from '../utils/matchday';

interface State {
  teamId: string | null;
  matchId: string | null;
  goals: GoalRow[];
  quarters: QuarterRow[];
  mvpVotes: MvpVoteRow[];
  checkins: CheckinRow[];
  memberRecords: MemberRecord[];
  /** null = 아직 모름, false = 서버에 기록 테이블 없음 (기기 안에서만 기록) */
  available: boolean | null;
  error: string | null;
  load: (matchId: string) => Promise<void>;
  addGoal: (goal: NewGoal & { quarter: number }) => Promise<void>;
  removeGoal: (goalId: string) => Promise<void>;
  endQuarter: (quarter: number, scores: Record<string, number>) => Promise<void>;
  toggleCheckin: (teamMemberId: string) => Promise<void>;
  voteMvp: (candidateId: string) => Promise<void>;
  /** 기기에 보관한 기록을 서버에 다시 올리기 (테이블 생성 뒤) */
  retry: () => Promise<void>;
}

/** 기기에 보관하는 한 경기의 기록 */
type Local = Pick<State, 'goals' | 'quarters' | 'mvpVotes' | 'checkins'>;

const EMPTY = { matchId: null, goals: [], quarters: [], mvpVotes: [], checkins: [], memberRecords: [], available: null, error: null };

const team = () => useTeamStore.getState().activeTeam;
const now = () => new Date().toISOString();
const LOCAL_PREFIX = 'matchday:local:';
const localKey = (teamId: string, matchId: string) => `${LOCAL_PREFIX}${teamId}:${matchId}`;
/** 지금 보관(저장) 중인 키 — 복원을 마친 뒤에만 쓴다(복원 전에 빈 기록으로 덮어쓰지 않게) */
let restoredKey: string | null = null;
// 골 id 는 앱에서 만든다: 기기 보관 → 나중에 올릴 때 같은 id 로 넣어 재시도해도 중복이 안 생긴다
const uuid = (): string =>
  (globalThis as { crypto?: { randomUUID?: () => string } }).crypto?.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
/** 같은 키는 뒤의 것이 이긴다 */
const byKey = <X>(xs: X[], k: (x: X) => string | number) => [...new Map(xs.map((x) => [k(x), x] as const)).values()];
const merge = (a: Local | null, b: Local): Local => ({
  goals: byKey([...(a?.goals ?? []), ...b.goals], (g) => g.id).sort((x, y) => x.created_at.localeCompare(y.created_at)),
  quarters: byKey([...(a?.quarters ?? []), ...b.quarters], (q) => q.quarter),
  mvpVotes: byKey([...(a?.mvpVotes ?? []), ...b.mvpVotes], (v) => v.voter_id),
  checkins: byKey([...(a?.checkins ?? []), ...b.checkins], (c) => c.team_member_id),
});
const readLocal = async (key: string): Promise<Local | null> => {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Local) : null;
  } catch {
    return null;
  }
};
/** 순서대로 올린다. 모두 같은 키로 upsert 라 중간에 실패해도 다시 올리면 된다 */
const uploadLocal = async (l: Local) => {
  for (const g of l.goals) await uploadGoal(g);
  for (const q of l.quarters) await saveQuarter(q);
  for (const c of l.checkins) await setCheckin({ match_id: c.match_id, team_id: c.team_id, team_member_id: c.team_member_id }, true);
  for (const v of l.mvpVotes) await castMvpVote({ match_id: v.match_id, team_id: v.team_id, voter_id: v.voter_id, candidate_id: v.candidate_id });
};
// PostgrestError 는 버전에 따라 Error 가 아닌 평범한 객체라 message 만 본다
const messageOf = (err: unknown, fallback: string) => (err as { message?: string } | null)?.message || fallback;

export const useMatchdayStore = create<State>((set, get) => {
  /** 요청을 시작한 팀·경기가 아직 화면에 떠 있는지 — 팀 전환 뒤 늦게 온 응답이 새 화면을 덮지 않게 */
  const still = (teamId: string, matchId: string) => team()?.team.id === teamId && get().matchId === matchId;

  /** 서버 쓰기. 테이블이 없으면 로컬 반영만 하고 available=false. 그 밖의 실패는 되돌리고 error */
  /** 기기 안 기록 모드로 — 보관해 둔 기록을 지금 화면 기록과 합쳐 복원하고, 이후 변경은 보관한다 */
  const enterLocal = async (teamId: string, matchId: string, error: string | null) => {
    const key = localKey(teamId, matchId);
    const saved = await readLocal(key);
    if (!still(teamId, matchId)) return;
    restoredKey = key;
    set((s) => ({ ...merge(saved, s), available: false, error }));
  };

  const write = async (teamId: string, matchId: string, apply: () => void, revert: () => void, request: () => Promise<unknown>) => {
    apply();
    if (get().available === false) return;
    try {
      await request();
    } catch (err) {
      if (!still(teamId, matchId)) return;
      if (err instanceof RecordsUnavailableError) await enterLocal(teamId, matchId, null);
      else {
        revert();
        set({ error: messageOf(err, '기록을 저장하지 못했어요.') });
      }
    }
  };

  return {
    teamId: null,
    ...EMPTY,

    load: async (matchId) => {
      const teamId = team()?.team.id;
      if (!teamId) return;
      if (get().matchId !== matchId) set({ ...EMPTY, teamId, matchId });
      restoredKey = null;
      const key = localKey(teamId, matchId);
      const saved = await readLocal(key);
      if (!still(teamId, matchId)) return;
      try {
        if (saved) {
          await uploadLocal(saved);
          await AsyncStorage.removeItem(key);
        }
        const [records, memberRecords] = await Promise.all([fetchMatchRecords(matchId), fetchMemberRecords(teamId)]);
        if (still(teamId, matchId)) set({ ...records, memberRecords, available: true, error: null });
      } catch (err) {
        if (!still(teamId, matchId)) return;
        const missing = err instanceof RecordsUnavailableError;
        // 테이블 없음, 또는 보관 기록을 못 올림 → 지우지 않고 기기 안 기록 모드로 (다시 시도 가능)
        if (missing || saved) await enterLocal(teamId, matchId, missing ? null : `기기에 보관한 기록을 올리지 못했어요: ${messageOf(err, '알 수 없는 오류')}`);
        else set({ error: messageOf(err, '기록을 불러오지 못했어요.') });
      }
    },

    retry: async () => {
      const matchId = get().matchId;
      if (!matchId) return;
      set({ available: null, error: null });
      await get().load(matchId);
    },

    addGoal: async (g) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId) return;
      const row: GoalRow = {
        id: uuid(),
        match_id: matchId,
        team_id: t.team.id,
        quarter: g.quarter,
        side: g.side,
        scorer_id: g.scorerId,
        assist_id: g.assistId,
        created_by: t.membershipId,
        created_at: now(),
      };
      const replace = (from: string, to: GoalRow | null) =>
        set((s) => ({ goals: s.goals.flatMap((x) => (x.id === from ? (to ? [to] : []) : [x])) }));
      await write(
        t.team.id,
        matchId,
        () => set((s) => ({ goals: [...s.goals, row], error: null })),
        () => replace(row.id, null),
        async () => {
          const saved = await insertGoal({
            id: row.id, match_id: matchId, team_id: t.team.id, quarter: g.quarter, side: g.side,
            scorer_id: g.scorerId, assist_id: g.assistId, created_by: t.membershipId,
          });
          if (!still(t.team.id, matchId)) return;
          // 저장 중에 되돌리기를 눌렀으면 서버 행도 지운다
          if (!get().goals.some((x) => x.id === row.id)) await deleteGoal(saved.id);
          else replace(row.id, saved); // 서버 id 로 바꿔야 되돌리기(삭제)가 된다
        }
      );
    },

    removeGoal: async (goalId) => {
      const t = team();
      const matchId = get().matchId;
      const goal = get().goals.find((x) => x.id === goalId);
      if (!t || !matchId || !goal) return;
      await write(
        t.team.id,
        matchId,
        () => set((s) => ({ goals: s.goals.filter((x) => x.id !== goalId) })),
        () => set((s) => ({ goals: [...s.goals, goal].sort((a, b) => a.created_at.localeCompare(b.created_at)) })),
        () => deleteGoal(goalId) // 아직 저장 전이면 0행 삭제 — addGoal 이 저장 뒤 지운다
      );
    },

    endQuarter: async (quarter, scores) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId) return;
      const row: QuarterRow = { match_id: matchId, team_id: t.team.id, quarter, scores, ended_at: now() };
      await write(
        t.team.id,
        matchId,
        () => set((s) => ({ quarters: [...s.quarters.filter((q) => q.quarter !== quarter), row] })),
        () => set((s) => ({ quarters: s.quarters.filter((q) => q.quarter !== quarter) })),
        () => saveQuarter({ match_id: matchId, team_id: t.team.id, quarter, scores })
      );
    },

    toggleCheckin: async (teamMemberId) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId) return;
      const was = get().checkins.find((c) => c.team_member_id === teamMemberId);
      const row: CheckinRow = { match_id: matchId, team_id: t.team.id, team_member_id: teamMemberId, checked_in_at: now() };
      const without = () => set((s) => ({ checkins: s.checkins.filter((c) => c.team_member_id !== teamMemberId) }));
      const withRow = (r: CheckinRow) => set((s) => ({ checkins: [...s.checkins.filter((c) => c.team_member_id !== teamMemberId), r] }));
      await write(
        t.team.id,
        matchId,
        () => (was ? without() : withRow(row)),
        () => (was ? withRow(was) : without()),
        () => setCheckin({ match_id: matchId, team_id: t.team.id, team_member_id: teamMemberId }, !was)
      );
    },

    voteMvp: async (candidateId) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId || candidateId === t.membershipId) return;
      const prev = get().mvpVotes.find((v) => v.voter_id === t.membershipId);
      const row: MvpVoteRow = { match_id: matchId, team_id: t.team.id, voter_id: t.membershipId, candidate_id: candidateId, updated_at: now() };
      const put = (r: MvpVoteRow | undefined) =>
        set((s) => ({ mvpVotes: [...s.mvpVotes.filter((v) => v.voter_id !== t.membershipId), ...(r ? [r] : [])] }));
      await write(
        t.team.id,
        matchId,
        () => put(row),
        () => put(prev),
        () => castMvpVote({ match_id: matchId, team_id: t.team.id, voter_id: t.membershipId, candidate_id: candidateId })
      );
    },
  };
});

// 기기 안 기록 모드에서 기록이 바뀌면 팀·경기 키로 보관한다
useMatchdayStore.subscribe((s, prev) => {
  if (s.available !== false || !s.teamId || !s.matchId) return;
  const key = localKey(s.teamId, s.matchId);
  if (restoredKey !== key) return;
  if (prev.available === false && s.goals === prev.goals && s.quarters === prev.quarters && s.mvpVotes === prev.mvpVotes && s.checkins === prev.checkins) return;
  const l: Local = { goals: s.goals, quarters: s.quarters, mvpVotes: s.mvpVotes, checkins: s.checkins };
  AsyncStorage.setItem(key, JSON.stringify(l)).catch(() => {});
});

let flushing: Promise<void> | null = null;
/** 화면에 뜬 경기의 보관 키 — 그 경기는 load()/retry() 가 맡는다 (편집 중 키를 지우지 않게) */
const shownKey = () => {
  const s = useMatchdayStore.getState();
  return s.teamId && s.matchId ? localKey(s.teamId, s.matchId) : null;
};
/**
 * 기기에 보관한 모든 팀·경기 기록을 서버로 올린다 (앱 시작·팀 확정·매치데이 진입 때).
 * 지난 경기·다른 경기를 보고 있어도 보관 기록이 영구히 남지 않게. 모두 같은 키 upsert 라 겹쳐 올려도 중복 없음.
 * 테이블이 아직 없으면 멈추고, 그 밖의 실패는 그 기록만 남겨 다음 기회에 다시 올린다.
 */
export const flushStoredRecords = (): Promise<void> =>
  (flushing ??= (async () => {
    try {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(LOCAL_PREFIX));
      for (const key of keys) {
        if (key === shownKey()) continue;
        const raw = await AsyncStorage.getItem(key);
        if (!raw) continue;
        try {
          await uploadLocal(JSON.parse(raw) as Local);
        } catch (err) {
          if (err instanceof RecordsUnavailableError) return;
          continue;
        }
        // 올리는 사이 그 경기를 열어 기록이 바뀌었으면 지우지 않는다
        if (key !== shownKey() && (await AsyncStorage.getItem(key)) === raw) await AsyncStorage.removeItem(key);
      }
    } catch {
      // 저장소 읽기 실패 — 다음 진입 때 다시
    } finally {
      flushing = null;
    }
  })());

// 활성 팀이 바뀌면 이전 팀 경기 기록을 화면에서 비운다 (attendanceStore 와 같은 방식). 보관한 기록은 키에 남아 돌아오면 복원된다
// 팀이 정해지면(앱 시작·로그인·팀 전환) 보관 기록 전체를 올려 본다
useTeamStore.subscribe((s) => {
  const id = s.activeTeam?.team.id ?? null;
  if (useMatchdayStore.getState().teamId !== id) {
    useMatchdayStore.setState({ teamId: id, ...EMPTY });
    if (id) void flushStoredRecords();
  }
});
