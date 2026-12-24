// 공개 경기(시안 73~79, 81)의 서버 자리. 표와 함수가 아직 없다 — 설계: docs/server-approval/08-public-matches.md
// 서버가 생기면 이 파일만 바꾼다: ready 를 true 로, 아래 함수를 그 함수 호출로. 화면은 ready 를 보고 찾기·관심·등록을 연다.
export const SIZES = [5, 6, 11] as const;
export const POSITIONS = ['FW', 'MF', 'DF', 'GK'] as const;
export type Position = (typeof POSITIONS)[number];

/** 이 경기에서 나는: 상관없음 · 팀장 확인을 기다림 · 자리를 기다림 · 참석 확정 · 연 팀의 팀장 */
export type Mine = 'none' | 'requested' | 'waiting' | 'joined' | 'host';

export interface OpenMatch {
  id: string;
  title: string;
  start: string;
  place: string;
  /** '서울' 같은 시·도 */
  region: string;
  /** 한 편 인원 */
  size: number;
  /** 확정된 사람(주최 팀이 채운 자리 포함)과 정원 */
  count: number;
  capacity: number;
  fee: number;
  /** 경기 시작 몇 분 전에 모이는지 */
  meetBefore: number;
  /** 준비물과 안내 */
  note: string | null;
  /** 팀장이 확인한 뒤에 참석이 확정된다 */
  approval: boolean;
  status: 'open' | 'closed' | 'cancelled';
  /** 연 팀의 이름과 그 팀이 채운 자리 수 — 팀원 이름은 공개하지 않는다 */
  hostName: string;
  hostSeats: number;
  mine: Mine;
  /** 주최 팀 번호 — 그 팀의 팀장에게만 온다. 지금도 팀장인지 내 팀 목록과 맞춰 본다 */
  hostTeamId: string | null;
  /** 내 대기 순번(1부터). 대기가 아니면 0 */
  waitPosition: number;
  liked: boolean;
}

export interface Person {
  /** 이 경기 안에서만 쓰는 번호 — 계정 번호가 아니다 */
  id: string;
  /** 참가자와 주최 팀장에게는 이름, 그 밖의 사람에게는 서버가 '김○○'처럼 가려서 준다 */
  name: string;
  position: Position | null;
  state: 'joined' | 'waiting' | 'requested';
  me: boolean;
}

export interface Message {
  id: string;
  /** 보낸 사람(Person.id). 주최 팀장이면 host */
  from: string;
  name: string;
  body: string;
  at: string;
  mine: boolean;
}

export interface OpenMatchDraft {
  title: string;
  place: string;
  region: string;
  start: string;
  size: number;
  hostSeats: number;
  fee: number;
  meetBefore: number;
  note: string;
  approval: boolean;
}

export type JoinResult = 'joined' | 'waiting' | 'requested' | 'already' | 'closed' | 'cancelled';
export interface ReportTarget {
  kind: 'match' | 'person' | 'message';
  matchId: string;
  id: string;
}

const notYet = async (): Promise<never> => {
  throw new Error('아직 준비하고 있는 기능이에요');
};

export const openMatches: {
  ready: boolean;
  /** 앞으로 열릴 경기 + 내가 신청했거나 관심을 누른 경기. 내가 차단한 사람이 연 경기는 빠진다 */
  list: () => Promise<OpenMatch[]>;
  /** 참가자. 기다리는 사람과 신청한 사람은 주최 팀장에게만 온다 */
  people: (matchId: string) => Promise<Person[]>;
  join: (matchId: string, position: Position | null) => Promise<JoinResult>;
  leave: (matchId: string) => Promise<void>;
  like: (matchId: string, on: boolean) => Promise<void>;
  /** 만든 경기 번호 */
  publish: (teamId: string, draft: OpenMatchDraft) => Promise<string>;
  setStatus: (matchId: string, status: 'open' | 'closed' | 'cancelled') => Promise<void>;
  /** 먼저 처리됐거나 취소된 신청이면 'gone', 그 사이 자리가 찼으면 'waiting' */
  decide: (matchId: string, personId: string, accept: boolean) => Promise<'done' | 'waiting' | 'gone'>;
  messages: (matchId: string) => Promise<Message[]>;
  send: (matchId: string, body: string) => Promise<void>;
  /** 새 메시지·참가자 변화를 듣는다. 돌려준 함수로 그만 듣는다 */
  watch: (matchId: string, onChange: () => void) => () => void;
  report: (target: ReportTarget, reason: string) => Promise<void>;
  /** 그 사람의 글이 나에게 보이지 않고, 서로의 경기에 신청할 수 없다 */
  block: (matchId: string, personId: string) => Promise<void>;
} = {
  ready: false,
  list: notYet, people: notYet, join: notYet, leave: notYet, like: notYet, publish: notYet, setStatus: notYet, decide: notYet,
  messages: notYet, send: notYet, watch: () => () => {}, report: notYet, block: notYet,
};
