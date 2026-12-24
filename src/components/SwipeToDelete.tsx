// 왼쪽으로 밀어서 삭제 — 이미 삭제 기능이 있는 목록 항목에만 씌운다(버튼 삭제 경로는 그대로 둔다).
// 끝까지(폭의 35% 또는 빠르게) 밀면 밀려 나가고 onDelete. 덜 밀면 제자리로. 화면낭독기는 '삭제' 동작으로 같은 일을 한다.
// '동작 줄이기'면 밀려 나가는 애니메이션 없이 바로 onDelete.
import { useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './nativeText';
import { reduceMotion } from '../lib/motion';
import { colors, radius } from '../theme';

export function SwipeToDelete({ children, onDelete, enabled = true }: { children: ReactNode; onDelete: () => void; enabled?: boolean }) {
  const x = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  /** 미는 동안만 삭제 배경을 깐다 — 반투명 카드 뒤로 평소에 비치지 않게 */
  const [dragging, setDragging] = useState(false);
  const width = useRef(0);
  const back = () => {
    const done = () => setDragging(false);
    if (reduceMotion()) {
      x.setValue(0);
      done();
    } else Animated.spring(x, { toValue: 0, useNativeDriver: true, speed: 20, bounciness: 4 }).start(done);
  };
  const pan = useRef(
    PanResponder.create({
      // 가로로 확실히 밀 때만 잡는다 — 세로 스크롤·카드 안 버튼 누르기는 그대로
      onMoveShouldSetPanResponder: (_, g) => g.dx < -12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => setDragging(true),
      onPanResponderMove: (_, g) => x.setValue(Math.min(0, g.dx)),
      onPanResponderRelease: (_, g) => {
        if (-g.dx > width.current * 0.35 || g.vx < -0.8) {
          if (reduceMotion()) {
            x.setValue(0);
            setDragging(false);
            onDeleteRef.current();
            return;
          }
          Animated.timing(x, { toValue: -width.current, duration: 160, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
            x.setValue(0);
            setDragging(false);
            onDeleteRef.current();
          });
        } else back();
      },
      onPanResponderTerminate: back,
    }),
  ).current;
  const onDeleteRef = useRef(onDelete);
  onDeleteRef.current = onDelete;

  if (!enabled) return <>{children}</>;
  return (
    <View
      onLayout={(e) => {
        width.current = e.nativeEvent.layout.width;
        setW(width.current);
      }}
      accessibilityActions={[{ name: 'delete', label: '삭제' }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'delete' && onDelete()}
    >
      {w > 0 && dragging && (
        <View style={styles.under} pointerEvents="none">
          <Ionicons name="trash-outline" size={18} color={colors.danger} />
          <Text style={styles.underText}>삭제</Text>
        </View>
      )}
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  under: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingRight: 22,
    borderRadius: radius.card,
    backgroundColor: 'rgba(248,113,113,0.14)',
  },
  underText: { color: colors.danger, fontSize: 13, fontWeight: '800' },
});
