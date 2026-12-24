// src/kickday/navDraft.tsx — 홈 빠른 버튼·하단 네비게이션 시안 (CEO 확정 전). 앱은 on 을 바꾸지 않으므로 지금 모습 그대로다.
// 미리보기(scripts/kickday-preview)만 ?nav=raised|inset 으로 켠다. 확정되면 고른 쪽만 남기고 이 스위치를 지운다.
import { View } from 'react-native';
import { Icon, type IconName } from './Icon';

/** raised 추천안: 가운데 원이 바 위로 14 솟음 · inset 비교안: 가운데 칸이 바 안에 들어앉음 */
export const navDraft: { on: 'raised' | 'inset' | null } = { on: null };

/** 솟은 원이 맨 아래 내용에 닿지 않게 여백 16 인 탭 화면을 24(size.tabBarClearance)로 */
export const draftClearance = () => navDraft.on === 'raised' && { paddingBottom: 24 };

export const ICON = 22;
// Lucide 도형은 24 격자에서 긴 변이 18~20 으로 달라 같은 size 로 그리면 어떤 것은 작아 보인다. 작은 넷만 키운다
// (18 짜리를 끝까지 맞추면 네모난 지갑이 오히려 커 보여 절반만 — 긴 변 차이는 모두 1 이내)
const SMALL: IconName[] = ['search', 'wallet', 'user-round', 'house'];

/** 아이콘 규칙: 선 2, 둥근 끝, 눈에 보이는 긴 변(선 포함) = box — 탭 22, 빠른 버튼 24 */
export function EvenIcon({ name, color, box = ICON, fill }: { name: IconName; color: string; box?: number; fill?: string }) {
  const size = (24 * (box - 2)) / (SMALL.includes(name) ? 19 : 20);
  return (
    <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
      {/* 지갑은 도형이 격자 가운데에서 0.5 오른쪽에 있다 */}
      <View style={{ margin: (box - size) / 2, transform: [{ translateX: name === 'wallet' ? -0.5 : 0 }] }}>
        <Icon name={name} size={size} color={color} strokeWidth={48 / size} fill={fill} />
      </View>
    </View>
  );
}
