import * as THREE from 'three';
import type { ExpoWebGLRenderingContext } from 'expo-gl';

type Network = {
  pts: { x: number; y: number; z: number }[];
  edges: [number, number][];
};

export function renderOrb(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext | ExpoWebGLRenderingContext,
  network: Network,
  onReady: () => void,
  onFailure: () => void,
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
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), new THREE.ShaderMaterial({
    depthWrite: true,
    vertexShader: `
      varying vec3 n, eye;
      varying float facet;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        // Interpolation across the rotating triangles creates a subtle mineral texture.
        facet = fract(dot(position, vec3(71.3, 43.7, 29.1)));
        n = normalMatrix * normal;
        eye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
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
  const starts: number[] = [], ends: number[] = [], sides: number[] = [];
  for (const [a, b] of network.edges) {
    for (const corner of [0, 1, 2, 2, 1, 3]) {
      starts.push(...positions[corner < 2 ? a : b].toArray());
      ends.push(...positions[corner < 2 ? b : a].toArray());
      sides.push(corner === 0 || corner === 3 ? -1 : 1);
    }
  }
  const ribbons = new THREE.BufferGeometry();
  ribbons.setAttribute('position', new THREE.Float32BufferAttribute(starts, 3));
  ribbons.setAttribute('other', new THREE.Float32BufferAttribute(ends, 3));
  ribbons.setAttribute('side', new THREE.Float32BufferAttribute(sides, 1));
  const lines = new THREE.Mesh(ribbons, new THREE.ShaderMaterial({
    ...additive, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      attribute vec3 other;
      attribute float side;
      varying float light;
      void main() {
        vec4 v = modelViewMatrix * vec4(position, 1.);
        vec4 p = projectionMatrix * v;
        vec4 q = projectionMatrix * modelViewMatrix * vec4(other, 1.);
        vec2 dir = normalize(q.xy / q.w - p.xy / p.w);
        light = smoothstep(-.84, .98, v.z + 4.);
        p.xy += vec2(-dir.y, dir.x) * side * (.0012 + .0018 * light) * p.w;
        gl_Position = p;
      }`,
    fragmentShader: `
      varying float light;
      void main() {
        gl_FragColor = vec4(.43, 1., .53, .039 + .46 * light * light);
      }`,
  }));
  globe.add(lines);

  // Batch the orbiting motes with the nodes to avoid a separate particle pass.
  const weights = positions.map((_, i) => .74 + (i * 17 % 11) * .032);
  for (let i = 0; i < 220; i++) {
    const y = 1 - (i + .5) / 110;
    const radius = 1.03 + (i * 31 % 97) / 290;
    const r = Math.sqrt(1 - y * y);
    positions.push(new THREE.Vector3(r * Math.cos(i * 2.4), y, r * Math.sin(i * 2.4)).multiplyScalar(radius));
    weights.push(.09 + (i % 7) * .024);
  }
  const particles = new THREE.BufferGeometry().setFromPoints(positions);
  particles.setAttribute('weight', new THREE.Float32BufferAttribute(weights, 1));
  const nodes = new THREE.Points(particles, new THREE.ShaderMaterial({
    ...additive,
    premultipliedAlpha: true,
    uniforms: { pixels: { value: gl.drawingBufferHeight } },
    vertexShader: `
      uniform float pixels;
      attribute float weight;
      varying float light;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        light = smoothstep(-.85, 1., p.z + 4.);
        gl_PointSize = pixels * weight * (.04 + .114 * light * light);
        light *= min(1., weight * 2.8);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying float light;
      void main() {
        vec2 uv = abs(gl_PointCoord - .5) * 2.;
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

  const rotationPeriodMs = 36_000;
  let frame = 0, last = 0;
  let start: number | undefined;
  const dispose = () => {
    cancelAnimationFrame(frame);
    for (const object of [shell, orbit, lines, nodes]) {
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
        globe.rotation.y = ((now - start) % rotationPeriodMs) / rotationPeriodMs * 2 * Math.PI;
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
  return dispose;
}
