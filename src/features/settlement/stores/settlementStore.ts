// src/features/settlement/stores/settlementStore.ts
// 정산 데이터 레이어 — settlements/settlement_shares 스키마 기반 (20260727 마이그레이션).
import { create } from 'zustand';
import { afterId, readAll } from '../../../lib/readAll';
import { supabase } from '../../../lib/supabase';
import { daysUntil } from '../../attendance/utils/matchWhen';
import { canSettleQuery } from '../../matchday/utils/matchday';
import { fetchTeamAccount, missingTable, upsertTeamSettings } from '../../team/services/teamSettingsService';
import { isActiveTeam, isTeamAdmin, onRoleChange, onTeamSwitch, useTeamStore } from '../../team/stores/teamStore';

export interface ShareRow {
  id: string;
  teamMemberId: string | null;
  guestName: string | null;
  name: string;
  amount: number;
  exempt: boolean;
  /** 멤버가 "입금했어요"를 눌렀는지 */
  markedPaid: boolean;
  /** 팀장이 확인했는지 — 진행률·필터의 기준 */
  paid: boolean;
  isMe?: boolean;
}

export interface Settlement {
  id: string;
  matchId: string;
  totalAmount: number;
  perPerson: number;
  surplus: number;
  memo: string | null;
  bankName: string | null;
  accountNo: string | null;
  accountHolder: string | null;
  status: 'open' | 'done' | 'skipped';
  createdAt: string;
  /** 총액에 들어 있는 예약 대관비 (null = 예약 기록과 연결 안 됨) */
  bookingFee: number | null;
  /** 팀장은 전원, 팀원은 자기 행만 (남의 납부 상태는 받지 않는다) */
  shares: ShareRow[];
}

export interface Account {
  bankName: string;
  accountNo: string;
  accountHolder: string;
}

export interface PendingMatch {
  matchId: string;
  label: string;
  attendCount: number;
  daysSince: number;
}

interface State {
  /** 아직 정산이 없는, 정산할 수 있는(canSettle) 최근 경기 */
  pendingMatches: PendingMatch[];
  /** '정산 없이 끝내기'한 경기 — 비용 내역(86)에서 뺀다 */
  skipped: string[];
  current: Settlement | null;
  /** 화면에 펼친 것 말고 아직 끝나지 않은 정산 — 새 정산을 만들어도 앞 정산이 사라지지 않게 */
  others: Settlement[];
  past: Settlement[];
  /** 팀에 등록한 입금 계좌. undefined = 아직 못 읽음, null = 등록 안 함 */
  account: Account | null | undefined;
  loading: boolean;
  loaded: boolean;
  error: string | null;

  load: (teamId: string, myMemberId: string) => Promise<void>;
  create: (input: {
    matchId: string;
    teamId: string;
    totalAmount: number;
    targets: { teamMemberId?: string; guestName?: string }[];
    exemptIds: string[];
    memo?: string;
    account: { bankName: string; accountNo: string; accountHolder: string };
    createdBy: string;
  }) => Promise<void>;
  skip: (matchId: string) => Promise<void>;
  /** 멤버: 입금했어요 */
  markPaid: (shareId: string, on: boolean) => Promise<void>;
  /** 팀장: 입금 확인 (여러 명 한 번에) */
  confirmPaid: (shareIds: string[]) => Promise<void>;
  /** 팀장: 잘못 누른 입금 확인을 되돌린다. 팀원이 보냈다고 알린 표시는 남아 '확인 대기'로 간다 */
  undoPaid: (settlementId: string, shareId: string) => Promise<void>;
  complete: (settlementId: string) => Promise<void>;
  /** 다른 진행 중 정산을 펼친다 */
  pick: (settlementId: string) => void;
  loadAccount: (teamId: string) => Promise<void>;
  /** 팀 설정의 계좌만 바꾼다 — 이미 만든 정산의 계좌는 그대로 */
  saveAccount: (teamId: string, account: Account) => Promise<void>;
}

/** 탭바 정산 숫자 — 팀장은 팀 전체 미납 몫, 팀원은 자기가 아직 안 낸 몫만 */
export function dueCount(s: Pick<State, 'current' | 'others'>, isAdmin: boolean) {
  return (s.current ? [s.current, ...s.others] : []).flatMap((x) => x.shares).filter((x) => !x.paid && !x.markedPaid && (isAdmin || x.isMe)).length;
}

/** 10원 단위 올림 + 차액 — utils/split.ts 에 있다 (순수 함수라 scripts/check-booking-split.ts 로 점검) */
export { headCount, splitAmount } from '../utils/split';

const mapShare = (r: any, myMemberId: string): ShareRow => ({
  id: r.id,
  teamMemberId: r.team_member_id,
  guestName: r.guest_name,
  name: r.guest_name ?? r.team_members?.profiles?.display_name ?? '알 수 없음',
  amount: r.amount,
  exempt: r.exempt,
  markedPaid: !!r.marked_paid_at,
  paid: !!r.confirmed_at,
  isMe: r.team_member_id === myMemberId,
});

const mapSettlement = (s: any, myMemberId: string): Settlement => ({
  id: s.id,
  matchId: s.match_id,
  totalAmount: s.total_amount,
  perPerson: s.per_person,
  surplus: s.surplus,
  memo: s.memo,
  bankName: s.bank_name,
  accountNo: s.account_no,
  accountHolder: s.account_holder,
  status: s.status,
  createdAt: s.created_at,
  bookingFee: s.booking_fee ?? null,
  shares: (s.settlement_shares ?? []).map((r: any) => mapShare(r, myMemberId)),
});

/** update 가 RLS 로 걸러져 0행이면 PostgREST 는 오류 없이 끝난다 — 성공처럼 화면만 바뀌지 않게 직접 확인 */
function assertUpdated(rows: unknown[] | null, expected: number) {
  if ((rows?.length ?? 0) < expected) throw new Error('권한이 없거나 이미 바뀐 정산이에요. 새로고침 후 다시 시도해주세요.');
}

// 팀장용. settlements 는 * — booking_fee 같은 새 컬럼이 마이그레이션 전 서버에 없어도 조회가 깨지지 않게
const ADMIN_SELECT = `
  *,
  settlement_shares (
    id, team_member_id, guest_name, amount, exempt,
    marked_paid_at, confirmed_at,
    team_members ( profiles ( display_name ) )
  )
`;
// 팀원용 — 계좌와 남의 납부 행은 요청하지 않는다. (앱이 안 물을 뿐 서버가 막는 것은 아니다: docs/server-approval)
const MEMBER_SELECT = `
  id, match_id, total_amount, per_person, surplus, memo, status, created_at,
  settlement_shares ( id, team_member_id, guest_name, amount, exempt, marked_paid_at, confirmed_at )
`;

/** 정산 계좌를 붙인다. 계좌만 따로 둔 표(settlement_accounts)를 먼저 보고, 아직 없는 서버면 정산 행에서 읽는다 */
async function withAccounts(rows: any[], wanted: any[]) {
  const ids = wanted.filter((s) => !s.account_no).map((s) => s.id);
  if (ids.length === 0) return;
  let { data, error }: { data: any[] | null; error: any } = await supabase
    .from('settlement_accounts' as 'settlements')
    .select('id:settlement_id, bank_name, account_no, account_holder' as '*')
    .in('settlement_id' as 'id', ids);
  if (missingTable(error)) ({ data, error } = await supabase.from('settlements').select('id, bank_name, account_no, account_holder').in('id', ids));
  if (error) throw error;
  for (const a of data ?? []) Object.assign(rows.find((s) => s.id === a.id) ?? {}, a);
}

// 마지막 load 요청만 반영한다 — 팀을 바꾼 뒤 늦게 도착한 이전 팀 응답이 새 팀 정산(계좌 포함)을 덮어쓰지 않게 (H-01)
let loadSeq = 0;
let loadedTeamId: string | null = null;
let accountSeq = 0;

const patchShares = (ids: string[], patch: Partial<ShareRow>) => (s: State) => {
  const fix = (x: Settlement) => ({ ...x, shares: x.shares.map((r) => (ids.includes(r.id) ? { ...r, ...patch } : r)) });
  return { current: s.current && fix(s.current), others: s.others.map(fix) };
};

/**
 * 보내는 중인 입금 표시·확인. 화면을 먼저 바꾸고, 실패하면 그 줄만 원래대로 되돌린다.
 * 답을 기다리는 줄은 다시 보내지 않는다. 저장이 끝나기 전에 떠난 조회(seq ≤ until)는 옛 값을 들고 오므로 그 위에 덧씌운다.
 * 점검: node scripts/check-optimistic.mjs
 */
const writing = new Map<string, { patch: Partial<ShareRow>; until: number; job?: Promise<void> }>();
const overlay = (seq: number) => (r: ShareRow): ShareRow => {
  const w = writing.get(r.id);
  if (w && seq > w.until) writing.delete(r.id);
  return w && seq <= w.until ? { ...r, ...w.patch } : r;
};
async function writeShares(asked: string[], patch: Partial<ShareRow>, column: object) {
  const going = asked.flatMap((id) => writing.get(id) ?? []).filter((w) => w.job);
  if (going.some((w) => JSON.stringify(w.patch) !== JSON.stringify(patch))) throw new Error('앞서 누른 것을 저장하고 있어요. 잠시 뒤 다시 눌러 주세요');
  const ids = asked.filter((id) => !writing.get(id)?.job);
  await Promise.all([...going.map((w) => w.job), ids.length > 0 && sendShares(ids, patch, column)]); // 이미 보낸 줄은 그 결과를 함께 기다린다
}
function sendShares(ids: string[], patch: Partial<ShareRow>, column: object) {
  const { current, others } = useSettlementStore.getState();
  const before = (current ? [current, ...others] : others).flatMap((s) => s.shares).filter((r) => ids.includes(r.id));
  const send = async () => {
    try {
      const { data, error } = await supabase.from('settlement_shares').update(column).in('id', ids).select('id');
      if (error) throw error;
      assertUpdated(data, ids.length);
      for (const id of ids) writing.set(id, { patch, until: loadSeq });
    } catch (e) {
      for (const id of ids) writing.delete(id);
      for (const { id, markedPaid, paid } of before) useSettlementStore.setState(patchShares([id], 'paid' in patch ? { paid } : { markedPaid }));
      throw e;
    }
  };
  useSettlementStore.setState(patchShares(ids, patch));
  const job = send();
  for (const id of ids) writing.set(id, { patch, until: Infinity, job });
  return job;
}

export const useSettlementStore = create<State>((set, get) => ({
  pendingMatches: [],
  skipped: [],
  current: null,
  others: [],
  past: [],
  account: undefined,
  loading: false,
  loaded: false,
  error: null,

  async load(teamId, myMemberId) {
    if (!isActiveTeam(teamId)) return;
    const seq = ++loadSeq;
    // 다른 팀으로 바뀌면 이전 팀 정산(계좌)을 즉시 비운다
    if (loadedTeamId !== teamId) set({ current: null, others: [], past: [], pendingMatches: [], skipped: [], loaded: false });
    loadedTeamId = teamId;
    set({ loading: true, error: null });
    try {
      const isAdmin = useTeamStore.getState().activeTeam?.role === 'admin';
      const settlements: any[] = await readAll((after, size) => {
        const query = supabase.from('settlements').select((isAdmin ? ADMIN_SELECT : MEMBER_SELECT) as '*', { count: 'exact' }).eq('team_id', teamId);
        if (!isAdmin) query.eq('settlement_shares.team_member_id' as 'id', myMemberId);
        return afterId(query, after).order('id').limit(size);
      });
      settlements.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      // 계좌가 필요한 것만: 팀장은 진행 중인 정산과 (새 정산에 제안할) 가장 최근 지난 정산, 팀원은 진행 중이고 자기가 낼 정산
      const openRows = settlements.filter((s) => s.status === 'open');
      const lastDone = settlements.find((s) => s.status === 'done');
      await withAccounts(settlements, isAdmin ? [...openRows, ...(lastDone ? [lastDone] : [])] : openRows.filter((s) => s.settlement_shares?.length > 0));

      const mapped = settlements.map((s) => mapSettlement(s, myMemberId));
      if (seq === loadSeq) for (const s of mapped) s.shares = s.shares.map(overlay(seq)); // 보내는 중인 입금 표시를 옛 값으로 덮지 않게
      const open = mapped.filter((s) => s.status === 'open');
      const past = mapped.filter((s) => s.status === 'done');

      // 정산이 없는 종료 경기 = 미등록 카드
      const settledIds = new Set(mapped.map((s) => s.matchId));
      const { data: finished, error: matchesError } = isAdmin
        ? await supabase
            .from('matches')
            .select('id, match_date, location, attendance_votes ( status )')
            .eq('team_id', teamId)
            .or(canSettleQuery(Date.now()))
            .order('match_date', { ascending: false })
            .limit(5)
        : { data: [], error: null };
      if (matchesError) throw matchesError; // 못 읽은 것을 '정산할 경기 없음'으로 보이지 않게

      const pendingMatches: PendingMatch[] = (finished ?? [])
        .filter((m: any) => !settledIds.has(m.id))
        .map((m: any) => {
          const d = new Date(m.match_date);
          return {
            matchId: m.id,
            label: `${d.toLocaleDateString('ko-KR', {
              month: 'long',
              day: 'numeric',
              weekday: 'short',
            })}${m.location ? ` · ${m.location}` : ''}`,
            attendCount: (m.attendance_votes ?? []).filter((v: any) => v.status === 'attend').length,
            daysSince: Math.max(0, -daysUntil(m.match_date)),
          };
        });

      if (seq !== loadSeq || !isActiveTeam(teamId)) return;
      const current = open.find((s) => s.id === get().current?.id) ?? open[0] ?? null;
      set({ current, others: open.filter((s) => s !== current), past, pendingMatches, skipped: mapped.filter((s) => s.status === 'skipped').map((s) => s.matchId), loaded: true });
    } catch (e: any) {
      if (seq !== loadSeq || !isActiveTeam(teamId)) return;
      set({ error: e.message ?? '정산을 불러오지 못했어요', loaded: true });
    } finally {
      if (seq === loadSeq) set({ loading: false });
    }
  },

  async create(input) {
    // settlements + settlement_shares를 create_settlement RPC 한 트랜잭션으로 만든다.
    // 1인당 금액(10원 올림)·차액은 서버가 splitAmount와 같은 규칙으로 계산한다.
    const targets = input.targets.filter((t) => !t.teamMemberId || !input.exemptIds.includes(t.teamMemberId));
    const { data: newId, error } = await supabase.rpc('create_settlement', {
      p_match_id: input.matchId,
      p_total_amount: input.totalAmount,
      p_targets: targets.map((t) =>
        t.teamMemberId ? { team_member_id: t.teamMemberId } : { guest_name: t.guestName }
      ),
      p_memo: input.memo ?? null,
      p_bank_name: input.account.bankName,
      p_account_no: input.account.accountNo,
      p_account_holder: input.account.accountHolder,
    });
    // 응답을 못 받고 다시 눌렀거나 다른 팀장이 먼저 만들었다 (match_id 는 하나뿐) — 새로 만들지 않고 있는 것을 보여 준다
    if (error?.code === '23505') {
      await get().load(input.teamId, input.createdBy);
      throw new Error('이미 만든 정산이 있어요. 정산 화면에서 확인해 주세요');
    }
    if (error) throw error;

    // 응답 사이 팀이 바뀌었으면 새 팀 정산을 다시 읽지 않는다 (load 도 활성 팀만 반영)
    if (!isActiveTeam(input.teamId)) return;
    await get().load(input.teamId, input.createdBy);
    if (isActiveTeam(input.teamId)) get().pick(newId as string);
  },

  async skip(matchId) {
    // pendingMatches는 정산 행이 아예 없는 경기라 update가 아니라 insert가 맞다
    // (update .eq('match_id', matchId)는 행이 없어 0건 적용되는 조용한 버그였다).
    const { data: match, error: matchError } = await supabase
      .from('matches')
      .select('team_id')
      .eq('id', matchId)
      .single();
    if (matchError) throw matchError;

    const { error } = await supabase
      .from('settlements')
      .insert({ match_id: matchId, team_id: match.team_id, total_amount: 0, per_person: 0, status: 'skipped' });
    if (error) throw error;
    set((s) => ({ pendingMatches: s.pendingMatches.filter((m) => m.matchId !== matchId), skipped: [...s.skipped, matchId] }));
  },

  async markPaid(shareId, on) {
    await writeShares([shareId], { markedPaid: on }, { marked_paid_at: on ? new Date().toISOString() : null });
  },

  async confirmPaid(shareIds) {
    await writeShares(shareIds, { paid: true }, { confirmed_at: new Date().toISOString() });
  },

  async undoPaid(settlementId, shareId) {
    // 그 사이 다른 팀장이 정산을 끝냈으면 끝난 정산에 미납이 생기지 않게 막는다
    const { data: now, error: readError } = await supabase.from('settlements').select('status').eq('id', settlementId).single();
    if (readError) throw readError;
    if (now.status !== 'open') throw new Error('이미 끝난 정산이라 되돌릴 수 없어요. 화면을 당겨 새로고침해 주세요');
    const { data, error } = await supabase.from('settlement_shares').update({ confirmed_at: null }).eq('id', shareId).select('id');
    if (error) throw error;
    assertUpdated(data, 1);
    writing.delete(shareId); // 앞서 확인한 표시를 다시 덧씌우지 않게
    set(patchShares([shareId], { paid: false }));
  },

  async complete(settlementId) {
    const { data, error } = await supabase
      .from('settlements')
      .update({ status: 'done', completed_at: new Date().toISOString() })
      .eq('id', settlementId)
      .select('id');
    if (error) throw error;
    assertUpdated(data, 1);
    // 응답 사이 팀이 바뀌어 current 가 다른 정산이면 새 팀 상태를 건드리지 않는다 (H-01 보완)
    set((s) => {
      const open = s.current ? [s.current, ...s.others] : [];
      const done = open.find((x) => x.id === settlementId);
      if (!done) return {};
      const [current = null, ...others] = open.filter((x) => x !== done);
      return { current, others, past: [{ ...done, status: 'done' as const }, ...s.past] };
    });
  },

  pick(settlementId) {
    const { current, others } = get();
    const next = others.find((x) => x.id === settlementId);
    if (current && next) set({ current: next, others: [current, ...others.filter((x) => x !== next)] });
  },

  async loadAccount(teamId) {
    if (!isTeamAdmin(teamId)) return;
    const seq = ++accountSeq;
    let account: Account | null = null;
    try {
      account = await fetchTeamAccount(teamId);
    } catch {
      // 못 읽으면 등록 안 한 것처럼 — 화면이 지난 정산 계좌를 대신 제안한다
    }
    if (seq === accountSeq && isTeamAdmin(teamId)) set({ account });
  },

  async saveAccount(teamId, account) {
    await upsertTeamSettings(teamId, account);
    // 그새 팀을 바꿨으면 새 팀이 떠나보낸 조회까지 취소하지 않는다 — 취소하면 새 팀 계좌 화면이 로딩에서 멈춘다
    if (!isTeamAdmin(teamId)) return;
    accountSeq++; // 저장 전에 떠난 조회가 옛 계좌를 되살리지 않게
    set({ account });
  },
}));

/** 새 정산에 쓸 계좌 — 팀에 등록한 것, 없으면 가장 최근 정산의 것 */
export function nextAccount(s: Pick<State, 'account' | 'current' | 'past'>): Account | null | undefined {
  if (s.account !== null) return s.account;
  const last = s.current ?? s.past[0];
  return last?.bankName && last.accountNo && last.accountHolder ? { bankName: last.bankName, accountNo: last.accountNo, accountHolder: last.accountHolder } : null;
}

// 새 팀 화면이 불러오기를 시작하기 전에도 이전 팀 계좌·금액이 보이지 않게
const clear = () => {
  loadSeq++;
  loadedTeamId = null;
  accountSeq++;
  useSettlementStore.setState({ current: null, others: [], account: undefined, past: [], pendingMatches: [], skipped: [], loaded: false, loading: false, error: null });
};
onTeamSwitch(clear);
// 팀장이 팀원이 되면 계좌와 남의 납부 상태를 지우고(가고 있던 조회도 버리고) 새 역할이 볼 수 있는 것만 다시 읽는다
onRoleChange(() => {
  clear();
  const { team, membershipId } = useTeamStore.getState().activeTeam!;
  void useSettlementStore.getState().load(team.id, membershipId);
});
