// 팀원 모집(83)·가입 신청(84)의 서버 자리. 표와 함수가 아직 없다 — 설계: docs/server-approval/05-recruitment.md
// 서버가 생기면 이 파일만 바꾼다: ready 를 true 로, 아래 함수를 그 표·함수 호출로. 화면은 ready 를 보고 '등록'과 '승인'을 연다.
export const POSITIONS = ['전체', 'FW', 'MF', 'DF', 'GK'] as const;
export type Position = (typeof POSITIONS)[number];

export interface Recruitment {
  region: string;
  position: Position;
  title: string;
  intro: string;
}

export interface JoinRequest {
  id: string;
  name: string;
  /** 신청자가 적은 한 줄 (가능한 시간 등) */
  note: string | null;
  position: string | null;
}

const notYet = async (): Promise<never> => {
  throw new Error('아직 준비하고 있는 기능이에요');
};

export const recruiting: {
  ready: boolean;
  /** 우리 팀이 올려 둔 모집 글 */
  post: (teamId: string) => Promise<Recruitment | null>;
  publish: (teamId: string, post: Recruitment) => Promise<void>;
  /** 검토를 기다리는 신청 (팀장만) */
  requests: (teamId: string) => Promise<JoinRequest[]>;
  /** 다른 팀장이 먼저 처리했거나 신청이 취소됐으면 'gone' */
  decide: (requestId: string, accept: boolean) => Promise<'done' | 'gone'>;
} = { ready: false, post: notYet, publish: notYet, requests: notYet, decide: notYet };

/** 밖으로 보낼 모집 글. 링크를 넣으면 받은 사람이 바로 팀원이 될 수 있다 */
export const recruitMessage = (teamName: string, p: Recruitment, link: string | null) =>
  [`[팀원 모집] ${p.title.trim()}`, `${teamName} · ${p.region.trim()}`, `모집 포지션: ${p.position === '전체' ? '포지션 무관' : p.position}`, p.intro.trim() && `\n${p.intro.trim()}`, link && `\n참여하기: ${link}`]
    .filter(Boolean)
    .join('\n');
