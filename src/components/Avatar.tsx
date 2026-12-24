// 팀원 아바타: 사람마다 고정 색 + 이름 첫 글자. AvatarStack은 겹친 묶음 + "+N".
import { StyleSheet, View } from 'react-native';
import { Text } from './nativeText';
import { avatarColor, colors } from '../theme';

export function initialOf(name: string) {
  return Array.from(name.trim())[0] ?? '팀';
}

export function Avatar({ id, name, size = 32 }: { id: string; name: string; size?: number }) {
  const [bg, fg] = avatarColor(id);
  return (
    <View
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}
      accessible={false}
    >
      <Text maxFontSizeMultiplier={1} style={[styles.text, { color: fg, fontSize: Math.max(11, Math.round(size * 0.38)) }]}>
        {initialOf(name)}
      </Text>
    </View>
  );
}

export function AvatarStack({ people, max = 4, size = 24 }: { people: { id: string; name: string }[]; max?: number; size?: number }) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <View style={styles.stack} accessibilityLabel={`참석자 ${people.length}명`}>
      {shown.map((p, i) => (
        <View key={p.id} style={[styles.ring, i > 0 && { marginLeft: -8 }, { borderRadius: size / 2 + 2 }]}>
          <Avatar id={p.id} name={p.name} size={size} />
        </View>
      ))}
      {rest > 0 && (
        <View style={[styles.ring, { marginLeft: -8, borderRadius: size / 2 + 2 }]}>
          <View style={[styles.more, { width: size, height: size, borderRadius: size / 2 }]}>
            <Text maxFontSizeMultiplier={1} style={styles.moreText}>+{rest}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' },
  text: { fontWeight: '700' },
  stack: { flexDirection: 'row', alignItems: 'center' },
  ring: { borderWidth: 2, borderColor: '#12261F', backgroundColor: '#12261F' },
  more: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.modalRaised },
  moreText: { color: colors.textStrong, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
