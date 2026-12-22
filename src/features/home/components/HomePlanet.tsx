// 홈 행성 — 온보딩의 3D 구 렌더러로 진짜 구를 그려 10초에 한 바퀴 돌리고, 빛·맥동·선 위 빛 알갱이로 살아 있게 한다.
// 3D를 못 쓰거나 동작 줄이기가 켜져 있으면 정지 이미지를 보여 준다.
import { useState } from 'react';
import { View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { PlanetStill } from '../../../components/PlanetStill';
import { planet, useMotion } from '../../onboarding/components/NetworkOrb';
import { OrbSurface } from '../../onboarding/components/OrbSurface';

export function HomePlanet({ size }: { size: number }) {
  const running = useMotion(useIsFocused());
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  // 한 번 켠 뒤에는 멈출 때도 남겨 둔다 — 탭을 오갈 때 GL을 다시 만들지 않고 멈춘 각도에서 이어 돈다
  if (running && !started) setStarted(true);
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <PlanetStill size={size} glow bare={ready} />
      {started && <OrbSurface size={size} network={planet} onReady={setReady} solid running={running} />}
    </View>
  );
}
