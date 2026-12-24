import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DarkTheme, NavigationContainer, StackActions, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuthStore } from '../features/auth/stores/authStore';
import { LoginScreen } from '../features/auth/screens/LoginScreen';
import { SignUpScreen } from '../features/auth/screens/SignUpScreen';
import { ForgotPasswordScreen } from '../features/auth/screens/ForgotPasswordScreen';
import { ResetPasswordScreen } from '../features/auth/screens/ResetPasswordScreen';
import { onAccessLost, useTeamStore } from '../features/team/stores/teamStore';
import { TeamStartScreen } from '../features/team/screens/TeamStartScreen';
import { useOnboardingStore } from '../features/onboarding/stores/onboardingStore';
import { OnboardingScreen } from '../features/onboarding/screens/OnboardingScreen';
import { MainTabNavigator } from './MainTabNavigator';
import { RosterScreen } from '../features/attendance/screens/RosterScreen';
import { MatchDetailScreen } from '../features/attendance/screens/MatchDetailScreen';
import { MatchFormScreen } from '../features/attendance/screens/MatchFormScreen';
import { BookingScreen } from '../features/booking/BookingScreen';
import { HiringScreen } from '../features/open/OpenScreens';
import { SettlementFormScreen } from '../features/settlement/screens/SettlementFormScreen';
import { SettlementAccountScreen } from '../features/settlement/screens/SettlementAccountScreen';
import { PastSettlementsScreen } from '../features/settlement/screens/PastSettlementsScreen';
import { TeamSettingsScreen } from '../features/team/screens/TeamSettingsScreen';
import { MembersScreen } from '../features/team/screens/MembersScreen';
import { RegionScreen } from '../features/team/screens/RegionScreen';
import { AnnouncementsScreen } from '../features/announcements/screens/AnnouncementsScreen';
import { AnnouncementScreen } from '../features/announcements/screens/AnnouncementScreen';
import { registerForPushNotifications, subscribeToPushEvents } from '../features/notifications/services/pushService';
import { useNotificationsStore } from '../features/notifications/stores/notificationsStore';
import { usePushNavigation } from '../features/notifications/usePushNavigation';
import { NotificationsScreen } from '../features/notifications/NotificationsScreen';
import { MyPageScreen } from '../features/profile/MyPageScreen';
import { RecordsScreen } from '../features/profile/RecordsScreen';
import { AppSettingsScreen } from '../features/account/AppSettingsScreen';
import { ConnectionErrorScreen } from '../features/offline/ConnectionErrorScreen';
import { SavedScheduleScreen } from '../features/offline/SavedScheduleScreen';
import { reconnect } from '../features/offline/reconnect';
import { probe, useOnline } from '../lib/online';
import { clearSchedule, keepScheduleIf } from '../lib/savedSchedule';
import { clearSessionData } from '../lib/sessionCleanup';
import { ScreenBackground } from '../components/ScreenBackground';
import { colors } from '../theme';
import { useReduceMotion } from '../lib/motion';
import { showToast } from '../components/Toast';

const SLOW_MS = 5000;
const Stack = createNativeStackNavigator();
const navRef = createNavigationContainerRef<any>();

const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bgRoot, card: colors.bgRoot },
};

function LoadingScreen() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgScreen }}>
      <ScreenBackground />
      <ActivityIndicator size="large" color={colors.green} />
    </View>
  );
}

// 저장된 일정은 teamId 를 받는 화면이라 라우트용으로 감싼다
const SavedSchedule = () => <SavedScheduleScreen />;

export function RootNavigator() {
  const session = useAuthStore((s) => s.session);
  const authInitialized = useAuthStore((s) => s.initialized);
  // 비밀번호 재설정 링크로 세션이 선 상태 — 새 비밀번호를 정할 때까지 재설정 화면을 붙잡아 둔다
  const recoveryMode = useAuthStore((s) => s.recoveryMode);
  const unreachable = useAuthStore((s) => s.unreachable);
  const online = useOnline((s) => s.online);

  const teamLoaded = useTeamStore((s) => s.loaded);
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const membershipsFailed = useTeamStore((s) => s.membershipsFailed);
  const loadMemberships = useTeamStore((s) => s.loadMemberships);
  const resetTeam = useTeamStore((s) => s.reset);

  const onboardingLoaded = useOnboardingStore((s) => s.loaded);
  const onboardingSeen = useOnboardingStore((s) => s.seen);
  const checkOnboardingSeen = useOnboardingStore((s) => s.checkSeen);
  const markOnboardingSeen = useOnboardingStore((s) => s.markSeen);

  useEffect(() => {
    checkOnboardingSeen();
  }, []);

  // 로그인돼 있던 사용자가 있었는지 — 앱 시작 직후(세션 확인 전 null)에는 정리하지 않게
  const signedInUserRef = useRef<string | null>(null);
  // 세션 객체가 아니라 user id 가 바뀔 때만 (토큰 갱신마다 다시 부르지 않게)
  const userId = session?.user.id;
  useEffect(() => {
    if (userId) {
      // 로그아웃 없이 계정이 바로 바뀌면 이전 사용자의 팀부터 비운다
      if (signedInUserRef.current && signedInUserRef.current !== userId) {
        resetTeam();
        clearSessionData();
      }
      signedInUserRef.current = userId;
      void keepScheduleIf((s) => s.userId === userId); // 다른 계정이 남긴 일정은 지운다
      loadMemberships();
      registerForPushNotifications(userId);
    } else {
      resetTeam();
      if (signedInUserRef.current) clearSessionData(); // 로그아웃·계정 삭제 직후
      signedInUserRef.current = null;
    }
  }, [userId]);

  // 로그인 확인이나 팀 목록부터 막혔다 — 로그인 화면이나 '팀 만들기'로 보내지 않고 연결 오류(71)를 보여 준다
  // 끊긴 것이 확인되면 서버 라이브러리가 스스로 다시 시도하는 동안(약 7초)에도 기다리지 않는다
  const waiting = !authInitialized || (!!session && !teamLoaded);
  const stuck = unreachable || (waiting && !online) || (!!session && !activeTeam && membershipsFailed);
  // 오래 걸리면 느린 것인지 끊긴 것인지 확인한다 — 답이 오면 느린 것이니 계속 기다린다
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => void probe(), SLOW_MS);
    return () => clearTimeout(t);
  }, [waiting]);
  // 연결이 돌아오면 누르지 않아도 멈춘 데부터 다시 불러온다
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) void reconnect();
    wasOnline.current = online;
  }, [online]);
  // 앱을 열었더니 로그아웃된 상태 — 앞사람의 일정을 기기에 남기지 않는다 (연결이 안 돼 모르는 것이면 둔다)
  useEffect(() => {
    if (authInitialized && !session && !unreachable) void clearSchedule();
  }, [authInitialized, session, unreachable]);

  // 푸시를 받거나 누르면 알림벨 목록·배지를 바로 새로 불러온다
  useEffect(() => {
    if (!userId) return;
    return subscribeToPushEvents(() => useNotificationsStore.getState().load());
  }, [userId]);

  // 다른 기기에서 팀장이 아니게 되거나 내보내지면 열려 있던 관리 화면을 닫고 알린다
  useEffect(() => onAccessLost((name, removed) => {
    if (navRef.current?.getRootState()?.index) navRef.current.dispatch(StackActions.popToTop());
    showToast({ message: removed ? `${name}에서 나오게 됐어요` : '이제 팀장이 아니에요. 관리 화면을 닫았어요', duration: 3500 });
  }), []);

  const [navReady, setNavReady] = useState(false);
  // 앞으로 들어가는 화면(회원가입·비밀번호 찾기·팀 설정)은 옆에서 밀려 들어오고, 상태 전환(로그인↔메인)은 페이드.
  // '동작 줄이기'면 전부 페이드
  const still = useReduceMotion();
  const push = { animation: still ? 'fade' : 'ios_from_right' } as const;
  // Main 화면이 실제로 떠 있을 때만 (팀 로딩 중엔 TeamLoading 화면이라 이동할 곳이 없다)
  usePushNavigation(navRef, navReady, teamLoaded ? activeTeam?.team.id : null);

  if ((!authInitialized && !stuck) || !onboardingLoaded) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer ref={navRef} theme={navTheme} onReady={() => setNavReady(true)}>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
        {recoveryMode ? (
          <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
        ) : !onboardingSeen ? (
          <Stack.Screen name="Onboarding">
            {() => <OnboardingScreen onDone={markOnboardingSeen} />}
          </Stack.Screen>
        ) : stuck ? (
          <>
            <Stack.Screen name="ConnectionError" component={ConnectionErrorScreen} />
            <Stack.Screen name="SavedSchedule" options={push} component={SavedSchedule} />
          </>
        ) : !session ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="SignUp" options={push} component={SignUpScreen} />
            <Stack.Screen name="ForgotPassword" options={push} component={ForgotPasswordScreen} />
          </>
        ) : !teamLoaded ? ( // 처음 한 번만. 다시 불러올 때도 화면을 내리면 보던 곳을 잃고 홈부터 다시 열린다
          <Stack.Screen name="TeamLoading" component={LoadingScreen} />
        ) : !activeTeam ? (
          <Stack.Screen name="TeamOnboarding" component={TeamStartScreen} />
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabNavigator} />
            <Stack.Screen name="TeamSettings" options={push} component={TeamSettingsScreen} />
            <Stack.Screen name="Members" options={push} component={MembersScreen} />
            <Stack.Screen name="Region" options={push} component={RegionScreen} />
            <Stack.Screen name="Announcements" options={push} component={AnnouncementsScreen} />
            <Stack.Screen name="Announcement" options={push} component={AnnouncementScreen} />
            <Stack.Screen name="Roster" options={push} component={RosterScreen} />
            <Stack.Screen name="MatchDetail" options={push} component={MatchDetailScreen} />
            <Stack.Screen name="MatchForm" options={push} component={MatchFormScreen} />
            <Stack.Screen name="Booking" options={push} component={BookingScreen} />
            <Stack.Screen name="SettlementForm" options={push} component={SettlementFormScreen} />
            <Stack.Screen name="SettlementAccount" options={push} component={SettlementAccountScreen} />
            <Stack.Screen name="PastSettlements" options={push} component={PastSettlementsScreen} />
            <Stack.Screen name="Notifications" options={push} component={NotificationsScreen} />
            <Stack.Screen name="MyPage" options={push} component={MyPageScreen} />
            <Stack.Screen name="Records" options={push} component={RecordsScreen} />
            <Stack.Screen name="AppSettings" options={push} component={AppSettingsScreen} />
            <Stack.Screen name="Hiring" options={push} component={HiringScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
