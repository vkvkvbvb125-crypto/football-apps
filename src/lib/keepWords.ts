// 한글 줄바꿈을 낱말 단위로. Android 는 글자마다 줄을 바꿀 수 있다고 보고, 끌 수 있는 설정도 RN 에 없다 —
// 낱말 안 글자 사이에 폭 없는 이음표(U+2060)를 넣으면 빈칸에서만 바뀐다. 한 줄보다 긴 낱말은 그대로 글자에서 꺾여 넘치지 않는다(Android 15 실제 배치로 확인).
// 점검: node scripts/check-keep-words.ts
import { Children, type ReactNode } from 'react';

const JOINER = '\u2060';
const INSIDE = /(?<=[가-힣])(?=[가-힣\w])|(?<=\w)(?=[가-힣])/g;

export const keepWords = (text: string) => text.replace(INSIDE, JOINER);

/** 글자만 — 숫자·요소는 그대로 둔다 */
export const keepWordsIn = (node: ReactNode): ReactNode => (typeof node === 'string' ? keepWords(node) : Array.isArray(node) ? Children.toArray(node).map(keepWordsIn) : node);

/** 낭독기에 읽어 줄 원래 문장 (안쪽 <Text> 의 글자까지) */
export function plainText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(plainText).join('');
  return node && typeof node === 'object' && 'props' in node ? plainText((node.props as { children?: ReactNode }).children) : '';
}
