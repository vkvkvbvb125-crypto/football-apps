import { useCallback, useEffect, useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import type { renderOrb } from './orbRenderer';

type Props = {
  size: number;
  network: Parameters<typeof renderOrb>[2];
  onReady: (ready: boolean) => void;
  solid?: boolean;
  /** 끄면 마지막 장면에서 멈추고 GL 화면은 그대로 둔다 */
  running?: boolean;
};

function nativeSurface() {
  try {
    return (require('expo-gl') as typeof import('expo-gl')).GLView;
  } catch {
    return null;
  }
}

const GLView = Platform.OS === 'web' ? null : nativeSurface();

export function OrbSurface({ size, network, onReady, solid = false, running = true }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [native, setNative] = useState<ExpoWebGLRenderingContext>();
  const [failed, setFailed] = useState(false);
  const orb = useRef<ReturnType<typeof renderOrb>>(undefined);
  const wanted = useRef(running);
  const fail = useCallback(() => {
    setFailed(true);
    onReady(false);
  }, [onReady]);

  useEffect(() => {
    wanted.current = running;
    orb.current?.setRunning(running);
  }, [running]);

  useEffect(() => {
    if (failed) return;
    const element = canvas.current;
    if (!element && !native) return;
    let mounted = true;
    element?.addEventListener('webglcontextlost', fail);
    async function start() {
      try {
        const { renderOrb } = await import('./orbRenderer');
        if (!mounted) return;
        const gl = native ?? element?.getContext('webgl2', { alpha: true, antialias: true });
        if (!gl) return fail();
        // Expo owns the native surface and swaps buffers through endFrameEXP.
        const surface = element ?? {
          width: gl.drawingBufferWidth, height: gl.drawingBufferHeight,
          addEventListener() {}, removeEventListener() {},
        } as unknown as HTMLCanvasElement;
        orb.current = renderOrb(surface, gl, network, () => onReady(true), fail, solid);
        orb.current.setRunning(wanted.current);
      } catch (error) {
        if (__DEV__) console.warn('Orb unavailable', error);
        fail();
      }
    }
    void start();
    return () => {
      mounted = false;
      element?.removeEventListener('webglcontextlost', fail);
      orb.current?.dispose();
      orb.current = undefined;
      onReady(false);
    };
  }, [native, network, size, solid, failed, fail, onReady]);

  if (failed) return null;
  const pixels = Math.ceil(size * (solid ? Math.max(2, PixelRatio.get()) : 2));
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
