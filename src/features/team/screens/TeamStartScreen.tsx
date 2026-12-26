// 팀 시작 (시안 17~19) — 팀이 없으면 첫 화면, 팀이 있으면 '내 팀'이나 초대 링크에서 위에 얹혀 열린다(JoinTeam).
// 초대 링크로 받은 코드는 채워 두기만 하고, 들어가는 것은 사용자가 누른다.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Field, FieldButton, FieldLabel } from '../../../components/Field';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { FormScreen } from '../../../components/FormScreen';
import { Lead } from '../../../components/Lead';
import { ListGroup, ListRow } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { SearchField } from '../../../components/SearchField';
import { Segmented } from '../../../components/Segmented';
import { Sheet } from '../../../components/Sheet';
import { SkeletonCards } from '../../../components/Skeleton';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { Icon, type IconName } from '../../../kickday/Icon';
import { confirmThen } from '../../../lib/confirm';
import { signOutWithCleanup } from '../../../lib/sessionCleanup';
import { SPORTS, type Sport } from '../../../lib/sport';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { matchWhen } from '../../attendance/utils/matchWhen';
import { AccountLinks } from '../../account/AccountLinks';
import { FieldError } from '../../auth/components/AuthFields';
import { cleanCode, MIN_CODE, usePendingInvite } from '../stores/pendingInviteStore';
import { MaybeMadeError, useTeamStore } from '../stores/teamStore';
import type { Team } from '../services/teamService';
import { useRegionSearch } from '../useRegionSearch';
import type { Region } from '../utils/region';

type Way = 'create' | 'join';
const WAYS: { key: Way; icon: IconName; title: string; sub: string }[] = [
  { key: 'create', icon: 'shield-plus', title: '팀 만들기', sub: '우리 팀의 첫 일정을 등록해요.' },
  { key: 'join', icon: 'users', title: '팀 참여하기', sub: '초대 코드를 입력해요.' },
];
const SPORT_OPTIONS = (Object.keys(SPORTS) as Sport[]).map((key) => ({ key, label: SPORTS[key].label }));

export function TeamStartScreen({ navigation, route }: any) {
  const pushed = route.name === 'JoinTeam';
  const invite = usePendingInvite();
  const [way, setWay] = useState<Way | null>(invite ? 'join' : null);
  const [name, setName] = useState('');
  const [sport, setSport] = useState<Sport>('futsal');
  const [region, setRegion] = useState<Region | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [code, setCode] = useState(invite ?? '');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [made, setMade] = useState<Team[]>([]); // 답을 못 받은 사이 생긴 내 팀 — 방금 만든 팀인지 사용자가 고른다
  const [asking, setAsking] = useState(false);
  const lock = useLock();
  const busy = lock.busy('team');

  const choose = (next: Way | null) => { setWay(next); setTried(false); setError(''); };
  // 이 화면을 보는 동안 초대 링크를 눌렀다
  useEffect(() => {
    if (!invite) return;
    choose('join');
    setCode(invite);
  }, [invite]);

  const submit = (picked?: string) => {
    setAsking(false);
    setTried(true);
    if (way === 'create' ? !name.trim() : code.length < MIN_CODE) return;
    void lock.run('team', async () => {
      setError('');
      const store = useTeamStore.getState();
      try {
        let done = '팀에 들어왔어요';
        if (way === 'create') {
          const saved = await store.createTeam(name.trim(), sport, region ? { placeName: region.name, address: region.name, latitude: region.latitude, longitude: region.longitude } : undefined, picked);
          if (picked && picked !== 'new') done = saved ? '팀을 열었어요' : '팀을 열었어요. 활동 지역은 저장하지 못했으니 팀 설정에서 골라 주세요';
          else done = saved ? '팀을 만들었어요' : '팀을 만들었어요. 활동 지역은 저장하지 못했으니 팀 설정에서 다시 골라 주세요';
        } else if (await store.joinTeam(code)) done = '이미 들어가 있는 팀이에요';
        const now = useTeamStore.getState().activeTeam;
        const team = now?.team.name;
        // 답이 늦는 사이 팀장에서 내려왔다 — 지역은 팀장만 정하므로 팀 설정으로 보내지 않는다
        if (way === 'create' && now?.role === 'member') done = '팀을 열었어요. 지금은 팀원이에요';
        if (pushed) navigation.popTo('Main', { screen: 'Home' });
        if (team) showToast({ message: `${done} · ${team}` });
      } catch (e) {
        if (e instanceof MaybeMadeError) { setMade(e.made); setAsking(true); return; }
        setError(errorText(e, way === 'create' ? '팀을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요' : '팀에 들어가지 못했어요. 잠시 뒤 다시 시도해 주세요'));
      }
    });
  };
  const leave = () => {
    if (busy) return;
    if (way && !(pushed && invite)) return choose(null);
    if (pushed) return navigation.goBack();
    confirmThen('로그아웃', '로그아웃하고 로그인 화면으로 갈까요?', '로그아웃', () => void lock.run('team', signOutWithCleanup));
  };

  return (
    <FormScreen
      title="내 팀 시작하기" leave="back" onLeave={leave} step={way ?? 'start'}
      submitLabel={way === 'create' ? '팀 만들기' : way === 'join' ? '이 팀에 참여하기' : undefined}
      submitting={busy} submittingLabel={way === 'create' ? '팀을 만드는 중' : '참여하는 중'}
      onSubmit={() => submit()} error={error}
      footer={!way && (
        <>
          <Text style={styles.note}>팀을 만든 사람은 팀장이 돼요. 내 정보에서 다른 팀에도 참여할 수 있어요.</Text>
          {!pushed && <AccountLinks />}
        </>
      )}
    >
      {/* 고른 뒤에는 고르는 칸을 치우고 적을 것만 남긴다. 뒤로 가면 다시 고른다 */}
      <Text style={styles.step}>2단계 중 {way ? 2 : 1}단계</Text>
      {way === 'create' ? <Lead title="어떤 팀인가요?" sub="이름만 적으면 바로 만들 수 있어요." />
        : way === 'join' ? <Lead title="초대 코드를 적어 주세요" sub="코드만 맞으면 바로 팀에 들어가요." />
        : <Lead title="어떻게 시작할까요?" sub="팀에서 받은 코드가 있다면 바로 참여하세요." />}
      {!way && WAYS.map((w) => (
        <Pressable key={w.key} disabled={busy} onPress={() => choose(w.key)} accessibilityRole="button" accessibilityLabel={`${w.title}, ${w.sub}`} scaleOnPress={false} style={styles.choice}>
          <View style={styles.mark}><Icon name={w.icon} size={20} color={colors.iconTile} /></View>
          <View style={styles.grow}>
            <Text style={styles.choiceTitle}>{w.title}</Text>
            <Text style={styles.choiceSub}>{w.sub}</Text>
          </View>
          <Icon name="chevron-right" size={20} color={colors.textBody} />
        </Pressable>
      ))}
      {way === 'create' && (
        <>
          <FieldLabel>팀 이름</FieldLabel>
          <Field value={name} onChangeText={(t) => { setName(t); setError(''); }} editable={!busy} placeholder="예: 킥데이 FC" maxLength={30} accessibilityLabel="팀 이름" error={tried && !name.trim()} returnKeyType="done" />
          {tried && !name.trim() && <FieldError>팀 이름을 적어 주세요</FieldError>}
          <FieldLabel>활동 지역 (선택)</FieldLabel>
          <FieldButton label="활동 지역" value={region?.name ?? '나중에 정하기'} onPress={() => setChoosing(true)} />
          <FieldLabel>종목</FieldLabel>
          <Segmented options={SPORT_OPTIONS} value={sport} onChange={setSport} accessibilityLabel="종목" />
          <Text style={styles.hint}>{SPORTS[sport].desc}. 종목은 팀을 만든 뒤 바꿀 수 없어요.</Text>
        </>
      )}
      {way === 'join' && (
        <>
          <FieldLabel>초대 코드</FieldLabel>
          <Field value={code} onChangeText={(t) => { setCode(cleanCode(/code=([a-z0-9]+)/i.exec(t)?.[1] ?? t)); setError(''); }} editable={!busy} placeholder="팀장에게 받은 코드" autoCapitalize="none" autoCorrect={false} autoComplete="off" accessibilityLabel="초대 코드" error={(tried && code.length < MIN_CODE) || !!error} returnKeyType="done" onSubmitEditing={() => submit()} />
          {tried && code.length < MIN_CODE && <FieldError>{`초대 코드는 영문과 숫자 ${MIN_CODE}자리 이상이에요`}</FieldError>}
          <Text style={styles.hint}>코드는 팀장이 팀원 초대에서 보낼 수 있어요. 받은 초대 링크를 눌러도 채워져요.</Text>
        </>
      )}
      <Sheet visible={choosing} onClose={() => setChoosing(false)} title="활동 지역">
        <RegionPicker onPick={(r) => { setRegion(r); setChoosing(false); }} picked={!!region} />
      </Sheet>
      <Sheet visible={asking} onClose={() => setAsking(false)} title="방금 만든 팀인가요?">
        <Text style={styles.ask}>연결이 끊겨 답을 받지 못했는데, 그사이 내가 만든 팀이 있어요. 맞는 팀을 고르면 그 팀으로 들어가요. 이름은 만든 그대로 열려요.</Text>
        <ListGroup plain>
          {made.map((t) => {
            const at = matchWhen(t.created_at);
            return <ListRow key={t.id} icon="shield" title={t.name} sub={[t.sport && SPORTS[t.sport]?.label, t.home_place_name, `${at.date} ${at.time}에 만듦`].filter(Boolean).join(' · ')} onPress={() => submit(t.id)} />;
          })}
        </ListGroup>
        <PrimaryButton quiet label="아니요, 새 팀 만들기" onPress={() => submit('new')} style={styles.askNew} />
      </Sheet>
    </FormScreen>
  );
}

function RegionPicker({ onPick, picked }: { onPick: (r: Region | null) => void; picked: boolean }) {
  const [query, setQuery] = useState('');
  const { asked, found, retry } = useRegionSearch(query);
  return (
    <View style={styles.regions}>
      <SearchField value={query} onChangeText={setQuery} label="활동 지역" placeholder="시·군·구로 검색" />
      {!asked ? (
        <>
          <Text style={styles.none}>시·군·구 이름을 검색해 골라 주세요.</Text>
          {picked && <ListRow icon="map-pin" title="나중에 정하기" onPress={() => onPick(null)} />}
        </>
      ) : found === 'loading' ? (
        <SkeletonCards count={2} />
      ) : found === 'failed' ? (
        <ErrorRetry message="지역을 불러오지 못했어요" onRetry={retry} />
      ) : found.length === 0 ? (
        <Text style={styles.none}>일치하는 지역이 없어요.</Text>
      ) : (
        <ListGroup plain>{found.map((r) => <ListRow key={r.name} icon="map-pin" title={r.name} onPress={() => onPick(r)} />)}</ListGroup>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  step: { marginTop: 8, marginBottom: -16, color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24 },
  // .choice
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingVertical: 18, paddingHorizontal: 15, borderRadius: 19, borderWidth: 1, borderColor: colors.card, backgroundColor: colors.card },
  mark: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.heroTop, alignItems: 'center', justifyContent: 'center' },
  choiceTitle: { color: colors.text, ...font.cardTitle, fontSize: 15, lineHeight: 24 },
  choiceSub: { color: colors.textBody, ...font.sub, lineHeight: 24 },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  note: { color: colors.textMuted, ...font.sub, lineHeight: 20 },
  regions: { minHeight: 320 },
  ask: { marginBottom: 8, color: colors.textBody, ...font.body, lineHeight: 24 },
  askNew: { marginTop: 16 },
  none: { paddingVertical: 24, color: colors.textMuted, ...font.body, lineHeight: 24, textAlign: 'center' },
});
