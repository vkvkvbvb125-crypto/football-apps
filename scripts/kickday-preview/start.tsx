// 시작·로그인·팀 만들기(1~19) 미리보기 — 실제 RootNavigator 를 띄우고 로그인 서버만 화면 안의 가짜로 바꾼다. 가입·메일·간편 로그인은 실제로 일어나지 않는다.
// 주소: ?start=fresh(처음 연 사람) | login | checking(불러오는 중) | perm | team(팀 없음) | recover | done(팀 있음)
//       &auth=wrong|offline|exists|slow|unconfirmed &social=cancel|fail|none &link=<앱이 받은 주소> &code=wrong &deny(권한 거절) &teamfail &tour(팀이 생기면 홈 안내도. 없으면 본 것으로 둔다)
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastHost } from '../../src/components/Toast';
import { handleIncomingUrl } from '../../src/features/auth/incomingUrl';
import { useAuthStore } from '../../src/features/auth/stores/authStore';
import { useOnboardingStore } from '../../src/features/onboarding/stores/onboardingStore';
import { useTeamStore, } from '../../src/features/team/stores/teamStore';
import { useAttendanceStore } from '../../src/features/attendance/stores/attendanceStore';
import { useSettlementStore } from '../../src/features/settlement/stores/settlementStore';
import { STEPS } from '../../src/features/tour/tourStore';
import { useAppFonts } from '../../src/lib/fonts';
import { device } from '../../src/lib/permissions';
import { supabase } from '../../src/lib/supabase';
import { RootNavigator } from '../../src/navigation/RootNavigator';
import { colors } from '../../src/theme';

export function prepareStart(params: URLSearchParams, mine: any, members: any[]) {
  const start = params.get('start');
  const calls: Record<string, number> = ((globalThis as any).calls = {}); // 두 번 눌러도 한 번인지 세어 본다
  const session = { user: { id: 'u1', email: 'kickday@example.com' } } as any;
  if (start !== 'fresh') localStorage.setItem('futsalclub:onboarding_seen', 'true');
  if (!params.has('tour')) localStorage.setItem('kickday.tour.u1', JSON.stringify(STEPS));
  let joined = start === 'done';
  const enter = () => useAuthStore.setState({ session, initialized: true, unreachable: false, notice: null });
  const reply = async (name: string, ok: () => unknown) => {
    calls[name] = (calls[name] ?? 0) + 1;
    await new Promise((r) => setTimeout(r, 400));
    if (params.get('auth') === 'slow') await new Promise(() => {});
    const error = ({
      offline: { name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 },
      wrong: { message: 'Invalid login credentials', status: 400 },
      exists: { message: 'User already registered', status: 422 },
      unconfirmed: { message: 'Email not confirmed', status: 400 },
    } as Record<string, object>)[params.get('auth') ?? ''];
    if (error && name !== 'signOut') return { data: { session: null }, error };
    return { data: ok() ?? {}, error: null };
  };
  Object.assign(supabase.auth, {
    getSession: async () => ({ data: { session: useAuthStore.getState().session }, error: null }),
    signInWithPassword: () => reply('signIn', enter),
    signUp: () => reply('signUp', () => ({ session: null })),
    resetPasswordForEmail: () => reply('reset', () => null),
    updateUser: () => reply('update', () => null),
    setSession: () => reply('setSession', () => (enter(), { session })),
    signOut: () => reply('signOut', () => useAuthStore.setState({ session: null, recovery: null })),
  });
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init: any) => (String(url).includes('/auth/v1/settings') ? (await (globalThis as any).arrived, new Response(JSON.stringify({ external: { google: params.get('social') !== 'none' } }))) : realFetch(url, init))) as never;
  window.open = (() => (params.get('social') === 'cancel' ? { closed: true, close() {} } : null)) as never;

  const rpc = supabase.rpc.bind(supabase) as any;
  supabase.rpc = (async (name: string, args: any) => {
    if (name !== 'create_team' && name !== 'join_team_by_invite') return rpc(name, args);
    calls[name] = (calls[name] ?? 0) + 1;
    await new Promise((r) => setTimeout(r, 400));
    if (params.has('teamfail')) return { data: null, error: { message: 'Failed to fetch' }, status: 0 };
    if (params.has('made') && calls[name] === 1) return { data: null, error: { message: 'Failed to fetch' }, status: 0 }; // 서버는 만들었는데 답이 끊김
    if (params.get('code') === 'wrong') return { data: { id: null, team_id: null }, error: null, status: 200 };
    joined = true;
    const id = name === 'create_team' ? { id: 't1' } : { id: 'm1', team_id: 't1' };
    if (args?.p_name) mine = { ...mine, role: 'admin', team: { ...mine.team, name: args.p_name } };
    return { data: id, error: null, status: 200 };
  }) as never;
  useTeamStore.setState({ activeTeam: null, memberships: [], members, loaded: start !== 'checking',
    loadMemberships: async () => { if (start === 'checking') return; useTeamStore.setState((s) => ({ loaded: true, memberships: joined ? [mine] : [], activeTeam: joined ? (s.activeTeam ?? mine) : null })); if (joined) useTeamStore.setState({ members }); if (joined && params.has('tour')) { useAttendanceStore.setState({ matches: [], loaded: true }); useSettlementStore.setState({ loaded: true }); } } });
  useAuthStore.setState({ session: null, initialized: false });
  for (const kind of ['notifications', 'location'] as const) {
    let granted = start !== 'perm';
    Object.assign(device[kind], { supported: true, get: async () => ({ granted, canAskAgain: !granted }), ask: async () => ((calls[`ask-${kind}`] = 1), (granted = !params.has('deny')), { granted, canAskAgain: false }) });
  }

  return function Start() {
    useAppFonts();
    useEffect(() => {
      const t = setTimeout(async () => {
        if (start === 'checking' || start === 'perm' || start === 'team' || start === 'done') enter();
        else useAuthStore.setState({ session: null, initialized: true });
        if (start === 'perm') useOnboardingStore.setState({ askPermissions: true });
        if (start === 'recover') { enter(); useAuthStore.setState({ recovery: 'ready' }); }
        if (params.get('link')) await handleIncomingUrl(params.get('link'));
      }, 100);
      return () => clearTimeout(t);
    }, []);
    (globalThis as any).openLink = handleIncomingUrl;
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, backgroundColor: colors.bgRoot }}><RootNavigator /><ToastHost /></View>
      </SafeAreaProvider>
    );
  };
}
