// src/components/Confetti.tsx
// 정산을 마감했을 때 한 번 날리는 종이조각. **라이브러리를 안 쓴다** —
// 입자는 `Animated.View` 스물넷이고 네이티브 모듈이 0개 늘었다.
//
// ⚠ **화면 위 오버레이다.** 마감이 성공하면 상세 시트가 닫히므로
//   (`SettlementScreen`의 `onComplete`, 2026-10-01에 고친 자리) 시트 안에 두면
//   축하가 같이 사라진다. 시트의 형제가 아니라 **화면의 마지막 자식**으로 둔다.
// ⚠ **탭을 막지 않는다** — `pointerEvents="none"`이고, 끝나면 `onDone`으로 알려
//   부모가 언마운트한다. 깔아 둔 채 투명도만 0으로 두면 그 위는 영영 못 누른다.
// ⚠ 「동작 줄이기」면 **아무것도 안 그린다.** 떨어지는 것이 바로 그 설정이 줄이려는
//   동작이고, 여기엔 대신 남길 것이 없다 — 마감됐다는 사실은 목록이 이미 말한다.
//   (`RosterSheet`의 체크는 반대다. 거기선 동작만 빼고 체크는 남긴다.)
//
// ⚠ **값 하나(progress)로 전부 몬다.** 입자마다 `Animated`를 돌리면 스물넷이 각자
//   JS에 시작·종료를 보고하는데, 여기 필요한 것은 **같은 시간축 위의 다른 구간**뿐이다.
//   어긋남은 `interpolate`의 입력 구간으로 준다 — 공짜고 `useNativeDriver`가 그대로 선다.
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useReduceMotion } from '../lib/useReduceMotion';
import { useThemed } from '../lib/useThemed';
import { motion, type Palette } from '../theme';

/** 스물넷. 더 늘려도 화면이 복잡해질 뿐이고, 적으면 「뿌린」 것으로 안 읽힌다 */
const COUNT = 24;
/** 가장 늦게 출발하는 입자의 출발점. 전부 같이 떨어지면 종이가 아니라 띠가 된다 */
const LAST_START = 0.3;

export function Confetti({ onDone }: { onDone: () => void }) {
  const { colors } = useThemed(makeStyles);
  const reduceMotion = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const progress = useRef(new Animated.Value(0)).current;

  /*
   * 색은 팔레트에서 가져온다. 여기 hex를 적으면 라이트 테마에서 혼자 안 따라온다.
   * 다섯이면 충분하다 — 종이조각은 색을 세는 게 아니라 섞인 것으로 읽힌다.
   */
  const tones = [colors.green, colors.greenBright, colors.gold, colors.blue, colors.textStrong];

  /*
   * 자리·흔들림·출발 시각은 **마운트 때 한 번** 정한다. 렌더마다 새로 뽑으면
   * 다시 그릴 때 입자가 순간이동한다. 가로 자리는 균등하게 깔고 흔들기만 무작위다 —
   * 전부 무작위로 두면 뭉치는 데가 생긴다.
   */
  const bits = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        left: (width * (i + 0.5)) / COUNT + (Math.random() - 0.5) * 24,
        drift: (Math.random() - 0.5) * 90,
        start: Math.random() * LAST_START,
        spin: 360 + Math.random() * 720,
        size: 6 + Math.random() * 4,
        tone: i % tones.length,
      })),
    [width]
  );

  useEffect(() => {
    if (reduceMotion) {
      onDone();
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: motion.celebrate,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    // ⚠ 끝까지 간 것만 알린다. 언마운트로 끊기면 finished가 false다
    anim.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => anim.stop();
  }, [reduceMotion]);

  if (reduceMotion) return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bits.map((b, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            top: 0,
            left: b.left,
            width: b.size,
            height: b.size * 1.8,
            backgroundColor: tones[b.tone],
            // 끝에서만 사라진다. 처음부터 흐려지면 「떨어지다 꺼졌다」로 보인다
            opacity: progress.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }),
            transform: [
              {
                /*
                 * 가운데 점 하나가 **중력**이다. 두 점으로 이으면 등속으로 내려와
                 * 종이가 아니라 비가 된다 — 절반 시간에 30%만 내려오게 둔다.
                 */
                translateY: progress.interpolate({
                  inputRange: [b.start, (b.start + 1) / 2, 1],
                  outputRange: [-24, height * 0.3, height],
                  extrapolate: 'clamp',
                }),
              },
              {
                translateX: progress.interpolate({
                  inputRange: [b.start, 1],
                  outputRange: [0, b.drift],
                  extrapolate: 'clamp',
                }),
              },
              {
                rotate: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', `${b.spin}deg`],
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

/* 이 컴포넌트는 색만 쓰고 모양은 입자마다 다르다 — 굳은 스타일로 뺄 것이 없다 */
const makeStyles = (_colors: Palette) => StyleSheet.create({});
