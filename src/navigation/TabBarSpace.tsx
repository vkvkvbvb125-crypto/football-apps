// src/navigation/TabBarSpace.tsx — 떠 있는 탭바의 자리. 값: 예전 유리 바(origin/feature/split-layout) 좌우·아래 18
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { useContext } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** 예전 62 에 이름표 줄을 더한 높이. 큰 글씨면 이름표가 커지는 만큼(최대 1.3배) 함께 자란다 */
export const BAR_H = 70;
export const LABEL = { size: 12, line: 16, max: 1.3 } as const;

/** 바와 화면 아래 끝 사이. 아이폰 아래 막대·Android 버튼 줄과 겹치지 않는다 */
export const barBottom = (inset: number) => Math.max(18, inset + 4);

/** 화면 아래에서 바 윗변까지 — 이만큼은 바 뒤라 보이지 않는다 */
export const barSpace = (inset: number, fontScale: number) => barBottom(inset) + BAR_H + LABEL.line * (Math.min(LABEL.max, Math.max(1, fontScale)) - 1);

/** 탭 화면의 스크롤 맨 끝에 둔다 — 마지막 내용이 바 위까지 올라온다. 탭 밖(저장된 일정)에서는 자리를 차지하지 않는다 */
export function TabBarSpace() {
  const inTabs = useContext(BottomTabBarHeightContext) !== undefined;
  const { bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  if (!inTabs) return null;
  return <View style={{ height: barSpace(bottom, fontScale) }} />;
}
