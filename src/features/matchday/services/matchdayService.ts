// src/features/matchday/services/matchdayService.ts
// 매치데이 기록(체크인·득점·쿼터·MVP) 읽기/쓰기. 서버: supabase/migrations/20261220000100_matchday_records.sql
// 마이그레이션 전 서버에서는 테이블이 없다 → RecordsUnavailableError 로 알려 주고, 스토어는 기기 안 기록으로 계속 동작한다.
import { supabase } from '../../../lib/supabase';
import type { Database } from '../../../types/database';

type T = Database['public']['Tables'];
export type GoalRow = T['match_goals']['Row'];
export type QuarterRow = T['match_quarters']['Row'];
export type MvpVoteRow = T['match_mvp_votes']['Row'];
export type CheckinRow = T['match_checkins']['Row'];
export type MemberRecord = Database['public']['Views']['member_match_records']['Row'];

export class RecordsUnavailableError extends Error {
  constructor() {
    super('기록 저장은 서버 업데이트 후 사용할 수 있어요');
  }
}

/** 테이블/뷰가 아직 없는 서버 (PostgREST 스키마 캐시에 없음 · Postgres undefined_table) */
export function isMissingTable(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  return e.code === 'PGRST205' || e.code === '42P01' || /could not find the table|does not exist/i.test(e.message ?? '');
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

/** 응답이 없는 쓰기를 끊는 시간 — 멈춘 요청 하나가 뒤의 업로드를 막지 않게 */
const WRITE_TIMEOUT_MS = 15_000;

type Pinnable = { setHeader(name: string, value: string): unknown; abortSignal(signal: AbortSignal): unknown };
/**
 * 쓰기는 모두 이 함수를 거친다: 지금 세션이 userId 일 때만, 그 사용자의 토큰을 요청에 박아서 보낸다.
 * 확인 직후 계정이 바뀌어도 새 계정 토큰으로는 나가지 않는다 (supabase-js 는 이미 있는 Authorization 을 덮지 않는다).
 */
async function writeAs<R extends { error: unknown }>(
  userId: string,
  build: (pin: <B extends Pinnable>(b: B) => B) => PromiseLike<R>
): Promise<R> {
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctl.abort();
      reject(new Error('서버 응답이 없어요'));
    }, WRITE_TIMEOUT_MS);
  });
  const request = async () => {
    const session = (await supabase.auth.getSession()).data.session;
    if (session?.user.id !== userId) throw new AccountChangedError();
    if (ctl.signal.aborted) throw new Error('서버 응답이 없어요'); // 이미 포기한 요청을 늦게 보내지 않는다
    return build((b) => {
      b.setHeader('Authorization', `Bearer ${session.access_token}`);
      b.abortSignal(ctl.signal);
      return b;
    });
  };
  try {
    const res = await Promise.race([request(), timeout]);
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
}

export async function fetchMatchRecords(matchId: string): Promise<MatchRecords> {
  const [g, q, v, c] = await Promise.all([
    supabase.from('match_goals').select('*').eq('match_id', matchId).order('created_at', { ascending: true }),
    supabase.from('match_quarters').select('*').eq('match_id', matchId).order('quarter', { ascending: true }),
    supabase.from('match_mvp_votes').select('*').eq('match_id', matchId),
    supabase.from('match_checkins').select('*').eq('match_id', matchId),
  ]);
  [g.error, q.error, v.error, c.error].forEach(check);
  return { goals: g.data ?? [], quarters: q.data ?? [], mvpVotes: v.data ?? [], checkins: c.data ?? [] };
}

export async function fetchMemberRecords(teamId: string): Promise<MemberRecord[]> {
  const { data, error } = await supabase.from('member_match_records').select('*').eq('team_id', teamId);
  check(error);
  return data ?? [];
}

export async function insertGoal(userId: string, input: T['match_goals']['Insert']): Promise<GoalRow> {
  const { data } = await writeAs(userId, (pin) => pin(supabase.from('match_goals').insert(input).select('*')).single());
  return data!;
}

/** 기기에 보관했던 골 올리기 — 같은 id 가 이미 있으면 건너뛴다(재시도해도 두 번 안 들어감) */
export async function uploadGoal(userId: string, input: T['match_goals']['Insert']) {
  await writeAs(userId, (pin) => pin(supabase.from('match_goals').upsert(input, { onConflict: 'id', ignoreDuplicates: true })));
}

export async function deleteGoal(userId: string, goalId: string) {
  await writeAs(userId, (pin) => pin(supabase.from('match_goals').delete().eq('id', goalId)));
}

export async function saveQuarter(userId: string, input: T['match_quarters']['Insert']) {
  await writeAs(userId, (pin) => pin(supabase.from('match_quarters').upsert(input, { onConflict: 'match_id,quarter' })));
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
