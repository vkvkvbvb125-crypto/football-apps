// 구장 예약 기록 — Kickday 시안 31 (팀장). 대관비가 정산으로 이어지는 규칙은 bookingStore·save_match_booking 그대로다.
// 예약·결제는 앱 안에서 하지 않는다 — 예약 링크는 외부 브라우저로 열기만 한다.
import { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, LoadingState } from '../../components/EmptyState';
import { Field, FieldButton, FieldLabel } from '../../components/Field';
import { ForestSurface } from '../../components/ForestSurface';
import { FormScreen } from '../../components/FormScreen';
import { Pressable } from '../../components/Pressable';
import { StackHeader } from '../../components/StackHeader';
import { showToast } from '../../components/Toast';
import { Text } from '../../components/nativeText';
import { Icon } from '../../kickday/Icon';
import { colors, font } from '../../theme';
import { VenuePicker, recentVenues } from '../attendance/components/PlaceSearchModal';
import type { MatchWithVotes } from '../attendance/services/attendanceService';
import { useAttendanceStore } from '../attendance/stores/attendanceStore';
import { resolveCapacity } from '../attendance/utils/capacity';
import { matchWhen } from '../attendance/utils/matchWhen';
import { isHttpUrl, splitAmount } from '../settlement/utils/split';
import { useTeamStore } from '../team/stores/teamStore';
import { SYNC_MESSAGE, useBookingStore, type Booking } from './bookingStore';

/** 예약 페이지를 외부 브라우저로 연다 (http/https 만) */
export function openBookingUrl(url: string | null | undefined) {
  if (url && isHttpUrl(url)) Linking.openURL(url.trim()).catch(() => {});
}

export function BookingScreen({ navigation, route }: NativeStackScreenProps<any>) {
  const matchId = (route.params as { matchId?: string } | undefined)?.matchId;
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const match = useAttendanceStore((s) => s.matches.find((m) => m.id === matchId));
  const booking = useBookingStore((s) => (matchId ? s.byMatch[matchId] : undefined));
  const loaded = useBookingStore((s) => s.loaded);
  const error = useBookingStore((s) => s.error);
  const load = useBookingStore((s) => s.load);

  // 활성 팀 경기이고, 이미 있는 기록을 읽은 뒤에만 쓴다 — 못 읽은 채 저장하면 예전 기록을 덮는다
  if (!activeTeam || activeTeam.role !== 'admin' || match?.team_id !== activeTeam.team.id || error || !loaded) {
    return (
      <SafeAreaView style={styles.root}>
        <StackHeader title="구장 예약 기록" onBack={navigation.goBack} />
        {!activeTeam || activeTeam.role !== 'admin' || match?.team_id !== activeTeam.team.id ? (
          <EmptyState icon="calendar-days" title="경기를 찾을 수 없어요" subtitle="취소됐거나 다른 팀의 경기예요." />
        ) : error ? (
          <EmptyState large icon="cloud-off" title="예약 기록을 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={() => load(activeTeam.team.id)} />
        ) : (
          <LoadingState />
        )}
      </SafeAreaView>
    );
  }
  return <BookingForm key={match.id} match={match} booking={booking} goBack={navigation.goBack} />;
}

function BookingForm({ match, booking, goBack }: { match: MatchWithVotes; booking?: Booking; goBack: () => void }) {
  const teamId = match.team_id;
  const save = useBookingStore((s) => s.save);
  const addFavorite = useBookingStore((s) => s.addFavorite);
  const favorites = useBookingStore((s) => s.favorites);
  const matches = useAttendanceStore((s) => s.matches);
  const memberCount = useTeamStore((s) => s.members.length);
  const known = match.location || booking?.venue_name || '';
  const usual = booking ? undefined : favorites.find((f) => f.name === known);
  const [venue, setVenue] = useState(known);
  const [venueTeamId, setVenueTeamId] = useState<string | undefined>();
  const [feeText, setFeeText] = useState(String(booking?.fee ?? usual?.default_fee ?? ''));
  const [memo, setMemo] = useState(booking?.memo ?? '');
  const [bookingRef, setBookingRef] = useState(booking?.booking_ref ?? '');
  const [url, setUrl] = useState(booking?.booking_url ?? usual?.booking_url ?? '');
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [favorite, setFavorite] = useState<'idle' | 'saving' | 'saved'>('idle');

  const when = matchWhen(match.match_date);
  const fee = Number(feeText.replace(/[^0-9]/g, '')) || 0;
  const urlBad = !!url.trim() && !isHttpUrl(url);
  const attend = resolveCapacity(match.votes, match.capacity, memberCount).attendCount;

  // 이미 같은 값으로 저장해 둔 구장이면 저장 버튼이 필요 없다
  const same = favorite === 'idle' && favorites.some((f) => f.name === venue.trim() && f.default_fee === (fee > 0 ? fee : null) && (f.booking_url ?? '') === url.trim());

  const submit = async () => {
    if (saving) return; // 저장 중 연타 방지 (서버도 차액만 반영해 이중 반영은 없음)
    if (!venue.trim()) return showToast({ message: '구장을 골라 주세요' });
    if (fee <= 0) return showToast({ message: '구장비를 입력해 주세요' });
    if (urlBad) return showToast({ message: '예약 링크 주소를 확인해 주세요' });
    setSaving(true);
    try {
      const sync = await save({ teamId, matchId: match.id, venueName: venue, fee, bookingRef, bookingUrl: url, memo, venueTeamId });
      goBack();
      showToast({ message: SYNC_MESSAGE[sync], duration: 3500 });
    } catch (e) {
      setSaving(false);
      showToast({ message: e instanceof Error && e.message ? e.message : '저장하지 못했어요. 다시 시도해 주세요', duration: 3500 });
    }
  };

  const saveFavorite = async () => {
    setFavorite('saving');
    try {
      await addFavorite({ teamId, name: venue, defaultFee: fee > 0 ? fee : null, bookingUrl: url || null });
      setFavorite('saved');
    } catch {
      setFavorite('idle');
      showToast({ message: '자주 가는 구장에 저장하지 못했어요. 다시 눌러 주세요' });
    }
  };

  return (
    <>
      <FormScreen title="구장 예약 기록" leave="back" onLeave={goBack} submitLabel="기록 저장" submitting={saving} onSubmit={submit}>
        <ForestSurface>
          <Text style={styles.when}>{when.date} · {when.time}</Text>
          <Text style={styles.venue}>{venue || '장소 미정'}</Text>
        </ForestSurface>
        <View style={styles.status}>
          <Text accessibilityRole="header" style={styles.statusTitle}>예약 상태</Text>
          <View style={[styles.chip, booking && styles.chipOn]}><Text style={[styles.chipText, booking && styles.chipTextOn]}>{booking ? '예약 완료' : '예약 전'}</Text></View>
        </View>
        {!known && (
          <>
            <FieldLabel>구장</FieldLabel>
            <FieldButton label="구장" value={venue || '구장 고르기'} onPress={() => setPicking(true)} />
          </>
        )}
        <FieldLabel>구장비 (원)</FieldLabel>
        <Field value={feeText} onChangeText={(t) => setFeeText(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={8} placeholder="예: 150000" accessibilityLabel="구장비 (원)" style={font.num} />
        <Text style={styles.hint}>
          {fee <= 0 ? '구장비를 넣으면 1인당 금액을 미리 보여 드려요.' : attend > 0 ? `지금 참석 ${attend}명이면 1인당 ${splitAmount(fee, attend).perPerson.toLocaleString()}원이에요.` : '참석자가 정해지면 1인당 금액이 계산돼요.'}
        </Text>
        <FieldLabel>메모</FieldLabel>
        <Field value={memo} onChangeText={setMemo} maxLength={200} placeholder="예: 조끼 대여 포함" accessibilityLabel="메모" />
        <FieldLabel>예약번호 (선택)</FieldLabel>
        <Field value={bookingRef} onChangeText={setBookingRef} maxLength={100} placeholder="구장에서 받은 번호" accessibilityLabel="예약번호" />
        <FieldLabel>예약 링크 (선택)</FieldLabel>
        <Field value={url} onChangeText={setUrl} error={urlBad} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https:// 구장 예약 페이지" accessibilityLabel="예약 링크" />
        {urlBad && <Text style={[styles.hint, { color: colors.danger }]}>http:// 또는 https:// 로 시작하는 주소만 쓸 수 있어요.</Text>}
        {!!venue.trim() && !urlBad && !same && (
          <Pressable onPress={saveFavorite} disabled={favorite !== 'idle'} accessibilityRole="button" style={styles.favorite}>
            <Icon name={favorite === 'saved' ? 'circle-check' : 'plus'} size={16} color={colors.green} />
            <Text style={styles.favoriteText}>{favorite === 'saved' ? '자주 가는 구장에 저장했어요' : '이 구장을 자주 가는 구장에 저장'}</Text>
          </Pressable>
        )}
        <Text style={styles.hint}>팀에 예약 내용을 기록해요. 실제 구장 예약은 별도로 진행해 주세요.{'\n'}구장비는 정산에 자동으로 들어가요. 입금이 시작된 정산은 그대로예요.</Text>
      </FormScreen>
      <VenuePicker
        visible={picking}
        onClose={() => setPicking(false)}
        favorites={favorites}
        recent={recentVenues(matches)}
        onSelect={(v) => {
          setVenue(v.name);
          setVenueTeamId(v.favorite?.team_id);
          if (v.favorite?.default_fee != null) setFeeText(String(v.favorite.default_fee));
          if (v.favorite?.booking_url) setUrl(v.favorite.booking_url);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  when: { color: colors.iconTile, fontSize: 12, lineHeight: 24, fontWeight: '800', letterSpacing: 0.6, ...font.num },
  venue: { marginTop: 8, color: colors.text, ...font.section, lineHeight: 24 },
  status: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 48, marginTop: 8 },
  statusTitle: { color: colors.text, ...font.section },
  chip: { borderRadius: 8, paddingHorizontal: 8, backgroundColor: colors.modalRaised },
  chipOn: { backgroundColor: colors.greenSurface },
  chipText: { color: colors.textBody, fontSize: 12, lineHeight: 24, fontWeight: '700' },
  chipTextOn: { color: colors.green },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 24 },
  favorite: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, marginTop: 8 },
  favoriteText: { flexShrink: 1, color: colors.green, ...font.sub, lineHeight: 24, fontWeight: '700' },
});
