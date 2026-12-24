// 회원 탈퇴 시트 점검 (시안 67): node scripts/check-delete-account.mjs   (예시 응답만 — 계정·서버에 닿지 않는다)
// 팀마다 실제로 일어나는 일과 같은 문구인지, 한 번 더 묻는지, 실패·끊김일 때 탈퇴된 것처럼 보이지 않는지.
// 서버 함수 자체는 check-account-deletion.mjs 가 로컬 Postgres 로 확인한다.
import assert from 'node:assert/strict';
import { React, act, alerts, authCalls, button, create, flush, navs, pending, rpcCalls, shows, take, texts } from './screen-harness.mjs';

const { DeleteAccountSheet } = await import('../src/features/account/DeleteAccountSheet.tsx');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { OFFLINE_MESSAGE } = await import('../src/lib/online.ts');
useSettlementStore.setState({ load: async () => {} });

const team = (id, role) => ({ team: { id, name: `${id}팀` }, membershipId: `m-${id}`, role });
const handover = { team_id: '넘김', team_name: '넘김팀', action: 'handover', other_admins: 2, heir_id: 'h', heir_name: '김민준' };
const gone = { team_id: '삭제', team_name: '삭제팀', action: 'delete', other_members: 3 };
const alone = { team_id: '혼자', team_name: '혼자팀', action: 'delete', other_members: 0 };
let closed = 0;
const settle = async () => { for (let i = 0; i < 4; i++) await flush(); };
const answer = async (key, reply) => { const q = await take(...key); await act(async () => { q.resolve(reply); await settle(); }); };
const PLAN = ['rpc:account_deletion_plan', undefined];
const DELETE = ['rpc:delete_my_account', undefined];
const USER = ['auth', 'getUser'];
let sheet;
const open = async (memberships, plan) => {
  if (sheet) await act(async () => sheet.unmount());
  useSettlementStore.setState({ current: null });
  pending.length = rpcCalls.length = authCalls.length = alerts.length = navs.length = closed = 0;
  useTeamStore.setState({ memberships, activeTeam: memberships[0] ?? null });
  await act(async () => { sheet = create(React.createElement(DeleteAccountSheet, { onClose: () => closed++ })); });
  if (plan) await answer(PLAN, { data: plan, error: null });
};
const leave = () => sheet.root.findAll((n) => n.type === 'Pressable' && /^(회원 탈퇴|탈퇴하는 중)$/.test(texts({ root: n }).join('')))[0];
const press = async (label) => act(async () => { void button(sheet, label)(); await settle(); }); // 응답은 test 가 나중에 푼다
const agree = async () => act(async () => { alerts.at(-1).buttons.at(-1).onPress(); await settle(); });
const deletions = () => rpcCalls.filter((c) => c.name === 'delete_my_account');

// ── 1. 팀마다 어떻게 되는지: 팀장이 여럿 / 다른 팀장 없음 / 혼자 / 팀원 ──
await open([team('삭제', 'admin'), team('넘김', 'admin'), team('혼자', 'admin'), team('팀원', 'member')]);
assert.equal(leave().props.disabled, true, '어떻게 되는지 모르는데 탈퇴를 누를 수 있음');
await answer(PLAN, { data: [handover, gone, alone], error: null });
for (const words of ['팀장 김민준님에게 넘어가요. 다른 팀장 1명도 그대로예요. 팀과 기록은 남아요.', '이어받을 다른 팀장이 없어 팀과 모든 기록이 삭제돼요. 다른 멤버 3명도 더 이상 볼 수 없어요.', '나 혼자인 팀이라 팀과 모든 기록이 삭제돼요.', '팀은 그대로 남고, 멤버 목록에서 나만 빠져요.']) assert.ok(shows(sheet, words), `문구 없음: ${words}`);
assert.equal(texts(sheet).filter((t) => t === '팀 삭제').length, 2);
assert.equal(texts(sheet).filter((t) => t === '팀 유지').length, 2);

// ── 2. 실수로 지워지지 않게: 한 번 더 묻고, 취소하면 아무 요청도 없다. 무엇이 함께 지워지는지 이름을 댄다 ──
await press('회원 탈퇴');
assert.equal(deletions().length, 0, '확인 없이 지움');
assert.match(alerts.at(-1).message, /삭제팀, 혼자팀 팀과 그 팀의 모든 기록도 함께 삭제돼요.*되돌릴 수 없어요/);
assert.deepEqual(alerts.at(-1).buttons.map((b) => b.text), ['취소', '계정과 팀 삭제']);
await press('계속 이용하기');
assert.deepEqual([closed, deletions().length], [1, 0]);

// 팀장 권한 넘기기 → 멤버 화면. 정산이 진행 중이면 정산 탭으로
await press('팀장 권한 넘기기');
assert.deepEqual([closed, navs.at(-1)], [2, ['Members']]);
await open([team('팀원', 'member')], []);
await act(async () => useSettlementStore.setState({ current: { id: 's', memo: '12월 구장비' } }));
assert.ok(!shows(sheet, '팀장 권한 넘기기') && shows(sheet, '12월 구장비'));
await press('진행 중인 정산 확인');
assert.deepEqual(navs.at(-1), ['Main', { screen: 'Settlement' }]);

// ── 3. 성공: 본 계획 그대로 보내고, 기기 세션만 지운다. 지우는 동안 두 번 누르거나 닫을 수 없다 ──
await open([team('넘김', 'admin')], [handover]);
await press('회원 탈퇴');
assert.equal(alerts.at(-1).buttons.at(-1).text, '계정 삭제');
await agree();
await agree();
assert.deepEqual(deletions().map((c) => c.args), [{ p_plan: [handover] }], '두 번 보내거나 본 것과 다른 계획을 보냄');
assert.ok(leave().props.disabled && shows(sheet, '탈퇴하는 중'));
await press('계속 이용하기');
assert.equal(closed, 0, '지우는 중에 닫힘');
assert.equal(authCalls.length, 0, '답이 오기 전에 로그아웃함');
await answer(DELETE, { data: null, error: null, status: 204 });
assert.deepEqual(authCalls, [{ scope: 'local' }]);

// ── 4. 실패: 세션은 그대로, 왜 안 됐는지 말하고 다시 누를 수 있다 ──
const tryDelete = async (reply) => { await press('회원 탈퇴'); await agree(); await answer(DELETE, reply); };
await open([team('넘김', 'admin')], [handover]);
await tryDelete({ error: { message: 'boom', code: 'XX000' }, status: 500 });
assert.ok(shows(sheet, '탈퇴하지 못했어요. 계정과 팀은 그대로예요') && !leave().props.disabled);
await tryDelete({ error: { message: `Error: ${OFFLINE_MESSAGE}`, code: '' }, status: 0 });
assert.ok(shows(sheet, '인터넷에 연결되지 않아 탈퇴하지 않았어요'));
// 그 사이 팀장이 바뀜 → 새 계획을 다시 보여 준다
await press('회원 탈퇴');
await agree();
await answer(DELETE, { error: { message: 'PLAN_CHANGED', code: 'P0001' }, status: 400 });
await answer(PLAN, { data: [{ ...gone, team_id: '넘김', team_name: '넘김팀' }], error: null });
assert.ok(shows(sheet, '아직 아무것도 삭제하지 않았으니') && shows(sheet, '이어받을 다른 팀장이 없어'));
assert.equal(authCalls.length, 0, '지워지지 않았는데 로그아웃함');

// ── 5. 보냈는데 답이 끊김: 지워졌다고도 아니라고도 하지 않는다. 다시 누르면 먼저 확인한다 ──
const cut = { error: { message: 'TypeError: Network request failed', code: '' }, status: 0 };
await open([team('넘김', 'admin')], [handover]);
await tryDelete(cut);
await answer(USER, { error: { name: 'AuthRetryableFetchError' } });
assert.ok(shows(sheet, '탈퇴됐는지 확인하지 못했어요'));
assert.equal(authCalls.length, 0);
await press('회원 탈퇴');
await agree();
await answer(USER, { error: { code: 'user_not_found' } });
assert.deepEqual([deletions().length, authCalls], [1, [{ scope: 'local' }]], '이미 지워졌는데 다시 지우려 함');

// 계획을 못 읽으면 지울 수 없고 다시 시도할 수 있다
await open([team('넘김', 'admin')]);
await answer(PLAN, { data: null, error: { message: '끊김' } });
assert.ok(shows(sheet, '확인하지 못했어요') && leave().props.disabled);
await press('다시 시도');
await answer(PLAN, { data: [handover], error: null });
assert.ok(!leave().props.disabled);
await act(async () => sheet.unmount());
console.log('check-delete-account OK');
