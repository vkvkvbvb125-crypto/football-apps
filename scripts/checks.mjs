// 모든 점검 스크립트(scripts/check-*.mjs|ts)를 차례로 실행. 하나라도 실패하면 종료 코드 1.
// 실행: node scripts/checks.mjs   (Node 22.6+ — .ts 점검은 타입 스트리핑으로 실행)
// 로컬 WASM Postgres(pglite)만 쓰고 운영 DB·네트워크에는 접속하지 않는다.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const files = fs.readdirSync(path.join(root, 'scripts')).filter((f) => /^check-.*\.(mjs|ts)$/.test(f)).sort();
const failed = [];
for (const f of files) {
  const r = spawnSync(process.execPath, [`scripts/${f}`, root], { cwd: root, encoding: 'utf8' });
  const last = (r.status === 0 ? r.stdout : `${r.stdout}${r.stderr}`).trim().split('\n').filter(Boolean).pop() ?? '';
  console.log(`${r.status === 0 ? 'PASS' : 'FAIL'} ${f}  ${last}`);
  if (r.status !== 0) {
    failed.push(f);
    console.log(`${r.stdout}${r.stderr}`.split('\n').map((l) => `    ${l}`).join('\n'));
  }
}
console.log(failed.length ? `\n${failed.length}/${files.length} 실패: ${failed.join(', ')}` : `\n${files.length}개 모두 통과`);
process.exit(failed.length ? 1 : 0);
