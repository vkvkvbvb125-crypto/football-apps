// 왼쪽으로 밀어서 삭제 — 이미 삭제 기능이 있는 목록 항목에만 씌운다(버튼 삭제 경로는 그대로 둔다).
// 끝까지(폭의 35% 또는 빠르게) 밀면 밀려 나가고 onDelete. 덜 밀면 제자리로. 화면낭독기는 '삭제' 동작으로 같은 일을 한다.
// '동작 줄이기'면 밀려 나가는 애니메이션 없이 바로 onDelete.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, AppState, Easing, PanResponder, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './nativeText';
import { reduceMotion } from '../lib/motion';
import { hideToast, showToast, tell } from './Toast';
import { errorText } from '../lib/useLock';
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

/**
 * 밀어서 지운 항목은 UNDO_MS 동안 숨기기만 하고, 되돌리기가 없으면 그때 commit(실제 삭제)한다.
 * - 연달아 지우면 토스트 하나가 '되돌리기'로 대기 중인 것 전부를 되살린다(앞의 것이 못 되돌려지는 일 없게).
 * - 그 사이 화면을 떠나거나 scope(팀)가 바뀌거나 앱이 뒤로 가면 남은 삭제를 바로 확정하고 토스트도 내린다(누를 수 없는 되돌리기를 남기지 않게).
 * - 확정하기 전에 앱이 강제로 꺼지면 요청이 나가지 않아 그대로 남는다(지운 척하지 않는다).
 * - commit이 실패(throw)하면 숨김을 풀어 목록에 되돌리고, 이미 화면을 떠났어도 실패를 알린다.
 */
export const UNDO_MS = 4000;
export function useDeferredDelete(commit: (id: string) => Promise<unknown>, noun: string, scope?: string) {
  const [hidden, setHidden] = useState<string[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const unhide = (ids: string[]) => setHidden((h) => h.filter((x) => !ids.includes(x)));
  const run = (id: string) => {
    timers.current.delete(id);
    commitRef.current(id)
      .catch((e) => tell(errorText(e, `${noun}를 삭제하지 못했어요. 지워지지 않고 그대로 있어요`)))
      .finally(() => unhide([id]));
  };
  const flush = () => {
    if (timers.current.size) hideToast();
    [...timers.current].forEach(([id, t]) => {
      clearTimeout(t);
      run(id);
    });
  };
  useEffect(() => {
    const app = AppState.addEventListener('change', (s) => { if (s === 'background') flush(); });
    return () => {
      app.remove();
      flush();
    };
  }, [scope]);
  const remove = (id: string) => {
    setHidden((h) => [...h, id]);
    timers.current.set(id, setTimeout(() => run(id), UNDO_MS));
    const n = timers.current.size;
    showToast({
      message: n > 1 ? `${noun} ${n}개를 삭제했어요` : `${noun}를 삭제했어요`,
      actionLabel: '되돌리기',
      duration: UNDO_MS,
      onAction: () => {
        const ids = [...timers.current.keys()];
        timers.current.forEach((t) => clearTimeout(t));
        timers.current.clear();
        unhide(ids);
      },
    });
  };
  return { hidden, remove };
}
