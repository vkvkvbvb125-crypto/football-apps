import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DarkTheme, NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuthStore } from '../features/auth/stores/authStore';
import { useBiometricStore } from '../features/auth/stores/biometricStore';
import { LoginScreen } from '../features/auth/screens/LoginScreen';
import { SignUpScreen } from '../features/auth/screens/SignUpScreen';
import { ForgotPasswordScreen } from '../features/auth/screens/ForgotPasswordScreen';
import { ResetPasswordScreen } from '../features/auth/screens/ResetPasswordScreen';
import { useTeamStore } from '../features/team/stores/teamStore';
import { TeamStartScreen } from '../features/team/screens/TeamStartScreen';
import { useOnboardingStore } from '../features/onboarding/stores/onboardingStore';
import { OnboardingScreen } from '../features/onboarding/screens/OnboardingScreen';
import { MainTabNavigator } from './MainTabNavigator';
import { TeamSettingsScreen } from '../features/team/screens/TeamSettingsScreen';
import { registerForPushNotifications } from '../features/notifications/services/pushService';
import { usePushNavigation } from '../features/notifications/usePushNavigation';
import { clearSessionData } from '../lib/sessionCleanup';
import { ScreenBackground } from '../components/ScreenBackground';
import { colors } from '../theme';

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

export function RootNavigator() {
  const session = useAuthStore((s) => s.session);
  const authInitialized = useAuthStore((s) => s.initialized);
  // 비밀번호 재설정 링크로 세션이 선 상태 — 새 비밀번호를 정할 때까지 재설정 화면을 붙잡아 둔다
  const recoveryMode = useAuthStore((s) => s.recoveryMode);

  // 생체인증 잠금 — 저장된 세션을 쓰기 전에 앱 시작 때 한 번 확인한다(꺼져 있으면 바로 풀린다)
  const unlocked = useBiometricStore((s) => s.unlocked);
  const checkBiometric = useBiometricStore((s) => s.checkOnLaunch);
  useEffect(() => {
    if (authInitialized) checkBiometric(!!useAuthStore.getState().session);
  }, [authInitialized]);

  const teamLoaded = useTeamStore((s) => s.loaded);
  const teamLoading = useTeamStore((s) => s.loading);
  const activeTeam = useTeamStore((s) => s.activeTeam);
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
  useEffect(() => {
    if (!unlocked) return; // 잠금 확인 전에는 팀·푸시를 불러오지 않는다
    if (session) {
      signedInUserRef.current = session.user.id;
      loadMemberships();
      registerForPushNotifications(session.user.id);
    } else {
      resetTeam();
      if (signedInUserRef.current) clearSessionData(); // 로그아웃·계정 삭제 직후
      signedInUserRef.current = null;
    }
  }, [session, unlocked]);

  const [navReady, setNavReady] = useState(false);
  // Main 화면이 실제로 떠 있을 때만 (팀 로딩 중엔 TeamLoading 화면이라 이동할 곳이 없다)
  usePushNavigation(navRef, navReady, teamLoaded && !teamLoading ? activeTeam?.team.id : null);

  if (!authInitialized || !onboardingLoaded || !unlocked) {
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
        ) : !session ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="SignUp" component={SignUpScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          </>
        ) : !teamLoaded || teamLoading ? (
          <Stack.Screen name="TeamLoading" component={LoadingScreen} />
        ) : !activeTeam ? (
          <Stack.Screen name="TeamOnboarding" component={TeamStartScreen} />
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabNavigator} />
            <Stack.Screen name="TeamSettings" component={TeamSettingsScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
