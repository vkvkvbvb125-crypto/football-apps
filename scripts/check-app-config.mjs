// 푸시 설정 파일을 넣으면 코드 수정 없이 켜지는지: node scripts/check-app-config.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const root = new URL('../', import.meta.url);
const make = createRequire(import.meta.url)('../app.config.js');
const config = JSON.parse(readFileSync(new URL('app.json', root), 'utf8')).expo;
const read = (file) => { if (file) process.env.GOOGLE_SERVICES_JSON = file; else delete process.env.GOOGLE_SERVICES_JSON; return make({ config }); };

const on = read('/eas/google-services.json');
assert.equal(on.android.googleServicesFile, '/eas/google-services.json');
assert.deepEqual({ ...on, android: { ...on.android, googleServicesFile: undefined } }, { ...config, android: { ...config.android, googleServicesFile: undefined } }, '다른 설정이 바뀜');
assert.equal(on.android.package, 'com.kickday.app');
if (!existsSync(new URL('google-services.json', root))) assert.deepEqual(read(null), config, '파일이 없는데 설정이 바뀜 — 빌드가 깨진다');
assert.match(readFileSync(new URL('.gitignore', root), 'utf8'), /^google-services\.json$/m);
console.log('check-app-config OK');
