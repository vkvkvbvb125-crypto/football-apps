// src/features/matchday/services/matchdayService.ts
// 매치데이 기록(체크인·득점·쿼터·MVP) 읽기/쓰기. 서버: supabase/migrations/20261221000200_matchday_records.sql
// 득점·점수·누적은 경기 기록 표(20261220000200_match_records.sql)를 같이 쓴다: 쿼터 = match_games.game_no, 편 = group_label, 점수 = match_game_scores.
// 마이그레이션 전 서버에서는 테이블·함수가 없다 → RecordsUnavailableError 로 알려 주고, 스토어는 기기 안 기록으로 계속 동작한다.
import { supabase } from '../../../lib/supabase';
import type { Database } from '../../../types/database';

type T = Database['public']['Tables'];
/** 화면·기기 보관용 골 하나 (match_goals + 그 판의 match_id·game_no) */
export interface GoalRow {
  /** 앱이 만든 id — 기기에 보관했다가 다시 올려도 같은 골이 두 번 들어가지 않게 */
  id: string;
  match_id: string;
  quarter: number;
  /** 자체전 'A'~'E', 대외전 'US'/'OPP' */
  side: string;
  scorer_id: string | null;
  assist_id: string | null;
  created_at: string;
  /** 매치데이 밖에서 넣은 기록에만 있다 */
  scorer_guest?: string | null;
  assist_guest?: string | null;
  own_goal?: boolean;
}
/** 종료한 쿼터 (match_games 중 ended_at 이 있는 판) */
export interface QuarterRow {
  match_id: string;
  quarter: number;
  ended_at: string;
}
export type MvpVoteRow = T['match_mvp_votes']['Row'];
export type CheckinRow = T['match_checkins']['Row'];
export type MemberRecord = Database['public']['Views']['team_member_records']['Row'];

export class RecordsUnavailableError extends Error {
  constructor() {
    super('기록 저장은 서버 업데이트 후 사용할 수 있어요');
  }
}

/** 테이블/뷰/함수가 아직 없는 서버 (PostgREST 스키마 캐시에 없음 · Postgres undefined_*) */
export function isMissingTable(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  return ['PGRST205', 'PGRST202', '42P01'].includes(e.code ?? '') || /could not find the (table|function)|does not exist/i.test(e.message ?? '');
}

function check(error: unknown) {
  if (!error) return;
  if (isMissingTable(error)) throw new RecordsUnavailableError();
  throw error;
}

/** 기록을 만든 사용자가 더는 로그인해 있지 않다 (로그아웃·계정 전환) */
export class AccountChangedError extends Error {
  constructor() {
    super('로그인한 계정이 바뀌어 기록을 올리지 않았어요');
  }
}

/** 서버에 닿지 못했거나 서버가 처리하지 못했다 — 거절이 아니므로 기록을 보관했다가 다시 보낸다 */
export class ConnectionError extends Error {
  /** 서버까지는 닿았다 — 이 요청만의 문제일 수 있으니 다른 기록은 계속 보내 본다 */
  reached: boolean;
  constructor(reached = false) {
    super(reached ? '서버가 응답을 처리하지 못했어요' : '서버에 연결하지 못했어요');
    this.reached = reached;
  }
}

/** 응답이 없는 쓰기를 끊는 시간 — 멈춘 요청 하나가 뒤의 업로드를 막지 않게 */
const WRITE_TIMEOUT_MS = 15_000;

type Pinnable = { setHeader(name: string, value: string): unknown; abortSignal(signal: AbortSignal): unknown };
/**
 * 쓰기는 모두 이 함수를 거친다: 지금 세션이 userId 일 때만, 그 사용자의 토큰을 요청에 박아서 보낸다.
 * 확인 직후 계정이 바뀌어도 새 계정 토큰으로는 나가지 않는다 (supabase-js 는 이미 있는 Authorization 을 덮지 않는다).
 */
async function writeAs<R extends { error: unknown; status?: number }>(
  userId: string,
  build: (pin: <B extends Pinnable>(b: B) => B) => PromiseLike<R>
): Promise<R> {
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctl.abort();
      reject(new ConnectionError());
    }, WRITE_TIMEOUT_MS);
  });
  const request = async () => {
    const { data, error } = await supabase.auth.getSession();
    const session = data.session;
    if (!session && error) throw new ConnectionError(); // 토큰 갱신이 통신 문제로 실패 — 로그아웃한 것이 아니다
    if (session?.user.id !== userId) throw new AccountChangedError();
    if (ctl.signal.aborted) throw new ConnectionError(); // 이미 포기한 요청을 늦게 보내지 않는다
    return build((b) => {
      b.setHeader('Authorization', `Bearer ${session.access_token}`);
      b.abortSignal(ctl.signal);
      return b;
    });
  };
  try {
    const res = await Promise.race([request(), timeout]);
    // status 0 = 요청이 서버에 닿지 못함(supabase-js), 5xx = 서버 장애, 401·408·429 = 토큰 만료·시간 초과·요청 몰림 → 확정된 거절이 아니다
    const status = res.status ?? 200;
    if (res.error && !isMissingTable(res.error) && (status === 0 || status >= 500 || [401, 408, 429].includes(status))) throw new ConnectionError(status !== 0);
    check(res.error);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

export interface MatchRecords {
  goals: GoalRow[];
  quarters: QuarterRow[];
  mvpVotes: MvpVoteRow[];
  checkins: CheckinRow[];
  /** 편별로 점수(match_game_scores)에는 있지만 골 기록에는 없는 만큼 — 득점자 없이 점수만 적은 경기도 점수가 맞게 */
  unlisted: Record<string, number>;
}

export async function fetchMatchRecords(matchId: string): Promise<MatchRecords> {
  const [g, v, c] = await Promise.all([
    supabase
      .from('match_games')
      .select('game_no, ended_at, match_game_scores(group_label, score), match_goals(*)')
      .eq('match_id', matchId)
      .order('game_no', { ascending: true }),
    supabase.from('match_mvp_votes').select('*').eq('match_id', matchId),
    supabase.from('match_checkins').select('*').eq('match_id', matchId),
  ]);
  [g.error, v.error, c.error].forEach(check);
  const games = g.data ?? [];
  const unlisted: Record<string, number> = {};
  const add = (side: string, n: number) => (unlisted[side] = (unlisted[side] ?? 0) + n);
  games.forEach((x) => {
    x.match_game_scores.forEach((s) => add(s.group_label, s.score));
    x.match_goals.forEach((s) => add(s.group_label, -1));
  });
  return {
    goals: games
      .flatMap((x) =>
        x.match_goals.map((s) => ({
          id: s.id, match_id: matchId, quarter: x.game_no, side: s.group_label,
          scorer_id: s.scorer_member_id, assist_id: s.assist_member_id, created_at: s.created_at,
          scorer_guest: s.scorer_guest_name, assist_guest: s.assist_guest_name, own_goal: s.is_own_goal,
        }))
      )
      .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    quarters: games.flatMap((x) => (x.ended_at ? [{ match_id: matchId, quarter: x.game_no, ended_at: x.ended_at }] : [])),
    mvpVotes: v.data ?? [],
    checkins: c.data ?? [],
    unlisted,
  };
}

export async function fetchMemberRecords(teamId: string): Promise<MemberRecord[]> {
  const { data, error } = await supabase.from('team_member_records').select('*').eq('team_id', teamId);
  check(error);
  return data ?? [];
}

/** 골 저장 + 점수 +1 (서버 함수 하나). 같은 id 가 이미 있으면 아무것도 더하지 않는다 — 바로 저장·보관 기록 올리기 공용. 이미 취소한 골이면 null */
export async function recordGoal(userId: string, g: GoalRow): Promise<{ id: string; created_at: string } | null> {
  const { data } = await writeAs(userId, (pin) =>
    pin(
      supabase.rpc('record_match_goal', {
        p_id: g.id, p_match_id: g.match_id, p_game_no: g.quarter, p_group_label: g.side,
        p_scorer_member_id: g.scorer_id, p_assist_member_id: g.assist_id, p_created_at: g.created_at,
      })
    )
  );
  return data?.id ? data : null; // 이미 취소한 골이면 서버가 빈 행을 준다
}

/** 골 취소 + 점수 -1. 취소한 id 는 서버가 기억해, 보관본이 늦게 다시 올라와도 되살아나지 않는다 */
export async function deleteGoal(userId: string, matchId: string, goalId: string) {
  await writeAs(userId, (pin) => pin(supabase.rpc('remove_match_goal', { p_id: goalId, p_match_id: matchId })));
}

export async function saveQuarter(userId: string, q: QuarterRow) {
  await writeAs(userId, (pin) => pin(supabase.rpc('end_match_game', { p_match_id: q.match_id, p_game_no: q.quarter, p_ended_at: q.ended_at })));
}

export async function setCheckin(userId: string, input: T['match_checkins']['Insert'], on: boolean) {
  await writeAs(userId, (pin) =>
    on
      ? pin(supabase.from('match_checkins').upsert(input, { onConflict: 'match_id,team_member_id', ignoreDuplicates: true })) // 수정 정책 없음 → 이미 있으면 그대로
      : pin(supabase.from('match_checkins').delete().eq('match_id', input.match_id).eq('team_member_id', input.team_member_id))
  );
}

export async function castMvpVote(userId: string, input: T['match_mvp_votes']['Insert']) {
  await writeAs(userId, (pin) =>
    pin(supabase.from('match_mvp_votes').upsert({ ...input, updated_at: new Date().toISOString() }, { onConflict: 'match_id,voter_id' }))
  );
}
