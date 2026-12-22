import * as THREE from 'three';
import type { ExpoWebGLRenderingContext } from 'expo-gl';

type Network = {
  pts: { x: number; y: number; z: number }[];
  edges: [number, number][];
};

// 홈 전용 불투명 표면: 무늬는 구에 붙은 좌표(local)로 만들어 함께 돈다.
// 빛은 화면 기준이라 무늬와 따로 움직인다 — 해가 천천히 돌고, 테두리 빛이 숨 쉬듯 맥동하고, 위아래로 훑는 띠가 지나간다.
const solidSurface = `
  uniform float time;
  varying vec3 n, eye, local;
  float hash(vec3 p) {
    p = fract(p * .3183099 + .1) * 17.;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  void main() {
    float breath = .5 + .5 * sin(time * 1.57);
    vec3 normal = normalize(n), p = normalize(local) * 1.9 + 7.;
    vec3 sun = normalize(vec3(-.49 + .42 * sin(time * .4), .76, .45 + .3 * cos(time * .4)));
    float h = noise(p) * .56 + noise(p * 2.1) * .28 + noise(p * 4.3) * .16;
    float land = smoothstep(.49, .53, h);
    float coast = 1. - smoothstep(0., .035, abs(h - .51));
    vec3 ground = mix(vec3(.004,.045,.026), mix(vec3(.02,.3,.12), vec3(.09,.55,.22), smoothstep(.53, .72, h)), land)
      + vec3(.02,.13,.05) * coast;
    float rim = 1. - max(dot(normal, normalize(eye)), 0.);
    float key = pow(max(dot(normal, sun), 0.), 23.);
    float bounce = pow(max(dot(normal, normalize(vec3(0., -1., .33))), 0.), 38.);
    float scan = exp(-pow((normalize(local).y - sin(time * .55) * .85) * 7., 2.));
    vec3 color = ground * (.22 + 1.05 * smoothstep(-.45, .95, dot(normal, sun)))
      + vec3(.035,.4,.16) * (pow(rim, 3.) * (.45 + .35 * breath) + scan * (.12 + .3 * land))
      + vec3(.48,.95,.47) * pow(rim, 10.) * (.75 + .5 * breath)
      + vec3(.13,.56,.21) * (key * .45 + bounce);
    gl_FragColor = vec4(color, 1.);
  }`;

// solid: 홈 행성. 뒷면이 비치지 않고 점·선이 표면에 붙어 가장자리에서 눌린다. 끄면 온보딩 구 그대로다.
export function renderOrb(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext | ExpoWebGLRenderingContext,
  network: Network,
  onReady: () => void,
  onFailure: () => void,
  solid = false,
) {
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 10);
  camera.position.z = 4;
  const tilt = new THREE.Group();
  tilt.rotation.set(0.28, 0, -Math.PI / 8, 'ZXY');
  const globe = new THREE.Group();
  scene.add(tilt);
  tilt.add(globe);

  // Only the orbit tests against the shell depth. The network stays translucent.
  const time = { value: 0 };
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), new THREE.ShaderMaterial({
    depthWrite: true,
    uniforms: { time },
    vertexShader: `
      varying vec3 n, eye, local;
      varying float facet;
      void main() {
        local = position;
        vec4 p = modelViewMatrix * vec4(position, 1.);
        // Interpolation across the rotating triangles creates a subtle mineral texture.
        facet = fract(dot(position, vec3(71.3, 43.7, 29.1)));
        n = normalMatrix * normal;
        eye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: solid ? solidSurface : `
      varying vec3 n, eye;
      varying float facet;
      void main() {
        vec3 normal = normalize(n);
        float rim = 1. - max(dot(normal, normalize(eye)), 0.);
        float key = pow(max(dot(normal, normalize(vec3(-.49,.76,.45))), 0.), 23.);
        float bounce = pow(max(dot(normal, normalize(vec3(0., -1., .33))), 0.), 38.);
        vec3 color = vec3(.003,.022,.014)
          + vec3(.015,.17,.072) * facet * facet * (.72 + normal.y * .28)
          + vec3(.06,.31,.09) * pow(rim, 4.)
          + vec3(.035,.5,.2) * pow(rim, 2.)
          + vec3(.48,.95,.47) * pow(rim, 10.)
          + vec3(.13,.56,.21) * (key + 1.5 * bounce);
        gl_FragColor = vec4(color, 1.);
      }`,
  }));
  globe.add(shell);

  const additive = {
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  };
  // Both tracks share one annulus. Its far arc disappears behind the depth buffer.
  const orbit = new THREE.Mesh(new THREE.RingGeometry(1.21, 1.31, 160), new THREE.ShaderMaterial({
    ...additive, depthTest: true, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      varying float radial;
      void main() {
        radial = (length(position.xy) - 1.21) * 10.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying float radial;
      void main() {
        float d = abs(radial - .34);
        float track = 1. - smoothstep(.015, .105, d);
        float halo = 1. - smoothstep(0., .35, d);
        float outer = 1. - smoothstep(0., .1, abs(radial - .8));
        gl_FragColor = vec4(.51, 1., .58, .58 * track + .15 * halo + .26 * outer);
      }`,
  }));
  orbit.rotation.x = -Math.PI / 2;
  tilt.add(orbit);

  const positions = network.pts.map(p => new THREE.Vector3(p.x, p.y, p.z));
  // Screen-space ribbons avoid the one-pixel line width limit on mobile GPUs.
  const starts: number[] = [], ends: number[] = [], sides: number[] = [], alongs: number[] = [];
  network.edges.forEach(([a, b], i) => {
    for (const corner of [0, 1, 2, 2, 1, 3]) {
      starts.push(...positions[corner < 2 ? a : b].toArray());
      ends.push(...positions[corner < 2 ? b : a].toArray());
      sides.push(corner === 0 || corner === 3 ? -1 : 1);
      // 선 위 위치(0~1) + 선마다 다른 출발 시각(정수부). 빛 알갱이가 선을 따라 흐른다.
      alongs.push((corner < 2 ? 0 : 1) + Math.floor(i * 7.31 % 9));
    }
  });
  const ribbons = new THREE.BufferGeometry();
  ribbons.setAttribute('position', new THREE.Float32BufferAttribute(starts, 3));
  ribbons.setAttribute('other', new THREE.Float32BufferAttribute(ends, 3));
  ribbons.setAttribute('side', new THREE.Float32BufferAttribute(sides, 1));
  ribbons.setAttribute('along', new THREE.Float32BufferAttribute(alongs, 1));
  // 표면 위 한 점이 카메라를 향한 정도. 1이면 정면, 0이면 가장자리, 음수면 뒷면이다.
  const facing = 'float facing(vec3 p) { return dot(normalize(normalMatrix * p), normalize(-(modelViewMatrix * vec4(p, 1.)).xyz)); }';
  const defines: Record<string, string> = solid ? { SOLID: '' } : {};
  const lines = new THREE.Mesh(ribbons, new THREE.ShaderMaterial({
    ...additive, defines, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { time },
    vertexShader: `
      attribute vec3 other;
      attribute float side, along;
      varying float light, pos, seed;
      ${facing}
      void main() {
        vec4 v = modelViewMatrix * vec4(position, 1.);
        vec4 p = projectionMatrix * v;
        vec4 q = projectionMatrix * modelViewMatrix * vec4(other, 1.);
        vec2 dir = normalize(q.xy / q.w - p.xy / p.w);
        seed = floor(along);
        pos = along - seed;
        light = smoothstep(-.84, .98, v.z + 4.);
        p.xy += vec2(-dir.y, dir.x) * side * (.0012 + .0018 * light) * p.w;
        #ifdef SOLID
          light = facing(position);
        #endif
        gl_Position = p;
      }`,
    fragmentShader: `
      uniform float time;
      varying float light, pos, seed;
      void main() {
        #ifdef SOLID
          // 3초마다 선 일부에 빛 알갱이가 한쪽 끝에서 다른 끝으로 지나간다.
          float head = fract(time / 3. + seed / 9.) * 3. - 1.;
          float pulse = 1. - smoothstep(0., .16, abs(pos - head));
          gl_FragColor = vec4(.43, 1., .53, (.34 + .5 * pulse) * smoothstep(0., .3, light));
        #else
          gl_FragColor = vec4(.43, 1., .53, .039 + .46 * light * light);
        #endif
      }`,
  }));
  globe.add(lines);

  const weights = positions.map((_, i) => .74 + (i * 17 % 11) * .032);
  const nodePositions = [...positions];
  if (solid) {
    // 큰 점 사이의 잔별. 간격이 고르지 않아야 도는 것이 눈에 띈다.
    for (let i = 0; i < 70; i++) {
      const y = Math.sin(i * 12.9), turn = i * i * 1.7, r = Math.sqrt(1 - y * y);
      nodePositions.push(new THREE.Vector3(Math.cos(turn) * r, y, Math.sin(turn) * r));
      weights.push(.16 + (i * 7 % 5) * .05);
    }
  }
  const particles = new THREE.BufferGeometry().setFromPoints(nodePositions);
  particles.setAttribute('weight', new THREE.Float32BufferAttribute(weights, 1));
  const nodes = new THREE.Points(particles, new THREE.ShaderMaterial({
    ...additive, defines,
    premultipliedAlpha: true,
    uniforms: { pixels: { value: gl.drawingBufferHeight }, time },
    vertexShader: `
      uniform float pixels, time;
      attribute float weight;
      varying float light;
      varying vec3 lean;
      ${facing}
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        light = smoothstep(-.85, 1., p.z + 4.);
        gl_PointSize = pixels * weight * (.04 + .114 * light * light);
        light *= min(1., weight * 2.8);
        gl_Position = projectionMatrix * p;
        #ifdef SOLID
          lean = vec3(normalize(gl_Position.xy + 1e-5), facing(position));
          // 점마다 다른 박자로 깜빡인다.
          light = smoothstep(0., .25, lean.z) * min(1., weight * 2.8) * (.75 + .25 * sin(time * 2.1 + weight * 47.));
          gl_PointSize = pixels * weight * .14;
        #endif
      }`,
    fragmentShader: `
      varying float light;
      varying vec3 lean;
      void main() {
        vec2 uv = abs(gl_PointCoord - .5) * 2.;
        #ifdef SOLID
          if (lean.z <= 0.) discard;
          // 표면에 붙은 원처럼 가장자리 방향으로만 납작해진다.
          uv = (gl_PointCoord - .5) * vec2(2., -2.);
          uv = abs(uv + lean.xy * dot(uv, lean.xy) * (1. / max(lean.z, .05) - 1.));
        #endif
        float r = length(uv);
        float flare = max(0., 1. - 24. * min(uv.x, uv.y)) * max(0., 1. - 1.8 * r);
        float core = 1. - smoothstep(.09, .16, r);
        float glow = exp(-r * 5.) * (1. - smoothstep(.65, 1., r));
        vec3 color = vec3(.97, 1., .92) * core + vec3(.23, 1., .28) * (glow * 1.75 + flare * .55);
        float intensity = .12 + .88 * light;
        gl_FragColor = vec4(color * intensity, min(1., color.g * intensity));
      }`,
  }));
  globe.add(nodes);

  // planet.png처럼 구 바깥에 떠 있는 입자. globe 밖에 두어 돌지 않는다.
  const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
    ...additive, color: 0x4dff6a, size: .034, opacity: .6,
  }));
  if (solid) {
    dust.geometry.setFromPoints(Array.from({ length: 46 }, (_, i) => {
      const r = 1.12 + (i * 29 % 46) / 46 * .34;
      return new THREE.Vector3(Math.cos(i * 2.4) * r, Math.sin(i * 2.4) * r, 0);
    }));
    scene.add(dust);
  }

  const rotationPeriodMs = solid ? 10_000 : 36_000;
  let frame = 0, last = 0, running = true, resumed = false;
  let start: number | undefined;
  const dispose = () => {
    cancelAnimationFrame(frame);
    for (const object of [shell, orbit, lines, nodes, dust]) {
      object.geometry.dispose();
      object.material.dispose();
    }
    renderer.dispose();
  };
  renderer.debug.onShaderError = () => { throw new Error('Orb shader failed'); };
  const draw = (now: number) => {
    try {
      if (!last || now - last >= 32) {
        start ??= now;
        // 멈춰 있던 시간은 빼고 멈춘 각도에서 이어 돈다.
        if (resumed) start += now - last;
        resumed = false;
        globe.rotation.y = ((now - start) % rotationPeriodMs) / rotationPeriodMs * 2 * Math.PI;
        // 셰이더 시간은 한 시간마다 0으로 돌려 float 정밀도를 지킨다.
        time.value = (now - start) % 3_600_000 / 1000;
        dust.rotation.z = -time.value * .06;
        renderer.render(scene, camera);
        if ('endFrameEXP' in gl) gl.endFrameEXP();
        if (!last) onReady();
        last = now;
      }
      frame = requestAnimationFrame(draw);
    } catch (error) {
      if (__DEV__) console.warn('Orb draw failed', error);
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
