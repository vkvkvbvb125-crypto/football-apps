// 푸시 data → 이동할 탭. notify-team / notify-promotion 이 data: { teamId, screen } 을 넣는다.
export const PUSH_SCREENS = ['Home', 'Attendance', 'Matchday', 'Settlement', 'Team'] as const;
export type PushScreen = (typeof PUSH_SCREENS)[number];

/** 눌러서 열 곳. 모르는 화면이면 null(이동 안 함). 내 팀이 아닌 팀(나갔거나 아직 못 불러온 팀)의 알림이면 홈 */
export function pushTarget(data: unknown, activeTeamId: string | null | undefined): PushScreen | 'Announcements' | null {
  if (!data || typeof data !== 'object') return null;
  const { teamId, screen: raw } = data as { teamId?: unknown; screen?: unknown };
  const screen = raw === 'Assignment' ? 'Matchday' : raw; // 경기운영 탭이 매치데이로 바뀌기 전에 보낸 알림
  if (typeof screen !== 'string' || !(PUSH_SCREENS as readonly string[]).includes(screen)) return null;
  if (typeof teamId === 'string' && teamId !== activeTeamId) return 'Home';
  return screen === 'Team' ? 'Announcements' : (screen as PushScreen); // 'Team' 은 새 공지에만 쓴다 — 알림함(68)과 같은 화면으로
}
