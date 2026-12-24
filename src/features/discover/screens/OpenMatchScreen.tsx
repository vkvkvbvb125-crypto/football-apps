// 공개 경기 상세 — Kickday 시안 76(참여자)·77(정보)·78(채팅), 아래에서 올라오는 79(참석 확인).
// 서버가 없으면(openMatches.ready) 들어오는 길이 없다. 채팅은 참석이 확정된 사람과 주최 팀장만 읽는다.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../../components/Avatar';
import { Chip } from '../../../components/Chip';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { Field } from '../../../components/Field';
import { ForestSurface } from '../../../components/ForestSurface';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Segmented } from '../../../components/Segmented';
import { Sheet } from '../../../components/Sheet';
import { Pulse, Skeleton } from '../../../components/Skeleton';
import { StackHeader } from '../../../components/StackHeader';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { confirmThen } from '../../../lib/confirm';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font, size } from '../../../theme';
import { daysUntil, matchWhen } from '../../attendance/utils/matchWhen';
import { LikeButton, MatchHero, Tag } from '../components/MatchTile';
import { ReportSheet, type Reported } from '../components/ReportSheet';
import { actionOf, hasRoom, isOver, ticketOf, won } from '../openMatch';
import { openMatches, POSITIONS, type JoinResult, type Message, type Mine, type OpenMatch, type Person, type Position } from '../openMatchService';
import { useOpenMatchStore } from '../openMatchStore';

type TabKey = 'people' | 'info' | 'chat';
const JOINED: Record<JoinResult, string> = {
  joined: '참석이 확정됐어요',
  waiting: '대기로 신청했어요. 자리가 나면 참석으로 바뀌어요',
  requested: '신청을 보냈어요. 주최 팀장이 확인하면 알려 드려요',
  already: '이미 신청한 경기예요',
  closed: '그 사이 모집이 마감됐어요',
  cancelled: '주최 팀이 취소한 경기예요',
};

export function OpenMatchScreen({ navigation, route }: NativeStackScreenProps<any>) {
  const id = (route.params as { id?: string } | undefined)?.id;
  const { list, failed, load, like } = useOpenMatchStore();
  const match = openMatches.ready ? list?.find((m) => m.id === id) : undefined; // 준비 전이면 남은 자료가 있어도 열지 않는다
  useEffect(() => { if (openMatches.ready) void load(); else navigation.popTo('Main', { screen: 'Discover' }); }, [id]);
  if (match) return <Detail key={match.id} match={match} navigation={navigation} reload={load} onLike={async () => { if (!(await like(match.id, !match.liked))) showToast({ message: '관심 경기를 저장하지 못했어요. 다시 눌러 주세요' }); }} />;
  return (
    <SafeAreaView style={styles.root}>
      <StackHeader center title="경기 상세" onBack={navigation.goBack} />
      {!openMatches.ready || list ? <EmptyState large icon="calendar-days" title="경기를 찾을 수 없어요" subtitle="주최 팀이 지웠거나 볼 수 없는 경기예요." />
        : failed ? <EmptyState large icon="cloud-off" title="경기를 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={load} />
        : <LoadingState />}
    </SafeAreaView>
  );
}

/** 볼 수 있는 만큼: 0 이름이 가려진 참가자 · 1 이름과 채팅 · 2 신청자까지 */
const rankOf = (mine: Mine | undefined) => (mine === 'host' ? 2 : mine === 'joined' ? 1 : 0);
/** 화면이 그려진 때가 아니라 지금의 권한 */
const mineNow = (id: string) => useOpenMatchStore.getState().list?.find((m) => m.id === id)?.mine;

/** 서버가 권한이 없다고 했다 */
const denied = (e: unknown) => (e as { code?: string } | null)?.code === '42501';

/** 불러오기 한 벌 — 늦게 온 앞 답은 버리고, 실패해도 보던 것은 둔다. 단, 권한이 낮아지면 더 높은 권한으로 받은 것은 그 자리에서 버린다 */
function useList<T>(id: string, read: () => Promise<T[]>, rank: number, need: number) {
  const [got, setGot] = useState<{ rank: number; rows: T[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  const load = useCallback(async () => {
    const as = rankOf(mineNow(id));
    if (as < need) return;
    const mine = ++seq.current;
    try {
      const next = await read();
      if (mine === seq.current) { setGot({ rank: as, rows: next }); setFailed(false); }
    } catch (e) {
      if (mine !== seq.current) return;
      setFailed(true);
      if (denied(e)) setGot(null);
    }
  }, []);
  useEffect(() => {
    setGot((g) => (g && g.rank <= rank && rank >= need ? g : null));
    void load();
    return () => { seq.current++; };
  }, [rank]);
  return { rows: got && got.rank <= rank && rank >= need ? got.rows : null, failed, load };
}

function Detail({ match: m, navigation, reload, onLike }: { match: OpenMatch; navigation: any; reload: () => Promise<void>; onLike: () => void }) {
  const now = Date.now();
  const [tab, setTab] = useState<TabKey>('people');
  const [confirming, setConfirming] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const lock = useLock();
  const drop = useOpenMatchStore((s) => s.drop);
  const scroll = useRef<ScrollView>(null);
  const rank = rankOf(m.mine);
  const inChat = rank > 0;
  const isHost = rank === 2;
  const [picked, setTarget] = useState<(Reported & { rank: number }) | null>(null);
  const target = picked && picked.rank <= rank ? picked : null; // 신고 시트에도 이름과 글이 있다
  const canWrite = inChat && m.status !== 'cancelled' && !isOver(m.start, now);
  const people = useList(m.id, () => openMatches.people(m.id), rank, 0);
  const chat = useList(m.id, () => openMatches.messages(m.id), rank, 1);
  const refresh = () => Promise.all([reload(), people.load(), chat.load()]);

  useEffect(() => setTarget((t) => (t && t.rank > rank ? null : t)), [rank]);
  useEffect(() => { void people.load(); }, [m.mine]); // 참석이 확정되면 가려졌던 이름이 보인다
  useEffect(() => (inChat ? openMatches.watch(m.id, () => { void chat.load(); void people.load(); }) : undefined), [inChat]);
  const count = chat.rows?.length;
  useEffect(() => { if (tab === 'chat' && count) scroll.current?.scrollToEnd({ animated: false }); }, [tab, count]);

  const act = actionOf(m, now);
  const days = daysUntil(m.start);
  const ticket = ticketOf(m, now);
  const plain = ticket.label === '모집중' || ticket.label === '참석 예정';
  const full = !hasRoom(m);

  const join = () => lock.run('join', async () => {
    setError('');
    try {
      const result = await openMatches.join(m.id, position);
      await refresh();
      setConfirming(false);
      showToast({ message: JOINED[result], duration: 3500 });
    } catch (e) {
      if (lock.alive()) setError(errorText(e, '신청하지 못했어요. 다시 눌러 주세요'));
    }
  });
  /** 서버가 먼저 알았다 — 받아 둔 것부터 비우고 다시 읽는다 */
  const lost = () => {
    drop(m.id);
    void refresh();
  };
  /** 되돌리기 어려운 일 한 벌: 저장 → 새로 읽기 → 알림 */
  const change = (key: string, job: () => Promise<unknown>, done: string) => lock.run(key, async () => {
    try {
      const result = await job();
      await refresh();
      showToast({ message: result === 'gone' ? '이미 처리됐거나 취소된 신청이에요' : result === 'waiting' ? '자리가 차서 대기로 넣었어요' : done });
    } catch (e) {
      if (denied(e)) lost();
      showToast({ message: errorText(e, '저장하지 못했어요. 다시 눌러 주세요') });
    }
  });
  /** 주최 팀장의 일: 확인 창이 떠 있던 사이 팀장이 아니게 됐으면 보내지 않는다 */
  const asHost = (key: string, job: () => Promise<unknown>, done: string) => change(key, async () => {
    if (mineNow(m.id) !== 'host') throw new Error('주최 팀의 팀장만 할 수 있어요');
    return job();
  }, done);
  const leave = () => confirmThen(act.label, m.mine === 'joined' ? '참석을 취소할까요? 기다리던 사람에게 자리가 넘어가고, 다시 신청하면 맨 뒤 순서가 돼요.' : '신청을 취소할까요?', '취소하기', () => void change('leave', async () => { await openMatches.leave(m.id); drop(m.id); }, '취소했어요'));
  const send = () => {
    const body = text.trim();
    if (!body) return;
    void lock.run('send', async () => {
      try {
        await openMatches.send(m.id, body);
        setText((now) => (now.trim() === body ? '' : now)); // 보내는 동안 이어 쓴 글은 둔다
        await chat.load();
      } catch (e) {
        if (denied(e)) lost();
        showToast({ message: errorText(e, '메시지를 보내지 못했어요. 다시 눌러 주세요') });
      }
    });
  };

  const joined = people.rows?.filter((p) => p.state === 'joined') ?? [];
  const requests = (isHost && people.rows?.filter((p) => p.state === 'requested')) || [];
  const waiting = (isHost && people.rows?.filter((p) => p.state === 'waiting')) || [];
  const personRow = (p: Person) => {
    const body = (
      <>
        <Avatar id={p.id} name={p.name} />
        <Text style={styles.name}>{p.me ? `${p.name} (나)` : p.name}</Text>
        {p.position && <Tag mint label={p.position} />}
      </>
    );
    return inChat && !p.me ? (
      <Pressable key={p.id} scaleOnPress={false} style={styles.person} accessibilityRole="button" accessibilityLabel={`${p.name}${p.position ? `, ${p.position}` : ''}, 신고하거나 차단하기`} onPress={() => setTarget({ rank, kind: 'person', matchId: m.id, id: p.id, text: `${p.name} · ${m.title} 참가자`, person: p })}>{body}</Pressable>
    ) : <View key={p.id} style={styles.person}>{body}</View>;
  };

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader center title="경기 상세" onBack={navigation.goBack} right={<LikeButton liked={m.liked} name={m.title} onPress={onLike} />} />
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <ScrollView ref={scroll} style={styles.fill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <MatchHero start={m.start} title={m.title} place={m.place} ticket={plain ? { label: days === 0 ? '오늘' : `D-${days}`, on: true } : ticket} tags={[`${m.size}v${m.size}`, m.region, m.approval ? '팀장 확인 후 참석' : '바로 참석']} />
          <Segmented solid style={styles.tabs} accessibilityLabel="경기 상세 보기" value={tab} onChange={setTab} options={[{ key: 'people', label: `참여자 (${m.count}/${m.capacity})` }, { key: 'info', label: '정보' }, { key: 'chat', label: '채팅' }] as const} />

          {tab === 'people' && (
            <>
              {requests.length > 0 && (
                <>
                  <SectionTitle title="확인할 신청" count={requests.length} />
                  {requests.map((p) => (
                    <View key={p.id} style={styles.request}>
                      {personRow(p)}
                      <View style={styles.pair}>
                        <PrimaryButton quiet compact label="거절" accessibilityLabel={`${p.name} 거절`} disabled={lock.busy(p.id)} style={styles.half} onPress={() => confirmThen('신청 거절', `${p.name}님의 신청을 거절할까요?`, '거절', () => void asHost(p.id, () => openMatches.decide(m.id, p.id, false), '신청을 거절했어요'))} />
                        <PrimaryButton compact label="승인" accessibilityLabel={`${p.name} 승인`} loading={lock.busy(p.id)} loadingLabel="저장 중" style={styles.half} onPress={() => asHost(p.id, () => openMatches.decide(m.id, p.id, true), `${p.name}님의 참석을 확정했어요`)} />
                      </View>
                    </View>
                  ))}
                </>
              )}
              <SectionTitle title={`참여자 ${m.count}명`} />
              <View style={styles.person}>
                <Avatar id={m.hostName} name={m.hostName} />
                <Text style={styles.name}>{m.hostName} <Text style={styles.host}>주최 팀</Text></Text>
                <Tag mint label={`${m.hostSeats}명`} />
              </View>
              {people.failed && <View style={styles.space}><ErrorRetry message="참여자를 불러오지 못했어요" onRetry={people.load} /></View>}
              {!people.rows && !people.failed && <RowsSkeleton />}
              {joined.map(personRow)}
              {waiting.length > 0 && <><SectionTitle title="대기" count={waiting.length} />{waiting.map(personRow)}</>}
              {!!people.rows && !inChat && joined.length > 0 && <Text style={styles.hint}>이름은 참석이 확정된 사람끼리만 보여요.</Text>}
            </>
          )}

          {tab === 'info' && (
            <>
              <ListGroup>
                <ListRow icon="wallet" title="참가비" value={won(m.fee)} />
                <ListRow icon="clock" title="집합 시간" sub={`경기 시작 ${m.meetBefore}분 전`} />
                {!!m.note && <ListRow icon="shirt" title="준비물과 안내" sub={m.note} />}
                <ListRow icon="map-pin" title="경기 장소" sub={m.place} />
              </ListGroup>
              {m.mine !== 'host' && <Pressable onPress={() => setTarget({ rank: 0, kind: 'match', matchId: m.id, id: m.id, text: `${m.title} · ${m.hostName}` })} accessibilityRole="button" style={styles.report}><Text style={styles.reportText}>이 경기 신고하기</Text></Pressable>}
            </>
          )}

          {tab === 'chat' && (!inChat ? (
            <Text style={styles.tray}>참석이 확정되면 채팅에 참여할 수 있어요.</Text>
          ) : (
            <View style={styles.talk}>
              <Text style={styles.hint}>경기 채팅 · 메시지를 누르면 신고하거나 차단할 수 있어요.</Text>
              {chat.failed && <ErrorRetry message="메시지를 불러오지 못했어요" onRetry={chat.load} />}
              {!chat.rows && !chat.failed && <RowsSkeleton />}
              {chat.rows?.length === 0 && <Text style={styles.none}>아직 메시지가 없어요. 먼저 인사해 보세요.</Text>}
              {chat.rows?.map((x) => <Bubble key={x.id} message={x} onPress={() => setTarget({ rank, kind: 'message', matchId: m.id, id: x.id, text: `${x.name}: ${x.body}`, person: { id: x.from, name: x.name } })} />)}
            </View>
          ))}
        </ScrollView>

        <View style={styles.footer}>
          {tab === 'chat' && canWrite ? (
            <View style={styles.bar}>
              <Field containerStyle={styles.fill} accessibilityLabel="메시지" placeholder="메시지 입력" value={text} onChangeText={setText} maxLength={300} returnKeyType="send" onSubmitEditing={send} onFocus={() => scroll.current?.scrollToEnd({ animated: false })} />
              <Pressable onPress={send} disabled={lock.busy('send') || !text.trim()} accessibilityRole="button" accessibilityLabel="보내기" accessibilityState={{ disabled: lock.busy('send') || !text.trim(), busy: lock.busy('send') }} style={[styles.send, (lock.busy('send') || !text.trim()) && styles.sendOff]}><Icon name="arrow-up" size={21} color={colors.onGreen} /></Pressable>
            </View>
          ) : act.do === 'join' ? (
            <PrimaryButton icon="check" label={act.label} onPress={() => { setError(''); setConfirming(true); }} />
          ) : act.do === 'leave' ? (
            <PrimaryButton quiet label={act.label} loading={lock.busy('leave')} loadingLabel="취소하는 중" onPress={leave} />
          ) : act.do === 'manage' ? (
            <View style={styles.pair}>
              <PrimaryButton quiet label="경기 취소" style={styles.half} loading={lock.busy('cancel')} loadingLabel="취소하는 중" onPress={() => confirmThen('경기 취소', '이 경기를 취소할까요? 참가자에게 알림이 가고 되돌릴 수 없어요.', '경기 취소', () => void asHost('cancel', () => openMatches.setStatus(m.id, 'cancelled'), '경기를 취소했어요'))} />
              <PrimaryButton quiet label={m.status === 'open' ? '모집 마감' : '다시 모집'} style={styles.half} loading={lock.busy('close')} loadingLabel="저장 중" onPress={() => asHost('close', () => openMatches.setStatus(m.id, m.status === 'open' ? 'closed' : 'open'), m.status === 'open' ? '모집을 마감했어요' : '다시 모집해요')} />
            </View>
          ) : <Text style={[styles.tray, styles.center]}>{act.label}</Text>}
        </View>
      </KeyboardAvoidingView>

      <Sheet visible={confirming} onClose={() => setConfirming(false)} title={full ? '대기로 신청할까요?' : m.approval ? '참석을 신청할까요?' : '이번 경기에 참석할까요?'}>
        <ForestSurface>
          <Text style={styles.confirmTitle}>{m.title}</Text>
          <Text style={styles.confirmWhen}>{matchWhen(m.start).date} {matchWhen(m.start).time}</Text>
        </ForestSurface>
        <ListGroup plain>
          <ListRow icon="map-pin" tile={false} title="장소" sub={m.place} />
          <ListRow icon="wallet" tile={false} title="참가비" value={won(m.fee)} />
        </ListGroup>
        <View style={styles.positions} accessibilityRole="radiogroup" accessibilityLabel="내 포지션">
          {([null, ...POSITIONS] as const).map((p) => <Chip key={p ?? 'any'} role="radio" label={p ?? '포지션 무관'} selected={position === p} style={styles.position} onPress={() => setPosition(p)} />)}
        </View>
        <Text style={styles.hint}>앱에서 결제되지 않아요. 참가비는 주최 팀에 직접 내요. 참석하면 이름과 포지션이 다른 참가자에게 보여요.</Text>
        <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>
        <PrimaryButton label={full ? '대기 신청' : m.approval ? '참석 신청' : '참석 확정'} loading={lock.busy('join')} loadingLabel="신청하는 중" onPress={join} />
      </Sheet>
      <ReportSheet key={rank} target={target} onClose={() => setTarget(null)} onBlocked={() => void refresh()} />
    </SafeAreaView>
  );
}

function Bubble({ message: x, onPress }: { message: Message; onPress: () => void }) {
  if (x.mine) return <View style={styles.mine}><Text style={styles.body}>{x.body}</Text></View>;
  return (
    <Pressable onPress={onPress} scaleOnPress={false} accessibilityRole="button" accessibilityLabel={`${x.name}, ${x.body}`} accessibilityHint="신고하거나 차단하기" style={styles.from}>
      <Avatar id={x.from} name={x.name} />
      <View style={styles.words}>
        <Text style={styles.sender}>{x.name} · {matchWhen(x.at).time}</Text>
        <View style={styles.bubble}><Text style={styles.body}>{x.body}</Text></View>
      </View>
    </Pressable>
  );
}

function RowsSkeleton() {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="불러오는 중">
      <Pulse>{[0, 1, 2].map((i) => <View key={i} style={styles.person}><Skeleton width={32} height={32} round={16} /><Skeleton width="40%" height={16} /></View>)}</Pulse>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingTop: 8, paddingHorizontal: size.inset, paddingBottom: 16 },
  tabs: { marginTop: 12, marginBottom: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderBottomWidth: 1, borderBottomColor: '#FFFFFF0A' },
  name: { flex: 1, minWidth: 0, color: colors.text, ...font.cardTitle, lineHeight: 24 },
  host: { color: colors.green, fontSize: 12, fontWeight: '600' },
  request: { marginBottom: 16 },
  pair: { flexDirection: 'row', gap: 8, marginTop: 8 },
  half: { flex: 1 },
  space: { marginVertical: 16 },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
  report: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  reportText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  tray: { marginTop: 8, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.card, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  center: { marginTop: 0, textAlign: 'center' },
  talk: { gap: 16 },
  none: { paddingVertical: 24, color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center' },
  from: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  words: { flexShrink: 1, maxWidth: '84%', alignItems: 'flex-start' },
  sender: { color: colors.textMuted, ...font.num, fontSize: 12, lineHeight: 16, marginBottom: 4 },
  bubble: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, borderTopLeftRadius: 6, backgroundColor: '#22292D' },
  mine: { alignSelf: 'flex-end', maxWidth: '84%', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, borderTopRightRadius: 6, backgroundColor: '#184636' },
  body: { color: colors.text, ...font.body, lineHeight: 24 },
  footer: { paddingHorizontal: size.inset, paddingTop: 8, paddingBottom: 16 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  sendOff: { opacity: 0.6 },
  confirmTitle: { color: colors.text, ...font.sheetTitle, lineHeight: 24 },
  confirmWhen: { color: colors.text, ...font.body, ...font.num, lineHeight: 24 },
  positions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  position: { flexGrow: 1, paddingHorizontal: 8 },
  error: { minHeight: 24, marginVertical: 8, color: colors.danger, ...font.sub, lineHeight: 24, textAlign: 'center' },
});
