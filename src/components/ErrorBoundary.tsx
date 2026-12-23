// 19 오류 화면 (앱 전체) — 화면을 그리다 예외가 나면 흰 화면 대신 이 화면. '다시 시도'는 앱 화면을 처음부터 다시 그린다.
// 목록·카드 안의 불러오기 실패는 ErrorRetry / EmptyState(다시 시도)가 따로 맡는다.
import { Component, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ScreenBackground } from './ScreenBackground';
import { PrimaryButton } from './PrimaryButton';
import { Text } from './nativeText';
import { colors, font } from '../theme';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.warn('[app] 화면 오류', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <ErrorScreen onRetry={() => this.setState({ error: null })} />;
  }
}

export function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.root} accessibilityRole="alert">
      <ScreenBackground />
      <Ionicons name="alert-circle-outline" size={44} color={colors.textMuted} />
      <Text style={styles.title}>화면을 보여 주지 못했어요</Text>
      <Text style={styles.sub}>잠시 후 다시 시도해 주세요.{'\n'}계속 이러면 앱을 껐다 켜 주세요.</Text>
      <PrimaryButton label="다시 시도" onPress={onRetry} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10, backgroundColor: colors.bgRoot },
  title: { color: colors.text, ...font.section, marginTop: 8, textAlign: 'center' },
  sub: { color: colors.textMuted, ...font.body, lineHeight: 20, textAlign: 'center' },
  button: { alignSelf: 'stretch', marginTop: 16 },
});
