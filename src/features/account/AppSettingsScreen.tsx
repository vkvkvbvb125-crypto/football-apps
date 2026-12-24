// 앱 설정 (시안 66). 권한은 기기의 실제 값을 보여 주고, 앱이 바꿀 수 없으면 기기 설정을 연다(lib/permissions).
// 종류별 알림 스위치는 서버에 저장할 곳이 없어 두지 않았다 — 켜도 달라지지 않는 스위치가 된다.
import { useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListGroup, ListRow, SectionTitle } from '../../components/ListGroup';
import { Pressable } from '../../components/Pressable';
import { SwitchRow } from '../../components/SwitchRow';
import { StackHeader } from '../../components/StackHeader';
import { showToast } from '../../components/Toast';
import { Text } from '../../components/nativeText';
import { changePermission, readPermission, type PermissionKind, type PermissionState } from '../../lib/permissions';
import { useLock } from '../../lib/useLock';
import { colors, font, size } from '../../theme';
import { TermsDocModal } from '../auth/components/TermsDocModal';
import { useAuthStore } from '../auth/stores/authStore';
import { TERMS } from '../auth/terms';
import { registerForPushNotifications } from '../notifications/services/pushService';
import { useTeamStore } from '../team/stores/teamStore';
import { useSound, type SoundItem } from '../timer/sound';
import { findVoice, useVoice } from '../timer/voice';
import { useTour } from '../tour/tourStore';
import { DeleteAccountSheet } from './DeleteAccountSheet';

const LABEL: Record<PermissionState, string> = { on: '허용됨', off: '꺼짐', unsupported: '휴대폰 앱에서만', unknown: '확인 못 함' };

export function AppSettingsScreen({ navigation }: any) {
  const userId = useAuthStore((s) => s.session?.user.id);
  const sound = useSound();
  const korean = useVoice((s) => s.korean);
  // 소리 안내는 팀장 기기에서만 나온다 — 어느 팀에서도 팀장이 아니면 켜도 달라지지 않아 보이지 않는다
  const leads = useTeamStore((s) => s.memberships.some((m) => m.role === 'admin'));
  useEffect(() => { if (leads) void findVoice(); }, [leads]);
  const [state, setState] = useState<Partial<Record<PermissionKind, PermissionState>>>({});
  const [doc, setDoc] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const lock = useLock();

  const read = async () => {
    const [notifications, location] = await Promise.all([readPermission('notifications'), readPermission('location')]);
    if (lock.alive()) setState({ notifications, location });
  };
  // 기기 설정에서 바꾸고 돌아오면 바로 맞춘다
  useEffect(() => {
    void read();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void read(); });
    return () => sub.remove();
  }, []);

  const change = (kind: PermissionKind) =>
    lock.run(kind, async () => {
      try {
        const now = await changePermission(kind);
        if (kind === 'notifications' && now === 'on' && userId) void registerForPushNotifications(userId);
      } catch {
        showToast({ message: '설정을 열지 못했어요. 휴대폰 설정에서 킥데이를 찾아 바꿔 주세요' });
      }
      await read();
    });
  const row = (kind: PermissionKind, title: string, sub: string) => {
    const now = state[kind];
    return (
      <ListRow
        title={title}
        sub={sub}
        right={now && <Text style={[styles.state, now === 'on' && { color: colors.green }]}>{LABEL[now]}</Text>}
        onPress={now && now !== 'unsupported' ? () => change(kind) : undefined}
      />
    );
  };

  const soundRow = (item: SoundItem, title: string, sub: string) => <SwitchRow title={title} sub={sub} value={sound[item] === true} disabled={sound[item] === null} onChange={(on) => sound.turn(item, on)} />;

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="설정" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <SectionTitle title="알림" />
        <ListGroup>{row('notifications', '팀 알림', '경기·공지·투표·정산 소식을 받아요.')}</ListGroup>
        {leads && (
          <>
            <SectionTitle title="매치데이" />
            <ListGroup>
              {soundRow('all', '소리 안내', '내가 팀장인 경기를 이 기기에서 소리로 알려요.')}
              {sound.all && soundRow('whistle', '경기 휘슬', '시작, 쿼터 교체, 종료 때 휘슬과 진동')}
              {sound.all && korean !== false && soundRow('time', '남은 시간', '5분, 1분, 30초 전에 음성으로')}
              {sound.all && korean !== false && soundRow('score', '스코어', '득점과 쿼터 종료 때 음성으로')}
              {sound.all && korean !== false && soundRow('result', '경기 결과', '경기가 끝나면 음성으로')}
            </ListGroup>
            {sound.all && korean === false && <Text style={styles.note}>이 기기에서는 한국어 음성을 쓸 수 없어 휘슬만 울려요.</Text>}
          </>
        )}
        <SectionTitle title="접근 권한" />
        <ListGroup>{row('location', '위치 사용', '가까운 풋살장을 찾을 때만 사용해요.')}</ListGroup>
        <SectionTitle title="서비스 정보" />
        <ListGroup>
          <ListRow icon="house" title="홈 안내 다시 보기" onPress={() => { useTour.getState().replay(); navigation.popTo('Main', { screen: 'Home' }); }} />
          <ListRow icon="file-text" title="이용약관" onPress={() => setDoc('tos')} />
          <ListRow icon="shield-check" title="개인정보처리방침" onPress={() => setDoc('privacy')} />
          <ListRow icon="info" title="앱 버전" value={Constants.expoConfig?.version ?? '확인 못 함'} />
        </ListGroup>
        <View style={styles.grow} />
        <Pressable onPress={() => setLeaving(true)} accessibilityRole="button" style={styles.leave}>
          <Text style={styles.leaveText}>회원 탈퇴</Text>
        </Pressable>
      </ScrollView>
      <TermsDocModal doc={TERMS.find((t) => t.key === doc) ?? null} onClose={() => setDoc(null)} />
      {leaving && <DeleteAccountSheet onClose={() => setLeaving(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  body: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 16 },
  state: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  note: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  grow: { flex: 1, minHeight: 16 },
  leave: { minHeight: size.touch, alignItems: 'center', justifyContent: 'center' },
  leaveText: { color: colors.danger, ...font.sub, lineHeight: 24 },
});
