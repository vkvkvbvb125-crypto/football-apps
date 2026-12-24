// src/features/team/services/teamSettingsService.ts
// 팀 설정(team_settings) 중 앱이 쓰는 것: 정기 경기 기본값과 입금 계좌. 팀당 한 행 (없으면 아직 설정 안 한 것).
// 회비 방식·게스트·가입 승인 칸도 표에 있지만 읽어서 쓰는 곳이 없어 화면에서 뺐다. 저장된 값은 건드리지 않는다.
import { supabase } from '../../../lib/supabase';

export interface TeamSettings {
  defaultWeekdays: number[];
  /** 'HH:MM:SS' */
  defaultTime: string | null;
  defaultCapacity: number;
}

/** 아직 한 번도 설정 안 한 팀은 null — 화면에서 기본값으로 처리 */
export async function fetchTeamSettings(teamId: string): Promise<TeamSettings | null> {
  const { data, error } = await supabase
    .from('team_settings')
    .select('default_weekdays, default_time, default_capacity')
    .eq('team_id', teamId)
    .maybeSingle();
  if (error) throw error;
  return data && { defaultWeekdays: data.default_weekdays, defaultTime: data.default_time, defaultCapacity: data.default_capacity };
}

/** 아직 만들지 않은 표를 물었을 때의 오류 (PostgREST · Postgres) */
export const missingTable = (error: { code?: string } | null) => error?.code === 'PGRST205' || error?.code === '42P01';

/** 팀 입금 계좌(팀장만 부른다). 계좌만 따로 둔 표(team_accounts)를 먼저 보고, 아직 없는 서버면 팀 설정에서 읽는다 */
export async function fetchTeamAccount(teamId: string) {
  const columns = 'bank_name, account_no, account_holder';
  let { data, error } = await supabase.from('team_accounts' as 'team_settings').select(columns).eq('team_id', teamId).maybeSingle();
  if (missingTable(error)) ({ data, error } = await supabase.from('team_settings').select(columns).eq('team_id', teamId).maybeSingle());
  if (error) throw error;
  return data?.bank_name && data.account_no && data.account_holder ? { bankName: data.bank_name, accountNo: data.account_no, accountHolder: data.account_holder } : null;
}

/** 준 값만 바꾼다 (undefined 는 요청에 실리지 않는다) */
export async function upsertTeamSettings(teamId: string, patch: Partial<TeamSettings & { bankName: string; accountNo: string; accountHolder: string }>) {
  const { error } = await supabase.from('team_settings').upsert({
    team_id: teamId,
    default_weekdays: patch.defaultWeekdays,
    default_time: patch.defaultTime,
    default_capacity: patch.defaultCapacity,
    bank_name: patch.bankName,
    account_no: patch.accountNo,
    account_holder: patch.accountHolder,
  });
  if (error) throw error;
}
