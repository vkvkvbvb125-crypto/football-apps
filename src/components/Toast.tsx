// 앱 공용 토스트 한 벌 — 화면 아래에 잠깐 뜨는 확인 문구(+ 동작 하나).
// showToast()로 어디서나 띄우고, ToastHost는 App 맨 위에 하나만 둔다. 새 토스트가 오면 이전 것을 바꾼다.
// 되돌리기(showUndo)는 자리를 따로 둔다 — 다른 토스트가 와도 약속한 시간 동안 누를 수 있게, 띄운 쪽(lib/deferredDelete)이 내린다.
// '동작 줄이기'면 미끄러지지 않고 나타나기만 한다. 낭독기에는 문구를 읽어 준다.
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { reduceMotion, springs } from '../lib/motion';
import { colors, radius, size } from '../theme';

interface ToastInput {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  /** 보이는 시간(ms). 기본 2200 */
  duration?: number;
  /** 머리 줄의 뒤로 버튼 오른쪽에 — 아래쪽에 버튼과 링크가 모인 로그인 화면들 */
  top?: boolean;
}
type Shown = ToastInput & { id: number };
interface ToastState {
  toast: Shown | null;
  undo: Shown | null;
  show: (t: ToastInput) => void;
  hide: (id: number) => void;
}

let seq = 0;
const useToastStore = create<ToastState>((set, get) => ({
  toast: null,
  undo: null,
  show: (t) => set({ toast: { ...t, id: ++seq } }),
  hide: (id) => {
    if (get().toast?.id === id) set({ toast: null });
  },
}));

export const showToast = (t: ToastInput) => useToastStore.getState().show(t);
/** 시트가 닫힌 뒤 도착한 실패 — 안에 적을 곳이 없어 토스트로 알린다 */
export const tell = (message: string) => showToast({ message, duration: 3500 });
/** 로그인하기 전 화면용. 스크롤하지 않는 화면 제목 자리에 떠서 소개 문구와 버튼, 적는 칸을 가리지 않는다 */
export const tellTop = (message: string) => showToast({ message, duration: 3500, top: true });
export const hideToast = () => useToastStore.setState({ toast: null });

/** 토스트가 떠 있는가 — 홈 안내가 겹쳐 뜨지 않게 본다 */
export const useToastUp = () => useToastStore((s) => !!(s.toast || s.undo));

export const showUndo = (t: Required<Pick<ToastInput, 'message' | 'actionLabel' | 'onAction'>>) => useToastStore.setState({ undo: { ...t, id: ++seq } });
export const hideUndo = () => useToastStore.setState({ undo: null });

export function ToastHost() {
  const { toast, undo, hide } = useToastStore();
  const insets = useSafeAreaInsets();
  if (!toast && !undo) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, toast?.top && !undo ? [styles.top, { top: insets.top }] : { bottom: insets.bottom + 96 }]}>
      {toast && <Bubble key={toast.id} toast={toast} onEnd={() => hide(toast.id)} />}
      {undo && <Bubble key={undo.id} toast={undo} />}
    </View>
  );
}

/** onEnd 가 없으면 스스로 사라지지 않는다 */
function Bubble({ toast, onEnd }: { toast: Shown; onEnd?: () => void }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(toast.actionLabel ? `${toast.message}. ${toast.actionLabel} 가능` : toast.message);
    anim.setValue(0);
    Animated.spring(anim, { toValue: 1, ...springs.sheetIn, useNativeDriver: true }).start();
    if (!onEnd) return;
    const timer = setTimeout(onEnd, toast.duration ?? 2200);
    return () => clearTimeout(timer);
  }, []);

  const still = reduceMotion();
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        !!toast.actionLabel && styles.withAction,
        { opacity: anim, transform: still ? [] : [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
      ]}
    >
      <Text style={styles.message}>{toast.message}</Text>
      {!!toast.actionLabel && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            toast.onAction?.();
            onEnd?.();
          }}
          style={styles.action}
        >
          <Text style={styles.actionText}>{toast.actionLabel}</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', gap: 8 },
  top: { left: size.inset + size.touch + 8, minHeight: 72, justifyContent: 'center' }, // StackHeader 의 제목 자리
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    maxWidth: 480,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  withAction: { paddingRight: 8 }, // 동작 버튼이 자기 여백을 갖고 있다
  message: { flexShrink: 1, color: colors.text, fontSize: 14, fontWeight: '700' },
  action: { paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  actionText: { color: colors.green, fontSize: 14, fontWeight: '800' },
});
