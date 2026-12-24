// src/features/matchday/stores/matchdayStore.ts
// 매치데이에 띄운 경기 하나의 기록(체크인·득점·쿼터·MVP) + 팀 누적 기록.
//
// 모든 쓰기는 보관함(Box) 하나를 거친다: 먼저 보관함에 넣고(기기에도 저장) → 경기별 한 줄(inOrder)로 한 항목씩 보내고 → 결과에 따라 그 항목만 옮긴다.
//   저장됨                    → 보관함에서 뺀다. 다시 보내지 않는다 (그 뒤 다른 사람이 취소·수정한 것을 덮지 않게)
//   통신 실패·서버 장애         → 그대로 두고 자동으로 다시 보낸다
//   서버가 거절(권한·없는 선수) → 방금 화면에서 한 것이면 되돌리고 오류. 보관했던 것이면 rejected 로 옮겨 남기고 자동 재전송은 멈춘다
//   보내기 전에 계정이 바뀜     → 그대로 둔다. 만든 사용자가 돌아오면 올라간다
// 화면 = 마지막으로 본 서버 기록(seen) 위에 보관함을 얹은 것 (view).
// 보관 키는 만든 사용자·팀·경기 단위 → 다른 계정에서는 읽지도 올리지도 지우지도 않는다.
// 서버에 기록 테이블이 없으면(마이그레이션 전) available=false 로 두고 기기 안에서만 기록한다 — 화면은 그대로 동작.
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

export interface UnsentGoal {
  id: string;
  /** 지우려던 골을 이 기기가 모르면 없다 */
  goal?: GoalRow;
  /** 골 추가가 아니라 지우기 */
  remove: boolean;
  /** 서버가 거절했다 — 저절로 다시 보내지 않는다. 아니면 연결되면 올라간다 */
  stuck: boolean;
  reason?: string;
}

interface State {
  teamId: string | null;
  matchId: string | null;
  goals: GoalRow[];
  quarters: QuarterRow[];
  mvpVotes: MvpVoteRow[];
  checkins: CheckinRow[];
  /** 편별로 골 기록 없이 점수만 있는 만큼 (서버 점수 - 골 수) */
  unlisted: Record<string, number>;
  /** 지운 골 id·취소한 체크인 멤버 중 아직 서버에 알리지 못한 것 */
  removedGoals: string[];
  removedCheckins: string[];
  memberRecords: MemberRecord[];
  /** null = 아직 모름, false = 기기 안에서만 기록 (서버에 기록 테이블이 없거나, 아직 못 올린 기록이 있음) */
  available: boolean | null;
  /** available=false 인 이유가 서버에 기록 테이블이 없어서인지 (아니면 통신 문제) */
  noTables: boolean;
  /** 아직 올리지 못한 변경 수 — 연결되면 자동으로 올린다 */
  pending: number;
  /** 서버가 거절해 이 기기에만 남은 기록 수. 자동으로 다시 보내지 않는다 (다시 시도 또는 되돌리기) */
  stuck: number;
  /** 화면에 없는 다른 경기의 거절된 기록 수 */
  stuckElsewhere: number;
  /** 서버 점수에 아직 반영되지 않은 골과 골 지우기 — 하나라도 있으면 화면 점수가 서버와 달라 결과를 확정하지 않는다 */
  unsent: UnsentGoal[];
  /** 못 올린 기록(다른 경기 포함)이 실제로 기기에 저장됐는가 — saved 일 때만 앱을 닫아도 남는다 */
  device: 'saved' | 'saving' | 'failed';
  error: string | null;
  /** 못 올린 것을 올리고 서버 기록을 읽는다. 서버의 지금 기록을 읽었으면 true */
  load: (matchId: string) => Promise<boolean>;
  addGoal: (goal: NewGoal & { quarter: number }) => Promise<void>;
  removeGoal: (goalId: string) => Promise<void>;
  endQuarter: (quarter: number) => Promise<void>;
  toggleCheckin: (teamMemberId: string) => Promise<void>;
  voteMvp: (candidateId: string) => Promise<void>;
  /** 기기에 보관한 기록을 서버에 다시 올리기 — 거절됐던 것도 한 번 더 보낸다 */
  retry: () => Promise<void>;
  /** 서버가 받지 않은 이 경기 기록을 기기에서 지운다. goalId 를 주면 그 골(또는 그 골 지우기)만 */
  discard: (goalId?: string) => Promise<void>;
}

/** 기록 변경 묶음 */
type Local = Pick<State, 'goals' | 'quarters' | 'mvpVotes' | 'checkins' | 'removedGoals' | 'removedCheckins'>;
type Rows = Pick<State, 'goals' | 'quarters' | 'mvpVotes' | 'checkins'>;
/**
 * 기기에 보관하는 형태 (JSON). 바깥 필드 = 아직 못 올린 변경.
 * seen = 마지막으로 본 서버 기록 — 통신이 끊긴 채 다시 켜도 점수·쿼터가 이어지게 보여 주기만 하고 올리지 않는다.
 * 예전 형식에는 seen·rejected·removed* 가 없을 수 있다 → 바깥 필드를 전부 '못 올린 변경'으로 읽는다.
 */
type Stored = Partial<Local> & { seen?: Seen; rejected?: Partial<Local> & { reason?: string } };
type Seen = Rows & Pick<State, 'unlisted'>;
interface Box {
  pending: Local;
  rejected: Local;
  /** 마지막 거절 이유 (서버 메시지) */
  reason: string;
  seen?: Seen;
}

const NONE: Local = { goals: [], quarters: [], mvpVotes: [], checkins: [], removedGoals: [], removedCheckins: [] };
const EMPTY = { ...NONE, matchId: null, unlisted: {}, memberRecords: [], available: null, noTables: false, pending: 0, stuck: 0, unsent: [], error: null };

const team = () => useTeamStore.getState().activeTeam;
const currentUser = () => useAuthStore.getState().session?.user.id ?? null;
const now = () => new Date().toISOString();
const LOCAL_PREFIX = 'matchday:local:';
// 사용자 없는 예전 형식(matchday:local:<팀>:<경기>)은 주인을 알 수 없어 건드리지 않는다 — 사용자 id 접두사에 걸리지 않는다
const localKey = (userId: string, teamId: string, matchId: string) => `${LOCAL_PREFIX}${userId}:${teamId}:${matchId}`;
// 골 id 는 앱에서 만든다: 기기 보관 → 나중에 올릴 때 같은 id 로 넣어 재시도해도 중복이 안 생긴다
const uuid = (): string =>
  (globalThis as { crypto?: { randomUUID?: () => string } }).crypto?.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });

/** l 에서 p 가 다루는 대상(같은 골·쿼터·투표자·체크인 멤버)을 뺀다 */
const without = (l: Local, p: Partial<Local>): Local => {
  const goals = new Set([...(p.goals ?? []).map((g) => g.id), ...(p.removedGoals ?? [])]);
  const members = new Set([...(p.checkins ?? []).map((c) => c.team_member_id), ...(p.removedCheckins ?? [])]);
  return {
    goals: l.goals.filter((g) => !goals.has(g.id)),
    removedGoals: l.removedGoals.filter((id) => !goals.has(id)),
    checkins: l.checkins.filter((c) => !members.has(c.team_member_id)),
    removedCheckins: l.removedCheckins.filter((id) => !members.has(id)),
    quarters: l.quarters.filter((q) => !p.quarters?.some((x) => x.quarter === q.quarter)),
    mvpVotes: l.mvpVotes.filter((v) => !p.mvpVotes?.some((x) => x.voter_id === v.voter_id)),
  };
};
/** l 위에 더 새로운 p 를 얹는다 — 같은 대상은 p 가 이긴다 */
const put = (l: Local, p: Partial<Local>): Local => {
  const rest = without(l, p);
  return {
    goals: [...rest.goals, ...(p.goals ?? [])],
    quarters: [...rest.quarters, ...(p.quarters ?? [])],
    mvpVotes: [...rest.mvpVotes, ...(p.mvpVotes ?? [])],
    checkins: [...rest.checkins, ...(p.checkins ?? [])],
    removedGoals: [...rest.removedGoals, ...(p.removedGoals ?? [])],
    removedCheckins: [...rest.removedCheckins, ...(p.removedCheckins ?? [])],
  };
};
const KINDS = ['goals', 'removedGoals', 'quarters', 'checkins', 'removedCheckins', 'mvpVotes'] as const; // 올리는 순서
/** 보관함의 한 항목 */
type Item = { [K in keyof Local]: { kind: K; value: Local[K][number] } }[keyof Local];
const itemsOf = (l: Local): Item[] => KINDS.flatMap((kind) => (l[kind] as unknown[]).map((value) => ({ kind, value }) as Item));
const patchOf = (i: Item): Partial<Local> => ({ [i.kind]: [i.value] });
/** 바로 그 항목만 뺀다 — 보내는 사이 사용자가 새 값으로 바꿨으면 새 값은 남는다 */
const minus = (l: Local, i: Item): Local => ({ ...l, [i.kind]: (l[i.kind] as unknown[]).filter((x) => x !== i.value) });
const sizeOf = (l: Local) => KINDS.reduce((n, k) => n + l[k].length, 0);

/** 화면에 보일 기록. 거절된 것은 서버에 같은 대상이 없을 때만 보이고, 거절된 '취소'·쿼터 종료는 서버 상태 그대로 둔다(진행 중인 쿼터가 넘어가지 않게) */
const view = (b: Box): Local & Pick<State, 'unlisted' | 'pending' | 'stuck' | 'unsent'> => {
  const base = put({ ...b.rejected, quarters: [], removedGoals: [], removedCheckins: [] }, b.seen ?? NONE);
  const l = put(base, b.pending);
  return {
    ...l,
    goals: l.goals.sort((x, y) => x.created_at.localeCompare(y.created_at)),
    unlisted: b.seen?.unlisted ?? {},
    pending: sizeOf(b.pending),
    stuck: sizeOf(b.rejected),
    unsent: [b.rejected, b.pending].flatMap((x) => {
      const more = x === b.rejected ? { stuck: true, reason: b.reason } : { stuck: false };
      return [
        ...x.goals.map((goal) => ({ id: goal.id, goal, remove: false, ...more })),
        ...x.removedGoals.map((id) => ({ id, goal: b.seen?.goals.find((g) => g.id === id), remove: true, ...more })),
      ];
    }),
  };
};
const stuckMessage = (b: Box | undefined) =>
  b && sizeOf(b.rejected) ? `기록 ${sizeOf(b.rejected)}건을 서버에 올리지 못했어요 · 이 기기에만 남아 있어요: ${b.reason}` : null;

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
/** 키별 변경 횟수 — 조회하는 사이 기록이 바뀌었는지 본다 */
const edits = new Map<string, number>();
const editsOf = (key: string) => edits.get(key) ?? 0;

/** 키별 보관함. 메모리가 기준이고, 바뀔 때마다 기기에 그대로 저장한다 */
const boxes = new Map<string, Box>();
const boxOf = (key: string): Box => boxes.get(key) ?? { pending: NONE, rejected: NONE, reason: '' };
/** 없거나 배열이 아닌 칸은 비운다 */
const localOf = (x: Partial<Local> | null | undefined): Local => {
  const l = { ...NONE };
  KINDS.forEach((k) => Array.isArray(x?.[k]) && Object.assign(l, { [k]: x[k] }));
  return l;
};
const parse = (raw: string | null): Stored | null => {
  try {
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null; // 깨진 기록은 읽을 수 없다 — 새 기록이 생기기 전에는 건드리지 않는다
  }
};
/** 우리가 읽거나 쓴 기록이 기기에 있는 키 */
const onDisk = new Set<string>();
/** 기기 저장이 아직 안 끝났거나 실패한 키 */
const unsaved = new Map<string, 'saving' | 'failed'>();
/** 기기에서 읽기 전에 메모리에서 바뀐 대상 — 나중에 읽은 옛 값이 (이미 올라간) 새 값을 덮지 않게 */
const touched = new Map<string, Local>();
const holds = (b: Box) => sizeOf(b.pending) + sizeOf(b.rejected) > 0;
/** 지금 사용자의 잃을 수 있는 기록 중 가장 나쁜 상태 */
const deviceState = (): State['device'] => {
  const mine = [...unsaved].filter(([k]) => k.startsWith(`${LOCAL_PREFIX}${currentUser()}:`) && holds(boxOf(k))).map(([, v]) => v);
  return mine.includes('failed') ? 'failed' : mine.length ? 'saving' : 'saved';
};
const opening = new Map<string, Promise<boolean>>();
const opened = new Set<string>();
/** 기기에 저장된 것을 메모리로 (키마다 한 번). 저장소를 못 읽으면 false — 못 읽은 기록을 빈 것으로 덮어쓰지 않게 */
const open = (key: string): Promise<boolean> => {
  const started = opening.get(key);
  if (started) return started;
  const p = inStorage(() => AsyncStorage.getItem(key)).then(
    (raw) => {
      const saved = parse(raw);
      const b = boxOf(key); // 읽는 사이 생긴 변경이 더 새것이다
      if (saved) onDisk.add(key);
      const newer = touched.get(key) ?? NONE;
      touched.delete(key);
      opened.add(key);
      const pending = put(without(localOf(saved), newer), b.pending);
      boxes.set(key, {
        pending,
        rejected: put(without(without(localOf(saved?.rejected), newer), pending), b.rejected),
        reason: b.reason || saved?.rejected?.reason || '',
        seen: b.seen ?? saved?.seen,
      });
      if (saved && (sizeOf(newer) || !holds(boxOf(key)))) void persist(key); // 기기에 남은 옛 값도 정리한다
      return true;
    },
    () => {
      opening.delete(key);
      return false;
    }
  );
  opening.set(key, p);
  return p;
};
/** 보관함을 기기에 저장한다. 끝나야 device 가 saved 가 되고, 실패하면 failed 로 남아 flush 때 다시 저장한다 */
const persist = async (key: string) => {
  if (!unsaved.has(key)) unsaved.set(key, 'saving');
  try {
    if (!(await open(key))) throw new Error('기기 저장소를 읽지 못함');
    const wrote = await inStorage(() => writeBox(key));
    if (boxOf(key) === wrote) unsaved.delete(key); // 쓰는 사이 또 바뀌었으면 뒤에 선 저장이 끝나야 한다
  } catch {
    unsaved.set(key, 'failed');
  }
  showDevice();
};
const writeBox = async (key: string): Promise<Box> => {
  const b = boxOf(key);
  const { pending, rejected, reason, seen } = b;
  if (!holds(b)) {
    // 지우지 못하면 빈 기록으로 덮는다 — 이미 올라간 것이 재시작 뒤 다시 올라가지 않게
    if (onDisk.has(key)) await AsyncStorage.removeItem(key).catch(() => AsyncStorage.setItem(key, '{}'));
    onDisk.delete(key);
    return b;
  }
  const stored: Stored = { ...pending, seen, ...(sizeOf(rejected) ? { rejected: { ...rejected, reason } } : {}) };
  onDisk.add(key);
  await AsyncStorage.setItem(key, JSON.stringify(stored));
  return b;
};
/** 보관함을 바꾸는 유일한 길: 메모리 → 화면(떠 있으면) → 기기 */
const change = (key: string, f: (b: Box) => Box): Promise<void> => {
  const notice = stuckMessage(boxes.get(key));
  const old = boxOf(key);
  const next = f(old);
  boxes.set(key, next);
  if (next.pending !== old.pending) edits.set(key, editsOf(key) + 1); // 조회 결과를 넣는 것은 변경이 아니다
  if (!opened.has(key)) touched.set(key, put(touched.get(key) ?? NONE, next.pending));
  const saved = persist(key);
  const { error } = useMatchdayStore.getState();
  refresh(key, error === notice ? {} : { error }); // 방금 띄운 다른 오류는 지우지 않는다
  return saved;
};

/** 화면에서 방금 한 변경 — 서버가 바로 거절하면 보관하지 않고 되돌린다 */
const fresh = new Set<unknown>();
const tokenOf = (i: Item) => (typeof i.value === 'string' ? `${i.kind}:${i.value}` : i.value);

const send = async (userId: string, key: string, i: Item): Promise<Partial<Local>> => {
  const [team_id, match_id] = key.split(':').slice(-2);
  switch (i.kind) {
    case 'goals': {
      const saved = await recordGoal(userId, i.value);
      if (!saved) return { removedGoals: [i.value.id] }; // 그사이 다른 기기에서 지웠다 — 이 기기 점수에도 되살리지 않는다
      return { goals: [{ ...i.value, id: saved.id, created_at: saved.created_at }] };
    }
    case 'removedGoals':
      await deleteGoal(userId, match_id, i.value);
      break;
    case 'quarters':
      await saveQuarter(userId, i.value);
      break;
    case 'checkins':
      await setCheckin(userId, { match_id, team_id, team_member_id: i.value.team_member_id }, true);
      break;
    case 'removedCheckins':
      await setCheckin(userId, { match_id, team_id, team_member_id: i.value }, false);
      break;
    case 'mvpVotes':
      await castMvpVote(userId, { match_id, team_id, voter_id: i.value.voter_id, candidate_id: i.value.candidate_id });
      break;
  }
  return patchOf(i);
};
/**
 * 못 올린 변경을 하나씩 올린다 — 서버로 나가는 유일한 경로 (바로 저장·load·retry·flush 공용).
 * 서버에 닿지 못하거나 계정이 바뀌면 멈추고 던진다. 서버가 처리하지 못한 항목(5xx 등)은 남기고 다음 항목으로 — 하나라도 있으면 그 오류를 돌려준다.
 */
const drain = (userId: string, key: string): Promise<ConnectionError | null> =>
  inOrder(key, async () => {
    await open(key); // 저장소를 못 읽어도 메모리에 있는 변경은 보낸다
    const tried = new Set<unknown>();
    let failed: ConnectionError | null = null;
    for (;;) {
      const item = itemsOf(boxOf(key).pending).find((i) => !tried.has(tokenOf(i)));
      if (!item) return failed;
      try {
        const saved = await send(userId, key, item);
        await change(key, (b) => {
          const { goals, quarters, mvpVotes, checkins } = put({ ...NONE, ...b.seen }, saved);
          return { ...b, pending: minus(b.pending, item), seen: { goals, quarters, mvpVotes, checkins, unlisted: b.seen?.unlisted ?? {} } };
        });
      } catch (err) {
        if (err instanceof ConnectionError && err.reached) {
          tried.add(tokenOf(item));
          failed = err;
        } else if (err instanceof ConnectionError || err instanceof RecordsUnavailableError || err instanceof AccountChangedError) {
          throw err;
        } else {
          const reason = messageOf(err, '알 수 없는 오류');
          // 보내는 사이 사용자가 새 값으로 바꿨으면 옛 값의 거절은 남기지도 알리지도 않는다 — 결과는 새 값이 정한다
          const current = (boxOf(key).pending[item.kind] as unknown[]).includes(item.value);
          const undo = fresh.has(tokenOf(item)) && shownKey() === key;
          await change(key, (b) => ({
            ...b,
            pending: minus(b.pending, item),
            ...(undo || !current ? {} : { rejected: put(b.rejected, patchOf(item)), reason }),
          }));
          if (undo && current && shownKey() === key) useMatchdayStore.setState({ error: reason });
        }
      }
    }
  });
// PostgrestError 는 버전에 따라 Error 가 아닌 평범한 객체라 message 만 본다
const messageOf = (err: unknown, fallback: string) => (err as { message?: string } | null)?.message || fallback;

/** 거절됐던 것 중 서버 기록이 이미 그렇게 된 것(누가 대신 기록·취소함)은 뺀다 */
const unresolved = (l: Local, on: Rows): Local => ({
  goals: l.goals.filter((g) => !on.goals.some((x) => x.id === g.id)),
  quarters: l.quarters.filter((q) => !on.quarters.some((x) => x.quarter === q.quarter)),
  mvpVotes: l.mvpVotes.filter((v) => !on.mvpVotes.some((x) => x.voter_id === v.voter_id && x.candidate_id === v.candidate_id)),
  checkins: l.checkins.filter((c) => !on.checkins.some((x) => x.team_member_id === c.team_member_id)),
  removedGoals: l.removedGoals.filter((id) => on.goals.some((x) => x.id === id)),
  removedCheckins: l.removedCheckins.filter((id) => on.checkins.some((x) => x.team_member_id === id)),
});

/** 지금 화면에 뜬 경기의 보관 키 */
const shownKey = (): string | null => {
  const s: State = useMatchdayStore.getState();
  const userId = currentUser();
  return userId && s.teamId && s.matchId ? localKey(userId, s.teamId, s.matchId) : null;
};
/** 지금 사용자의, 화면에 없는 경기들 */
const otherKeys = () => [...boxes.keys()].filter((k) => k.startsWith(`${LOCAL_PREFIX}${currentUser()}:`) && k !== shownKey());
const countElsewhere = () => otherKeys().reduce((n, k) => n + sizeOf(boxOf(k).rejected), 0);
const showDevice = () => {
  const device = deviceState();
  if (useMatchdayStore.getState().device !== device) useMatchdayStore.setState({ device });
};
/** 보관함을 화면에 비춘다 — 거절된 기록 안내는 무엇을 하든 남는다 */
const refresh = (key: string, more: Partial<State> = {}) => {
  showDevice();
  if (key !== shownKey()) {
    if (useMatchdayStore.getState().stuckElsewhere !== countElsewhere()) useMatchdayStore.setState({ stuckElsewhere: countElsewhere() });
    return;
  }
  const b = boxOf(key);
  useMatchdayStore.setState({ ...view(b), stuckElsewhere: countElsewhere(), ...more, error: more.error ?? stuckMessage(b) });
};

export const useMatchdayStore = create<State>((set, get) => {
  /** 요청을 시작한 사용자·팀·경기가 아직 화면에 떠 있는지 — 계정·팀 전환 뒤 늦게 온 응답이 새 화면을 덮지 않게 */
  const still = (userId: string, teamId: string, matchId: string) =>
    currentUser() === userId && team()?.team.id === teamId && get().matchId === matchId;

  /** 변경 하나를 보관함에 넣고 바로 올린다. 이미 기기 안 기록 모드면 넣기만 한다(다음 load·flush 가 올린다) */
  const write = async (teamId: string, matchId: string, patch: Partial<Local>) => {
    const userId = currentUser();
    if (!userId) return;
    const key = localKey(userId, teamId, matchId);
    const tokens = itemsOf(put(NONE, patch)).map(tokenOf);
    tokens.forEach((t) => fresh.add(t));
    set({ error: stuckMessage(boxOf(key)) });
    const saved = change(key, (b) => ({ ...b, pending: put(b.pending, patch), rejected: without(b.rejected, patch) }));
    try {
      if (get().available !== false) {
        const failed = await drain(userId, key);
        if (failed) throw failed;
      }
    } catch (err) {
      if (still(userId, teamId, matchId)) refresh(key, { available: false, noTables: err instanceof RecordsUnavailableError });
    } finally {
      tokens.forEach((t) => fresh.delete(t));
    }
    await saved; // 서버에 못 올렸으면 기기 저장이 끝나야 끝난 것이다
  };

  /** 득점·쿼터는 팀장만 적는다. 기록하던 중 팀원이 됐으면 새로 받지 않고 알린다 — 서버도 거절한다 */
  const notAdmin = () => {
    if (team()?.role === 'admin') return false;
    set({ error: '이제 팀장이 아니라서 기록하지 않았어요' });
    return true;
  };

  /** 조회 순번 — 먼저 보낸 조회가 늦게 끝나면 더 새 조회 결과를 덮지 않게 버린다 */
  let sent = 0;
  let applied = 0;

  return {
    teamId: null,
    stuckElsewhere: 0,
    device: 'saved',
    ...EMPTY,

    load: async (matchId) => {
      const teamId = team()?.team.id;
      const userId = currentUser();
      if (!teamId || !userId) return false;
      const key = localKey(userId, teamId, matchId);
      if (get().matchId !== matchId) {
        const b = boxOf(key);
        if (b.seen && !sizeOf(b.pending) && !sizeOf(b.rejected)) boxes.set(key, { ...b, seen: undefined }); // 예전에 봤던 기록을 최신인 것처럼 보이지 않게
        set({ ...EMPTY, teamId, matchId });
      }
      await open(key);
      if (!still(userId, teamId, matchId)) return false;
      const unsent = () => sizeOf(boxOf(key).pending) > 0;
      // 못 올린 기록이 있으면 먼저 보여 준다 → 올리는 동안의 변경은 보관함에 쌓여 아래에서 함께 올라간다
      if (get().available === null) refresh(key, unsent() ? { available: false } : {});
      let turn = 0;
      try {
        for (;;) {
          turn = 0;
          const failed = await drain(userId, key);
          if (!still(userId, teamId, matchId)) return false;
          const at = editsOf(key);
          turn = ++sent;
          const [records, memberRecords] = await Promise.all([fetchMatchRecords(matchId), fetchMemberRecords(teamId)]);
          if (!still(userId, teamId, matchId)) return false;
          // 그 사이 바뀐 기록이 있으면 옛 조회 결과로 덮지 않는다. 기기 안 기록 모드에서 쌓인 변경은 다시 올린다
          if (editsOf(key) !== at || (!failed && get().available === false && unsent())) continue;
          if (turn < applied) return true; // 더 새 조회가 이미 들어갔다
          applied = turn;
          void change(key, (b) => ({ ...b, seen: records, rejected: unresolved(b.rejected, records) }));
          refresh(key, {
            memberRecords,
            available: !failed,
            noTables: false,
            ...(failed ? { error: `기록을 서버에 올리지 못했어요: ${failed.message}` } : {}),
          });
          return true;
        }
      } catch (err) {
        if (!still(userId, teamId, matchId) || (turn > 0 && turn < applied)) return false;
        const missing = err instanceof RecordsUnavailableError;
        // 테이블 없음, 또는 못 올린 기록이 있음 → 지우지 않고 기기 안 기록 모드로 (다시 시도 가능)
        if (missing || get().available === false || unsent())
          refresh(key, { available: false, noTables: missing, error: missing ? null : `기록을 서버에 올리지 못했어요: ${messageOf(err, '알 수 없는 오류')}` });
        else set({ error: messageOf(err, '기록을 불러오지 못했어요.') });
        return false;
      }
    },

    retry: async () => {
      const matchId = get().matchId;
      const shown = shownKey();
      if (!matchId || !shown) return;
      const requeue = (key: string) => change(key, (b) => ({ ...b, pending: put(b.rejected, b.pending), rejected: NONE, reason: '' }));
      const others = otherKeys().filter((k) => sizeOf(boxOf(k).rejected));
      others.forEach((k) => void requeue(k));
      if (sizeOf(boxOf(shown).rejected)) void requeue(shown);
      set({ error: null });
      if (others.length) void (flushing ?? Promise.resolve()).then(flushStoredRecords);
      await get().load(matchId);
    },

    discard: async (goalId) => {
      const key = shownKey();
      if (key) await change(key, (b) => (goalId ? { ...b, rejected: without(b.rejected, { removedGoals: [goalId] }) } : { ...b, rejected: NONE, reason: '' }));
    },

    addGoal: async (g) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId || notAdmin()) return;
      const row: GoalRow = {
        id: uuid(),
        match_id: matchId,
        quarter: g.quarter,
        side: g.side,
        scorer_id: g.scorerId,
        assist_id: g.assistId,
        created_at: now(),
      };
      await write(t.team.id, matchId, { goals: [row] });
    },

    removeGoal: async (goalId) => {
      const t = team();
      const matchId = get().matchId;
      const key = shownKey();
      if (!t || !matchId || !key || !get().goals.some((x) => x.id === goalId)) return;
      const b = boxOf(key);
      // 서버가 거절해 이 기기에만 있는 골 — 지울 것이 서버에 없다
      if (b.rejected.goals.some((x) => x.id === goalId) && ![...(b.seen?.goals ?? []), ...b.pending.goals].some((x) => x.id === goalId))
        return change(key, (x) => ({ ...x, rejected: without(x.rejected, { removedGoals: [goalId] }) }));
      if (notAdmin()) return;
      // 아직 저장 중인 골이면 그 저장이 끝난 뒤 삭제 차례가 온다
      await write(t.team.id, matchId, { removedGoals: [goalId] });
    },

    endQuarter: async (quarter) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId || notAdmin()) return;
      await write(t.team.id, matchId, { quarters: [{ match_id: matchId, quarter, ended_at: now() }] });
    },

    toggleCheckin: async (teamMemberId) => {
      const t = team();
      const matchId = get().matchId;
      const key = shownKey();
      if (!t || !matchId || !key) return;
      const was = get().checkins.some((c) => c.team_member_id === teamMemberId);
      const mine = (c: CheckinRow) => c.team_member_id === teamMemberId;
      const b = boxOf(key);
      if (was && b.rejected.checkins.some(mine) && !b.seen?.checkins.some(mine) && !b.pending.checkins.some(mine))
        return change(key, (x) => ({ ...x, rejected: without(x.rejected, { removedCheckins: [teamMemberId] }) }));
      await write(
        t.team.id,
        matchId,
        was ? { removedCheckins: [teamMemberId] } : { checkins: [{ match_id: matchId, team_id: t.team.id, team_member_id: teamMemberId, checked_in_at: now() }] }
      );
    },

    voteMvp: async (candidateId) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId || candidateId === t.membershipId) return;
      await write(t.team.id, matchId, {
        mvpVotes: [{ match_id: matchId, team_id: t.team.id, voter_id: t.membershipId, candidate_id: candidateId, updated_at: now() }],
      });
    },
  };
});

let flushing: Promise<void> | null = null;
/**
 * 지금 로그인한 사용자가 기기에 보관한 모든 팀·경기 기록을 서버로 올린다 (앱 시작·팀 확정·매치데이 진입 때).
 * 지난 경기·다른 경기를 보고 있어도 보관 기록이 영구히 남지 않게.
 * 화면에 뜬 경기는 load()/retry() 가 맡는다. 테이블이 아직 없거나 계정이 바뀌면 멈추고, 그 밖의 실패는 그 기록만 남겨 다음 기회에 다시 올린다.
 */
export const flushStoredRecords = (): Promise<void> => {
  const userId = currentUser();
  if (!userId) return Promise.resolve();
  if (flushing) return flushing;
  const run: Promise<void> = (async () => {
    try {
      const mine = (k: string) => k.startsWith(`${LOCAL_PREFIX}${userId}:`);
      for (const key of [...unsaved.keys()].filter(mine)) await persist(key); // 못 했던 기기 저장부터 다시
      const stored = await inStorage(() => AsyncStorage.getAllKeys()).catch(() => []);
      const keys = [...new Set([...stored, ...unsaved.keys()])].filter(mine); // 기기에 못 쓴 기록은 메모리에만 있다
      for (const key of keys) {
        if (key === shownKey()) continue;
        try {
          await drain(userId, key);
        } catch (err) {
          if (err instanceof RecordsUnavailableError || err instanceof AccountChangedError) return;
        }
      }
    } catch {
      // 저장소 읽기 실패 — 다음 진입 때 다시
    }
  })().finally(() => {
    if (currentUser() === userId) useMatchdayStore.setState({ stuckElsewhere: countElsewhere(), device: deviceState() });
    if (flushing === run) flushing = null;
  });
  return (flushing = run);
};

// 로그인한 사용자가 바뀌면 이전 계정 기록을 화면에서 비운다. 진행 중이던 이전 계정 flush 는 새 계정 flush 를 막지 않게 놓아 준다(스스로 멈춘다)
useAuthStore.subscribe((s, prev) => {
  if (s.session?.user.id === prev.session?.user.id) return;
  flushing = null;
  useMatchdayStore.setState({ teamId: null, stuckElsewhere: 0, device: deviceState(), ...EMPTY });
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
