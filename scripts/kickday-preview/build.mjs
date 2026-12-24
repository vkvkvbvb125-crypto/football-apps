// 미리보기 웹 번들 만들기: node scripts/kickday-preview/build.mjs <출력 폴더>
// 키 값은 빌드할 때 번들에 박힌다. 빠지면 '간편 로그인' 버튼과 구장 지도가 사라져 motion.mjs 가 앱 문제처럼 실패하므로 여기서 모두 정한다. 진짜 키와 서버는 쓰지 않는다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SAMPLE = {
  EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:9', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'preview',
  EXPO_PUBLIC_KAKAO_REST_API_KEY: 'preview', EXPO_PUBLIC_KAKAO_MAPS_JS_KEY: 'preview', EXPO_PUBLIC_NAVER_CLIENT_ID: 'preview',
};
const root = path.resolve(import.meta.dirname, '..', '..');
const file = path.join(root, 'package.json');
const was = fs.readFileSync(file);
const swapped = was.toString().replace('"main": "index.ts"', '"main": "scripts/kickday-preview/index.tsx"');
if (swapped === was.toString()) throw new Error('package.json 의 main 이 index.ts 가 아니다 — 다른 미리보기 빌드가 도는 중인지 본다');
process.on('SIGINT', () => {}); // 멈춰도 아래 finally 로 되돌린다
try {
  fs.writeFileSync(file, swapped);
  // --clear: Metro 는 예전 키 값이 박힌 결과를 다시 쓸 수 있다
  execFileSync('npx', ['expo', 'export', '-p', 'web', '--clear', '--output-dir', path.resolve(process.argv[2]).replaceAll('\\', '/')], { cwd: root, stdio: 'inherit', shell: true, env: { ...process.env, ...SAMPLE } });
  fs.writeFileSync(path.join(process.argv[2], 'preview-keys'), Object.keys(SAMPLE).join('\n'));
} finally {
  fs.writeFileSync(file, was);
}
