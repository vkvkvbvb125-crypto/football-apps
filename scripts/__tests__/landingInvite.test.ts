/*
  kickday.app 첫 화면(web/index.html)이 지금 게시된 판과 같은 일을 하는지.

  복사본이 아니라 **배포되는 그 스크립트**를 돌린다 — index.html에서 <script>를 꺼내
  가짜 document/location으로 실행한다.

  ⚠ 여기 적힌 것은 「게시된 판의 동작」이지 「바람직한 동작」이 아니다.
    앱은 kickday://join?code=… 만 초대로 읽는데 이 판은 /invite/ABC를 kickday://invite/ABC로
    넘긴다. iOS 스토어 주소도 [APP_STORE_ID] 자리표시자 그대로다. 둘 다 고친 판이 1e311260에 있다.
*/
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(__dirname, '../../web/index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];

function run(url: string, ua = 'Mozilla/5.0 (Linux; Android 14)') {
  const u = new URL(url, 'https://kickday.app');
  const els: Record<string, { href?: string; textContent?: string }> = {};
  runInNewContext(script, {
    location: { pathname: u.pathname, search: u.search },
    navigator: { userAgent: ua },
    document: { getElementById: (id: string) => (els[id] ??= {}) },
  });
  return els;
}

describe('첫 화면', () => {
  it.each([
    ['/', 'kickday://'],
    ['/s/abc?x=1&y=2', 'kickday://s/abc?x=1&y=2'],
    ['/invite/ABC123', 'kickday://invite/ABC123'],
    ['/join?code=ABC123', 'kickday://join?code=ABC123'],
  ])('앱 열기가 경로와 쿼리를 그대로 넘긴다: %s', (url, href) => {
    expect(run(url).open.href).toBe(href);
  });

  it('정산 링크에서만 문구가 바뀐다', () => {
    expect(run('/s/abc').title.textContent).toBe('정산 내역을 확인하세요');
    expect(run('/s/abc').desc.textContent).toBe('KickDay 앱에서 이 경기의 정산 내역과 내가 낼 금액을 볼 수 있어요.');
    expect(run('/invite/ABC').title).toBeUndefined();
    expect(run('/settle').title).toBeUndefined();
  });

  it('설치 버튼은 iOS만 App Store, 나머지는 Play로 간다', () => {
    const play = 'https://play.google.com/store/apps/details?id=com.kickday.app';
    expect(run('/').store.href).toBe(play);
    expect(run('/', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)').store.href).toBe(play);
    expect(run('/', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)').store.href).toContain('https://apps.apple.com/app/');
  });
});
