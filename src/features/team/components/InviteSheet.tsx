// 팀원 초대 시트 (팀장만 연다) — 초대 코드 복사와 링크 보내기
import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { ForestSurface } from '../../../components/ForestSurface';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { colors, font } from '../../../theme';
import { useTeamStore } from '../stores/teamStore';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;

export function InviteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const team = useTeamStore((s) => s.activeTeam?.team);
  const [note, setNote] = useState('');
  useEffect(() => { if (visible) setNote(''); }, [visible]);
  if (!team) return null;
  const code = team.invite_code;
  const copy = () => code && Clipboard.setStringAsync(code).then(() => setNote('초대 코드를 복사했어요'), () => setNote('복사하지 못했어요. 코드를 길게 눌러 복사해 주세요'));
  const share = () => Share.share({ message: `${team.name}에 초대할게요! 아래 링크를 눌러 참여해주세요.\n${SUPABASE_URL}/functions/v1/invite-redirect?code=${code}` }).catch(() => setNote('공유 창을 열지 못했어요. 코드를 복사해 보내 주세요'));
  return (
    <Sheet visible={visible} onClose={onClose} title="팀원 초대">
      <ForestSurface>
        <Text style={styles.eyebrow}>TEAM INVITE</Text>
        <Text selectable style={styles.code}>{code ?? '불러오지 못했어요'}</Text>
        <Text style={styles.sub}>{code ? `이 코드를 입력하면 바로 ${team.name} 팀원이 돼요.` : '네트워크를 확인하고 앱을 다시 열어 주세요.'}</Text>
      </ForestSurface>
      <Text accessibilityLiveRegion="polite" style={styles.note}>{note}</Text>
      <View style={styles.row}>
        <PrimaryButton label="코드 복사" icon="copy" quiet disabled={!code} onPress={copy} style={styles.half} />
        <PrimaryButton label="링크 보내기" icon="send" disabled={!code} onPress={share} style={styles.half} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  eyebrow: { color: colors.iconTile, fontSize: 11, lineHeight: 16, fontWeight: '800', letterSpacing: 1.2 },
  code: { marginTop: 8, color: colors.text, fontSize: 25, lineHeight: 32, fontWeight: '800', letterSpacing: 1 },
  sub: { marginTop: 8, color: colors.textBody, ...font.sub, lineHeight: 24 },
  note: { minHeight: 24, marginTop: 8, color: colors.green, ...font.sub, lineHeight: 24, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  half: { flex: 1, paddingHorizontal: 8 },
});
