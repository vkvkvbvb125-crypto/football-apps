// 알림함 한 줄: 무슨 알림인지(아이콘) · 눌렀을 때 갈 화면 · 묶음(오늘/이번 주/이전) · 시각.
// ponytail: notifications 표에 종류 칸이 없어 앱·서버가 붙이는 제목 끝말로 알아본다. screen 칸이 생기면(docs/server-approval) 그것으로 바꾼다.
// 점검: node scripts/check-notice.ts
import type { IconName } from '../../../kickday/Icon';

interface Notice { team_id: string; title: string; created_at: string }
interface Team { id: string; name: string }
export type NoticeScreen = 'Announcements' | 'Settlement' | 'Attendance';

const KINDS: [RegExp, IconName, NoticeScreen | null][] = [
  [/ 공지사항$/, 'megaphone', 'Announcements'],
  [/ 정산( 요청)?$/, 'wallet', 'Settlement'],
  [/ 참석 투표 독촉$/, 'calendar-days', 'Attendance'],
  [/ 참석 확정$/, 'circle-check', 'Attendance'],
  [/ 우천 안내$/, 'cloud-sun', 'Attendance'],
  [/ 경기 취소$/, 'calendar-x', null], // 경기가 사라져 갈 곳이 없다. 날짜·구장은 이 줄에 다 있다
  [/ 경기 일정 변경$/, 'timer', 'Attendance'],
  [/ 새 경기( \d+건)?$/, 'calendar-plus', 'Attendance'],
];

/** screen 이 null 이면 눌러도 이동하지 않는다: 모르는 알림이거나, 취소된 경기거나, 지금 보고 있는 팀의 알림이 아니다(팀 전환 화면이 아직 없다) */
export function describeNotice(n: Notice, team: Team | undefined): { icon: IconName; title: string; screen: NoticeScreen | null } {
  const kind = KINDS.find(([end]) => end.test(n.title));
  const mine = !!team && n.team_id === team.id;
  const title = mine && n.title.startsWith(`${team.name} `) ? n.title.slice(team.name.length + 1) : n.title; // 보고 있는 팀 이름은 되풀이하지 않는다
  return { icon: kind?.[1] ?? 'bell', title, screen: mine ? (kind?.[2] ?? null) : null };
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** 오늘 / 이번 주(달력과 같이 일요일부터) / 이전. 빈 묶음은 뺀다 */
export function groupNotices<N extends Notice>(list: N[], now = new Date()): { title: string; items: N[] }[] {
  const today = dayStart(now);
  const week = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()).getTime();
  const at = (n: N) => Date.parse(n.created_at);
  return [
    { title: '오늘', items: list.filter((n) => at(n) >= today) },
    { title: '이번 주', items: list.filter((n) => at(n) < today && at(n) >= week) },
    { title: '이전', items: list.filter((n) => at(n) < Math.min(today, week)) },
  ].filter((g) => g.items.length > 0);
}

export function noticeTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (d.getTime() < dayStart(now)) return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  const min = Math.floor((now.getTime() - d.getTime()) / 60_000);
  return min < 1 ? '방금' : min < 60 ? `${min}분 전` : `${Math.floor(min / 60)}시간 전`;
}
