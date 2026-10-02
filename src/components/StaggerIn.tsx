// src/components/StaggerIn.tsx
// 목록 항목을 **투명도만** 어긋나게 들여보낸다. 규칙은 `useStagger`가 갖는다.
//
// ⚠ 감싸는 컴포넌트로 둔 이유: 항목이 `PostCard` 같은 **남의 컴포넌트**라
//   style을 넘길 자리가 없거나, 넘기면 그 컴포넌트의 레이아웃 가정을 건드린다.
//   밖에서 한 겹 두르면 안을 안 고친다.
//
// ⚠ **광고 카드를 이걸로 감싸지 마라.** 홈의 「최근 공지」 아래 네이티브 광고가
//   다른 카드와 같이 리듬을 타면 앱 콘텐츠처럼 보이고, 혼자 늦으면 주의를 끈다.
//   순서는 광고 위에서 끝낸다(useStagger 머리말).
import type { ReactNode } from 'react';
import { Animated } from 'react-native';
import { useStagger } from '../lib/useStagger';

export function StaggerIn({ index, children }: { index: number; children: ReactNode }) {
  const opacity = useStagger(index);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}
