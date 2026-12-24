// 탭 화면 전체와 그 위의 홈 안내. 안내가 떠 있는 동안 낭독기는 뒤 화면을 읽지 않는다.
import { View } from 'react-native';
import { MainTabNavigator } from '../../navigation/MainTabNavigator';
import { HomeTour } from './HomeTour';
import { useTour } from './tourStore';

const fill = { flex: 1 } as const;

export function MainScreen() {
  const on = useTour((s) => !!s.run);
  return (
    <View style={fill}>
      {/* collapsable: 숨김을 켤 때 네이티브가 탭 화면을 옮겨 붙이지 않게 처음부터 제 칸을 둔다 */}
      <View style={fill} collapsable={false} aria-hidden={on}><MainTabNavigator /></View>
      <HomeTour />
    </View>
  );
}
