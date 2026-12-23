import { useEffect } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { RootNavigator } from './src/navigation/RootNavigator';
import { usePendingInviteStore } from './src/features/team/stores/pendingInviteStore';
import { useAuthStore } from './src/features/auth/stores/authStore';
import { useAppFonts } from './src/lib/fonts';
import { ToastHost } from './src/components/Toast';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { OfflineBanner } from './src/components/OfflineBanner';

/** 쿼리든 프래그먼트든 상관없이 값을 꺼낸다 — Supabase는 둘 다 쓴다 */
function paramOf(url: string, key: string) {
  const m = url.match(new RegExp(`[#?&]${key}=([^&]*)`));
  return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
}

function handleIncomingUrl(url: string | null) {
  if (!url) return;
  const parsed = Linking.parse(url);

  // 만료됐거나 이미 쓴 메일 링크는 type=recovery 없이 오류만 달고 돌아온다 — 이유를 로그인 화면에 남긴다
  if (paramOf(url, 'error') || paramOf(url, 'error_code')) {
    useAuthStore.getState().reportLinkError(paramOf(url, 'error_code'), paramOf(url, 'error_description'));
    return;
  }

  const code = parsed.queryParams?.code;
  if (parsed.hostname === 'join' && typeof code === 'string') {
    usePendingInviteStore.getState().setCode(code);
    return;
  }

  // 비밀번호 재설정 메일의 링크 — 토큰으로 세션을 세우고 새 비밀번호 화면을 띄운다
  if (parsed.queryParams?.type === 'recovery' || /type=recovery/.test(url)) {
    useAuthStore.getState().startRecovery(url);
  }
}

export default function App() {
  // 폰트 로딩 상태와 무관하게 항상 렌더링한다 - 폰트 로딩이 늦거나 실패해도
  // 화면 자체가 안 뜨는 일이 없어야 한다. 로딩 전에는 시스템 폰트로 보이다가
  // 로딩이 끝나면 적용되는 게 맞는 동작이다.
  useAppFonts();

  useEffect(() => {
    Linking.getInitialURL().then(handleIncomingUrl);
    const subscription = Linking.addEventListener('url', ({ url }) => handleIncomingUrl(url));
    return () => subscription.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: '#07100D' }}>
        <ErrorBoundary>
          <RootNavigator />
        </ErrorBoundary>
        <OfflineBanner />
        <ToastHost />
        <StatusBar style="light" />
      </View>
    </SafeAreaProvider>
  );
}
