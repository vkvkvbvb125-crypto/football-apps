// 이번 경기 비용(85)·비용 내역(86)의 숫자. 저장된 값만 쓴다: 정산이 있으면 정산 그대로, 없으면 예약 기록의 구장비 ÷ 참석 인원(예상).
// 항목별 비용을 저장할 곳이 없어 구장비와 그 나머지만 나눈다. 점검: node scripts/check-costs.ts
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { settlementTargetIds } from '../../attendance/utils/capacity';
import { canSettle } from '../../matchday/utils/matchday';
import type { PendingMatch, Settlement } from '../stores/settlementStore';
import { headCount, splitAmount } from './split';

type Match = Pick<MatchWithVotes, 'id' | 'match_date' | 'match_type' | 'status' | 'votes' | 'capacity'>;
type Fees = Record<string, { fee: number } | undefined>;

const WEEK = 7 * 86_400_000;

/** 정산이 속한 날 — 경기 날짜, 지워진 경기면 정산을 만든 날짜 */
export const dateOf = (s: Pick<Settlement, 'matchId' | 'createdAt'>, matches: Pick<Match, 'id' | 'match_date'>[]) =>
  new Date(matches.find((m) => m.id === s.matchId)?.match_date ?? s.createdAt);

/** '11월 20일 · 이름'. 이름에 같은 날짜가 이미 있으면 이름만 — 사용자가 지은 이름은 고치지 않는다. 날짜가 다르거나 애매하면 둘 다 */
export function datedTitle(date: Date, name: string) {
  const [y, m, d] = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  const said = [...name.matchAll(/(?:(\d{4})\s*[년./-]\s*)?(\d{1,2})\s*(월|[./-])\s*(\d{1,2})(?!\d)(\s*일)?/g)]
    .some(([, year, month, mark, day, il], i, all) => (!year || +year === y) && +month === m && +day === d
      && (!!year || (mark === '월' ? !!il : mark !== '-' && all[i].index === 0 && /^(?:\s|\(|$)/.test(name.slice(all[i][0].length))))); // '1/2 나눔', '1.5만원' 같은 숫자를 날짜로 보지 않게
  return said ? name : `${m}월 ${d}일 · ${name}`;
}

/** 앞에서부터 달로 묶는다. 올해가 아니면 연도를 붙인다 */
export function byMonth<T extends { date: Date }>(rows: T[], now = new Date()): [string, T[]][] {
  const months = new Map<string, T[]>();
  for (const row of rows) {
    const y = row.date.getFullYear();
    const key = `${y === now.getFullYear() ? '' : `${y}년 `}${row.date.getMonth() + 1}월`;
    months.set(key, [...(months.get(key) ?? []), row]);
  }
  return [...months];
}

/** '이번 경기' — 일주일 안에 했는데(시작 전에 끝낸 것도) 돈 정리가 남은 경기가 먼저, 없으면 다음 경기, 그것도 없으면 정산을 안 만든 지난 경기 */
export function thisMatch<M extends Match>(matches: M[], pending: Pick<PendingMatch, 'matchId'>[], open: Pick<Settlement, 'matchId'>[], now = Date.now()): M | null {
  const at = (m: M) => Date.parse(m.match_date);
  const has = (list: { matchId: string }[]) => (m: M) => list.some((x) => x.matchId === m.id);
  const past = matches.filter((m) => canSettle(m, now)).sort((a, b) => at(b) - at(a));
  const next = matches.filter((m) => !canSettle(m, now)).sort((a, b) => at(a) - at(b))[0];
  return past.find((m) => now - at(m) < WEEK && has([...pending, ...open])(m)) ?? next ?? past.find(has(pending)) ?? null;
}

export interface Cost {
  /** null = 구장비를 아직 적지 않았다 */
  total: number | null;
  items: { key: 'fee' | 'rest' | 'all'; amount: number }[];
  people: number;
  perPerson: number;
  /** 아직 정산을 만들지 않아 바뀔 수 있다 */
  expected: boolean;
}

export function costOf(match: Match, settlement: Pick<Settlement, 'totalAmount' | 'bookingFee' | 'perPerson' | 'surplus' | 'shares'> | undefined, fee: number | undefined): Cost {
  if (settlement) {
    const { totalAmount: total, bookingFee, perPerson } = settlement;
    const rest = total - (bookingFee ?? 0);
    const items: Cost['items'] = bookingFee === null ? [{ key: 'all', amount: total }] : [{ key: 'fee', amount: bookingFee }, ...(rest > 0 ? [{ key: 'rest' as const, amount: rest }] : [])];
    return { total, items, people: headCount(settlement), perPerson, expected: false };
  }
  const people = settlementTargetIds(match.votes, match.capacity).length;
  return { total: fee ?? null, items: fee === undefined ? [] : [{ key: 'fee', amount: fee }], people, perPerson: splitAmount(fee ?? 0, people).perPerson, expected: true };
}

export interface CostRow {
  key: string;
  date: Date;
  match?: Match;
  settlement?: Settlement;
  amount: number;
  /** expected 다음 경기 예상 · before 끝났지만 정산 전 · open 입금 확인 중 · done 완료 */
  state: 'expected' | 'before' | 'open' | 'done';
}

/** 86 의 줄 — 정산은 모두, 정산이 없는 경기는 구장비를 적은 것만. '정산 없이 끝내기'한 경기는 나오지 않는다 */
export function costRows(matches: Match[], settlements: Settlement[], skipped: string[], fees: Fees, now = Date.now()): CostRow[] {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const settled = new Set([...settlements.map((s) => s.matchId), ...skipped]);
  const rows: CostRow[] = settlements.map((s) => ({ key: s.id, date: dateOf(s, matches), match: byId.get(s.matchId), settlement: s, amount: s.totalAmount, state: s.status === 'open' ? 'open' : 'done' }));
  for (const m of matches) {
    const fee = fees[m.id]?.fee;
    const date = new Date(m.match_date);
    if (fee === undefined || settled.has(m.id)) continue;
    rows.push({ key: m.id, date, match: m, amount: fee, state: canSettle(m, now) ? 'before' : 'expected' });
  }
  return rows.sort((a, b) => b.date.getTime() - a.date.getTime());
}
