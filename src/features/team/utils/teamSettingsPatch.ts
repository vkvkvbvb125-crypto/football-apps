// src/features/team/utils/teamSettingsPatch.ts
// 팀 설정 저장 payload를 만드는 순수 로직. supabase를 안 물어서 그대로 테스트된다.
// scripts/settingswipe.check.ts가 여기를 검사한다.
import type { Database, FeeMode } from '../../../types/database';

type Insert = Database['public']['Tables']['team_settings']['Insert'];

export interface TeamSettings {
  teamId: string;
  defaultWeekdays: number[];
  defaultTime: string | null;
  defaultVenueId: string | null;
  defaultCapacity: number;
  feeMode: FeeMode;
  defaultFee: number | null;
  bankName: string | null;
  accountNo: string | null;
  accountHolder: string | null;
  guestAllowed: boolean;
  guestFee: number | null;
  joinApprovalRequired: boolean;
}


const COLUMN: Record<keyof Omit<TeamSettings, 'teamId'>, string> = {
  defaultWeekdays: 'default_weekdays',
  defaultTime: 'default_time',
  defaultVenueId: 'default_venue_id',
  defaultCapacity: 'default_capacity',
  feeMode: 'fee_mode',
  defaultFee: 'default_fee',
  bankName: 'bank_name',
  accountNo: 'account_no',
  accountHolder: 'account_holder',
  guestAllowed: 'guest_allowed',
  guestFee: 'guest_fee',
  joinApprovalRequired: 'join_approval_required',
};

/** DB는 "20:00:00", 폼은 "20:00" — 비교 전에 맞춰둔다 */
export const hhmm = (t: string | null) => t?.slice(0, 5) ?? null;

/** 배열은 참조가 아니라 내용으로 비교한다 (요일) */
function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => v === b[i]);
  return a === b;
}

/**
 * 폼의 현재 값에서 실제로 바뀐 칸만 골라낸다.
 * base가 null이면(아직 설정 안 한 팀) 전부 — 덮어쓸 값이 없다.
 */
export function diffSettings(
  next: Partial<Omit<TeamSettings, 'teamId'>>,
  base: TeamSettings | null
): Partial<Omit<TeamSettings, 'teamId'>> {
  if (!base) return next;
  /*
    ⚠ **이 캐스팅은 왜 필요한가.** `Object.entries`가 키를 `string`으로 넓히므로
      `base[k]`를 타입으로 좁힐 수가 없다 — `TeamSettings`에 인덱스 시그니처가 없고,
      넣으면 **오타 난 키도 통과**하게 되어 더 나빠진다.
      여기서 끄는 것은 **한 줄의 인덱싱**뿐이고, 들어오고 나가는 타입은
      `Partial<Omit<TeamSettings,'teamId'>>`로 그대로 지켜진다.
    ⚠ 2026-10-03에 「타입을 끄는 자리」를 전수로 세면서 남긴 줄이다.
      같은 훑기에서 `screenshotFixtures`의 `as never` 일곱이 **값을 통째로 가리고**
      있던 것과 성격이 다르다 — 저쪽은 데이터가, 이쪽은 인덱싱 한 번이 대상이다.
  */
  return Object.fromEntries(
    Object.entries(next).filter(([k, v]) => !same(v, (base as unknown as Record<string, unknown>)[k]))
  );
}

/** upsert에 실제로 실릴 payload. 여기 없는 칸은 DB 값이 그대로 남는다. */
export function settingsToRow(teamId: string, patch: Partial<Omit<TeamSettings, 'teamId'>>): Insert {
  const row: Insert = { team_id: teamId };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const column = COLUMN[key as keyof typeof COLUMN];
    if (column) (row as Record<string, unknown>)[column] = value;
  }
  return row;
}

