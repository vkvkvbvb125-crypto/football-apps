/*
  kickday.app 랜딩(web/index.html)이 초대 링크를 앱이 받는 형식으로 넘기는지.

  앱은 kickday://join?code=… 하나만 초대로 읽는다 (App.tsx handleIncomingUrl:
  hostname === 'join' && typeof code === 'string'). 랜딩이 경로를 그대로 붙여
  kickday://invite/ABC · kickday://?code=ABC를 만들던 때는 앱이 열려도 아무 일이 없었다.

  복사본이 아니라 **배포되는 그 스크립트**를 돌린다 — index.html에서 <script>를 꺼내
  가짜 document/location으로 실행한다.
*/
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(__dirname, '../../web/index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];

type El = { hidden: boolean; href?: string; textContent: string; attrs: Record<string, string>;
  removeAttribute(n: string): void; setAttribute(n: string, v: string): void };

function run(url: string, ua = 'Mozilla/5.0 (Linux; Android 14)') {
  const u = new URL(url, 'https://kickday.app');
  const els: Record<string, El> = {};
  const el = (id: string): El => (els[id] ??= {
    hidden: false, href: '#', textContent: '', attrs: {},
    removeAttribute(n) { if (n === 'href') delete this.href; delete this.attrs[n]; },
    setAttribute(n, v) { this.attrs[n] = v; },
  });
  runInNewContext(script, {
    location: { pathname: u.pathname, search: u.search },
    navigator: { userAgent: ua },
    document: { getElementById: el },
    URLSearchParams,
  });
  return els;
}

describe('초대 링크 → kickday://join?code=', () => {
  it.each([
    ['/invite/ABC123', 'ABC123'],
    ['/invite/ABC123/', 'ABC123'],
    ['/?code=ABC123', 'ABC123'],
    ['/join?code=ABC123', 'ABC123'],
    ['/?code=ab-12&utm_source=kakao', 'ab-12'],
    ['/invite/%41BC', 'ABC'],
  ])('%s', (url, code) => {
    const els = run(url);
    expect(els.open.href).toBe(`kickday://join?code=${code}`);
    expect(els.linkCard.hidden).toBe(false);
    expect(els.title.textContent).toBe('팀 초대를 받았어요');
    expect(els.desc.textContent).toContain(code);
  });

  it.each([
    '/invite/',
    '/invite',
    '/?code=',
    '/join',
    '/invite/AB%22%3E%3Cscript%3E',
    '/?code=ABC%26x%3D1',
    '/invite/%E0%A4%A',
    `/invite/${'A'.repeat(65)}`,
  ])('코드가 없거나 허용 문자가 아니면 버린다: %s', (url) => {
    const els = run(url);
    expect(els.open.href).toBe('kickday://');
    expect(els.linkCard.hidden).toBe(false);
    expect(els.title.textContent).toBe('초대 코드를 찾지 못했어요');
  });

  it('초대가 아닌 링크는 경로를 그대로 넘긴다', () => {
    expect(run('/s/abc').open.href).toBe('kickday://s/abc');
    expect(run('/match/9?x=1').open.href).toBe('kickday://match/9?x=1');
  });

  it('첫 화면은 안내 카드를 띄우지 않는다', () => {
    expect(run('/').linkCard?.hidden ?? true).toBe(true);
    expect(run('/?utm_source=ig').linkCard?.hidden ?? true).toBe(true);
  });
});

describe('설치 버튼', () => {
  it('안드로이드는 Play 스토어로 간다', () => {
    const els = run('/');
    expect(els.install.href).toBe('https://play.google.com/store/apps/details?id=com.kickday.app');
  });

  it('App Store ID가 없으면 iOS 버튼에 링크가 없고 비활성으로 읽힌다', () => {
    const els = run('/invite/ABC', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    for (const id of ['store', 'install']) {
      expect(els[id].href).toBeUndefined();
      expect(els[id].attrs['aria-disabled']).toBe('true');
      expect(els[id].textContent).toBe('iOS 앱 출시 예정');
    }
    expect(html).not.toContain('[APP_STORE_ID]');
  });
});
