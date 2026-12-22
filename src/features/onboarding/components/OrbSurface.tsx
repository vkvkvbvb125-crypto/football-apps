import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import type { renderOrb } from './orbRenderer';
import type { Dots } from '../../../components/DotOrb';

// network: 온보딩 네트워크 구, dots: 홈·탭바의 동심원 점 공. running을 끄면 마지막 장면에서 멈춘다(점 공만).
type Props = {
  size: number;
  onReady: (ready: boolean) => void;
  running?: boolean;
} & ({ network: Parameters<typeof renderOrb>[2]; dots?: undefined } | { dots: Dots; network?: undefined });

function nativeSurface() {
  try {
    return (require('expo-gl') as typeof import('expo-gl')).GLView;
  } catch {
    return null;
  }
}

const GLView = Platform.OS === 'web' ? null : nativeSurface();

export function OrbSurface({ size, network, dots, onReady, running = true }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [native, setNative] = useState<ExpoWebGLRenderingContext>();
  const [failed, setFailed] = useState(false);
  const pause = useRef<(value: boolean) => void>(undefined);
  const wanted = useRef(running);
  const fail = useCallback(() => {
    setFailed(true);
    onReady(false);
  }, [onReady]);

  useEffect(() => {
    wanted.current = running;
    pause.current?.(running);
  }, [running]);

  useEffect(() => {
    if (failed) return;
    const element = canvas.current;
    if (!element && !native) return;
    let dispose: (() => void) | undefined;
    let mounted = true;
    element?.addEventListener('webglcontextlost', fail);
    async function start() {
      try {
        const dotOrb = dots && (await import('../../../components/dotOrbRenderer')).renderDotOrb;
        const orb = network && (await import('./orbRenderer')).renderOrb;
        if (!mounted) return;
        const gl = native ?? element?.getContext('webgl2', { alpha: true, antialias: true });
        if (!gl) return fail();
        // Expo owns the native surface and swaps buffers through endFrameEXP.
        const surface = element ?? {
          width: gl.drawingBufferWidth, height: gl.drawingBufferHeight,
          addEventListener() {}, removeEventListener() {},
        } as unknown as HTMLCanvasElement;
        if (dotOrb && dots) {
          const handle = dotOrb(surface, gl, dots, () => onReady(true), fail);
          dispose = handle.dispose;
          pause.current = handle.setRunning;
          handle.setRunning(wanted.current);
        } else if (orb && network) {
          dispose = orb(surface, gl, network, () => onReady(true), fail);
        }
      } catch (error) {
        if (__DEV__) console.warn('Orb unavailable', error);
        fail();
      }
    }
    void start();
    return () => {
      mounted = false;
      element?.removeEventListener('webglcontextlost', fail);
      dispose?.();
      pause.current = undefined;
      onReady(false);
    };
  }, [native, network, dots, size, failed, fail, onReady]);

  if (failed) return null;
  const pixels = Math.ceil(size * 2);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Platform.OS === 'web' ? (
        <canvas ref={canvas} width={pixels} height={pixels} style={{ width: size, height: size }} />
      ) : GLView ? (
        <GLView style={{ width: size, height: size }} msaaSamples={2} onContextCreate={setNative} />
      ) : null}
    </View>
  );
}
