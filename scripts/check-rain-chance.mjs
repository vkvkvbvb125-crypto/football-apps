// 비 올 확률 점검: node scripts/check-rain-chance.mjs
// 값 있음·0%·없음·이상한 값·다른 시간대만 있음을 문구, 서버 함수(가짜 기상청 응답), 홈·경기 상세 화면에서 본다. 네트워크는 쓰지 않는다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { React, act, create, flush, nav, texts } from './screen-harness.mjs';

const { rainChance, weatherSummary } = await import('../src/features/attendance/utils/matchWeather.ts');
const { supabase } = { supabase: globalThis.__fake.supabase };
const H = 3_600_000;
const NOW = Date.parse('2026-12-24T01:00:00Z');
const at = (h, from = NOW) => new Date(from + h * H).toISOString();
const short = (pop, more) => ({ available: true, range: 'short', temperature: '3', precipitationType: '0', sky: '1', precipitationChance: pop, ...more });

// ── 문구 ──
for (const [pop, want] of [['60', '비 올 확률 60%'], ['0', '비 올 확률 0%'], [0, '비 올 확률 0%'], ['100', '비 올 확률 100%'], [' 30 ', '비 올 확률 30%']]) assert.equal(rainChance(short(pop), at(10), NOW), want);
for (const pop of [undefined, null, '', ' ', '-', '강수없음', 'NaN', '-1', '101', '-999', '999', '1e1', '0x10', '60%', '33.3', NaN, true, {}, []]) assert.equal(rainChance(short(pop), at(10), NOW), null, `이상한 값 ${String(pop)}`);
for (const w of [null, undefined, {}, { available: false }, { available: true, precipitationChance: '60' }, { available: true, range: 'mid', amPop: '30', pmPop: '80', precipitationChance: '80' }]) assert.equal(rainChance(w, at(10), NOW), null, JSON.stringify(w));
// 시각이 맞는지 알려 주지 않는 예전 서버: 이미 시작했거나 72시간보다 먼 경기는 다른 시각 값일 수 있다
for (const [h, ok] of [[-1, false], [0, false], [0.5, true], [72, true], [73, false]]) assert.equal(!!rainChance(short('60'), at(h), NOW), ok, `예전 서버 ${h}시간`);
for (const h of [-1, 10, 80]) for (const slotMatched of [true, false]) assert.equal(!!rainChance(short('60', { slotMatched }), at(h), NOW), slotMatched);
for (const w of [short(null), { available: true, range: 'mid', amWeather: '맑음', pmWeather: '비', minTemp: '1', maxTemp: '5' }]) assert.ok(!/확률|undefined|null/.test(weatherSummary(w).text));

// ── 서버 함수 그대로 ── 기상청 응답만 가짜: hours(예보 시각 목록)마다 POP 를 다르게 준다
let forecast = [];
globalThis.Deno = { env: { get: () => 'http://relay.invalid' } };
const kst = (ms) => new Date(ms + 9 * H).toISOString().replace(/\D/g, '');
const item = (ms, category, fcstValue) => ({ category, fcstDate: kst(ms).slice(0, 8), fcstTime: `${kst(ms).slice(8, 10)}00`, fcstValue });
const realFetch = globalThis.fetch, realNow = Date.now;
const source = readFileSync(new URL('../supabase/functions/fetch-weather/index.ts', import.meta.url), 'utf8').replace(/^import .*@supabase\/server.*$/m, 'const withSupabase = (_o: unknown, f: unknown) => f;');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const server = (await import(`data:text/javascript,${encodeURIComponent(js)}`)).default.fetch;
const RealDate = Date;
const ask = async (now, matchDateIso) => {
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };
  globalThis.fetch = async (_u, { body }) => {
    const p = new URL(JSON.parse(body).url).searchParams, d = p.get('base_date'), base = RealDate.parse(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T${p.get('base_time').slice(0, 2)}:00:00+09:00`);
    return Response.json({ status: 200, body: JSON.stringify({ response: { body: { items: { item: forecast(base) } } } }) });
  };
  try { return await (await server({ json: async () => ({ latitude: 37.5, longitude: 127, matchDateIso }) })).json(); } finally { globalThis.Date = RealDate; globalThis.fetch = realFetch; }
};
const slot = (ms, pop) => [item(ms, 'TMP', String(new Date(ms + 9 * H).getUTCHours())), item(ms, 'POP', pop), item(ms, 'SKY', '1'), item(ms, 'PTY', '0')];
{
  const start = Date.parse('2026-12-26T21:00:00+09:00');
  forecast = () => [...slot(start - 3 * H, '20'), ...slot(start, '60'), ...slot(start + 3 * H, '90')];
  let w = await ask(NOW, at(0, start));
  assert.deepEqual([w.temperature, w.precipitationChance, w.slotMatched, rainChance(w, at(0, start), NOW)], ['21', '60', true, '비 올 확률 60%'], '기온과 강수확률이 같은 시각이 아님');
  forecast = () => [...slot(start - 3 * H, '20'), ...slot(start + 3 * H, '90')]; // 다른 시간대만
  w = await ask(NOW, at(0, start));
  assert.deepEqual([w.available, w.precipitationChance, w.slotMatched, rainChance(w, at(0, start), NOW)], [true, null, false, null], '다른 시각의 강수확률을 씀');
  forecast = () => slot(start, '0').filter((i) => i.category !== 'POP'); // 그 시각에 POP 만 빠짐
  assert.equal(rainChance(await ask(NOW, at(0, start)), at(0, start), NOW), null);
}
// 예전 서버에서 믿는 범위(시작 전 72시간)에는 경기 시각의 칸이 늘 있다 — 발표 8회·한 번에 받는 1000줄(83시간)로 사흘을 훑는다
forecast = (base) => Array.from({ length: 83 }, (_, i) => slot(base + (i + 1) * H, '60')).flat();
for (let m = 0; m < 24 * 60; m += 20) for (const h of [0.05, 0.4, 1, 2.2, 24, 71.5, 72]) {
  const now = NOW + m * 60_000;
  assert.equal((await ask(now, at(h, now))).slotMatched, true, `${new Date(now).toISOString()} 에 ${h}시간 뒤 경기`);
}

// ── 화면 ── 홈과 경기 상세가 같은 문구를 쓰고, 값이 없으면 아무 글자도 남기지 않는다
const { HomeScreen } = await import('../src/features/home/screens/HomeScreen.tsx');
const { MatchDetailScreen } = await import('../src/features/attendance/screens/MatchDetailScreen.tsx');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useBookingStore } = await import('../src/features/booking/bookingStore.ts');
const { useAnnouncementsStore } = await import('../src/features/announcements/stores/announcementsStore.ts');
let n = 0;
const look = async (Screen, reply) => {
  // 자리를 조금씩 옮겨 앞 경우의 날씨 캐시를 쓰지 않는다
  const match = { id: 'g1', team_id: 'A', match_date: at(30, realNow()), location: '잠실', latitude: 37 + ++n / 100, longitude: 127, location_pending: false, status: 'open', match_type: 'intra', capacity: 10, votes: [] };
  supabase.functions = { invoke: async () => reply };
  let r;
  await act(async () => {
    useTeamStore.setState({ activeTeam: { team: { id: 'A', name: 'A팀' }, membershipId: 'm1', role: 'member' }, members: [] });
    useAttendanceStore.setState({ teamId: 'A', matches: [match], loaded: true, error: null, loadMatches: async () => {} });
    useBookingStore.setState({ teamId: 'A', loaded: true, byMatch: {} });
    useAnnouncementsStore.setState({ loaded: true, announcements: [] });
    r = create(React.createElement(Screen, { navigation: nav, route: { params: { matchId: 'g1' } } }));
    await flush(); await flush();
  });
  const seen = texts(r).join('\n');
  await act(async () => r.unmount());
  return seen;
};
for (const [name, Screen] of [['홈', HomeScreen], ['경기 상세', MatchDetailScreen]]) {
  for (const pop of ['60', '0']) assert.ok((await look(Screen, { data: short(pop), error: null })).includes(`비 올 확률 ${pop}%`), `${name} ${pop}`);
  for (const w of [short(null), short('-999'), short('없음'), short(undefined), short('60', { slotMatched: false }), { available: false }, { available: true, range: 'mid', amPop: '30', pmPop: '30' }]) {
    const seen = await look(Screen, { data: w, error: null });
    assert.ok(seen.includes('잠실') && !/확률|undefined|NaN/.test(seen), `${name} ${JSON.stringify(w)} — ${seen}`);
  }
}
console.log('check-rain-chance OK');
process.exit(0);
