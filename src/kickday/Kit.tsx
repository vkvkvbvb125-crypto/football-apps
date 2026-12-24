// 유니폼 그림(.kit) — 첫째 편 민트, 둘째 편 하늘. 셋째 편부터는 패키지에 그림이 없어 같은 모양을 편 색으로 채운다.
import { Image, StyleSheet, View, type ImageStyle } from 'react-native';
import { Text } from '../components/nativeText';
import { colors } from '../theme';

const shirts = [require('./assets/jersey-mint.png'), require('./assets/jersey-sky.png')];
const rest = [colors.gold, colors.purple, colors.danger];

export function Kit({ index, text, size }: { index: number; text?: string | number; size: number }) {
  const tint = index < 2 ? undefined : rest[(index - 2) % rest.length];
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Image source={shirts[tint ? 0 : index]} accessible={false} resizeMode="contain" style={[StyleSheet.absoluteFill, { width: size, height: size }, tint && { tintColor: tint }] as ImageStyle[]} />
      {text != null && <Text maxFontSizeMultiplier={1} style={[styles.text, { fontSize: size >= 48 ? 18 : size >= 36 ? 13 : 12, lineHeight: 16 }]}>{text}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({ text: { color: '#0A231D', fontWeight: '700' } });
