// 전체 오류 (시안 71) — 로그인 확인이나 팀 목록부터 불러오지 못해 보여 줄 화면이 없을 때.
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '../../components/EmptyState';
import { Pressable } from '../../components/Pressable';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Text } from '../../components/nativeText';
import { loadSchedule, upcoming, useSavedSchedule } from '../../lib/savedSchedule';
import { useLock } from '../../lib/useLock';
import { KickdayLogo } from '../../kickday/KickdayLogo';
import { colors, font, size } from '../../theme';
import { reconnect } from './reconnect';

export function ConnectionErrorScreen({ navigation }: any) {
  const saved = useSavedSchedule((s) => s.saved);
  const lock = useLock();
  useEffect(() => {
    void loadSchedule();
  }, []);
  const hasSaved = upcoming(saved?.matches ?? []).length > 0;
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.head}><KickdayLogo /></View>
      <ScrollView contentContainerStyle={styles.body}>
        <EmptyState large icon="cloud-off" title="일정을 불러오지 못했어요" subtitle={`잠시 후 다시 시도해 주세요.${hasSaved ? '\n저장해 둔 일정은 지금도 볼 수 있어요.' : ''}`} />
        <PrimaryButton icon="refresh-cw" label="다시 시도" loading={lock.busy('retry')} loadingLabel="불러오는 중" onPress={() => lock.run('retry', reconnect)} />
        {hasSaved && (
          <Pressable onPress={() => navigation.navigate('SavedSchedule')} accessibilityRole="button" style={styles.link}>
            <Text style={styles.linkText}>저장된 일정 보기</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  head: { minHeight: 68, justifyContent: 'center', paddingHorizontal: size.inset },
  body: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: size.inset, paddingBottom: 72 },
  link: { minHeight: size.touch, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  linkText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
});
