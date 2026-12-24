// 경기 탭 — Kickday 시안 73(찾기)·74(필터)·75(관심)·80(내 참여)·88(결과 없음).
// 공개 경기 서버가 아직 없으면(openMatches.ready) 우리 팀 경기와 내 참여 경기만 보인다. 내 참여는 두 경우 모두 실제 투표로 만든다.
// 파라미터 tab: 'mine' 등 — 그 칸을 고른 채 연다 (홈·내 정보에서).
import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Appear } from '../../../components/Appear';
import { Chip } from '../../../components/Chip';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { IconButton } from '../../../components/IconButton';
import { SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { SearchField } from '../../../components/SearchField';
import { Segmented } from '../../../components/Segmented';
import { Sheet } from '../../../components/Sheet';
import { Pulse, Skeleton } from '../../../components/Skeleton';
import { StackHeader } from '../../../components/StackHeader';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { useOnline } from '../../../lib/online';
import { useRefresh } from '../../../lib/useRefresh';
import { colors, font, radius, size } from '../../../theme';
import { TabBarSpace } from '../../../navigation/TabBarSpace';
import { matchStatus, matchTypeChip } from '../../attendance/components/ScheduleRow';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { matchWhen } from '../../attendance/utils/matchWhen';
import { isMatchOver } from '../../matchday/utils/matchday';
import { useTeamStore } from '../../team/stores/teamStore';
import { LikeButton, MatchTile } from '../components/MatchTile';
import { choices, isOpen, isOver, matches as fits, NO_FILTER, ticketOf, type Filters, type Ticket } from '../openMatch';
import { openMatches, type OpenMatch } from '../openMatchService';
import { useOpenMatchStore } from '../openMatchStore';

type TabKey = 'all' | 'open' | 'mine' | 'liked' | 'team';
const PAST = 5;
const byStart = (a: { start: string }, b: { start: string }) => Date.parse(a.start) - Date.parse(b.start);
/** 'YYYY-MM-DD' → '12월 26일' */
const dayLabel = (day: string) => matchWhen(`${day}T12:00:00`).monthDay;

export function DiscoverScreen({ navigation, route }: any) {
  const ready = openMatches.ready;
  const active = useTeamStore((s) => s.activeTeam);
  const teams = useTeamStore((s) => s.memberships.length);
  const memberCount = useTeamStore((s) => s.members.length);
  const team = useAttendanceStore();
  const open = useOpenMatchStore();
  const online = useOnline((s) => s.online);
  const first: TabKey = ready ? 'open' : 'team';
  const [tab, setTab] = useState<TabKey>(first);
  const [filters, setFilters] = useState<Filters>(NO_FILTER);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const teamId = active?.team.id;

  const reload = () => Promise.all([team.loadMatches(), useTeamStore.getState().loadMembers(), open.load()]);
  const { refreshing, onRefresh } = useRefresh(reload);
  useEffect(() => {
    if (!teamId) return;
    void reload();
    return navigation.addListener('focus', () => void open.load()); // 상세에서 신청하거나 등록하고 돌아왔을 때
  }, [teamId]);

  const tabs: { key: TabKey; label: string }[] = ready
    ? [{ key: 'all', label: '전체' }, { key: 'open', label: '모집중' }, { key: 'mine', label: '내 참여' }, { key: 'liked', label: '관심' }]
    : [{ key: 'team', label: '팀 경기' }, { key: 'mine', label: '내 참여' }];
  const asked: unknown = route.params?.tab;
  useEffect(() => {
    if (asked === undefined) return;
    setTab(tabs.find((t) => t.key === asked)?.key ?? first); // 지금 보이는 칸만 받는다
    navigation.setParams({ tab: undefined });
  }, [asked]);

  const list = open.list ?? [];
  const options = useMemo(() => choices(list.filter((m) => !isOver(m.start, Date.now()))), [open.list]);
  if (!active) return null;

  const now = Date.now();
  const isAdmin = active.role === 'admin';
  const filtering = !!(filters.region || filters.day || filters.size || query.trim());
  const clear = () => { setFilters(NO_FILTER); setQuery(''); setSearching(false); };

  // 우리 팀 경기 한 장 — 참석을 누른 경기는 공개 경기와 같은 말('참석 예정')로
  const teamTile = (m: MatchWithVotes) => {
    const s = matchStatus(m, memberCount, active.membershipId);
    const over = isMatchOver(m, now);
    const ticket: Ticket = over ? { label: '지난 경기', on: false }
      : now >= Date.parse(m.match_date) ? { label: '경기 중', on: true }
      : { label: s.look === 'yes' ? '참석 예정' : s.label, on: s.look === 'yes' || s.label === '투표하기' };
    const type = matchTypeChip(m).label;
    return { id: m.id, start: m.match_date, over, mine: s.look === 'yes' || s.label.startsWith('대기'), view: (
      <MatchTile start={m.match_date} place={m.location || '장소 미정'} ticket={ticket} tag={type} count={s.confirmed} capacity={m.capacity} name={type} onPress={() => navigation.navigate('MatchDetail', { matchId: m.id })} />
    ) };
  };
  const like = async (m: OpenMatch) => {
    if (!(await open.like(m.id, !m.liked))) showToast({ message: '관심 경기를 저장하지 못했어요. 다시 눌러 주세요' });
  };
  const openTile = (m: OpenMatch) => ({ id: m.id, start: m.start, over: m.status === 'cancelled' || isOver(m.start, now), mine: m.mine !== 'none', view: (
    <MatchTile start={m.start} place={m.place} ticket={ticketOf(m, now)} tag={`${m.size}v${m.size}`} count={m.count} capacity={m.capacity} name={m.title} onPress={() => navigation.navigate('OpenMatch', { id: m.id })} corner={<LikeButton liked={m.liked} name={m.title} onPress={() => like(m)} />} />
  ) });

  const fromTeam = tab === 'team' || tab === 'mine';
  const fromOpen = ready && tab !== 'team';
  const tiles = [...(fromTeam ? team.matches.map(teamTile) : []), ...(fromOpen ? list.filter((m) => tab === 'mine' || fits(m, filters, query)).map(openTile) : [])].sort(byStart);
  const game = (id: string) => list.find((m) => m.id === id);
  const wanted = tiles.filter((t) => (tab === 'mine' ? t.mine : tab === 'liked' ? !!game(t.id)?.liked : tab === 'open' ? isOpen(game(t.id)!, now) : !t.over));
  const coming = wanted.filter((t) => !t.over);
  const past = tab === 'mine' || tab === 'liked' ? wanted.filter((t) => t.over).reverse().slice(0, PAST) : [];

  const teamWaits = fromTeam && !team.loaded;
  const openWaits = fromOpen && open.list === null && !open.failed;
  const waiting = teamWaits || openWaits;
  const teamFailed = fromTeam && !!team.error;
  const openFailed = fromOpen && open.failed;
  const failed = teamFailed || openFailed;
  const pastTitle = tab === 'liked' || (ready && past.some((t) => game(t.id)?.status === 'cancelled')) ? '지나거나 취소된 경기' : '지난 경기';
  const nothing = coming.length + past.length === 0;

  const empty = () => {
    if (fromOpen && tab !== 'mine' && filtering) return <EmptyState large icon="search-x" title="조건에 맞는 경기가 없어요" subtitle="전체 목록에서 경기를 다시 찾아보세요." actionLabel="전체 경기 보기" onAction={() => { clear(); setTab('all'); }} />;
    if (tab === 'liked') return <EmptyState large icon="heart" title="관심 경기가 없어요" subtitle="하트를 누른 경기가 여기에 모여요." actionLabel="전체 경기 보기" onAction={() => setTab('all')} />;
    if (tab === 'mine') return <EmptyState large icon="calendar-check" title="참석한 경기가 없어요" subtitle="참석을 누른 경기가 여기에 모여요." actionLabel={ready ? '모집중인 경기 보기' : '팀 경기 보기'} onAction={() => setTab(first)} />;
    if (tab === 'team') return <EmptyState large icon="calendar-days" title="예정된 경기가 없어요" subtitle={isAdmin ? '시간만 정해도 참석 투표를 받을 수 있어요.' : '팀장이 경기를 만들면 여기에 보여요.'} actionLabel={isAdmin ? '경기 만들기' : '지난 일정 보기'} onAction={() => navigation.navigate(isAdmin ? 'MatchForm' : 'Attendance')} />;
    return <EmptyState large icon="search" title="모집 중인 경기가 없어요" subtitle="새 경기가 올라오면 여기에 보여요." actionLabel="내 참여 경기 보기" onAction={() => setTab('mine')} />;
  };
  // 빈 팀 경기 화면은 가운데 버튼이 이미 '경기 만들기'다
  const add = !isAdmin || waiting ? null : ready ? '경기 등록' : tab === 'team' && nothing && !failed ? null : '경기 만들기';

  return (
    <ScreenGradient>
      <StackHeader
        center
        title={ready ? '경기 찾기' : '경기'}
        onBack={() => navigation.navigate('Home')}
        right={ready
          ? <IconButton bare icon="search" label={searching ? '경기 검색 닫기' : '경기 검색'} onPress={() => { setSearching(!searching); setQuery(''); }} />
          : <IconButton bare icon="calendar-days" label="월간 일정" onPress={() => navigation.navigate('Attendance')} />}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        <Segmented solid options={tabs} value={tab} onChange={setTab} accessibilityLabel="경기 목록" />
        {searching && <View style={styles.search}><SearchField autoFocus label="경기 검색" placeholder="경기 이름이나 구장" value={query} onChangeText={(t) => { setQuery(t); if (tab === 'mine') setTab('all'); }} maxLength={40} /></View>}
        {fromOpen && tab !== 'mine' ? (
          <View style={styles.strip}>
            {([[filters.region, '모든 지역', '활동 지역'], [filters.day && dayLabel(filters.day), '날짜', '경기 날짜'], [filters.size && `${filters.size}v${filters.size}`, '형식', '경기 형식']] as const).map(([value, name, what]) => (
              <Pressable key={name} onPress={() => setChoosing(true)} accessibilityRole="button" accessibilityLabel={`${what} 고르기, ${value || '전체'}`} style={[styles.filter, !!value && styles.filterOn]}>
                <Text style={[styles.filterText, !!value && styles.filterTextOn]}>{value || name}</Text>
                <Icon name="chevron-down" size={13} color={value ? colors.green : colors.text} />
              </Pressable>
            ))}
            {filtering && <Pressable onPress={clear} accessibilityRole="button" accessibilityLabel="조건 지우기" style={styles.filter}><Icon name="x" size={13} color={colors.text} /><Text style={styles.filterText}>지우기</Text></Pressable>}
          </View>
        ) : (
          <View style={styles.gap}>{fromTeam && teams > 1 && <Text style={styles.which}>{ready ? `팀 경기는 ${active.team.name} 것만 보여요.` : `${active.team.name} 경기예요. 팀을 바꾸면 다른 팀 경기가 보여요.`}</Text>}</View>
        )}

        {waiting ? (
          <TileSkeleton />
        ) : failed && nothing ? (
          <View style={styles.scene}>
            <EmptyState large icon={online ? 'cloud-off' : 'wifi-off'} title={online ? '경기를 불러오지 못했어요' : '인터넷 연결이 끊겼어요'} subtitle={online ? '잠시 뒤 다시 불러와 주세요.' : '연결되면 다시 불러올 수 있어요.'} actionLabel="다시 불러오기" onAction={onRefresh} />
          </View>
        ) : (
          <>
            {failed && <View style={styles.stale}><ErrorRetry message="새 경기를 불러오지 못했어요" onRetry={onRefresh} /></View>}
            {nothing && <View style={styles.scene}>{empty()}</View>}
            {coming.map((t, i) => <Appear key={t.id} index={i}>{t.view}</Appear>)}
            {past.length > 0 && (
              <>
                <SectionTitle title={pastTitle} action={tab === 'mine' ? '기록 보기' : undefined} onAction={() => navigation.navigate('Records')} />
                {past.map((t) => <View key={t.id}>{t.view}</View>)}
              </>
            )}
          </>
        )}
        <View style={styles.grow} />
        {add && <PrimaryButton compact quiet={nothing} icon="plus" label={add} style={styles.add} onPress={() => navigation.navigate(ready ? 'PublishMatch' : 'MatchForm')} />}
        <TabBarSpace />
      </ScrollView>
      <Sheet visible={choosing} onClose={() => setChoosing(false)} title="경기 필터">
        <FilterForm value={filters} options={options} onApply={(f) => { setFilters(f); setChoosing(false); }} />
      </Sheet>
    </ScreenGradient>
  );
}

/** 고르는 동안은 목록이 바뀌지 않고, '필터 적용'을 눌러야 바뀐다 */
function FilterForm({ value, options, onApply }: { value: Filters; options: ReturnType<typeof choices>; onApply: (f: Filters) => void }) {
  const [draft, setDraft] = useState(value);
  const group = <K extends keyof Filters>(key: K, title: string, any: string, list: NonNullable<Filters[K]>[], name: (v: NonNullable<Filters[K]>) => string) => (
    <>
      <SectionTitle title={title} />
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={title}>
        <Chip role="radio" label={any} selected={draft[key] === null} onPress={() => setDraft({ ...draft, [key]: null })} />
        {/* 골라 둔 값이 목록에서 사라졌어도 무엇이 걸려 있는지 보이게 */}
        {[...new Set([...list, ...(draft[key] === null ? [] : [draft[key] as NonNullable<Filters[K]>])])].map((v) => <Chip key={String(v)} role="radio" label={name(v)} selected={draft[key] === v} onPress={() => setDraft({ ...draft, [key]: v })} />)}
      </View>
    </>
  );
  return (
    <View>
      {group('region', '활동 지역', '모든 지역', options.regions, (v) => v)}
      {group('day', '경기 날짜', '모든 날짜', options.days, dayLabel)}
      {group('size', '경기 형식', '모든 형식', options.sizes, (v) => `${v}v${v}`)}
      <PrimaryButton label="필터 적용" onPress={() => onApply(draft)} style={styles.apply} />
    </View>
  );
}

/** 카드와 같은 높이 — 다 불러와도 첫 카드 자리가 움직이지 않는다 */
function TileSkeleton() {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="경기를 불러오고 있어요">
      <Pulse>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.skeleton}>
            <Skeleton width={56} height={24} />
            <Skeleton width="56%" height={16} />
            <Skeleton width="40%" height={16} />
            <Skeleton width={40} height={16} />
          </View>
        ))}
      </Pulse>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: 8, paddingHorizontal: size.inset, paddingBottom: 16 },
  search: { marginTop: 8 },
  strip: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  filter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: size.touch, paddingHorizontal: 12, borderRadius: radius.control, borderWidth: 1, borderColor: '#22272A', backgroundColor: '#22272A' },
  filterOn: { borderColor: colors.green, backgroundColor: colors.greenSurface },
  filterText: { color: colors.text, fontSize: 12, lineHeight: 24, fontWeight: '600', letterSpacing: -0.4, ...font.num },
  filterTextOn: { color: colors.green },
  gap: { minHeight: 16, justifyContent: 'center' },
  which: { marginVertical: 8, color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
  scene: { flexGrow: 1, justifyContent: 'center', marginHorizontal: -16 },
  stale: { marginBottom: 16 },
  grow: { flexGrow: 1 },
  add: { alignSelf: 'flex-end', marginTop: 8, paddingHorizontal: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  apply: { marginTop: 24 },
  skeleton: { minHeight: 126, gap: 8, marginBottom: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.card },
});
