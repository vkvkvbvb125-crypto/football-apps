import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenBackground } from './ScreenBackground';
import { colors } from '../theme';

interface Props {
  children: ReactNode;
  /** 구체 빛 배경 (홈·매치데이) */
  glow?: boolean;
}

export function ScreenGradient({ children, glow }: Props) {
  return (
    <View style={styles.root}>
      <ScreenBackground glow={glow} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
});
