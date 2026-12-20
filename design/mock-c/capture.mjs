// 헤드리스 캡처: node capture.mjs <out-dir>   (playwright-core 필요, 화면·입력 장치 안 씀)
import { chromium } from 'playwright-core';
import path from 'node:path';
const OUT = process.argv[2];
const EXE = process.env.LOCALAPPDATA + '/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe';
const HTML = new URL('index.html', import.meta.url).href;
const MAP = { home: 'home', schedule: 'schedule', matchday: 'planet-matchday', score: 'record-score', settlement: 'record-settlement', team: 'team', venue: 'venue-finder', login: 'login', onboarding: 'onboarding' };
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR' });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERR', e.message));
for (const [s, file] of Object.entries(MAP)) {
  await page.goto(HTML + '?s=' + s);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, file + '.png') });
}
await browser.close();
