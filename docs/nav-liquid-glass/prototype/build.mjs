// 시안용 웹 번들: node docs/nav-liquid-glass/prototype/build.mjs <출력 폴더(저장소 밖)>
// scripts/kickday-preview/index.tsx 를 잠깐 복사해 끝에 '탭바 무대'만 붙인다. 앱 코드와 package.json 은 바꾸지 않는다. 진짜 키와 서버는 쓰지 않는다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname, root = path.resolve(here, '..', '..', '..');
const out = path.resolve(process.argv[2]);
const entry = path.join(here, 'entry.generated.tsx');
const SAMPLE = { EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:9', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'preview', EXPO_PUBLIC_KAKAO_REST_API_KEY: 'preview', EXPO_PUBLIC_KAKAO_MAPS_JS_KEY: 'preview', EXPO_PUBLIC_NAVER_CLIENT_ID: 'preview' };

let s = fs.readFileSync(path.join(root, 'scripts/kickday-preview/index.tsx'), 'utf8').replaceAll('\r\n', '\n');
const swap = (a, b) => { if (!s.includes(a)) throw new Error('미리보기 진입점이 바뀌었다: ' + a); s = s.replaceAll(a, b); };
swap("'../../src/", "'../../../src/");
swap("'./start'", "'../../../scripts/kickday-preview/start'");
swap('김범준', '김하늘'); // 공개 저장소 — 예시 이름은 지어낸 것만
swap('<ToastHost />\n      </View>', '<ToastHost />\n        <NavStage />\n      </View>');
swap("registerRootComponent(params.has", `import { KickdayTabBar } from '../../../src/navigation/MainTabNavigator';
import { useState } from 'react';
// 뒤 화면은 홈 그대로 두고 탭바만 다른 탭을 고른 상태로 볼 수 있게, 앱의 진짜 KickdayTabBar 를 한 번 더 띄운다
const ROUTES = ['Home', 'Discover', 'Attendance', 'Team', 'Settlement', 'Profile', 'Matchday', 'Club', 'Costs'].map((name) => ({ key: name, name }));
function NavStage() {
  const [index, setIndex] = useState(0);
  const navigate = (name: string) => setIndex(ROUTES.findIndex((r) => r.name === name));
  return <View nativeID="stage" pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}><KickdayTabBar {...({ state: { index, routes: ROUTES }, navigation: { emit: () => ({}), navigate } } as any)} /></View>;
}
registerRootComponent(params.has`);
try {
  fs.writeFileSync(entry, s);
  fs.mkdirSync(out, { recursive: true });
  const p = (f) => path.join(out, f).replaceAll('\\', '/');
  execFileSync('npx', ['expo', 'export:embed', '--platform', 'web', '--dev', 'false', '--reset-cache', '--entry-file', path.relative(root, entry).replaceAll('\\', '/'), '--bundle-output', p('app.js'), '--assets-dest', p('.')], { cwd: root, stdio: 'inherit', shell: true, env: { ...process.env, ...SAMPLE } });
  fs.writeFileSync(p('index.html'), '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{height:100%;margin:0;overflow:hidden;background:#0E1113}#root{display:flex}</style><div id="root"></div><script src="/app.js"></script></html>');
} finally {
  fs.rmSync(entry, { force: true });
}
