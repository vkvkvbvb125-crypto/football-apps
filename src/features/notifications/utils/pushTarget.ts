// 푸시 data → 이동할 탭. notify-team / notify-promotion 이 data: { teamId, screen } 을 넣는다.
export const PUSH_SCREENS = ['Home', 'Attendance', 'Matchday', 'Settlement', 'Team'] as const;
export type PushScreen = (typeof PUSH_SCREENS)[number];

/**
 * 탭 이름을 돌려준다. 알 수 없는 화면이면 null(이동 안 함).
 * ponytail: 앱에 팀 전환 UI가 없어서, 다른 팀 알림이면 그 팀 화면 대신 홈으로 보낸다. 팀 전환이 생기면 거기서 팀을 바꾼 뒤 이동.
 */
export function pushTarget(data: unknown, activeTeamId: string | null | undefined): PushScreen | null {
  if (!data || typeof data !== 'object') return null;
  const { teamId, screen: raw } = data as { teamId?: unknown; screen?: unknown };
  const screen = raw === 'Assignment' ? 'Matchday' : raw; // 경기운영 탭이 매치데이로 바뀌기 전에 보낸 알림
  if (typeof screen !== 'string' || !(PUSH_SCREENS as readonly string[]).includes(screen)) return null;
  if (typeof teamId === 'string' && teamId !== activeTeamId) return 'Home';
  return screen as PushScreen;
}
