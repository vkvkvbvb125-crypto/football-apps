// scripts/announceread.check.ts — 공지 읽음 기록이 누구를 세는가
//
// announcements.author_id는 team_members.id고, announcement_reads.user_id는 auth.users.id다.
// 둘은 생김새가 같은 uuid라 잘못 비교해도 타입이 안 잡히고 화면도 안 깨진다 — 그냥
// 조용히 항상 참이 되어 작성자 본인이 걸러지지 않는다. 실제로 그랬고, 프로덕션 읽음
// 기록 3건이 전부 「작성자가 자기 공지를 읽음」이었다.
//
// 값이 아니라 무엇과 무엇을 비교하는지를 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

{
  const svc = read('src/features/announcements/services/announcementsService.ts');

  // 거르는 쪽은 멤버십 id와 비교해야 한다
  const filter = svc.match(/\.filter\(\(a\) => a\.author_id !== (\w+)\)/);
  assert.ok(filter, '작성자를 거르는 필터를 못 찾음');
  assert.equal(filter![1], 'myMembershipId',
    `author_id(team_members.id)를 ${filter![1]}과 비교한다 — 종류가 다르면 영영 안 맞는다`);

  // 넣는 쪽은 auth.users.id여야 한다 (announcement_reads.user_id가 auth.users를 본다)
  assert.ok(/user_id:\s*userId/.test(svc), 'announcement_reads.user_id에 auth 사용자 id를 안 넣는다');

  // 둘을 바꿔 쓰면 안 된다
  assert.ok(!/user_id:\s*myMembershipId/.test(svc), '읽음 기록에 멤버십 id를 넣는다');
  assert.ok(!/author_id !== userId/.test(svc), '작성자 비교가 다시 auth 사용자 id로 돌아갔다');
}

{
  // 호출부가 멤버십 id를 실제로 넘기는가 — 안 넘기면 위 검사는 통과하고도 안 돈다
  const store = read('src/features/announcements/stores/announcementsStore.ts');
  assert.ok(/markAnnouncementsRead\(announcements, userId, [^)]*membershipId/.test(store),
    '호출부가 멤버십 id를 안 넘긴다 — 필터가 항상 null과 비교한다');
}

console.log('announceread ok');

/*
  ⑵ **고정 공지를 한 화면에 두 번 그리지 않는가** (2026-09-30)

  공지 탭은 고정 공지를 위쪽에 **본문까지 펼쳐** 세운다. 그런데 아래 목록도
  `announcements` 전체를 돌면 같은 공지가 제목·본문까지 **연달아 두 번** 나온다.
  심사 데이터로 고정 공지를 처음 넣고서야 봤다 — 그 전에는 고정한 공지가 하나도
  없어서 **이 자리가 한 번도 안 그려졌다**(서랍 「판정이 닿지 않는 범위」).

  ⚠ 「비었다」의 기준은 `rest`가 아니라 `announcements`다. 전부 고정이면 목록은
    비지만 위에 카드가 서 있다 — `rest`로 재면 공지가 있는데 「없어요」가 뜬다.
    그 실수까지 같이 붙든다.
*/
{
  const tab = read('src/features/team/components/TeamNoticesTab.tsx');

  assert.ok(
    tab.includes('const pinned = announcements.filter((a) => a.is_pinned)'),
    '고정 공지를 따로 가르지 않는다'
  );
  assert.ok(
    tab.includes('const rest = announcements.filter((a) => !a.is_pinned)'),
    '고정이 아닌 공지를 따로 가르지 않는다'
  );
  assert.ok(
    tab.includes('{rest.map((a) => ('),
    '아래 목록이 rest가 아닌 것을 돈다 — 고정 공지가 두 번 보인다'
  );
  assert.ok(
    !tab.includes('{announcements.map((a) => ('),
    '아래 목록이 announcements 전체를 돈다 — 고정 공지가 위 카드와 겹친다'
  );
  assert.ok(
    tab.includes('{announcements.length === 0 ? ('),
    '「등록된 공지가 없어요」의 기준이 announcements가 아니다 — 전부 고정이면 있는데 없다고 한다'
  );
}
