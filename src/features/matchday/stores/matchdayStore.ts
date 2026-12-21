// src/features/matchday/stores/matchdayStore.ts
// 매치데이에 띄운 경기 하나의 기록(체크인·득점·쿼터·MVP) + 팀 누적 기록.
// 서버에 기록 테이블이 없으면(마이그레이션 전) available=false 로 두고 기기 안에서만 기록한다 — 화면은 그대로 동작.
// 기기 안 기록은 만든 사용자·팀·경기 단위 키(AsyncStorage)에 보관 → 앱 재시작·경기/팀 전환 뒤에도 복원된다. 다른 계정에서는 읽지도 올리지도 지우지도 않는다.
// 서버로 보내는 쓰기는 전부 inOrder(키) 한 줄로 선다: 보관 기록 업로드(uploadStored — flush·load·retry 공용)도, 화면에서 바로 저장(write)도.
// 올리다 실패하면 지우지 않고 기기 기록을 유지한다.
// 통신 실패도 같은 길로 간다: 아직 안 올라간 내 변경만 보관했다가 다시 올린다. 서버가 거절한 것(권한 등)은 되돌리고 오류를 보인다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { useAuthStore } from '../../auth/stores/authStore';
import { useTeamStore } from '../../team/stores/teamStore';
import {
  AccountChangedError,
  ConnectionError,
  RecordsUnavailableError,
  castMvpVote,
  deleteGoal,
  fetchMatchRecords,
  fetchMemberRecords,
  recordGoal,
  saveQuarter,
  setCheckin,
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
  /** 편별로 골 기록 없이 점수만 있는 만큼 (서버 점수 - 골 수) */
  unlisted: Record<string, number>;
  /** 지운 골 id·취소한 체크인 멤버 — 이미 서버에 올라간 뒤 기기에서 지운 것도 다음 업로드 때 서버에서 지운다 */
  removedGoals: string[];
  removedCheckins: string[];
  memberRecords: MemberRecord[];
  /** null = 아직 모름, false = 기기 안에서만 기록 (서버에 기록 테이블이 없거나, 아직 못 올린 기록이 있음) */
  available: boolean | null;
  /** available=false 인 이유가 서버에 기록 테이블이 없어서인지 (아니면 통신 문제) */
  noTables: boolean;
  error: string | null;
  load: (matchId: string) => Promise<void>;
  addGoal: (goal: NewGoal & { quarter: number }) => Promise<void>;
  removeGoal: (goalId: string) => Promise<void>;
  endQuarter: (quarter: number) => Promise<void>;
  toggleCheckin: (teamMemberId: string) => Promise<void>;
  voteMvp: (candidateId: string) => Promise<void>;
  /** 기기에 보관한 기록을 서버에 다시 올리기 (테이블 생성 뒤) */
  retry: () => Promise<void>;
}

/** 한 경기의 기록 중 아직 서버에 없는 내 변경 */
type Local = Pick<State, 'goals' | 'quarters' | 'mvpVotes' | 'checkins' | 'removedGoals' | 'removedCheckins'>;
type Rows = Pick<State, 'goals' | 'quarters' | 'mvpVotes' | 'checkins'>;
/** 기기에 보관하는 형태. seen = 마지막으로 본 서버 기록 — 통신이 끊긴 채 다시 켜도 점수·쿼터가 이어지게 보여 주기만 하고 올리지 않는다 */
type Stored = Local & { seen?: Rows & Pick<State, 'unlisted'> };

const EMPTY = { matchId: null, goals: [], quarters: [], mvpVotes: [], checkins: [], unlisted: {}, removedGoals: [], removedCheckins: [], memberRecords: [], available: null, noTables: false, error: null };

const team = () => useTeamStore.getState().activeTeam;
const currentUser = () => useAuthStore.getState().session?.user.id ?? null;
const now = () => new Date().toISOString();
const LOCAL_PREFIX = 'matchday:local:';
// 사용자 없는 예전 형식(matchday:local:<팀>:<경기>)은 주인을 알 수 없어 건드리지 않는다 — 사용자 id 접두사에 걸리지 않는다
const localKey = (userId: string, teamId: string, matchId: string) => `${LOCAL_PREFIX}${userId}:${teamId}:${matchId}`;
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
/** a 위에 더 새로운 b 를 얹는다. b 에서 지운 것은 빠진다 */
const merge = (a: Partial<Local> | null | undefined, b: Partial<Local>): Local => {
  const removedGoals = [...new Set([...(a?.removedGoals ?? []), ...(b.removedGoals ?? [])])];
  const checkins = byKey([...(a?.checkins ?? []).filter((c) => !b.removedCheckins?.includes(c.team_member_id)), ...(b.checkins ?? [])], (c) => c.team_member_id);
  return {
    goals: byKey([...(a?.goals ?? []), ...(b.goals ?? [])], (g) => g.id)
      .filter((g) => !removedGoals.includes(g.id)) // 골 id 는 다시 쓰지 않는다 — 한 번 지운 골은 끝
      .sort((x, y) => x.created_at.localeCompare(y.created_at)),
    quarters: byKey([...(a?.quarters ?? []), ...(b.quarters ?? [])], (q) => q.quarter),
    mvpVotes: byKey([...(a?.mvpVotes ?? []), ...(b.mvpVotes ?? [])], (v) => v.voter_id),
    checkins,
    removedGoals,
    removedCheckins: [...new Set([...(a?.removedCheckins ?? []), ...(b.removedCheckins ?? [])])].filter((id) => !checkins.some((c) => c.team_member_id === id)),
  };
};
/** 서버에 있는 것으로 확인된 행 (조회해 왔거나 저장에 성공) — 나머지가 올려야 할 내 변경이다 */
const onServer = new WeakSet<object>();
const markOnServer = (r: Rows) => [r.goals, r.quarters, r.mvpVotes, r.checkins].forEach((rows) => rows.forEach((row) => onServer.add(row)));
const split = (s: Rows, server: boolean): Rows => ({
  goals: s.goals.filter((x) => onServer.has(x) === server),
  quarters: s.quarters.filter((x) => onServer.has(x) === server),
  mvpVotes: s.mvpVotes.filter((x) => onServer.has(x) === server),
  checkins: s.checkins.filter((x) => onServer.has(x) === server),
});
/** 아직 올리지 못한 변경 수 (화면 안내용) */
export const pendingCount = (s: Local) => {
  const p = split(s, false);
  return p.goals.length + p.quarters.length + p.mvpVotes.length + p.checkins.length + s.removedGoals.length + s.removedCheckins.length;
};

/** 기기 저장소 접근을 부른 순서대로 — 늦게 끝난 옛 저장·삭제가 새 저장을 덮지 않게 */
let storageTail: Promise<unknown> = Promise.resolve();
const inStorage = <X>(f: () => Promise<X>): Promise<X> => {
  const p = storageTail.then(f, f);
  storageTail = p.catch(() => {});
  return p;
};
/** 키마다 서버 쓰기를 한 번에 하나씩, 부른 순서대로. 요청마다 제한 시간이 있어(writeAs) 멈춘 쓰기가 줄을 영원히 막지 않는다 */
const tails = new Map<string, Promise<unknown>>();
const inOrder = <X>(key: string, job: () => Promise<X>): Promise<X> => {
  const p = (tails.get(key) ?? Promise.resolve()).then(job);
  tails.set(key, p.catch(() => {}));
  return p;
};
/** 키별 변경 횟수 — 업로드·조회하는 사이 사용자가 기록을 바꿨는지 본다 */
const edits = new Map<string, number>();
const editsOf = (key: string) => edits.get(key) ?? 0;
const markEdit = (key: string) => edits.set(key, editsOf(key) + 1);

const readLocal = async (key: string): Promise<Stored | null> => {
  try {
    const raw = await inStorage(() => AsyncStorage.getItem(key));
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
};
/** 못 올린 변경 하나를 보관본에 더한다 — 그 사이 다른 경기·계정 화면으로 갔어도 남게 */
const stash = async (key: string, patch: Partial<Local>) => {
  await inStorage(async () => {
    const raw = await AsyncStorage.getItem(key);
    const old = raw ? (JSON.parse(raw) as Stored) : null;
    await AsyncStorage.setItem(key, JSON.stringify({ ...merge(old, patch), seen: old?.seen }));
  }).catch(() => {});
  markEdit(key);
};
/**
 * 순서대로 올린다. 모두 같은 키로 upsert 라 중간에 실패해도 다시 올리면 된다.
 * 서버가 거절한 항목이 있어도 나머지는 올리고, 끝에 그 오류를 던져 보관본을 남긴다.
 */
const uploadLocal = async (userId: string, key: string, l: Local) => {
  const [team_id, match_id] = key.split(':').slice(-2);
  let rejected: unknown;
  const send = async (job: Promise<unknown>) => {
    try {
      await job;
    } catch (err) {
      if (err instanceof ConnectionError || err instanceof RecordsUnavailableError || err instanceof AccountChangedError) throw err;
      rejected ??= err;
    }
  };
  for (const g of l.goals) await send(recordGoal(userId, g));
  for (const id of l.removedGoals ?? []) if (!l.goals.some((g) => g.id === id)) await send(deleteGoal(userId, match_id, id));
  for (const q of l.quarters) await send(saveQuarter(userId, q));
  for (const c of l.checkins) await send(setCheckin(userId, { match_id: c.match_id, team_id: c.team_id, team_member_id: c.team_member_id }, true));
  for (const id of l.removedCheckins ?? [])
    if (!l.checkins.some((c) => c.team_member_id === id)) await send(setCheckin(userId, { match_id, team_id, team_member_id: id }, false));
  for (const v of l.mvpVotes) await send(castMvpVote(userId, { match_id: v.match_id, team_id: v.team_id, voter_id: v.voter_id, candidate_id: v.candidate_id }));
  if (rejected) throw rejected;
};
/**
 * 보관 기록 업로드의 유일한 경로. 차례가 온 뒤에 저장소를 읽어 늘 최신 값을 올리고,
 * 올리는 사이 값이 바뀌었으면 다시 올린 다음 지운다. 끝나기 전에 계정이 바뀌면 지우지 않는다.
 */
const uploadStored = (userId: string, key: string): Promise<void> =>
  inOrder(key, async () => {
    for (;;) {
      const at = editsOf(key);
      const saved = await readLocal(key);
      if (!saved) return;
      await uploadLocal(userId, key, saved);
      if (currentUser() !== userId) throw new AccountChangedError();
      if (editsOf(key) === at) return inStorage(() => AsyncStorage.removeItem(key));
    }
  });
// PostgrestError 는 버전에 따라 Error 가 아닌 평범한 객체라 message 만 본다
const messageOf = (err: unknown, fallback: string) => (err as { message?: string } | null)?.message || fallback;

export const useMatchdayStore = create<State>((set, get) => {
  /** 요청을 시작한 사용자·팀·경기가 아직 화면에 떠 있는지 — 계정·팀 전환 뒤 늦게 온 응답이 새 화면을 덮지 않게 */
  const still = (userId: string, teamId: string, matchId: string) =>
    currentUser() === userId && team()?.team.id === teamId && get().matchId === matchId;

  /** 기기 안 기록 모드로 — 보관해 둔 기록을 지금 화면 기록과 합쳐 복원하고, 이후 변경은 보관한다 */
  const enterLocal = async (userId: string, teamId: string, matchId: string, error: string | null, noTables = get().noTables) => {
    const key = localKey(userId, teamId, matchId);
    const saved = await readLocal(key);
    if (!still(userId, teamId, matchId)) return;
    // 이미 기기 안 기록 모드면 화면이 최신이다 — 옛 보관본과 합치면 지운 기록이 되살아난다
    if (get().available === false && restoredKey === key) return set({ error, noTables });
    restoredKey = key;
    // 서버 기록을 아직 못 읽었으면 마지막으로 본 것이라도 밑에 깐다
    const seen = get().available === null ? saved?.seen : undefined;
    if (seen) markOnServer(seen);
    set((s) => ({ ...merge(seen ? merge(seen, saved!) : saved, s), unlisted: seen?.unlisted ?? s.unlisted, available: false, noTables, error }));
  };

  /**
   * 서버 쓰기. 테이블이 없거나 통신에 실패하면 patch(이 변경)를 보관하고 기기 안 기록 모드로. 서버가 거절하면 되돌리고 error.
   * onSaved: 저장에 성공했을 때 화면 상태 정리 (그 경기가 아직 떠 있을 때만)
   */
  const write = async (
    teamId: string,
    matchId: string,
    apply: () => void,
    revert: () => void,
    request: (userId: string) => Promise<unknown>,
    patch: Partial<Local>,
    onSaved?: () => void
  ) => {
    const userId = currentUser();
    if (!userId) return;
    apply();
    if (get().available === false) return;
    const key = localKey(userId, teamId, matchId);
    markEdit(key);
    try {
      await inOrder(key, async () => {
        try {
          await request(userId);
        } catch (err) {
          // 뒤에 선 업로드가 이 변경을 볼 수 있게 차례를 넘기기 전에 보관한다
          if (err instanceof RecordsUnavailableError || err instanceof ConnectionError) await stash(key, patch);
          throw err;
        }
        markOnServer({ goals: [], quarters: [], mvpVotes: [], checkins: [], ...patch });
        if (still(userId, teamId, matchId)) onSaved?.();
      });
    } catch (err) {
      if (!still(userId, teamId, matchId)) return;
      if (err instanceof RecordsUnavailableError) await enterLocal(userId, teamId, matchId, null, true);
      else if (err instanceof ConnectionError) await enterLocal(userId, teamId, matchId, null, false);
      else {
        revert();
        set({ error: messageOf(err, '기록을 저장하지 못했어요.') });
      }
    }
  };

  /** 조회 순번 — 먼저 보낸 조회가 늦게 끝나면 더 새 조회 결과를 덮지 않게 버린다 */
  let sent = 0;
  let applied = 0;

  return {
    teamId: null,
    ...EMPTY,

    load: async (matchId) => {
      const teamId = team()?.team.id;
      const userId = currentUser();
      if (!teamId || !userId) return;
      if (get().matchId !== matchId) {
        restoredKey = null;
        set({ ...EMPTY, teamId, matchId });
      }
      const key = localKey(userId, teamId, matchId);
      const saved = await readLocal(key);
      if (!still(userId, teamId, matchId)) return;
      // 보관 기록이 있으면 먼저 복원 → 올리는 동안의 변경도 보관본에 남아 uploadStored 가 다시 올린다
      if (saved) await enterLocal(userId, teamId, matchId, null);
      let turn = 0;
      try {
        for (;;) {
          const at = editsOf(key);
          turn = 0;
          await uploadStored(userId, key);
          if (!still(userId, teamId, matchId)) return;
          turn = ++sent;
          const [records, memberRecords] = await Promise.all([fetchMatchRecords(matchId), fetchMemberRecords(teamId)]);
          if (!still(userId, teamId, matchId)) return;
          if (editsOf(key) !== at) continue; // 그 사이 바뀐 기록이 있으면 옛 조회 결과로 화면을 덮지 않는다
          if (turn < applied) return;
          applied = turn;
          markOnServer(records);
          return set({ ...records, removedGoals: [], removedCheckins: [], memberRecords, available: true, noTables: false, error: null });
        }
      } catch (err) {
        if (!still(userId, teamId, matchId) || (turn > 0 && turn < applied)) return;
        const missing = err instanceof RecordsUnavailableError;
        // 테이블 없음, 또는 보관 기록을 못 올림 → 지우지 않고 기기 안 기록 모드로 (다시 시도 가능)
        if (missing || get().available === false)
          await enterLocal(userId, teamId, matchId, missing ? null : `기기에 보관한 기록을 올리지 못했어요: ${messageOf(err, '알 수 없는 오류')}`, missing);
        else set({ error: messageOf(err, '기록을 불러오지 못했어요.') });
      }
    },

    retry: async () => {
      const matchId = get().matchId;
      if (!matchId) return;
      set({ error: null });
      await get().load(matchId);
    },

    addGoal: async (g) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId) return;
      const row: GoalRow = {
        id: uuid(),
        match_id: matchId,
        quarter: g.quarter,
        side: g.side,
        scorer_id: g.scorerId,
        assist_id: g.assistId,
        created_at: now(),
      };
      const replace = (from: string, to: GoalRow | null) =>
        set((s) => ({ goals: s.goals.flatMap((x) => (x.id === from ? (to ? [to] : []) : [x])) }));
      await write(
        t.team.id,
        matchId,
        () => set((s) => ({ goals: [...s.goals, row], error: null })),
        () => replace(row.id, null),
        async (userId) => {
          const saved = await recordGoal(userId, row);
          const next = { ...row, id: saved.id, created_at: saved.created_at };
          onServer.add(next);
          // 저장 중에 되돌리기를 눌렀으면 뒤에 선 삭제 요청(같은 id)이 서버 행을 지운다
          if (still(userId, t.team.id, matchId)) replace(row.id, next);
        },
        { goals: [row] }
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
        () => set((s) => ({ goals: s.goals.filter((x) => x.id !== goalId), removedGoals: [...s.removedGoals, goalId] })),
        () => set((s) => ({ goals: [...s.goals, goal].sort((a, b) => a.created_at.localeCompare(b.created_at)), removedGoals: s.removedGoals.filter((id) => id !== goalId) })),
        (userId) => deleteGoal(userId, matchId, goalId), // 아직 저장 중인 골이면 그 저장이 끝난 뒤 차례가 온다
        { removedGoals: [goalId] },
        () => set((s) => ({ removedGoals: s.removedGoals.filter((id) => id !== goalId) }))
      );
    },

    endQuarter: async (quarter) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId) return;
      const prev = get().quarters.find((q) => q.quarter === quarter);
      const row: QuarterRow = { match_id: matchId, quarter, ended_at: now() };
      await write(
        t.team.id,
        matchId,
        () => set((s) => ({ quarters: [...s.quarters.filter((q) => q.quarter !== quarter), row] })),
        // 그 사이 더 새 값으로 바뀌었으면 되돌리지 않는다
        () => set((s) => (s.quarters.includes(row) ? { quarters: s.quarters.flatMap((q) => (q === row ? (prev ? [prev] : []) : [q])) } : s)),
        (userId) => saveQuarter(userId, row),
        { quarters: [row] }
      );
    },

    toggleCheckin: async (teamMemberId) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId) return;
      const was = get().checkins.find((c) => c.team_member_id === teamMemberId);
      const row: CheckinRow = { match_id: matchId, team_id: t.team.id, team_member_id: teamMemberId, checked_in_at: now() };
      const put = (r: CheckinRow | undefined, removed: boolean) =>
        set((s) => ({
          checkins: [...s.checkins.filter((c) => c.team_member_id !== teamMemberId), ...(r ? [r] : [])],
          removedCheckins: [...s.removedCheckins.filter((id) => id !== teamMemberId), ...(removed ? [teamMemberId] : [])],
        }));
      await write(
        t.team.id,
        matchId,
        () => (was ? put(undefined, true) : put(row, false)),
        () => put(was, false),
        (userId) => setCheckin(userId, { match_id: matchId, team_id: t.team.id, team_member_id: teamMemberId }, !was),
        was ? { removedCheckins: [teamMemberId] } : { checkins: [row] },
        () => was && set((s) => ({ removedCheckins: s.removedCheckins.filter((id) => id !== teamMemberId) }))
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
        () => { if (get().mvpVotes.includes(row)) put(prev); },
        (userId) => castMvpVote(userId, { match_id: matchId, team_id: t.team.id, voter_id: t.membershipId, candidate_id: candidateId }),
        { mvpVotes: [row] }
      );
    },
  };
});

// 기기 안 기록 모드에서 기록이 바뀌면 사용자·팀·경기 키로 보관한다
useMatchdayStore.subscribe((s, prev) => {
  const userId = currentUser();
  if (s.available !== false || !userId || !s.teamId || !s.matchId) return;
  const key = localKey(userId, s.teamId, s.matchId);
  if (restoredKey !== key) return;
  if (prev.available === false && s.goals === prev.goals && s.quarters === prev.quarters && s.mvpVotes === prev.mvpVotes && s.checkins === prev.checkins && s.removedGoals === prev.removedGoals && s.removedCheckins === prev.removedCheckins) return;
  const l: Stored = { ...split(s, false), removedGoals: s.removedGoals, removedCheckins: s.removedCheckins, seen: { ...split(s, true), unlisted: s.unlisted } };
  markEdit(key);
  inStorage(() => AsyncStorage.setItem(key, JSON.stringify(l))).catch(() => {});
});

let flushing: Promise<void> | null = null;
/** 화면에 뜬 경기의 보관 키 — 그 경기는 load()/retry() 가 맡는다 */
const shownKey = (userId: string) => {
  const s = useMatchdayStore.getState();
  return s.teamId && s.matchId ? localKey(userId, s.teamId, s.matchId) : null;
};
/**
 * 지금 로그인한 사용자가 기기에 보관한 모든 팀·경기 기록을 서버로 올린다 (앱 시작·팀 확정·매치데이 진입 때).
 * 지난 경기·다른 경기를 보고 있어도 보관 기록이 영구히 남지 않게.
 * 테이블이 아직 없거나 계정이 바뀌면 멈추고, 그 밖의 실패는 그 기록만 남겨 다음 기회에 다시 올린다.
 */
export const flushStoredRecords = (): Promise<void> => {
  const userId = currentUser();
  if (!userId) return Promise.resolve();
  if (flushing) return flushing;
  const run: Promise<void> = (async () => {
    try {
      const keys = (await inStorage(() => AsyncStorage.getAllKeys())).filter((k) => k.startsWith(`${LOCAL_PREFIX}${userId}:`));
      for (const key of keys) {
        if (key === shownKey(userId)) continue;
        try {
          await uploadStored(userId, key);
        } catch (err) {
          if (err instanceof RecordsUnavailableError || err instanceof AccountChangedError) return;
        }
      }
    } catch {
      // 저장소 읽기 실패 — 다음 진입 때 다시
    }
  })().finally(() => {
    if (flushing === run) flushing = null;
  });
  return (flushing = run);
};

// 로그인한 사용자가 바뀌면 이전 계정 기록을 화면에서 비운다. 진행 중이던 이전 계정 flush 는 새 계정 flush 를 막지 않게 놓아 준다(스스로 멈춘다)
useAuthStore.subscribe((s, prev) => {
  if (s.session?.user.id === prev.session?.user.id) return;
  flushing = null;
  restoredKey = null;
  useMatchdayStore.setState({ teamId: null, ...EMPTY });
});

// 활성 팀이 바뀌면 이전 팀 경기 기록을 화면에서 비운다 (attendanceStore 와 같은 방식). 보관한 기록은 키에 남아 돌아오면 복원된다
// 팀이 정해지면(앱 시작·로그인·팀 전환) 내 보관 기록 전체를 올려 본다
useTeamStore.subscribe((s) => {
  const id = s.activeTeam?.team.id ?? null;
  if (useMatchdayStore.getState().teamId !== id) {
    useMatchdayStore.setState({ teamId: id, ...EMPTY });
    if (id) void flushStoredRecords();
  }
});
