// 팀원 아바타: 사람마다 고정 색 + 이니셜. AvatarStack은 겹친 묶음 + "+N".
import { StyleSheet, View } from 'react-native';
import { Text } from './nativeText';
import { alpha, avatarColor, colors } from '../theme';

export function initialOf(name: string) {
  return Array.from(name.trim()).slice(-2).join('');
}

export function Avatar({ id, name, size = 32 }: { id: string; name: string; size?: number }) {
  const c = avatarColor(id);
  return (
    <View
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: alpha(c, 0.18), borderColor: alpha(c, 0.45) }]}
      accessible={false}
    >
      <Text maxFontSizeMultiplier={1} style={[styles.text, { color: c, fontSize: Math.round(size * 0.36) }]}>
        {initialOf(name)}
      </Text>
    </View>
  );
}

export function AvatarStack({ people, max = 5, size = 30 }: { people: { id: string; name: string }[]; max?: number; size?: number }) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <View style={styles.stack} accessibilityLabel={`참석자 ${people.length}명`}>
      {shown.map((p, i) => (
        <View key={p.id} style={[styles.ring, i > 0 && { marginLeft: -size * 0.3 }, { borderRadius: size / 2 + 2 }]}>
          <Avatar id={p.id} name={p.name} size={size} />
        </View>
      ))}
      {rest > 0 && (
        <View style={[styles.ring, { marginLeft: -size * 0.3, borderRadius: size / 2 + 2 }]}>
          <View style={[styles.more, { width: size, height: size, borderRadius: size / 2 }]}>
            <Text maxFontSizeMultiplier={1} style={styles.moreText}>+{rest}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  text: { fontWeight: '800', letterSpacing: -0.3 },
  stack: { flexDirection: 'row', alignItems: 'center' },
  ring: { borderWidth: 2, borderColor: colors.heroMid, backgroundColor: colors.heroMid },
  more: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.modalRaised },
  moreText: { color: colors.textStrong, fontSize: 11, fontWeight: '800' },
});
