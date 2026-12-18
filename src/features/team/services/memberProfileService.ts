// src/features/team/services/memberProfileService.ts
// 명단 시트 / 팀 분배가 필요한 멤버 필드(position, attendanceRate, role, skillLevel)를
// 한 번에 가져온다. team_members + team_member_stats 뷰를 조인.
import { supabase } from '../../../lib/supabase';
import type { SkillLevel } from '../../../types/database';

export interface MemberProfile {
  id: string; // team_members.id
  userId: string;
  name: string;
  role: 'admin' | 'member';
  position: string | null;
  /** 1 하 / 2 중 / 3 상 — 총무가 설정 */
  skillLevel: SkillLevel;
  /** team_member_stats 뷰에서 계산 (투표 이력 없으면 null) */
  attendanceRate: number | null;
}

export async function fetchMemberProfiles(teamId: string): Promise<MemberProfile[]> {
  const { data, error } = await supabase
    .from('team_members')
    .select(
      `id, user_id, role, position, skill_level,
       profiles ( display_name ),
       team_member_stats ( attendance_rate )`
    )
    .eq('team_id', teamId)
    .order('role', { ascending: true });

  if (error) throw error;

  return (data ?? []).map((m: any) => ({
    id: m.id,
    userId: m.user_id,
    name: m.profiles?.display_name ?? '멤버',
    role: m.role,
    position: m.position,
    skillLevel: (m.skill_level ?? 2) as SkillLevel,
    attendanceRate: m.team_member_stats?.attendance_rate ?? null,
  }));
}

/** 총무가 실력 레벨을 바꿀 때 */
export async function updateSkillLevel(teamMemberId: string, level: SkillLevel) {
  const { error } = await supabase.from('team_members').update({ skill_level: level }).eq('id', teamMemberId);
  if (error) throw error;
}

export const SKILL_LABEL: Record<SkillLevel, string> = { 3: '상', 2: '중', 1: '하' };
