// 공개 경기 등록 — Kickday 시안 81. 팀장만. 서버가 없으면(openMatches.ready) 들어오는 길이 없고, 열려도 등록된 것처럼 보이지 않는다.
import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Chip } from '../../../components/Chip';
import { EmptyState } from '../../../components/EmptyState';
import { Field, FieldButton, FieldLabel } from '../../../components/Field';
import { FormScreen } from '../../../components/FormScreen';
import { ListGroup, SectionTitle } from '../../../components/ListGroup';
import { StackHeader } from '../../../components/StackHeader';
import { SwitchRow } from '../../../components/SwitchRow';
import { showToast } from '../../../components/Toast';
import { dayKey, kstDate } from '../../../lib/kst';
import { sportOf } from '../../../lib/sport';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import { DateTimeSheet } from '../../attendance/components/DateTimeSheet';
import { isActiveTeam, useTeamStore } from '../../team/stores/teamStore';
import { teamRegion } from '../../team/utils/region';
import { openMatches, SIZES } from '../openMatchService';

const NEAR = ['서울', '경기', '인천'];
const REST = ['부산', '대구', '광주', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
const MEET = [10, 20, 30];
const MAX_FEE = 9_999_999;

export function PublishMatchScreen({ navigation }: NativeStackScreenProps<any>) {
  const active = useTeamStore((s) => s.activeTeam);
  useEffect(() => { if (!openMatches.ready) navigation.popTo('Main', { screen: 'Discover' }); }, []);
  if (active?.role !== 'admin' || !openMatches.ready) {
    return (
      <SafeAreaView style={styles.root}>
        <StackHeader center title="경기 등록" onBack={navigation.goBack} />
        {active?.role !== 'admin'
          ? <EmptyState icon="shield" title="공개 경기는 팀장이 등록해요" />
          : <EmptyState large icon="calendar-plus" title="공개 경기는 아직 등록할 수 없어요" subtitle="우리 팀 경기는 지금 만들 수 있어요." actionLabel="경기 만들기" onAction={() => navigation.replace('MatchForm')} />}
      </SafeAreaView>
    );
  }
  return <Form key={active.team.id} team={active.team} navigation={navigation} />;
}

function Form({ team, navigation }: { team: NonNullable<ReturnType<typeof useTeamStore.getState>['activeTeam']>['team']; navigation: any }) {
  const home = (teamRegion(team) ?? '').split(' ')[0];
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [region, setRegion] = useState([...NEAR, ...REST].includes(home) ? home : '');
  const [allRegions, setAllRegions] = useState(REST.includes(home));
  const [when, setWhen] = useState(() => ({ day: dayKey(new Date(Date.now() + 7 * 86_400_000)), time: '20:00' }));
  const [sideSize, setSideSize] = useState<number>(sportOf(team).playersPerSide === 11 ? 11 : 5);
  const [seats, setSeats] = useState('');
  const [fee, setFee] = useState('');
  const [meetBefore, setMeetBefore] = useState(MEET[0]);
  const [note, setNote] = useState('');
  const [approval, setApproval] = useState(false);
  const [open, setOpen] = useState<'date' | 'time' | null>(null);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const lock = useLock();

  const start = kstDate(when.day, when.time);
  const capacity = sideSize * 2;
  const hostSeats = Number(seats);
  const bad = {
    title: !title.trim(),
    place: !place.trim(),
    region: !region,
    when: start.getTime() <= Date.now(),
    seats: !seats || hostSeats < 1 || hostSeats >= capacity,
    fee: !fee || Number(fee) > MAX_FEE,
  };
  const digits = (set: (t: string) => void) => (t: string) => { set(t.replace(/[^0-9]/g, '')); setError(''); };

  const submit = () => {
    setTried(true);
    const problem = bad.title ? '경기 이름을 적어 주세요' : bad.place ? '구장 이름을 적어 주세요' : bad.region ? '지역을 골라 주세요' : bad.when ? '이미 지난 시각이에요. 날짜와 시간을 다시 골라 주세요'
      : bad.seats ? `우리 팀 인원은 1명부터 ${capacity - 1}명까지 적을 수 있어요` : bad.fee ? '참가비를 적어 주세요. 없으면 0을 적어요' : '';
    setError(problem);
    if (problem) return;
    void lock.run('save', async () => {
      try {
        const id = await openMatches.publish(team.id, { title: title.trim(), place: place.trim(), region, start: start.toISOString(), size: sideSize, hostSeats, fee: Number(fee), meetBefore, note: note.trim(), approval });
        if (!isActiveTeam(team.id) || !lock.alive()) return;
        showToast({ message: '공개 경기를 등록했어요' });
        navigation.replace('OpenMatch', { id });
      } catch (e) {
        setError(errorText(e, '등록하지 못했어요. 다시 시도해 주세요'));
      }
    });
  };

  return (
    <>
      <FormScreen title="경기 등록" leave="back" center onLeave={navigation.goBack} submitLabel="모집 시작하기" submitIcon="plus" submitting={lock.busy('save')} submittingLabel="등록하는 중" onSubmit={submit} error={error} note="경기 찾기에 공개돼요. 팀 이름과 여기 적은 내용만 보이고, 팀원 이름과 계좌는 보이지 않아요.">
        <FieldLabel>경기 이름</FieldLabel>
        <Field accessibilityLabel="경기 이름" placeholder="예: 금요일 저녁 풋살" value={title} onChangeText={(t) => { setTitle(t); setError(''); }} maxLength={40} error={tried && bad.title} />
        <FieldLabel>구장 이름</FieldLabel>
        <Field accessibilityLabel="구장 이름" placeholder="예: 잠실 풋살파크 A구장" value={place} onChangeText={(t) => { setPlace(t); setError(''); }} maxLength={60} error={tried && bad.place} />
        <View style={[styles.chips, styles.below]} accessibilityRole="radiogroup" accessibilityLabel="지역">
          {[...NEAR, ...(allRegions ? REST : [])].map((r) => <Chip key={r} role="radio" label={r} selected={region === r} onPress={() => { setRegion(r); setError(''); }} />)}
          {!allRegions && <Chip label="다른 지역" onPress={() => setAllRegions(true)} />}
        </View>
        <View style={styles.when}>
          <View style={styles.half}><FieldLabel>날짜</FieldLabel><FieldButton label="날짜" value={when.day.replace(/-/g, '.')} onPress={() => setOpen('date')} /></View>
          <View style={styles.half}><FieldLabel>시작 시간</FieldLabel><FieldButton label="시작 시간" value={when.time} onPress={() => setOpen('time')} /></View>
        </View>
        <SectionTitle title="경기 형식" />
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="경기 형식">
          {SIZES.map((n) => <Chip key={n} role="radio" label={`${n}v${n}`} selected={sideSize === n} onPress={() => setSideSize(n)} />)}
        </View>
        <FieldLabel>{`우리 팀 인원 (정원 ${capacity}명 중)`}</FieldLabel>
        <Field accessibilityLabel="우리 팀 인원" placeholder="예: 7" value={seats} onChangeText={digits(setSeats)} keyboardType="number-pad" maxLength={2} error={tried && bad.seats} style={font.num} />
        <FieldLabel>1인 참가비 (원)</FieldLabel>
        <Field accessibilityLabel="1인 참가비 (원)" placeholder="예: 10000" value={fee} onChangeText={digits(setFee)} keyboardType="number-pad" maxLength={7} error={tried && bad.fee} style={font.num} />
        <SectionTitle title="집합 시간" />
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="집합 시간">
          {MEET.map((n) => <Chip key={n} role="radio" label={`${n}분 전`} selected={meetBefore === n} onPress={() => setMeetBefore(n)} />)}
        </View>
        <FieldLabel>준비물과 안내 (선택)</FieldLabel>
        <Field accessibilityLabel="준비물과 안내" placeholder="예: 풋살화, 물, 흰색 상의" value={note} onChangeText={setNote} maxLength={200} />
        <View style={styles.approval}><ListGroup><SwitchRow title="신청을 확인하고 받기" sub="켜면 팀장이 승인한 사람만 참석이 확정돼요." value={approval} onChange={setApproval} /></ListGroup></View>
      </FormScreen>
      <DateTimeSheet visible={open === 'date'} title="날짜" mode="date" value={when} minDate={new Date()} onConfirm={setWhen} onClose={() => setOpen(null)} />
      <DateTimeSheet visible={open === 'time'} title="시작 시간" mode="time" value={when} onConfirm={setWhen} onClose={() => setOpen(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  below: { marginTop: 8 },
  when: { flexDirection: 'row', gap: 8 },
  half: { flex: 1 },
  approval: { marginTop: 16 },
});
