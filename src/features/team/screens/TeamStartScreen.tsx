// src/features/team/screens/TeamStartScreen.tsx — 로그인 직후 팀 선택 단계 (리디자인 적용판)
// rn-code 원본은 팀 이름 입력이 없고(onCreate()만 호출) 초대 코드도 6칸 탭-삭제 전용
// 목업이라, 실제 8자리 invite_code 스펙(supabase/schema.sql)과 teamStore API에 맞춰
// 이름 입력 폼 + 실제 키보드 입력을 붙였다.
import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import type { TextInput as RNTextInput } from 'react-native';
import { Text, TextInput } from '../../../components/nativeText';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { glass, colors, alpha } from '../../../theme';
import { useTeamStore } from '../stores/teamStore';
import { useAuthStore } from '../../auth/stores/authStore';
import { signOutWithCleanup } from '../../../lib/sessionCleanup';
import { usePendingInviteStore } from '../stores/pendingInviteStore';
import { SPORTS, type Sport } from '../../../lib/sport';
import { AccountLinks } from '../../account/AccountLinks';

// 새 팀은 12자리, 2026-12 이전에 만든 팀은 8자리 초대코드
const CODE_LENGTH = 12;
const MIN_CODE_LENGTH = 8;

export function TeamStartScreen() {
  const [pick, setPick] = useState<'create' | 'join' | null>(null);
  const [teamName, setTeamName] = useState('');
  const [sport, setSport] = useState<Sport>('futsal');
  const [code, setCode] = useState('');
  const codeInputRef = useRef<RNTextInput>(null);

  const session = useAuthStore((s) => s.session);
  const loading = useTeamStore((s) => s.loading);
  const error = useTeamStore((s) => s.error);
  const createTeam = useTeamStore((s) => s.createTeam);
  const joinTeam = useTeamStore((s) => s.joinTeam);

  const pendingInviteCode = usePendingInviteStore((s) => s.code);
  const clearPendingInvite = usePendingInviteStore((s) => s.clear);

  useEffect(() => {
    if (pendingInviteCode) {
      setPick('join');
      setCode(pendingInviteCode);
      clearPendingInvite();
    }
  }, [pendingInviteCode]);

  const userName = (session?.user.user_metadata as { full_name?: string } | undefined)?.full_name ?? '회원';

  const handleCreate = () => {
    if (!teamName.trim()) return;
    createTeam(teamName.trim(), sport);
  };

  const handleJoin = () => {
    if (code.trim().length < MIN_CODE_LENGTH) return;
    joinTeam(code.trim());
  };

  return (
    <ScreenGradient>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.root}>
        <Pressable onPress={signOutWithCleanup} style={styles.signOutRow}>
          <Text style={styles.signOutText}>로그아웃</Text>
        </Pressable>

        <View style={{ gap: 8, paddingTop: 10 }}>
          <View style={styles.greetRow}>
            <Image
              source={require('../../../../assets/kickday_logo.png')}
              style={{ width: 26, height: 26 }}
              resizeMode="contain"
            />
            <Text style={styles.greet}>{userName}님, 반가워요</Text>
          </View>
          <Text style={styles.title}>
            마지막 단계예요{'\n'}
            <Text style={{ color: colors.green }}>팀을 선택해주세요</Text>
          </Text>
        </View>

        <Pressable onPress={() => setPick('create')} style={[styles.card, pick === 'create' && styles.cardOn]}>
          <View style={styles.cardRow}>
            <View style={[styles.icon, { backgroundColor: colors.greenSoft }]}>
              <Ionicons name="add" size={20} color={colors.green} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.cardTitle}>새 팀 만들기</Text>
              <Text style={styles.cardSub}>내가 총무가 되어 팀을 운영해요</Text>
            </View>
          </View>

          {pick === 'create' && (
            <View style={styles.inlineForm}>
              <TextInput
                style={styles.nameInput}
                placeholder="팀 이름 (예: 강남 풋살 모임)"
                placeholderTextColor={colors.placeholder}
                value={teamName}
                onChangeText={setTeamName}
              />
              {/* 종목은 팀 단위로 고정 — 정원·쿼터 시간·포지션 기본값이 여기서 정해진다 */}
              <Text style={styles.sportLabel}>종목</Text>
              <View style={styles.sportRow} accessibilityRole="radiogroup">
                {(Object.keys(SPORTS) as Sport[]).map((key) => {
                  const on = sport === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => setSport(key)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      style={[styles.sportCard, on && styles.sportCardOn]}
                    >
                      <View style={styles.sportHead}>
                        <Text style={[styles.sportName, on && { color: colors.green }]}>{SPORTS[key].label}</Text>
                        <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={on ? colors.green : colors.textFaint} />
                      </View>
                      <Text style={styles.sportDesc}>{SPORTS[key].desc}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.sportNote}>종목은 팀을 만든 뒤 바꿀 수 없어요</Text>
            </View>
          )}
        </Pressable>

        <Pressable onPress={() => setPick('join')} style={[styles.card, pick === 'join' && styles.cardOn]}>
          <View style={styles.cardRow}>
            <View style={[styles.icon, { backgroundColor: colors.fillMuted }]}>
              <Ionicons name="arrow-forward" size={20} color={colors.textStrong} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.cardTitle}>초대 코드로 참여</Text>
              <Text style={styles.cardSub}>받은 초대 코드를 입력해요</Text>
            </View>
          </View>

          {pick === 'join' && (
            <>
              <Pressable onPress={() => codeInputRef.current?.focus()} style={styles.codeRow}>
                {Array.from({ length: CODE_LENGTH }).map((_, i) => (
                  <View key={i} style={[styles.codeCell, i === code.length && styles.codeCellActive]}>
                    <Text style={styles.codeText}>{code[i] ?? ''}</Text>
                  </View>
                ))}
              </Pressable>
              <TextInput
                ref={codeInputRef}
                value={code}
                onChangeText={(t) => setCode(t.replace(/[^a-zA-Z0-9]/g, '').slice(0, CODE_LENGTH))}
                autoFocus
                autoCapitalize="none"
                style={styles.hiddenInput}
              />
            </>
          )}
        </Pressable>

        <View style={{ flex: 1 }} />

        {!!error && <Text style={styles.errorText}>{error}</Text>}

        <Text style={styles.note}>
          팀은 나중에 여러 개 만들 수도 있어요.{'\n'}초대 링크를 받았다면 링크만 눌러도 바로 참여됩니다.
        </Text>

        {pick === 'join' ? (
          <Pressable
            disabled={code.length < MIN_CODE_LENGTH || loading}
            onPress={handleJoin}
            style={[styles.cta, (code.length < MIN_CODE_LENGTH || loading) && { opacity: 0.4 }]}
          >
            <Text style={styles.ctaText}>{loading ? '참여 중…' : '참여하기'}</Text>
          </Pressable>
        ) : pick === 'create' ? (
          <Pressable
            disabled={!teamName.trim() || loading}
            onPress={handleCreate}
            style={[styles.cta, (!teamName.trim() || loading) && { opacity: 0.4 }]}
          >
            <Text style={styles.ctaText}>{loading ? '만드는 중…' : '만들기'}</Text>
          </Pressable>
        ) : null}

        <AccountLinks />
      </ScrollView>
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 34, gap: 18 },
  signOutRow: { alignSelf: 'flex-end', justifyContent: 'center' },
  signOutText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  greetRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  greet: { flex: 1, color: colors.textDim, fontSize: 12, fontWeight: '700' },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.7, lineHeight: 34 },

  card: {
    padding: 16,
    ...glass,
  },
  cardOn: { backgroundColor: alpha(colors.green, 0.09), borderColor: colors.greenDeep },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  cardSub: { color: colors.textMuted, fontSize: 12.5, fontWeight: '500' },

  inlineForm: { paddingTop: 14, marginTop: 14, borderTopWidth: 1, borderTopColor: colors.border },
  sportLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  sportRow: { flexDirection: 'row', gap: 8 },
  sportCard: {
    flex: 1,
    minWidth: 0,
    gap: 4,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.inputBg,
  },
  sportCardOn: { borderColor: colors.green, backgroundColor: alpha(colors.green, 0.09) },
  sportHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  sportName: { flexShrink: 1, color: colors.text, fontSize: 14, fontWeight: '800' },
  sportDesc: { color: colors.textMuted, fontSize: 11.5, fontWeight: '500', lineHeight: 16 },
  sportNote: { color: colors.textFaint, fontSize: 11.5, marginTop: 8 },
  nameInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 14,
    backgroundColor: colors.inputBg,
  },

  codeRow: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 14,
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  codeCell: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  codeCellActive: { borderColor: colors.green },
  codeText: { color: colors.text, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  hiddenInput: { position: 'absolute', minWidth: 0, minHeight: 0, width: 0, height: 0, opacity: 0 },

  errorText: { color: colors.danger, fontSize: 12.5, textAlign: 'center' },
  note: { color: colors.textFaint, fontSize: 12, textAlign: 'center', lineHeight: 18 },
  cta: { height: 52, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: colors.bgRoot, fontSize: 15, fontWeight: '800' },
});
