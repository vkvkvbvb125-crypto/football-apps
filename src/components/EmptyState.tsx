// 빈 화면·오류·준비 중 안내 한 벌(.scene) — 기울어진 아이콘 배지(.emblem)나 그림, 제목, 설명, 주 버튼
import type { ReactNode, Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { PrimaryButton } from './PrimaryButton';
import { SkeletonCards } from './Skeleton';
import { Text } from './nativeText';
import { Icon, type IconName } from '../kickday/Icon';
import { colors, font } from '../theme';

interface Props {
  title: string;
  subtitle?: string;
  icon?: IconName;
  /** 아이콘 대신 넣는 그림 */
  art?: ReactNode;
  /** 화면 전체를 쓰는 안내(.lead 25)는 large, 카드 안(h2 20)은 기본 */
  large?: boolean;
  actionLabel?: string;
  actionIcon?: IconName;
  onAction?: () => void;
  /** 버튼을 보조(회색)로 */
  quiet?: boolean;
  /** 홈 안내가 짚을 곳 — 버튼, 없으면 제목과 설명 */
  spotRef?: Ref<View>;
}

function Emblem({ icon }: { icon: IconName }) {
  return (
    <View style={styles.emblem}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="emblem" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#153E32" />
            <Stop offset="1" stopColor="#192B27" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#emblem)" />
      </Svg>
      <View style={styles.upright}><Icon name={icon} size={34} color={colors.green} /></View>
    </View>
  );
}

export function EmptyState({ title, subtitle, icon, art, large, actionLabel, actionIcon, onAction, quiet, spotRef }: Props) {
  const hasAction = !!actionLabel && !!onAction;
  return (
    <View style={styles.wrap}>
      {art ?? (icon && <Emblem icon={icon} />)}
      <View ref={hasAction ? undefined : spotRef} collapsable={false} style={styles.words}>
        <Text accessibilityRole="header" style={[styles.title, large && styles.lead]}>{title}</Text>
        {!!subtitle && <Text style={[styles.subtitle, large && styles.leadSub]}>{subtitle}</Text>}
      </View>
      {hasAction && <View ref={spotRef} collapsable={false} style={styles.action}><PrimaryButton label={actionLabel} icon={actionIcon} quiet={quiet} onPress={onAction} /></View>}
    </View>
  );
}

export function LoadingState() {
  return (
    <SkeletonCards count={3} style={styles.skeleton} />
  );
}

const styles = StyleSheet.create({
  skeleton: { paddingHorizontal: 16 },
  wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 32, paddingHorizontal: 16 },
  emblem: { width: 72, height: 72, borderRadius: 25, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }], marginBottom: 24 },
  upright: { transform: [{ rotate: '6deg' }] },
  words: { alignItems: 'center' },
  title: { color: colors.text, ...font.sheetTitle, lineHeight: 24, textAlign: 'center' },
  lead: font.lead,
  subtitle: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center' },
  leadSub: { fontSize: 14, maxWidth: 272 },
  action: { alignSelf: 'stretch', marginTop: 16 },
});
