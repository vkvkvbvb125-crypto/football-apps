import * as THREE from 'three';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import type { Dots } from './DotOrb';

// 점만으로 된 동심원 공. 선·링·구 표면·글로우 없음.
// 흩어져 떠돌던 점들이 돌면서 동심원으로 모였다가 다시 흩어진다(7초 주기). 중심일수록 점이 크고 밝다.
// 색은 킥데이 초록(#57EE9A)만, 가장 밝은 점 심만 옅은 초록빛 흰색.
export function renderDotOrb(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext | ExpoWebGLRenderingContext,
  dots: Dots,
  onReady: () => void,
  onFailure: () => void,
) {
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 10);
  camera.position.z = 4;
  const globe = new THREE.Group();
  scene.add(globe);
  const time = { value: 0 };

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(dots.ring, 3));
  geo.setAttribute('scatter', new THREE.Float32BufferAttribute(dots.scatter, 3));
  geo.setAttribute('seed', new THREE.Float32BufferAttribute(dots.seeds, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);

  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time, pixels: { value: gl.drawingBufferHeight * dots.dotScale } },
    vertexShader: `
      uniform float time, pixels;
      attribute vec3 scatter;
      attribute float seed;
      varying float light;
      vec3 spinY(vec3 v, float a) { return vec3(v.x * cos(a) + v.z * sin(a), v.y, -v.x * sin(a) + v.z * cos(a)); }
      void main() {
        float r = position.x;
        // 동심원 자리: 안쪽 고리일수록 빨리 돈다. 구 앞면을 정면에서 본 것처럼 가운데가 살짝 앞으로 나온다.
        float a = position.y + time * (.9 - .55 * r);
        vec3 gathered = vec3(r * cos(a), r * sin(a), .35 * sqrt(max(0., 1. - r * r)));
        // 흩어진 자리: 공 안에서 천천히 같이 돌며 떠돈다
        vec3 loose = spinY(scatter, time * .5) + .06 * vec3(sin(time * .7 + seed * 40.), sin(time * .9 + seed * 23.), cos(time * .8 + seed * 31.));
        // 모임: 7초 주기. 안쪽 고리부터 먼저 모이고, 바깥부터 먼저 흩어진다.
        float c = fract(time / 7. - r * .06 - seed * .03);
        float g = smoothstep(.0, .38, c) * (1. - smoothstep(.62, .95, c));
        g = g * g * (3. - 2. * g);
        // 모이는 동안 고리 방향으로 휘감겨 들어가게
        vec3 p = mix(loose, gathered, g);
        float swirl = (1. - g) * g * 2.2;
        p.xy = mat2(cos(swirl), sin(swirl), -sin(swirl), cos(swirl)) * p.xy;
        vec4 v = modelViewMatrix * vec4(p, 1.);
        float front = smoothstep(-1.3, 1.3, v.z + 4.);
        float center = 1. - smoothstep(0., 1., length(p.xy));
        float twinkle = .8 + .2 * sin(time * 2.3 + seed * 60.);
        // 중심이 밝다 — 모였을 때 더 또렷하게
        light = (.22 + .55 * front + mix(.35, 1.15, g) * center * center) * twinkle;
        gl_PointSize = pixels * (.008 + .008 * front + .012 * center * g) * (.8 + .4 * seed);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      varying float light;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float a = 1. - smoothstep(.35, 1., r);
        vec3 color = mix(vec3(.34, .93, .60), vec3(.85, 1., .9), smoothstep(.9, 1.3, light) * (1. - r));
        vec3 c = color * a * light;
        gl_FragColor = vec4(c, min(1., c.g));
      }`,
  }));
  globe.add(points);

  // ponytail: 30fps 고정(32ms 간격). 저사양에서 더 줄여야 하면 이 간격만 늘린다.
  let frame = 0, last = 0, running = true, resumed = false;
  let start: number | undefined;
  const dispose = () => {
    cancelAnimationFrame(frame);
    geo.dispose();
    (points.material as THREE.Material).dispose();
    renderer.dispose();
  };
  renderer.debug.onShaderError = () => { throw new Error('Dot orb shader failed'); };
  const draw = (now: number) => {
    try {
      if (!last || now - last >= 32) {
        start ??= now;
        if (resumed) start += now - last; // 멈춘 장면에서 이어 간다
        resumed = false;
        globe.rotation.set(-0.12 + 0.08 * Math.sin((now - start) / 2600), 0.1 * Math.sin((now - start) / 3700), 0); // 살짝 기울었다 돌아오는 정도만
        time.value = (now - start) % 3_600_000 / 1000;
        renderer.render(scene, camera);
        if ('endFrameEXP' in gl) gl.endFrameEXP();
        if (!last) onReady();
        last = now;
      }
      if (running) frame = requestAnimationFrame(draw);
    } catch (error) {
      if (__DEV__) console.warn('Dot orb draw failed', error);
      onFailure();
    }
  };
  frame = requestAnimationFrame(draw);
  const setRunning = (value: boolean) => {
    if (value === running) return;
    running = value;
    cancelAnimationFrame(frame);
    if (!running) return;
    resumed = last > 0;
    frame = requestAnimationFrame(draw);
  };
  return { dispose, setRunning };
}
