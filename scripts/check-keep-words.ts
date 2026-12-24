// 낱말 단위 줄바꿈 점검: node scripts/check-keep-words.ts
import assert from 'node:assert/strict';
import { keepWords, keepWordsIn, plainText } from '../src/lib/keepWords.ts';

const J = '\u2060';
assert.equal(keepWords('고칠 수 있어요'), `고${J}칠 수 있${J}어${J}요`); // 빈칸에서만 바뀐다
assert.equal(keepWords('12월 A구장 FC'), `12${J}월 A${J}구${J}장 FC`); // 숫자·영문에 붙은 한글도 한 낱말
assert.equal(keepWords('kickday@example.com 000-0000'), 'kickday@example.com 000-0000'); // 한글이 없으면 그대로
assert.equal(keepWords('팀장만 이어서').replaceAll(J, ''), '팀장만 이어서'); // 보이는 글자는 그대로
assert.deepEqual(keepWordsIn(['참석 ', 3, '명']), ['참석 '.replace('참석', `참${J}석`), 3, '명']);
assert.equal(plainText(['우리 팀의 ', { props: { children: ['매주 ', 1, '번'] } }, null, false]), '우리 팀의 매주 1번');
console.log('낱말 단위 줄바꿈 점검 통과');
