// 경기 만들기(시안 34·35)와 수정(30) — 한 화면. 저장 규칙은 attendanceStore, 예약 기록 붙이기는 attachFavoriteBooking 그대로다.
// 파라미터: matchId 가 있으면 수정, date(ISO)는 처음 날짜, repeat 는 '매주 반복'을 켠 채 시작.
import { useEffect, useRef, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CheckBox } from '../../../components/CheckBox';
import { EmptyState } from '../../../components/EmptyState';
import { Field, FieldButton, FieldLabel } from '../../../components/Field';
import { FormScreen } from '../../../components/FormScreen';
import { Pressable } from '../../../components/Pressable';
import { Segmented } from '../../../components/Segmented';
import { StackHeader } from '../../../components/StackHeader';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { DAY_MS, dayKey, kstDate, kstFormat } from '../../../lib/kst';
import { sportOf } from '../../../lib/sport';
import { colors, font, raised, size } from '../../../theme';
import { useAuthStore } from '../../auth/stores/authStore';
import { rememberVisit } from '../../booking/bookingVisit';
import { attachFavoriteBooking, pickedFavorite, useBookingStore, type FavoriteVenue } from '../../booking/bookingStore';
import { notifyTeamOrTell } from '../../notifications/services/pushService';
import { useTeamStore } from '../../team/stores/teamStore';
import { DateTimeSheet, type DayTime } from '../components/DateTimeSheet';
import { VenuePicker, recentVenues, type VenuePick } from '../components/PlaceSearchModal';
import type { MatchWithVotes } from '../services/attendanceService';
import { fetchPartnerVenues, type Venue } from '../services/venueService';
import { isActiveTeamMatch, useAttendanceStore } from '../stores/attendanceStore';
import { matchWhen } from '../utils/matchWhen';
import { presetDeadline, voteDeadline } from '../utils/voteDeadline';

const REPEAT_COUNT = 12;
const WEEK_MS = 7 * DAY_MS;
type DeadlineKind = '2' | '1' | 'custom';

const split = (d: Date): DayTime => ({ day: kstFormat(d).slice(0, 10), time: kstFormat(d).slice(11) });
const at = (v: DayTime) => kstDate(v.day, v.time);

export function MatchFormScreen({ navigation, route }: NativeStackScreenProps<any>) {
  const p = (route.params ?? {}) as { matchId?: string; date?: string; time?: string; capacity?: number; repeat?: boolean };
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const match = useAttendanceStore((s) => s.matches.find((m) => m.id === p.matchId));
  // 처음 연 팀의 양식만 보인다 — 팀이 바뀌면 이전 팀 구장·대관비가 새 팀 경기에 섞이지 않게 닫는다
  const openedFor = useRef(activeTeam?.team.id).current;

  if (!activeTeam || activeTeam.role !== 'admin' || activeTeam.team.id !== openedFor || (p.matchId && !match)) {
    return (
      <SafeAreaView style={styles.root}>
        <StackHeader title={p.matchId ? '경기 수정' : '경기 만들기'} onBack={navigation.goBack} />
        <EmptyState icon="calendar-days" title={p.matchId ? '경기를 찾을 수 없어요' : '경기를 만들 수 없어요'} subtitle={p.matchId ? '취소됐거나 다른 팀의 경기예요.' : '팀장만 만들 수 있어요. 지금 팀을 확인해 주세요.'} />
      </SafeAreaView>
    );
  }
  return <MatchForm key={p.matchId ?? 'new'} match={match} date={p.date} time={p.time} capacity={p.capacity} startRepeat={!!p.repeat} navigation={navigation} />;
}

function MatchForm({ match, date, time = '20:00', capacity, startRepeat, navigation }: { match?: MatchWithVotes; date?: string; /** 팀 설정의 정기 경기에서 온 시작 시간·정원 */ time?: string; capacity?: number; startRepeat: boolean; navigation: NativeStackScreenProps<any>['navigation'] }) {
  const sport = useTeamStore((s) => sportOf(s.activeTeam?.team));
  const matches = useAttendanceStore((s) => s.matches);
  const createMatch = useAttendanceStore((s) => s.createMatch);
  const createMatches = useAttendanceStore((s) => s.createMatches);
  const updateMatch = useAttendanceStore((s) => s.updateMatch);
  const favorites = useBookingStore((s) => s.favorites);

  const [when, setWhen] = useState<DayTime>(() =>
    match ? split(new Date(match.match_date)) : { day: date ? dayKey(new Date(date)) : dayKey(new Date(Date.now() + 2 * DAY_MS)), time }
  );
  const [external, setExternal] = useState(match?.match_type === 'external');
  const [opponent, setOpponent] = useState(match?.opponent_name ?? '');
  const [pending, setPending] = useState(match ? !match.location : false);
  const [place, setPlace] = useState<VenuePick | null>(
    match?.location ? { name: match.location, category: match.place_category, address: match.address, latitude: match.latitude, longitude: match.longitude } : null
  );
  const [location, setLocation] = useState(match?.location ?? '');
  const [kind, setKind] = useState<DeadlineKind>(() => {
    if (!match) return '1';
    const same = (days: number) => !!match.vote_deadline && Date.parse(match.vote_deadline) === presetDeadline(new Date(match.match_date), days).getTime();
    return same(2) ? '2' : same(1) ? '1' : 'custom';
  });
  // 직접 설정 값 — null 은 '마감 없음', undefined 는 아직 고르지 않음(전날 18:00 을 권한다)
  const [custom, setCustom] = useState<DayTime | null | undefined>(match ? (match.vote_deadline ? split(new Date(match.vote_deadline)) : null) : undefined);
  const [repeat, setRepeat] = useState(startRepeat);
  const [quarter, setQuarter] = useState(String(match?.quarter_minutes ?? sport.periodMinutes));
  const [open, setOpen] = useState<'date' | 'time' | 'deadline' | 'venue' | null>(null);
  const [saving, setSaving] = useState(false);
  const [partners, setPartners] = useState<Venue[]>([]);
  const visited = useRef(''); // 여기서 예약 페이지를 열어 본 구장

  // 제휴 구장 표에는 아직 자료가 없어 보통 빈 목록이다 — 채워지면 구장 찾기 목록에 바로 나온다
  useEffect(() => {
    fetchPartnerVenues(new Date(at(when))).then(setPartners).catch(() => setPartners([]));
  }, [when.day]);

  const start = at(when);
  const suggested = (): DayTime => {
    const eve = { day: split(new Date(start.getTime() - DAY_MS)).day, time: '18:00' };
    return at(eve).getTime() > Date.now() ? eve : when;
  };
  const customValue = custom === undefined ? suggested() : custom;
  // 'n일 전'이 이미 지났으면 경기 시작까지. 반복 경기는 주마다 따로 센다 (이번 주만 당일이면 다음 주부터는 n일 전)
  const deadlineOf = (d: Date, now = Date.now()) => (kind === 'custom' ? customValue && new Date(d.getTime() - (start.getTime() - at(customValue).getTime())) : voteDeadline(d, Number(kind), now, match?.vote_deadline));
  const deadline = deadlineOf(start);
  const untilStart = kind !== 'custom' && deadline?.getTime() === start.getTime();
  const deadlineKept = !!match && (deadline?.toISOString() ?? null) === (match.vote_deadline ? new Date(match.vote_deadline).toISOString() : null);
  const deadlineProblem = !deadline || deadlineKept ? null : deadline > start ? '마감은 경기 시작 전이어야 해요' : deadline.getTime() < Date.now() ? '이미 지난 시각이에요. 마감을 다시 골라 주세요' : null;
  const recent = recentVenues(matches);
  const lastVenue = recent.find((v) => v.name !== location);
  const label = (d: Date) => `${matchWhen(d.toISOString()).date} ${matchWhen(d.toISOString()).time}`;

  const choose = (v: VenuePick) => {
    setPlace(v);
    setLocation(v.name);
    setPending(false);
  };

  const submit = async () => {
    if (saving) return;
    const stop = (message: string) => showToast({ message });
    // 대외전이면 상대 팀명 필수 (DB check 와 같은 규칙: 공백 제외 1~40자)
    if (external && !opponent.trim()) return stop('대외전은 상대 팀 이름이 필요해요');
    if (!pending && !location.trim()) return stop("구장을 입력하거나 '장소 미정'을 골라 주세요");
    if (!match && start.getTime() < Date.now()) return stop('이미 지난 시각이에요. 날짜와 시간을 확인해 주세요');
    if (deadlineProblem) return stop(deadlineProblem);

    // 경기를 저장할 팀은 누른 시점의 활성 팀 — 응답을 기다리는 사이 팀을 바꿔도 이 값으로 끝까지 간다
    const team = useTeamStore.getState().activeTeam;
    if (!team || (match && !isActiveTeamMatch(match.id))) return navigation.goBack();
    // 고른 구장 이름을 손으로 고쳤으면 그 구장의 주소·좌표·대관비를 쓰지 않는다
    const picked = !pending && place?.name === location.trim() ? place : null;
    const favorite: FavoriteVenue | null = pickedFavorite(picked?.favorite ?? null, useBookingStore.getState().favorites.filter((f) => f.team_id === team.team.id));
    const base = {
      location: pending ? '' : location.trim(),
      address: picked?.address ?? null,
      latitude: picked?.latitude ?? null,
      longitude: picked?.longitude ?? null,
      placeCategory: picked?.category ?? null,
      quarterMinutes: match ? Number(quarter) || sport.periodMinutes : sport.periodMinutes,
      opponentName: external ? opponent.trim() : null,
      locationPending: pending,
    };
    const week = (i: number) => {
      const d = new Date(start.getTime() + i * WEEK_MS);
      return { ...base, capacity: match?.capacity ?? capacity ?? sport.capacity, matchDate: d.toISOString(), voteDeadline: deadlineOf(d)?.toISOString() ?? null };
    };

    setSaving(true);
    let ids: string[] = [];
    let wanted = 1;
    if (match) {
      if (!(await updateMatch(match.id, { ...base, matchDate: start.toISOString(), voteDeadline: deadline?.toISOString() ?? null, matchTypeChanged: external !== (match.match_type === 'external') || (external && opponent.trim() !== match.opponent_name) }))) {
        setSaving(false);
        return stop('수정하지 못했어요. 다시 시도해 주세요');
      }
      notifyTeamOrTell(team.team.id, `${team.team.name} 경기 일정 변경`, `${label(start)}${base.location ? ` · ${base.location}` : ' · 장소 미정'}`, useAuthStore.getState().session?.user.id, undefined, 'Attendance');
      if (repeat) {
        // 이미 같은 시각에 잡힌 경기는 건너뛴다 — 반복 경기를 고치면서 또 켜도 겹쳐 생기지 않게
        const taken = new Set(matches.map((m) => Date.parse(m.match_date)));
        const extra = Array.from({ length: REPEAT_COUNT - 1 }, (_, i) => week(i + 1)).filter((w) => !taken.has(Date.parse(w.matchDate)));
        wanted = extra.length;
        ids = await createMatches(extra);
      }
    } else if (repeat) {
      wanted = REPEAT_COUNT;
      ids = await createMatches(Array.from({ length: REPEAT_COUNT }, (_, i) => week(i)));
    } else {
      ids = await createMatch(week(0));
    }
    // 예약하러 다녀온 구장이면 그 날짜의 경기는 저절로 기록하지 않고, 팀장이 확인해 적도록 기록 화면을 권한다
    const visitedId = visited.current && visited.current === base.location
      ? match?.id ?? useAttendanceStore.getState().matches.find((m) => ids.includes(m.id) && Date.parse(m.match_date) === start.getTime())?.id
      : undefined;
    attachFavoriteBooking(team.team.id, ids.filter((id) => id !== visitedId), favorite);
    if (useTeamStore.getState().activeTeam?.team.id !== team.team.id) return; // 그 사이 팀을 바꿨다 — 화면은 이미 닫힘 안내로 바뀌었다

    if (!match && ids.length === 0) {
      setSaving(false);
      return stop('경기를 만들지 못했어요. 다시 시도해 주세요');
    }
    if (visitedId) rememberVisit({ teamId: team.team.id, matchId: visitedId, venueName: base.location });
    if (match) navigation.goBack();
    else navigation.popTo('Main', { screen: 'Attendance', params: { date: start.toISOString() } });
    const short = (repeat || !match) && ids.length < wanted;
    showToast({
      message: short
        ? `${wanted}경기 중 ${ids.length}경기만 만들었어요. 나머지는 다시 만들어 주세요`
        : match
          ? repeat && ids.length > 0 ? `수정하고 ${ids.length}경기를 더 만들었어요` : '경기를 수정했어요'
          : repeat ? `${ids.length}경기를 만들었어요` : '경기를 만들었어요',
      duration: short || visitedId ? 4000 : undefined,
      ...(visitedId && { actionLabel: '예약 기록하기', onAction: () => { if (isActiveTeamMatch(visitedId)) navigation.navigate('Booking', { matchId: visitedId }); } }),
    });
  };

  return (
    <>
      <FormScreen
        title={match ? '경기 수정' : '경기 만들기'}
        leave="cancel"
        onLeave={navigation.goBack}
        submitLabel={match ? '수정하고 알림 보내기' : '경기 만들고 알림 보내기'}
        submitting={saving}
        onSubmit={submit}
        note="팀원 전체에게 경기 일정을 알려요"
      >
        <View style={styles.when}>
          <View style={styles.date}>
            <Text style={styles.firstLabel}>날짜</Text>
            <FieldButton label="날짜" value={when.day.replace(/-/g, '.')} onPress={() => setOpen('date')} />
          </View>
          <View style={styles.time}>
            <Text style={styles.firstLabel}>시작 시간</Text>
            <FieldButton label="시작 시간" value={when.time} onPress={() => setOpen('time')} />
          </View>
        </View>

        <FieldLabel>경기 유형</FieldLabel>
        <Segmented options={[{ key: 'self', label: '자체전' }, { key: 'ext', label: '대외전' }] as const} value={external ? 'ext' : 'self'} onChange={(k) => setExternal(k === 'ext')} accessibilityLabel="경기 유형" />
        {external && <Field containerStyle={styles.below} value={opponent} onChangeText={setOpponent} placeholder="상대 팀 이름" maxLength={40} accessibilityLabel="상대 팀 이름" />}

        <View style={styles.placeHead}>
          <Text style={styles.placeLabel}>장소</Text>
          <Pressable onPress={() => setPending(!pending)} accessibilityRole="checkbox" accessibilityState={{ checked: pending }} aria-checked={pending} accessibilityLabel="장소 미정" style={styles.pending}>
            <CheckBox checked={pending} />
            <Text style={styles.pendingText}>장소 미정</Text>
          </Pressable>
        </View>
        <Field
          value={pending ? '' : location}
          onChangeText={setLocation}
          editable={!pending}
          containerStyle={pending && styles.off}
          placeholder={pending ? '구장은 나중에 정해요' : '구장명 또는 주소 입력'}
          maxLength={60}
          accessibilityLabel="구장명 또는 주소"
          right={
            <Pressable onPress={() => setOpen('venue')} accessibilityRole="button" accessibilityLabel="구장 찾기" style={styles.search}>
              <Icon name="search" size={22} color={colors.iconTile} />
            </Pressable>
          }
        />
        {!pending && lastVenue && (
          <Pressable onPress={() => choose(lastVenue)} accessibilityRole="button" style={styles.recent}>
            <Icon name="history" size={16} color={colors.textMuted} />
            <Text style={styles.recentText}>최근 이용한 {lastVenue.name}</Text>
          </Pressable>
        )}

        <FieldLabel>참석 투표 마감</FieldLabel>
        <Segmented options={[{ key: '2', label: '2일 전' }, { key: '1', label: '1일 전' }, { key: 'custom', label: '직접 설정' }] as const} value={kind} onChange={setKind} accessibilityLabel="참석 투표 마감" />
        {kind === 'custom' && <FieldButton label="직접 마감 설정" value={customValue ? label(at(customValue)) : '마감 없음'} onPress={() => setOpen('deadline')} style={styles.below} />}
        {deadlineProblem ? (
          <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.danger }]}>{deadlineProblem}</Text>
        ) : (
          kind !== 'custom' && <Text style={styles.hint}>{untilStart ? `${kind}일 전은 이미 지나서 경기 시작(${label(start)})까지 받아요` : `${label(deadline!)}에 마감해요`}</Text>
        )}

        <Pressable onPress={() => setRepeat(!repeat)} accessibilityRole="checkbox" accessibilityState={{ checked: repeat }} aria-checked={repeat} accessibilityLabel="매주 같은 요일에 반복, 이번 경기 포함 총 12회" scaleOnPress={false} style={styles.repeat}>
          <View style={{ flex: 1 }}>
            <Text style={styles.repeatTitle}>매주 같은 요일에 반복</Text>
            <Text style={styles.repeatSub}>이번 경기 포함 총 {REPEAT_COUNT}회</Text>
          </View>
          <CheckBox checked={repeat} />
        </Pressable>

        {match && (
          <>
            <FieldLabel>쿼터 시간 (분)</FieldLabel>
            <Field value={quarter} onChangeText={(t) => setQuarter(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={3} accessibilityLabel="쿼터 시간 (분)" style={font.num} />
          </>
        )}
      </FormScreen>

      <DateTimeSheet visible={open === 'date'} title="날짜" mode="date" value={when} minDate={match ? undefined : new Date()} onConfirm={setWhen} onClose={() => setOpen(null)} />
      <DateTimeSheet visible={open === 'time'} title="시작 시간" mode="time" value={when} onConfirm={setWhen} onClose={() => setOpen(null)} />
      <DateTimeSheet
        visible={open === 'deadline'}
        title="투표 마감"
        mode="both"
        value={customValue ?? suggested()}
        minDate={new Date()}
        maxDay={when.day}
        validate={(v) => (at(v) > start ? '경기 시작 전까지만 고를 수 있어요' : at(v).getTime() < Date.now() ? '이미 지난 시각이에요' : null)}
        clearLabel="마감 없이 받기"
        onClear={() => setCustom(null)}
        onConfirm={setCustom}
        onClose={() => setOpen(null)}
      />
      <VenuePicker visible={open === 'venue'} onClose={() => setOpen(null)} onSelect={choose} onBooked={(v) => { visited.current = v.name.trim(); }} favorites={favorites} recent={recent} partners={partners} onUndecided={() => setPending(true)} />
    </>
  );
}

const label = { color: colors.textBody, fontSize: 14, lineHeight: 24, fontWeight: '600', letterSpacing: -0.4 } as const;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  when: { flexDirection: 'row', gap: 8 },
  date: { flex: 1.32 },
  time: { flex: 1 },
  firstLabel: { ...label, marginBottom: 8 },
  below: { marginTop: 8 },
  placeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 48, marginTop: 8 },
  placeLabel: { ...label, color: colors.text, fontWeight: '700' },
  pending: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  pendingText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  off: { opacity: 0.6 },
  search: { alignItems: 'center', justifyContent: 'center' },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, marginBottom: -8 },
  recentText: { flexShrink: 1, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 24 },
  repeat: { ...raised, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 72, marginTop: 16, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 19, backgroundColor: colors.card },
  repeatTitle: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  repeatSub: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
});
