// 폰 웹 미리보기 만들기·바꾸기·켜기·끄기. 사용법: README.md
//   node scripts/phone-preview/preview.mjs update <커밋|작업공간 폴더> | start [시간=72] | status | stop
// 산출물·키·주소·로그는 모두 저장소 밖(%LOCALAPPDATA%\kickday-phone-preview)에 둔다.
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import zlib from 'node:zlib';

const here = import.meta.dirname;
const repo = path.resolve(here, '../..');
// serve 는 WMI 가 띄워 환경변수를 물려받지 못한다 → start 가 정해 준 실행 폴더를 쓴다
const home = process.argv[2] === 'serve' ? process.cwd() : process.env.KICKDAY_PREVIEW_HOME ?? path.join(process.env.LOCALAPPDATA, 'kickday-phone-preview');
const at = (...p) => path.join(home, ...p);
const read = (f) => { try { return JSON.parse(fs.readFileSync(at(f), 'utf8')); } catch { return null; } };
const write = (f, v) => { fs.writeFileSync(at(`${f}.tmp`), JSON.stringify(v, null, 1)); fs.renameSync(at(`${f}.tmp`), at(f)); };
const kst = (t) => new Date(t).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'full', timeStyle: 'medium' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true });
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));

// ── update: 지정한 커밋/작업공간을 빌드해 제공 폴더만 바꾼다 (주소·키는 그대로) ──
function update(source) {
  if (!source) throw new Error('커밋 또는 작업공간 폴더를 적어 주세요');
  const isDir = fs.existsSync(source) && fs.statSync(source).isDirectory();
  const src = isDir ? path.resolve(source) : repo;
  const sha = git(src, 'rev-parse', '--short', isDir ? 'HEAD' : `${source}^{commit}`).trim();
  const work = at('work');
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  if (isDir) {
    // 커밋 안 한 변경까지 그대로 (gitignore 된 .env 등은 빠진다). 원본은 읽기만 한다
    for (const f of git(src, 'ls-files', '-coz', '--exclude-standard').split('\0').filter(Boolean)) {
      if (/^(docs|supabase|web)\//.test(f) || !fs.existsSync(path.join(src, f))) continue;
      fs.mkdirSync(path.dirname(path.join(work, f)), { recursive: true });
      fs.copyFileSync(path.join(src, f), path.join(work, f));
    }
  } else {
    git(src, 'archive', '--format=tar', '-o', path.join(work, 'src.tar'), sha);
    execFileSync('tar', ['-xf', 'src.tar'], { cwd: work, windowsHide: true });
    fs.rmSync(path.join(work, 'src.tar'));
  }
  for (const f of fs.readdirSync(work)) if (/^\.env/.test(f)) fs.rmSync(path.join(work, f));

  const lock = (d) => fs.readFileSync(path.join(d, 'pnpm-lock.yaml'), 'utf8').replace(/\r\n/g, '\n');
  const deps = lock(work) === lock(repo) ? repo : isDir ? src : null;
  if (!deps || !fs.existsSync(path.join(deps, 'node_modules/expo'))) throw new Error('이 소스와 맞는 node_modules 가 없어요. 패키지를 설치한 작업공간 폴더를 지정해 주세요');
  const modules = path.join(deps, 'node_modules');
  fs.symlinkSync(modules, path.join(work, 'node_modules'), 'junction');

  // 미리보기 진입점은 언제나 이 저장소의 것을 쓴다
  fs.cpSync(here, path.join(work, 'scripts/phone-preview'), { recursive: true });
  const edit = (f, fn) => { const p = path.join(work, f); const v = JSON.parse(fs.readFileSync(p, 'utf8')); fn(v); fs.writeFileSync(p, JSON.stringify(v)); };
  edit('package.json', (p) => { p.main = 'scripts/phone-preview/index.tsx'; });
  edit('app.json', ({ expo }) => { delete expo.extra; delete expo.owner; delete expo.updates; }); // 번들에 배포 계정 정보를 넣지 않는다
  fs.mkdirSync(path.join(work, 'public'), { recursive: true });
  fs.copyFileSync(path.join(here, 'index.html'), path.join(work, 'public/index.html'));
  fs.copyFileSync(path.join(work, 'assets/icon.png'), path.join(work, 'public/apple-touch-icon.png'));
  fs.writeFileSync(path.join(work, 'metro.config.js'), `const { getDefaultConfig } = require('expo/metro-config');
const c = getDefaultConfig(__dirname);
c.watchFolders = [...(c.watchFolders ?? []), ${JSON.stringify(fs.realpathSync(modules))}];
c.cacheStores = ({ FileStore }) => [new FileStore({ root: ${JSON.stringify(at('metro-cache'))} })];
module.exports = c;\n`);

  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^EXPO_|SUPABASE|KAKAO|NAVER/i.test(k)));
  const dist = path.join(work, 'dist');
  execFileSync(process.execPath, ['node_modules/expo/bin/cli', 'export', '-p', 'web', '--output-dir', 'dist'], {
    cwd: work, stdio: 'inherit', windowsHide: true,
    env: { ...env, CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_NO_DOTENV: '1', EXPO_OFFLINE: '1', EXPO_PUBLIC_SUPABASE_URL: 'https://preview.invalid', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'preview',
      EXPO_PUBLIC_KAKAO_REST_API_KEY: 'preview', EXPO_PUBLIC_NAVER_CLIENT_ID: 'preview' },
  });
  fs.rmSync(path.join(dist, 'metadata.json'), { force: true });
  scan(dist);
  const id = `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${sha}`;
  fs.mkdirSync(at('builds'), { recursive: true });
  fs.cpSync(dist, at('builds', id), { recursive: true });
  fs.rmSync(work, { recursive: true, force: true }); // 정션은 링크만 지워진다
  swap({ id, sha, source: isDir ? src : source, builtAt: kst(Date.now()) });
}

/** 다른 실행 폴더(KICKDAY_PREVIEW_HOME)에서 검증을 마친 빌드를 그대로 가져와 바꾼다 */
function adopt(from) {
  const c = JSON.parse(fs.readFileSync(path.join(from, 'current.json'), 'utf8'));
  scan(path.join(from, 'builds', c.id));
  fs.cpSync(path.join(from, 'builds', c.id), at('builds', c.id), { recursive: true });
  swap(c);
}
function swap(c) {
  write('current.json', c); // 이 한 줄이 교체 순간
  for (const old of fs.readdirSync(at('builds')).sort().slice(0, -2)) fs.rmSync(at('builds', old), { recursive: true, force: true });
  console.log(`바꿨어요: ${c.id} (주소는 그대로)`);
}

/** 결과물에 운영 값·소스맵이 없는지. 하나라도 있으면 교체하지 않는다 */
function scan(dist) {
  const bad = [];
  const secrets = new Set();
  for (const w of git(repo, 'worktree', 'list', '--porcelain').match(/^worktree .+$/gm) ?? []) {
    for (const name of ['.env', '.env.local']) {
      const f = path.join(w.slice(9), name);
      if (!fs.existsSync(f)) continue;
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/^\s*\w+\s*=\s*["']?([^"'\r\n]{8,})/gm)) {
        secrets.add(m[1].trim());
        if (/^https?:/.test(m[1])) secrets.add(new URL(m[1].trim()).host);
      }
    }
  }
  const files = walk(dist);
  for (const f of files) {
    const text = fs.readFileSync(f, 'latin1');
    const say = (why) => bad.push(`${path.relative(dist, f)}: ${why}`); // 값은 찍지 않는다
    if (f.endsWith('.map') || /\.(js|css|html)$/.test(f) && /sourceMappingURL=/.test(text)) say('소스맵');
    if ([...secrets].some((s) => text.includes(s))) say('.env 의 실제 값');
    if (/[a-z0-9]{20}\.supabase\.(co|in)/.test(text)) say('Supabase 프로젝트 주소');
    if (/eyJ[\w-]{10,}\.eyJ[\w-]{10,}|sb_(publishable|secret)_\w{8,}|BEGIN [A-Z ]*PRIVATE KEY/.test(text)) say('키 모양의 값');
  }
  if (bad.length) throw new Error(`결과물 검사 실패 — 교체하지 않았어요\n${bad.join('\n')}`);
  console.log(`결과물 검사 통과: 파일 ${files.length}개, 실제 .env 값 ${secrets.size}개와 대조`);
}

// ── serve: 정적 파일 서버(127.0.0.1) + cloudflared. start 가 창 없이 띄운다 ──
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.otf': 'font/otf', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4' };
const HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Vary': 'Cookie',
  // connect-src 'self': 앱 코드가 운영 서버·외부 API 를 부르려 해도 브라우저가 막는다
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
export function createServer(key, builds, current) {
  const sha = (s) => crypto.createHash('sha256').update(s).digest();
  const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
  const cookie = sha(`cookie:${key}`).toString('base64url');
  let cache = { id: null, files: new Map() };
  // 빌드 폴더를 한 번 훑어 만든 목록에 있는 것만 준다 → 경로 조작·폴더 목록·폴더 밖 파일이 아예 성립하지 않는다
  const files = () => {
    const id = current();
    if (id !== cache.id) cache = { id, files: new Map(walk(path.join(builds, id)).map((f) => {
      const type = TYPES[path.extname(f)] ?? 'application/octet-stream';
      const data = fs.readFileSync(f);
      return [`/${path.relative(path.join(builds, id), f).replaceAll('\\', '/')}`, { type, data, gz: /text|json/.test(type) ? zlib.gzipSync(data) : null }];
    })) };
    return cache.files;
  };
  return http.createServer((req, res) => {
    const none = () => res.writeHead(404, { ...HEADERS, 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' }).end('Not found');
    try {
      const url = new URL(req.url, 'http://x');
      let p = decodeURIComponent(url.pathname);
      const [, first, ...rest] = p.split('/');
      const byKey = same(first ?? '', key);
      const byCookie = (req.headers.cookie ?? '').split(/;\s*/).some((c) => c.startsWith('kp=') && same(c.slice(3), cookie));
      if ((!byKey && !byCookie) || !['GET', 'HEAD'].includes(req.method)) return none();
      if (byKey) {
        if (!rest.length) return res.writeHead(302, { ...HEADERS, 'Cache-Control': 'no-store', Location: `/${key}/${url.search}` }).end();
        p = `/${rest.join('/')}`;
        if (p === '/') p = '/index.html';
      }
      const f = files().get(p);
      if (!f) return none();
      const html = p === '/index.html';
      const head = { ...HEADERS, 'Content-Type': f.type, 'Cache-Control': html ? 'private, no-store' : 'private, max-age=86400', 'Accept-Ranges': 'bytes' }; // private: Cloudflare 가 저장해 키 없이 내주지 않게
      if (byKey) head['Set-Cookie'] = `kp=${cookie}; Path=/; Max-Age=259200; Secure; HttpOnly; SameSite=Strict`;
      let body = f.data, status = 200;
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''); // iPhone 은 소리 파일을 나눠 받는다
      if (range && Number(range[1]) < body.length) {
        const [s, e] = [Number(range[1]), Math.min(Number(range[2] || body.length - 1), body.length - 1)];
        head['Content-Range'] = `bytes ${s}-${e}/${body.length}`;
        body = body.subarray(s, e + 1);
        status = 206;
      } else if (f.gz && /gzip/.test(req.headers['accept-encoding'] ?? '')) { body = f.gz; head['Content-Encoding'] = 'gzip'; }
      res.writeHead(status, { ...head, 'Content-Length': body.length }).end(req.method === 'HEAD' ? undefined : body);
    } catch { none(); }
  });
}

async function serve() {
  const { key, expiresAt } = read('config.json');
  const server = createServer(key, at('builds'), () => read('current.json').id);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const log = fs.openSync(at('tunnel.log'), 'w');
  const tunnel = spawn(at('bin/cloudflared.exe'), ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], { windowsHide: true, stdio: ['ignore', log, log] });
  const state = { pid: process.pid, tunnelPid: tunnel.pid, port, expiresAt, url: null };
  const quit = (reason) => { tunnel.kill(); write('state.json', { ...state, pid: 0, tunnelPid: 0, ended: reason, endedAt: kst(Date.now()) }); process.exit(0); };
  tunnel.on('error', () => quit('터널을 켜지 못함'));
  tunnel.on('exit', () => quit('터널이 꺼짐'));
  process.on('uncaughtException', (e) => { fs.writeFileSync(at('error.log'), String(e?.stack)); quit('서버 오류'); });
  write('state.json', state);
  setInterval(() => {
    if (!state.url) {
      state.url = fs.readFileSync(at('tunnel.log'), 'utf8').match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0] ?? null;
      if (state.url) write('state.json', state);
    }
    if (fs.existsSync(at('stop'))) quit('끄는 명령');
    if (Date.now() >= expiresAt) quit('시간 만료'); // 시계로 재므로 절전에서 깨어나도 바로 꺼진다
  }, 1000);
}

const running = () => { const s = read('state.json'); return s?.pid && alive(s.pid) ? s : null; };
const links = (s) => ['팀장', '팀원'].map((n, i) => [n, `${s.url}/${read('config.json').key}/?role=${['admin', 'member'][i]}`]);

async function start(hours) {
  // PC 가 재부팅되는 등 끄지 않았는데 죽었으면(pid 가 남아 있음) 쓰던 키와 종료 시각을 이어 쓴다. 터널 주소는 어쩔 수 없이 바뀐다
  const last = read('config.json');
  const resume = !hours && read('state.json')?.pid && last?.expiresAt > Date.now() ? last : null;
  hours ??= 72;
  if (running()) throw new Error('이미 켜져 있어요 (status 로 주소 확인, stop 으로 끄기)');
  if (!read('current.json')) throw new Error('먼저 update 로 빌드해 주세요');
  if (!fs.existsSync(at('bin/cloudflared.exe'))) throw new Error(`cloudflared.exe 가 없어요 → README.md 의 준비 항목 (${at('bin')})`);
  if (!(hours > 0 && hours <= 72)) throw new Error('시간은 72 이하로 적어 주세요');
  fs.rmSync(at('stop'), { force: true });
  fs.rmSync(at('state.json'), { force: true });
  write('config.json', resume ?? { key: crypto.randomBytes(32).toString('base64url'), expiresAt: Date.now() + hours * 3600_000 }); // 끄고 다시 켜면 새 키
  // WMI 로 띄운다 — 이 터미널(Orca 작업)이 닫혀도 같이 꺼지지 않고, 창도 없다
  const cmd = `"${process.execPath}" "${path.join(here, 'preview.mjs')}" serve`;
  const ps = `$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ShowWindow=[uint16]0}; (Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=$env:KP_CMD; CurrentDirectory=$env:KP_DIR; ProcessStartupInformation=$si}).ReturnValue`;
  const rv = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true, env: { ...process.env, KP_CMD: cmd, KP_DIR: home } }).trim();
  if (rv !== '0') throw new Error(`서버를 띄우지 못했어요 (코드 ${rv})`);
  for (let i = 0; i < 60 && !read('state.json')?.url; i++) await sleep(1000);
  const s = running();
  if (!s?.url) throw new Error(`터널 주소를 받지 못했어요 → ${at('tunnel.log')}`);
  // 주소가 퍼지기 전에 폰으로 열면 '없는 주소'로 기억될 수 있다 → 실제로 열린 다음에 알려 준다
  let open = false;
  await sleep(5000);
  for (let i = 0; i < 30 && !open; i++) { open = await fetch(links(s)[0][1]).then((r) => r.ok, () => false); if (!open) await sleep(2000); }
  await qr();
  status();
  if (!open) console.log('주의: 이 PC 에서는 아직 주소가 열리지 않아요. 1분쯤 뒤에 열어 보세요');
}

async function qr() {
  const need = createRequire(at('tools/x.js'));
  const [QR, jsqr, { PNG }] = [need('qrcode'), need('jsqr'), need('pngjs')];
  for (const [name, link] of links(read('state.json'))) {
    const f = at(`qr-${name === '팀장' ? 'admin' : 'member'}.png`);
    await QR.toFile(f, link, { width: 720, margin: 4 });
    const img = PNG.sync.read(fs.readFileSync(f));
    if ((jsqr.default ?? jsqr)(new Uint8ClampedArray(img.data), img.width, img.height)?.data !== link) throw new Error(`QR 확인 실패: ${f}`);
    console.log(`QR(${name}, 디코드 일치): ${f}`);
  }
}

function status() {
  const s = running();
  if (!s) return console.log(`꺼져 있어요 ${JSON.stringify({ 이유: read('state.json')?.ended, 시각: read('state.json')?.endedAt })}`);
  for (const [n, l] of links(s)) console.log(`${n}: ${l}`);
  const c = read('current.json');
  console.log(`자동 종료: ${kst(s.expiresAt)} (KST)\n지금 내용: ${c.id} ← ${c.source} (${c.builtAt})`);
}

async function stop() {
  const s = running();
  if (!s) return status();
  fs.writeFileSync(at('stop'), '');
  for (let i = 0; i < 15 && alive(s.pid); i++) await sleep(500);
  if (alive(s.pid)) throw new Error(`꺼지지 않았어요 (pid ${s.pid}, 터널 ${s.tunnelPid})`);
  console.log(`껐어요. 터널도 꺼짐: ${!alive(s.tunnelPid)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  fs.mkdirSync(home, { recursive: true });
  const [cmd, arg] = process.argv.slice(2);
  const run = { update: () => update(arg), adopt: () => adopt(arg), start: () => start(arg ? Number(arg) : undefined), status, stop, serve, qr }[cmd];
  if (!run) { console.log('사용법: preview.mjs update <커밋|작업공간 폴더> | adopt <검증한 실행 폴더> | start [시간] | status | stop'); process.exit(1); }
  await Promise.resolve().then(run).catch((e) => { console.error(e.message); process.exit(1); });
}
