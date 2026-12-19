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

export async function insertGoal(input: T['match_goals']['Insert']): Promise<GoalRow> {
  const { data, error } = await supabase.from('match_goals').insert(input).select('*').single();
  check(error);
  return data!;
}

/** 기기에 보관했던 골 올리기 — 같은 id 가 이미 있으면 건너뛴다(재시도해도 두 번 안 들어감) */
export async function uploadGoal(input: T['match_goals']['Insert']) {
  const { error } = await supabase.from('match_goals').upsert(input, { onConflict: 'id', ignoreDuplicates: true });
  check(error);
}

export async function deleteGoal(goalId: string) {
  const { error } = await supabase.from('match_goals').delete().eq('id', goalId);
  check(error);
}

export async function saveQuarter(input: T['match_quarters']['Insert']) {
  const { error } = await supabase.from('match_quarters').upsert(input, { onConflict: 'match_id,quarter' });
  check(error);
}

export async function setCheckin(input: T['match_checkins']['Insert'], on: boolean) {
  const { error } = on
    ? await supabase.from('match_checkins').upsert(input, { onConflict: 'match_id,team_member_id', ignoreDuplicates: true }) // 수정 정책 없음 → 이미 있으면 그대로
    : await supabase.from('match_checkins').delete().eq('match_id', input.match_id).eq('team_member_id', input.team_member_id);
  check(error);
}

export async function castMvpVote(input: T['match_mvp_votes']['Insert']) {
  const { error } = await supabase
    .from('match_mvp_votes')
    .upsert({ ...input, updated_at: new Date().toISOString() }, { onConflict: 'match_id,voter_id' });
  check(error);
}
