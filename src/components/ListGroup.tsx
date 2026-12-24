// 묶음 목록 — 제목 줄(.headrow) + 카드(.group) + 줄(.line). 줄은 아이콘 타일·제목·보조 글·오른쪽 값·화살표.
import { Children, Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { Icon, type IconName } from '../kickday/Icon';
import { colors, font, radius, raised } from '../theme';

export function SectionTitle({ title, count, action, onAction }: { title: string; /** 제목 옆 민트 숫자 */ count?: number; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.head}>
      <Text accessibilityRole="header" style={styles.title}>{title}{count != null && <Text style={styles.count}> {count}</Text>}</Text>
      {!!action && (
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={`${title} ${action}`} style={styles.more}>
          <Text style={styles.moreText}>{action}</Text>
          <Icon name="chevron-right" size={16} color={colors.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

/** plain: 시트 안처럼 이미 면 위에 있을 때 — 카드 면 없이 줄만 */
export function ListGroup({ children, plain }: { children: ReactNode; plain?: boolean }) {
  return (
    <View style={!plain && styles.group}>
      {Children.toArray(children).map((row, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={styles.line} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

interface RowProps {
  title: ReactNode;
  sub?: string;
  icon?: IconName;
  /** 아이콘 뒤 초록 타일 — 시트 안 정보 줄은 끈다 */
  tile?: boolean;
  /** 오른쪽 값 */
  value?: string;
  /** 오른쪽에 놓는 상태 칩 등 */
  right?: ReactNode;
  onPress?: () => void;
  /** 여럿 중 하나를 고르는 줄 — 화살표 대신 고른 표시. 고르는 줄이 아니면 비운다 */
  selected?: boolean;
}

export function ListRow({ title, sub, icon, tile = true, value, right, onPress, selected }: RowProps) {
  const body = (
    <>
      {icon && <View style={[styles.square, tile && styles.tile, selected && styles.tileOn]}><Icon name={icon} size={18} color={selected ? colors.onGreen : tile ? colors.iconTile : colors.text} /></View>}
      <View style={value ? styles.label : styles.grow}>
        <Text style={[styles.rowTitle, selected && styles.titleOn]}>{title}</Text>
        {!!sub && <Text style={styles.sub}>{sub}</Text>}
      </View>
      {!!value && <Text style={styles.value}>{value}</Text>}
      {!!right && <View>{right}</View>}
      {!!onPress && selected == null && <Icon name="chevron-right" size={16} color={colors.textBody} />}
      {selected && <Icon name="check" size={16} color={colors.green} />}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole={selected == null ? 'button' : 'radio'} aria-checked={selected} scaleOnPress={false} style={styles.row}>{body}</Pressable>
  ) : (
    <View style={styles.row}>{body}</View>
  );
}

const styles = StyleSheet.create({
  // 제목 줄은 '전체 보기'가 있든 없든 같은 높이
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, marginTop: 8 },
  title: { color: colors.text, ...font.section },
  count: { color: colors.iconTile, ...font.num },
  // 제목(17)과 글자 크기가 달라 가운데 맞춤이면 밑선이 2 어긋난다
  more: { top: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  moreText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  group: { ...raised, backgroundColor: colors.card, borderRadius: radius.card, paddingHorizontal: 8 },
  line: { height: 1, backgroundColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingVertical: 8 },
  square: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tile: { backgroundColor: colors.heroTop },
  tileOn: { backgroundColor: colors.greenFill },
  titleOn: { color: colors.green },
  grow: { flex: 1, minWidth: 0 },
  label: { flexShrink: 0 },
  rowTitle: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  sub: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
  value: { flex: 1, textAlign: 'right', color: colors.text, ...font.body, ...font.num, lineHeight: 24 },
});
