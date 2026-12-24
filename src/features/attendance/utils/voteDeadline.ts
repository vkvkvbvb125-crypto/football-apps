// 'n일 전' 투표 마감. 점검: node scripts/check-vote-deadline.ts
import { DAY_MS, kstDate, kstFormat } from '../../../lib/kst.ts';

/** 경기 날짜 n일 전 23:59 */
export const presetDeadline = (start: Date, days: number) => new Date(kstDate(kstFormat(start).slice(0, 10), '23:59').getTime() - days * DAY_MS);

/**
 * 고른 'n일 전'이 이미 지났으면(당일·전날 만든 경기) 경기 시작까지 받는다 — 만들자마자 마감되지 않게.
 * kept: 수정 중인 경기에 이미 저장된 마감. 그대로면 지났어도 바꾸지 않는다 (닫힌 투표가 다시 열리지 않게)
 */
export function voteDeadline(start: Date, days: number, now: number, kept?: string | null) {
  const preset = presetDeadline(start, days);
  return preset.getTime() > now || (!!kept && Date.parse(kept) === preset.getTime()) ? preset : start;
}
