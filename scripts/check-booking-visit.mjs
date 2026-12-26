// 구장 예약 페이지 다녀오기 점검: node scripts/check-booking-visit.mjs   (네트워크·브라우저 미접속)
// 주소 고르기(아는 주소만, https 만), 돌아온 뒤 채워진 기록, 저절로 저장하지 않음, 다른 구장·취소·앱 종료·두 번 저장·먼저 적힌 기록·서버에 표가 없을 때.
import assert from 'node:assert/strict';
import { React, act, button, create, flush, nav, navs, pending, render, rpcCalls, shows, storage, take, texts } from './screen-harness.mjs';

const opened = [];
let refuse = false;
// 화면이 쓰는 Linking 을 기록하는 것으로 바꾼다 (진짜 브라우저는 열지 않는다)
const host = globalThis.__host;
globalThis.__host = (name) => (name === 'Linking' ? { openURL: async (u) => { if (refuse) throw new Error('x'); opened.push(u); }, openSettings: async () => {} } : host(name));

storage.set('booking-visit', JSON.stringify({ teamId: 'A', matchId: 'm1', venueName: '잠실 풋살장' })); // 앱이 꺼지기 전에 열어 본 기록
const { httpsHost, knownBookingUrl, placeUrl, samePlace } = await import('../src/features/booking/bookingLink.ts');
const { recordedHere, sameRecord } = await import('../src/features/booking/bookingRecord.ts');
const { useBookingVisit, rememberVisit, visitOf } = await import('../src/features/booking/bookingVisit.ts');
const { useBookingStore } = await import('../src/features/booking/bookingStore.ts');
const { BookingScreen } = await import('../src/features/booking/BookingScreen.tsx');
const { MatchFormScreen } = await import('../src/features/attendance/screens/MatchFormScreen.tsx');
const { MatchDetailScreen } = await import('../src/features/attendance/screens/MatchDetailScreen.tsx');
const { VenueInfoSheet } = await import('../src/features/home/components/VenueInfoSheet.tsx');
const { ToastHost } = await import('../src/components/Toast.tsx');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');

// ── 주소: https 만, 속이는 주소는 거른다 ──
assert.equal(httpsHost(' https://www.iamground.kr/futsal/detail/807 '), 'iamground.kr');
assert.equal(httpsHost('https://yeyak.seoul.go.kr/web/reservation/selectReservView.do?rsv_svc_id=S1'), 'yeyak.seoul.go.kr');
for (const bad of ['http://iamground.kr', 'javascript:alert(1)', 'intent://x.y', 'kakaomap://open', 'tel:0212345678', 'https://iamground.kr@evil.com/', 'https://a.b\\@evil.com', 'https://localhost', 'https://a b.com', `https://a.com/${'x'.repeat(500)}`, '', null, undefined]) assert.equal(httpsHost(bad), null, String(bad));
assert.equal(placeUrl('18577297'), 'https://map.kakao.com/link/map/18577297');
for (const bad of ['', undefined, '1/../x', 'k1', '1?x']) assert.equal(placeUrl(bad), null);

// ── 주소 고르기: 이 경기 기록 → 자주 가는 구장 → 같은 구장의 최근 기록. 모르면 없음 ──
const row = (match_id, venue_name, booking_url, updated_at = '2026-12-01T00:00:00Z', more) => ({ match_id, team_id: 'A', venue_name, fee: 90000, booking_ref: null, booking_url, memo: null, created_by: null, created_at: updated_at, updated_at, ...more });
const fav = (name, booking_url, default_fee = 90000) => ({ id: `f-${name}`, team_id: 'A', name, default_fee, booking_url, created_by: null, created_at: '' });
const game = (id, location, latitude = 37.515, longitude = 127.09, more) => ({ id, team_id: 'A', match_date: '2026-12-31T11:00:00Z', location, address: '서울 송파구', latitude, longitude, place_category: null, location_pending: !location, match_type: 'intra', opponent_name: null, status: 'upcoming', capacity: 12, vote_deadline: null, quarter_minutes: 25, votes: [], ...more });
const jamsil = { name: '잠실 풋살장', latitude: 37.515, longitude: 127.09 };
const pick = (byMatch, favorites = [], matches = [], id) => knownBookingUrl(jamsil, id, { byMatch, favorites, matches });
const [OWN, FAV, OLD, NEW] = ['own', 'fav', 'old', 'new'].map((x) => `https://${x}.example.com/book`);
const past = { p1: row('p1', '잠실 풋살장', OLD), p2: row('p2', '잠실 풋살장', NEW, '2026-12-20T00:00:00Z') };
assert.equal(pick({ ...past, m1: row('m1', '잠실 풋살장', OWN) }, [fav('잠실 풋살장', FAV)], [], 'm1'), OWN);
assert.equal(pick(past, [fav('잠실 풋살장', FAV)]), FAV);
assert.equal(pick(past), NEW);
assert.equal(pick(past, [fav('잠실 풋살장', 'http://plain.example.com')]), NEW, 'http 주소는 건너뜀');
assert.equal(pick({ p1: row('p1', '뚝섬 풋살장', OLD) }, [fav('뚝섬 풋살장', FAV)]), null, '다른 구장 주소를 씀');
assert.equal(pick({ p1: past.p1 }, [], [game('p1', '잠실 풋살장', 35.18, 129.07)]), null, '이름만 같은 다른 지역 구장');
assert.equal(knownBookingUrl({ ...jamsil, name: '' }, undefined, { byMatch: { x: row('x', '', OLD) }, favorites: [], matches: [] }), null);
const hit = (o) => ({ id: '11', category: '풋살장', address: '', ...jamsil, ...o });
assert.equal(samePlace(jamsil, [hit({ id: '9', name: '잠실 풋살장 2' }), hit({ id: '8', latitude: 37.6 }), hit()])?.id, '11');
assert.equal(samePlace({ ...jamsil, latitude: null, longitude: null }, [hit()]), undefined, '자리를 모르면 같다고 보지 않는다');

// ── 기록과 다녀온 흔적 ──
const m1 = game('m1', '잠실 풋살장');
assert.ok(recordedHere(row('m1', '잠실 풋살장'), m1) && recordedHere(row('m1', '아무 곳'), game('m1', null)));
assert.ok(!recordedHere(row('m1', '뚝섬 풋살장'), m1) && !recordedHere(undefined, m1));
assert.ok(sameRecord(undefined, undefined) && sameRecord(row('m1', 'a', null, '1'), row('m1', 'a', null, '2')) && !sameRecord(row('m1', 'a'), undefined) && !sameRecord(row('m1', 'a'), row('m1', 'a', null, '1', { fee: 1 })));
await flush();
assert.deepEqual(useBookingVisit.getState().visit, { teamId: 'A', matchId: 'm1', venueName: '잠실 풋살장' }, '앱을 껐다 켜도 이어짐');
const visit = useBookingVisit.getState().visit;
assert.ok(visitOf(visit, m1) && visitOf(visit, game('m1', null)));
for (const m of [game('m2', '잠실 풋살장'), game('m1', '뚝섬 풋살장'), { ...m1, team_id: 'B' }]) assert.equal(visitOf(visit, m), null);

const team = (role = 'admin') => ({ team: { id: 'A', name: 'A' }, membershipId: 'me', role });
async function reset({ matches = [m1], byMatch = {}, favorites = [], role, ...more } = {}) {
  await act(async () => {
    useTeamStore.setState({ activeTeam: team(role), members: [] });
    useAttendanceStore.setState({ matches, loaded: true });
    useBookingStore.setState({ teamId: 'A', byMatch, favorites, loaded: true, error: null, missing: false, ...more });
    rememberVisit(null);
  });
  opened.length = navs.length = rpcCalls.length = pending.length = 0;
}
const field = (r, label) => r.root.findAll((n) => n.type === 'TextInput' && n.props.accessibilityLabel === label)[0].props;
const press = (r, label) => act(async () => { button(r, label)(); for (let i = 0; i < 5; i++) await flush(); });
const type = (r, label, text) => act(async () => field(r, label).onChangeText(text));
const has = (r, label) => { try { button(r, label); return true; } catch { return false; } };
let toast;
await act(async () => { toast = create(React.createElement(ToastHost)); });
const drop = (r) => act(async () => r.unmount());

const sheet = async (match, props = {}) => {
  const s = { recorded: 0, closed: 0 };
  await act(async () => { s.r = create(React.createElement(VenueInfoSheet, { match, capacity: 12, visible: true, onClose: () => s.closed++, onRecord: () => s.recorded++, ...props })); await flush(); });
  return s;
};

// ── 90 구장 정보 → 예약 페이지 → 채워진 기록 ──
{
  await reset({ favorites: [fav('잠실 풋살장', FAV, 150000)] });
  const s = await sheet(m1);
  assert.ok(shows(s.r, 'fav.example.com'), '어디로 나가는지 적음');
  await press(s.r, '예약하러 가기');
  assert.deepEqual([opened, s.recorded, s.closed], [[FAV], 1, 1]);
  assert.equal(rpcCalls.length, 0, '열기만 했는데 저장함');
  await drop(s.r);

  const r = await render(BookingScreen, { matchId: 'm1' });
  assert.ok(shows(r, '12월 31일') && shows(r, '20:00') && shows(r, '잠실 풋살장') && shows(r, '기록 전') && shows(r, '예약했다면 구장비를 확인하고 저장해 주세요'), texts(r).join('|'));
  assert.deepEqual([field(r, '구장비 (원)').value, field(r, '예약 링크').value], ['150,000', FAV]);
  assert.equal(rpcCalls.length, 0);
  // 돌아올 때 다시 읽기가 실패해도 쓰던 칸은 그대로
  await type(r, '예약번호', 'K-77');
  await act(async () => useBookingStore.setState({ error: '끊김' }));
  assert.equal(field(r, '예약번호').value, 'K-77', '돌아온 순간 끊기면 쓰던 내용이 사라짐');
  await act(async () => useBookingStore.setState({ error: null }));
  // 같은 순간 두 번 눌러도 한 번만
  const save = button(r, '기록 저장');
  await act(async () => { save(); save(); await flush(); });
  assert.equal(rpcCalls.length, 1, '두 번 저장');
  assert.deepEqual(rpcCalls[0], { name: 'save_match_booking', args: { p_match_id: 'm1', p_venue_name: '잠실 풋살장', p_fee: 150000, p_booking_ref: 'K-77', p_memo: '', p_booking_url: FAV } });
  const q = await take('rpc:save_match_booking', 'm1');
  await act(async () => { q.resolve({ data: { sync: 'no_settlement' }, error: null }); await flush(); });
  assert.equal(useBookingStore.getState().byMatch.m1.venue_name, '잠실 풋살장');
  assert.equal(useBookingVisit.getState().visit, null, '기록했으면 다녀온 흔적을 지움');
  assert.deepEqual(navs, [['goBack']]);
  await drop(r);
}

// ── 취소하고 돌아옴: 저장하지 않으면 아무 기록도 없고, 창을 띄우지 않고 경기 상세 한 줄로만 알린다 ──
{
  await reset();
  rememberVisit({ teamId: 'A', matchId: 'm1', venueName: '잠실 풋살장' });
  const r = await render(MatchDetailScreen, { matchId: 'm1' });
  assert.ok(shows(r, '예약했다면 눌러서 기록해 주세요'));
  assert.deepEqual([navs, rpcCalls, useBookingStore.getState().byMatch], [[], [], {}]);
  // 그 뒤 구장을 바꿨으면 권하지 않는다
  await act(async () => useAttendanceStore.setState({ matches: [game('m1', '뚝섬 풋살장')] }));
  assert.ok(!shows(r, '예약했다면 눌러서 기록해 주세요'));
  await drop(r);
}

// ── 구장을 바꾼 경기: 예전 구장의 대관비·번호·링크를 새 구장에 채우지 않는다 ──
{
  await reset({ matches: [game('m1', '뚝섬 풋살장')], byMatch: { m1: row('m1', '잠실 풋살장', OWN, undefined, { fee: 120000, booking_ref: 'OLD-1' }) } });
  const d = await render(MatchDetailScreen, { matchId: 'm1' });
  assert.ok(shows(d, "'잠실 풋살장' 기록이에요") && !has(d, '예약 페이지 열기'), '예전 구장 페이지를 엶');
  await drop(d);
  const r = await render(BookingScreen, { matchId: 'm1' });
  assert.deepEqual(['구장비 (원)', '예약번호', '예약 링크'].map((l) => field(r, l).value), ['', '', '']);
  assert.ok(shows(r, '기록 전') && texts(r).includes('잠실 풋살장') && shows(r, '120,000'));
  await drop(r);
}

// ── 다녀온 사이 다른 팀장이 먼저 적었으면 모르고 덮지 않는다 ──
{
  await reset();
  const r = await render(BookingScreen, { matchId: 'm1' });
  await type(r, '구장비 (원)', '100000');
  await act(async () => useBookingStore.setState({ byMatch: { m1: row('m1', '잠실 풋살장', null, undefined, { fee: 130000 }) } }));
  await press(r, '기록 저장');
  assert.equal(rpcCalls.length, 0, '남이 적은 기록을 말없이 덮음');
  assert.ok(shows(toast, '130,000원으로 기록됐어요'));
  await press(r, '기록 저장');
  assert.equal(rpcCalls.length, 1, '알고 다시 누르면 저장');
  await drop(r);
}

// ── 예약 주소를 모르는 구장: 카카오에서 이름·자리가 같은 곳만. 못 찾으면 버튼 없이 그렇다고 적는다 ──
{
  await reset();
  let s = await sheet(m1);
  assert.ok(shows(s.r, '예약 방법을 찾고 있어요'));
  await act(async () => { (await take('searchPlaces', '잠실 풋살장')).resolve([hit({ id: '8', latitude: 37.6 }), hit({ id: '18577297' })]); await flush(); });
  await press(s.r, '카카오맵에서 예약 알아보기');
  assert.deepEqual([opened, s.recorded], [['https://map.kakao.com/link/map/18577297'], 1]);
  await drop(s.r);
  for (const answer of ['none', 'fail']) {
    s = await sheet(m1);
    await act(async () => { const q = await take('searchPlaces', '잠실 풋살장'); answer === 'fail' ? q.reject(new Error('x')) : q.resolve([hit({ name: '잠실 풋살장 2' })]); await flush(); });
    assert.ok(shows(s.r, '예약 주소를 모르는 구장이에요') && !has(s.r, '예약하러 가기') && !has(s.r, '카카오맵에서 예약 알아보기'), answer);
    await drop(s.r);
  }
}

// ── 열지 못하면 안내하고 그 자리에 있는다 ──
{
  await reset({ favorites: [fav('잠실 풋살장', FAV)] });
  const s = await sheet(m1);
  refuse = true;
  await press(s.r, '예약하러 가기');
  refuse = false;
  assert.ok(shows(toast, '페이지를 열지 못했어요'));
  assert.deepEqual([s.recorded, s.closed, useBookingVisit.getState().visit], [0, 0, null]);
  await press(s.r, '예약하러 가기');
  assert.equal(s.recorded, 1, '다시 누르면 열린다');
  await drop(s.r);
}

// ── 팀장만 ──
{
  await reset({ role: 'member', favorites: [fav('잠실 풋살장', FAV)] });
  const d = await render(MatchDetailScreen, { matchId: 'm1' });
  await press(d, '구장 정보');
  assert.ok(shows(d, '주차 안내') && !has(d, '예약하러 가기') && !shows(d, '예약 주소를 모르는'));
  await drop(d);
  const r = await render(BookingScreen, { matchId: 'm1' });
  assert.ok(!has(r, '기록 저장'));
  await drop(r);
}

// ── 서버에 예약 표가 없을 때: 페이지는 열리고, 기록 화면은 소용없는 '다시 시도' 대신 사정을 적는다 ──
{
  await reset({ loaded: false });
  await act(async () => { useBookingStore.getState().load('A'); (await take('from:favorite_venues', 'A')).resolve({ data: null, error: { code: 'PGRST205' } }); (await take('from:match_bookings', 'A')).resolve({ data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.match_bookings'" } }); await flush(); });
  assert.equal(useBookingStore.getState().missing, true);
  const s = await sheet(m1);
  await act(async () => { (await take('searchPlaces', '잠실 풋살장')).resolve([hit({ id: '18577297' })]); await flush(); });
  await press(s.r, '카카오맵에서 예약 알아보기');
  assert.deepEqual([opened.length, s.recorded, s.closed], [1, 0, 1], '적을 수 없는 화면으로 보냄');
  await drop(s.r);
  const r = await render(BookingScreen, { matchId: 'm1' });
  assert.ok(shows(r, '아직 예약을 기록할 수 없어요') && !has(r, '다시 시도') && !has(r, '기록 저장'));
  // 잠깐 끊긴 것이면 다시 시도할 수 있다
  await act(async () => useBookingStore.setState({ missing: false, error: '끊김' }));
  assert.ok(has(r, '다시 시도'));
  await drop(r);
}

// ── 경기 만들기에서 예약하러 다녀오면: 그 구장이 골라지고, 만든 경기의 기록으로 이어진다. 저절로 기록하지 않는다 ──
for (const swap of [false, true]) {
  const favorites = [fav('잠실 풋살장', FAV, 150000)];
  await reset({ matches: [], favorites });
  const made = [];
  await act(async () => useAttendanceStore.setState({ createMatch: async (i) => { made.push(i); useAttendanceStore.setState({ matches: [game('new', i.location, null, null, { match_date: i.matchDate })] }); return ['new']; } }));
  const r = await render(MatchFormScreen, { date: '2030-01-05T00:00:00Z' });
  await press(r, '구장 찾기');
  await press(r, '잠실 풋살장');
  await press(r, '예약하러 가기');
  assert.deepEqual([opened, field(r, '구장명 또는 주소').value], [[FAV], '잠실 풋살장']);
  if (swap) await type(r, '구장명 또는 주소', '뚝섬 풋살장');
  await press(r, '경기 만들고 알림 보내기');
  assert.equal(made.length, 1);
  assert.equal(rpcCalls.length, 0, '예약 여부를 모르는데 저절로 기록함');
  assert.deepEqual(useBookingVisit.getState().visit, swap ? null : { teamId: 'A', matchId: 'new', venueName: '잠실 풋살장' });
  assert.equal(has(toast, '예약 기록하기'), !swap, '다른 구장으로 바꾼 경기에 권함');
  if (!swap) {
    navs.length = 0;
    await press(toast, '예약 기록하기');
    assert.deepEqual(navs, [['Booking', { matchId: 'new' }]]);
  }
  await drop(r);
}

// ── 장소 미정 경기: 기록 화면에서 구장을 골라 예약하러 가면 그 구장이 채워진다 ──
{
  await reset({ matches: [game('m1', null, null, null)], favorites: [fav('잠실 풋살장', FAV, 150000), fav('뚝섬 풋살장', null, null)] });
  const r = await render(BookingScreen, { matchId: 'm1' });
  await press(r, '구장, 구장 고르기');
  await press(r, '잠실 풋살장');
  await press(r, '예약하러 가기');
  assert.deepEqual([field(r, '구장비 (원)').value, field(r, '예약 링크').value], ['150,000', FAV]);
  assert.equal(useBookingVisit.getState().visit.venueName, '잠실 풋살장');
  await press(r, '구장, 잠실 풋살장');
  await press(r, '뚝섬 풋살장');
  await press(r, '이 구장으로 선택');
  assert.equal(field(r, '예약 링크').value, '', '다른 구장으로 바꿨는데 앞 구장 링크가 남음');
  await drop(r);
}
console.log('booking-visit OK');
process.exit(0);
