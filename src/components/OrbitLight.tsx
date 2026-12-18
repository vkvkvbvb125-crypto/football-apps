import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { colors } from '../theme';

// Static light and orbital track behind the card content.
export function OrbitLight({ showTrack = true }: { showTrack?: boolean }) {
  const id = 'halo' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" accessible={false} style={styles.light}>
      <Svg width={260} height={220} viewBox="0 0 260 220">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.greenNav} stopOpacity={0.19} />
            <Stop offset="1" stopColor={colors.greenNav} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={130} cy={110} r={110} fill={`url(#${id})`} />
        {showTrack && (
          <>
            <Ellipse cx={130} cy={110} rx={126} ry={35} rotation={-24} origin="130,110"
              fill="none" stroke={colors.greenNav} strokeOpacity={0.2} />
            <Circle cx={86} cy={164} r={4} fill={colors.greenNav} opacity={0.14} />
            <Circle cx={86} cy={164} r={1.6} fill={colors.greenNav} opacity={0.85} />
          </>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  light: { position: 'absolute', right: -94, top: -104 },
});
