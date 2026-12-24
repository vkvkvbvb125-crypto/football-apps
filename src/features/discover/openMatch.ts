// 공개 경기 상태·거르기 계산 — 카드와 상세가 같은 말을 쓴다. 점검: node scripts/check-open-match.ts
import { AUTO_END_MS } from '../matchday/utils/matchday.ts';
import type { OpenMatch } from './openMatchService.ts';

export type Ticket = { label: string; on: boolean };

export const isOver = (start: string, now: number) => now >= Date.parse(start) + AUTO_END_MS;
export const hasRoom = (m: OpenMatch) => m.count < m.capacity;

/** 지금 신청하면 자리가 있는 경기 — '모집중' 칸 */
export const isOpen = (m: OpenMatch, now: number) => m.status === 'open' && hasRoom(m) && now < Date.parse(m.start);

/** 카드 왼쪽 위 표시. on = 민트(지금 할 수 있거나 확정된 것), 아니면 회색 */
export function ticketOf(m: OpenMatch, now: number): Ticket {
  if (m.status === 'cancelled') return { label: '취소됨', on: false };
  if (isOver(m.start, now)) return { label: '지난 경기', on: false };
  if (now >= Date.parse(m.start)) return { label: '경기 중', on: false };
  if (m.mine === 'host') return { label: '우리 팀이 연 경기', on: true };
  if (m.mine === 'joined') return { label: '참석 예정', on: true };
  if (m.mine === 'waiting') return { label: `대기 ${m.waitPosition}번`, on: false };
  if (m.mine === 'requested') return { label: '확인 기다리는 중', on: false };
  if (m.status === 'closed') return { label: '마감', on: false };
  return hasRoom(m) ? { label: '모집중', on: true } : { label: '정원 마감', on: false };
}

/** 상세 맨 아래에 놓는 것: 누를 수 있는 일이거나, 왜 못 하는지 */
export function actionOf(m: OpenMatch, now: number): { do: 'join' | 'leave' | 'manage'; label: string } | { do: null; label: string } {
  if (m.status === 'cancelled') return { do: null, label: '주최 팀이 취소한 경기예요.' };
  if (isOver(m.start, now)) return { do: null, label: '지난 경기예요.' };
  if (now >= Date.parse(m.start)) return { do: null, label: '이미 시작한 경기예요.' };
  if (m.mine === 'host') return { do: 'manage', label: '' };
  if (m.mine === 'joined') return { do: 'leave', label: '참석 취소' };
  if (m.mine === 'waiting') return { do: 'leave', label: '대기 취소' };
  if (m.mine === 'requested') return { do: 'leave', label: '신청 취소' };
  if (m.status === 'closed') return { do: null, label: '모집이 마감되었어요.' };
  return { do: 'join', label: !hasRoom(m) ? '대기 신청하기' : m.approval ? '참석 신청하기' : '참석하기' };
}

export interface Filters { region: string | null; day: string | null; size: number | null }
export const NO_FILTER: Filters = { region: null, day: null, size: null };
const pad = (n: number) => String(n).padStart(2, '0');
export const dayOf = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export const matches = (m: OpenMatch, f: Filters, query: string) =>
  (!f.region || m.region === f.region) && (!f.day || dayOf(m.start) === f.day) && (!f.size || m.size === f.size) &&
  query.trim().split(/\s+/).every((w) => `${m.title} ${m.place} ${m.region} ${m.hostName}`.toLowerCase().includes(w.toLowerCase()));

const uniq = <T,>(list: T[]) => [...new Set(list)];
/** 고를 수 있는 값은 지금 목록에 있는 것만 — 눌러도 아무것도 없는 조건을 보여 주지 않는다 */
export const choices = (list: OpenMatch[]) => ({
  regions: uniq(list.map((m) => m.region)).sort((a, b) => a.localeCompare(b, 'ko')),
  days: uniq(list.map((m) => dayOf(m.start))).sort(),
  sizes: uniq(list.map((m) => m.size)).sort((a, b) => a - b),
});

export const won = (fee: number) => (fee === 0 ? '무료' : `${fee.toLocaleString()}원`);
