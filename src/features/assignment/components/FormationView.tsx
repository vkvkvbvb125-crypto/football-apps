// src/features/assignment/components/FormationView.tsx — 풋살 코트 위에 배치를 그린다.
//
// ⚠ **2026-09-28에 방향을 바꿨다.** 전에는 분배 카드 **안에** 줄과 골대선만으로 그렸다.
//   지금은 팀 블록을 탭하면 열리는 **상세 화면**에서 코트 위에 그린다.
//
// ── ⚠ 스펙 §02 「모든 배경에 Green 금지」와 부딪히는 자리다 ───────
// 그 규칙은 **배경이 초록이면 강조해야 할 CTA·활성 탭의 초록이 바탕에 섞인다**는
// 것을 막는다(ScreenGradient.tsx 머리말). 코트는 화면 배경이 아니라
// **경계가 있는 물체**지만, 안 지키면 규칙 위반이 맞다. 그래서 못 박는다:
//
//     코트 면   greenTrack   (다크 #0E2E1A · 라이트 #DCFCE7) — **가라앉은 초록**
//     선        greenLine    (알파 0.25~0.28) — 선수 이름보다 튀면 안 된다
//     선수 칩   card         — **중립색**
//
//   → 화면에서 **채도 높은 초록은 선택된 포메이션 칩 하나**만 남는다.
//   ⚠ 여기에 colors.green / greenBright를 쓰지 마라. formation.check가 막는다.
//
// ── 코트 비율 ─────────────────────────────────────────────────────
// 실제 풋살 코트는 40×20m(2:1)지만 **쓰지 않는다.** 세로 2:1이면 너비 980에 높이
// 1960이라 작은 화면(1080x1920)을 넘는다. **남는 높이를 채우고** 비율은
// 기기에서 4명(4줄)과 7명(4줄) 양쪽을 재서 정한다 — 줄 수가 다르면 같은 비율이
// 한쪽에서 답답해진다. 배치를 읽는 그림이지 축척 도면이 아니다.
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import { motion, radius, type Palette } from '../../../theme';
import { useThemed } from '../../../lib/useThemed';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import { initialOf } from '../../team/initials';
import { POSITION_INFO, toPosition, type Formation, type Position } from '../../team/positions';

export interface FormationPlayer {
  id: string;
  name: string;
  /** 선호 포지션 (team_members.position) */
  position: string | null;
  /** 나 — 코트에서 나를 먼저 찾게 한다 */
  isMe?: boolean;
}

/**
 * 선호 포지션대로 자리를 채운다.
 *
 * 같은 자리를 여럿이 원하면 먼저 온 사람이 앉고 나머지는 남은 자리로 간다 —
 * 실력이나 참석 횟수로 우선순위를 매기지 않는다. 그건 사람이 정할 일이고,
 * 여기서 자동으로 정하면 왜 저 사람이 밀렸는지 설명할 수 없다.
 */
export function assignToFormation(players: FormationPlayer[], slots: Position[]) {
  const remaining = [...players];
  const take = (want: Position) => {
    const i = remaining.findIndex((p) => toPosition(p.position) === want);
    return remaining.splice(i >= 0 ? i : 0, 1)[0] ?? null;
  };
  return slots.map((slot) => ({ slot, player: remaining.length ? take(slot) : null }));
}

/** 코트만 그린다 — 안내를 얹을 때도 같은 그림을 쓴다(무엇이 채워질 자리인지 보인다) */
function Pitch({ children }: { children?: React.ReactNode }) {
  const { styles } = useThemed(makeStyles);
  return (
    <View style={styles.pitch}>
      {/* 상대 골대 — 위 */}
      <View style={[styles.goal, styles.goalTop]} />
      <View style={[styles.box, styles.boxTop]} />
      {/* 하프라인 + 센터서클 */}
      <View style={styles.halfLine} />
      <View style={styles.centerCircle} />
      {/* 우리 골대 — 아래 */}
      <View style={[styles.box, styles.boxBottom]} />
      <View style={[styles.goal, styles.goalBottom]} />
      {children}
    </View>
  );
}

/**
 * 코트 위 한 자리 — 칩 + 이름 + 포지션.
 * 자리를 잡는 일과 그리는 일을 갈라 둔다. 아래에서 **숨긴 본보기 하나**로 높이를 재는데,
 * 본보기와 실제가 다른 컴포넌트면 잰 높이가 틀어진다.
 */
function Slot({
  slot,
  player,
  styles,
}: {
  slot: Position;
  player: FormationPlayer | null;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <>
      <View style={[styles.chip, slot === 'GOLEIRO' && styles.chipKeeper, player?.isMe && styles.chipMe]}>
        <Text style={styles.chipInitial} numberOfLines={1}>
          {player ? initialOf(player.name) : '—'}
        </Text>
      </View>
      <Text style={styles.chipName} numberOfLines={1}>
        {player?.name ?? '—'}
      </Text>
      {/* 용어만 두면 어디 서는지 모른다 — 한글 이름을 붙인다(positions.ts) */}
      <Text style={styles.chipPos} numberOfLines={1}>
        {POSITION_INFO[slot].ko}
      </Text>
    </>
  );
}

/*
  ── 2026-10-01: flex 행에서 **절대 좌표**로 바꿨다. 왜 ───────────────

  전에는 `row.map((..., ci) => <View key={ci}>)`였다. **key가 선수가 아니라 자리 번호**라
  포메이션을 바꾸면 React가 같은 박스를 재사용하고 **안의 글자만 갈렸다** —
  즉 「순간이동」하는 게 아니라 **움직일 요소 자체가 없었다.**

  이제 칩은 `player.id`로 살고 `transform: translate`로 옮긴다.
  ⚠ `left: '30%'`를 애니메이션하면 **네이티브 드라이버를 못 쓴다.** 절대 좌표로
    바꾸는 진짜 이유가 이것이다 — translate여야 JS 스레드를 안 탄다.

  ── ⚠ 자리는 **재서** 정한다. 고정 비율로 찍지 않는다 ───────────────

  `(ri + 0.5) / R` 같은 고정 비율로 찍으면 **글자 크기 200%에서 줄이 겹친다.**
  flex의 `space-evenly`는 내용이 커지면 간격이 줄어드는데 고정 비율은 안 줄어든다.
  그래서 **한 자리의 높이를 한 번 재서** flex와 같은 식으로 중심을 계산한다:

      간격 = (코트높이 − 줄수 × 자리높이) / (줄수 + 1)
      중심 = 간격 × (i + 1) + 자리높이 × i + 자리높이 / 2

  이게 `justifyContent: 'space-evenly'`가 하는 계산 그대로다.

  ⚠ 재기 전에는 칩을 안 그린다(코트 선은 이미 있다). 한 프레임 뒤 **페이드인**으로
    들어온다 — 재느라 기다리는 것을 감추는 게 아니라 그 프레임이 그대로 등장이 된다.
*/
export function FormationField({ players, formation }: { players: FormationPlayer[]; formation: Formation }) {
  const { styles } = useThemed(makeStyles);
  const reduceMotion = useReduceMotion();

  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [slotH, setSlotH] = useState<number | null>(null);

  const slots = formation.rows.flat();
  const filled = assignToFormation(players, slots);
  let cursor = 0;
  const rows = formation.rows.map((row) => filled.slice(cursor, (cursor += row.length)));
  /* rows는 우리 골대 → 상대 골대 순서다. 화면은 상대 골대가 위라 뒤집어 그린다 */
  const shown = [...rows].reverse();

  const ready = box != null && slotH != null && slotH > 0;
  const slotW = box ? box.w * 0.31 : 0;

  /*
    자리마다 열쇠를 준다. **선수가 있으면 선수 id**다 — 그래야 포메이션이 바뀌어도
    같은 요소가 살아남아 움직인다. 빈 자리는 옮겨 다닐 것이 없으므로 위치로 잡는다.
  */
  const items =
    ready && box && slotH
      ? shown.flatMap((row, ri) => {
          const gapY = (box.h - shown.length * slotH) / (shown.length + 1);
          const cy = gapY * (ri + 1) + slotH * ri + slotH / 2;
          return row.map(({ slot, player }, ci) => ({
            key: player ? `p:${player.id}` : `e:${ri}:${ci}`,
            slot,
            player,
            x: (box.w * (ci + 1)) / (row.length + 1) - slotW / 2,
            y: cy - slotH / 2,
          }));
        })
      : [];

  /* 렌더에서 만들고 효과에서 움직인다 — 렌더에 값이 없으면 그 프레임에 칩이 빈다 */
  const pos = useRef(new Map<string, Animated.ValueXY>()).current;
  const fade = useRef(new Map<string, Animated.Value>()).current;
  const arrived = useRef(new Set<string>()).current;
  for (const it of items) {
    if (!pos.has(it.key)) {
      pos.set(it.key, new Animated.ValueXY({ x: it.x, y: it.y }));
      fade.set(it.key, new Animated.Value(0));
    }
  }

  const signature = items.map((it) => `${it.key}@${Math.round(it.x)},${Math.round(it.y)}`).join('|');
  useEffect(() => {
    if (!ready) return;
    for (const it of items) {
      const v = pos.get(it.key);
      const f = fade.get(it.key);
      if (!v || !f) continue;
      /*
        ⚠ 새로 들어온 칩은 **목적지에서** 나타난다. 날아오게 하면 **어디서 왔는지
          거짓말**이 된다 — 그 선수는 방금 전까지 코트에 없었다.
      */
      if (!arrived.has(it.key)) {
        arrived.add(it.key);
        v.setValue({ x: it.x, y: it.y });
        if (reduceMotion) f.setValue(1);
        else Animated.timing(f, { toValue: 1, duration: motion.enter, useNativeDriver: true }).start();
      } else if (reduceMotion) {
        v.setValue({ x: it.x, y: it.y });
      } else {
        Animated.timing(v, {
          toValue: { x: it.x, y: it.y },
          duration: motion.move,
          useNativeDriver: true,
        }).start();
      }
    }
    /* 코트에서 빠진 칩은 값도 버린다 — 안 버리면 다시 들어올 때 옛 자리에서 날아온다 */
    const live = new Set(items.map((it) => it.key));
    for (const k of [...pos.keys()]) {
      if (!live.has(k)) {
        pos.delete(k);
        fade.delete(k);
        arrived.delete(k);
      }
    }
  }, [signature, ready, reduceMotion]);

  return (
    <Pitch>
      <View
        style={styles.chipLayer}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setBox((b) => (b && b.w === width && b.h === height ? b : { w: width, h: height }));
        }}
      >
        {/*
          높이를 재는 본보기 하나. 보이지 않고 눌리지도 않는다.
          ⚠ 글자 크기가 바뀌면 이 높이도 바뀌고 자리도 다시 계산된다 —
            그게 고정 비율 대신 재는 이유다.
        */}
        <View
          pointerEvents="none"
          style={[styles.slot, styles.slotTemplate, slotW ? { width: slotW } : null]}
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            setSlotH((prev) => (prev === h ? prev : h));
          }}
        >
          <Slot slot={slots[0] ?? 'GOLEIRO'} player={null} styles={styles} />
        </View>

        {items.map((it) => {
          const v = pos.get(it.key);
          const f = fade.get(it.key);
          if (!v || !f) return null;
          return (
            <Animated.View
              key={it.key}
              style={[
                styles.slot,
                styles.slotAbs,
                { width: slotW, opacity: f, transform: v.getTranslateTransform() },
              ]}
            >
              <Slot slot={it.slot} player={it.player} styles={styles} />
            </Animated.View>
          );
        })}
      </View>
    </Pitch>
  );
}

/** 아직 그릴 수 없을 때 — 코트는 그대로 두고 안내만 얹는다(무엇이 채워질 자리인지 보인다) */
export function FormationEmptyField({ text }: { text: string }) {
  const { styles } = useThemed(makeStyles);
  return (
    <Pitch>
      <View style={styles.hintWrap}>
        <Text style={styles.hintText}>{text}</Text>
      </View>
    </Pitch>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    /* ⚠ 남는 높이를 채운다. 비율은 기기에서 재서 정한다 — 머리말 참고 */
    pitch: {
      flex: 1,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.greenLine,
      backgroundColor: colors.greenTrack,
      overflow: 'hidden',
    },

    /* 선은 전부 greenLine — 이름보다 튀면 안 된다 */
    goal: {
      position: 'absolute',
      left: '38%',
      right: '38%',
      height: 6,
      borderColor: colors.greenLine,
      borderWidth: 2,
    },
    /* ⚠ 0에 두면 둥근 모서리에 잘린다(overflow:hidden) — 안쪽으로 들인다 */
    goalTop: { top: 6, borderBottomWidth: 2, borderTopWidth: 0 },
    goalBottom: { bottom: 6, borderTopWidth: 2, borderBottomWidth: 0 },
    box: {
      position: 'absolute',
      left: '22%',
      right: '22%',
      height: '11%',
      borderColor: colors.greenLine,
      borderWidth: 1,
    },
    boxTop: { top: 6, borderTopWidth: 0 },
    boxBottom: { bottom: 6, borderBottomWidth: 0 },
    halfLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: '50%',
      height: 1,
      backgroundColor: colors.greenLine,
    },
    centerCircle: {
      position: 'absolute',
      alignSelf: 'center',
      top: '42%',
      width: '32%',
      aspectRatio: 1,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.greenLine,
    },

    /* 칩이 놓이는 면 — 이 크기를 재서 자리를 계산한다 */
    chipLayer: { flex: 1, paddingVertical: 10 },
    slot: { alignItems: 'center', gap: 3 },
    slotAbs: { position: 'absolute', left: 0, top: 0 },
    /* 높이만 재는 본보기 — 보이지 않게 두되 레이아웃에는 들어가야 잰다 */
    slotTemplate: { position: 'absolute', left: 0, top: 0, opacity: 0 },

    /* ⚠ 칩은 **중립색**이다. 초록으로 칠하면 코트와 섞이고 §02 규칙도 깨진다 */
    chip: {
      width: 46,
      height: 46,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    /* 골키퍼만 색을 달리한다 — 한 명뿐이라 줄 위치보다 색이 빨리 읽힌다 */
    chipKeeper: { borderColor: colors.gold, borderWidth: 2 },
    /* 나 — 코트에서 나를 먼저 찾게 한다 */
    chipMe: { borderColor: colors.green, borderWidth: 2 },
    chipInitial: { color: colors.textStrong, fontSize: 13, fontWeight: '800' },
    chipName: { color: colors.textStrong, fontSize: 11, fontWeight: '700' },
    chipPos: { color: colors.textDim, fontSize: 10, fontWeight: '600' },

    hintWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
    hintText: { color: colors.textDim, fontSize: 13, fontWeight: '600', textAlign: 'center', lineHeight: 20 },
  });
