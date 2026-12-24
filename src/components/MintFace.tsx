// 채운 민트 주 버튼의 면 — 위가 밝은 그라데이션 + 얇고 밝은 테두리. round 는 부모 버튼의 모서리와 같은 값, 빛 번짐(theme glow)은 부모가 갖는다.
// PrimaryButton 과 참석 버튼(VoteButtons)만 쓴다. 다른 곳에서 민트 버튼을 따로 그리면 scripts/check-primary-button.mjs 가 실패한다.
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { gradients } from '../theme';

export function MintFace({ round }: { round: number }) {
  const id = `mint${useId().replace(/[^a-zA-Z0-9]/g, '')}`; // 웹은 여러 화면이 한 문서에 있어 id 가 겹치면 안 된다
  return (
    // 버튼이 아니라 이 면만 자른다 — 버튼에 overflow 를 주면 iOS 에서 빛 번짐까지 잘린다
    <View style={[styles.face, { borderRadius: round }]} pointerEvents="none">
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={gradients.button[0]} />
            <Stop offset="1" stopColor={gradients.button[1]} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      <View style={[styles.edge, { borderRadius: round }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  face: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  edge: { ...StyleSheet.absoluteFill, borderWidth: 1, borderColor: gradients.buttonEdge },
});
