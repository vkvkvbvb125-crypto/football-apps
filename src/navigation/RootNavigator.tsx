import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuthStore } from '../features/auth/stores/authStore';
import { LoginScreen } from '../features/auth/screens/LoginScreen';
import { useTeamStore } from '../features/team/stores/teamStore';
import { TeamStartScreen } from '../features/team/screens/TeamStartScreen';
import { useOnboardingStore } from '../features/onboarding/stores/onboardingStore';
import { OnboardingScreen } from '../features/onboarding/screens/OnboardingScreen';
import { MainTabNavigator } from './MainTabNavigator';
import { TeamSettingsScreen } from '../features/team/screens/TeamSettingsScreen';
import { registerForPushNotifications, subscribeToPushEvents } from '../features/notifications/services/pushService';
import { useNotificationsStore } from '../features/notifications/stores/notificationsStore';
import { ScreenBackground } from '../components/ScreenBackground';
import { colors } from '../theme';

const Stack = createNativeStackNavigator();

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

  const userId = session?.user.id;
  useEffect(() => {
    if (userId) {
      loadMemberships();
      registerForPushNotifications(userId);
    } else {
      resetTeam();
    }
  }, [userId]);

  // 푸시를 받거나 누르면 알림벨 목록·배지를 바로 새로 불러온다
  useEffect(() => {
    if (!userId) return;
    return subscribeToPushEvents(() => useNotificationsStore.getState().load());
  }, [userId]);

  if (!authInitialized || !onboardingLoaded) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
        {!onboardingSeen ? (
          <Stack.Screen name="Onboarding">
            {() => <OnboardingScreen onDone={markOnboardingSeen} />}
          </Stack.Screen>
        ) : !session ? (
          <Stack.Screen name="Login" component={LoginScreen} />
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
