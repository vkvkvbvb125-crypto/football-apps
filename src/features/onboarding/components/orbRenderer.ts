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
  tilt.rotation.set(0.26, 0, -0.38);
  const globe = new THREE.Group();
  scene.add(tilt);
  tilt.add(globe);

  // Three draws per frame. The shell shades the silhouette without hiding rear nodes.
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), new THREE.ShaderMaterial({
    depthWrite: false,
    vertexShader: `
      varying vec3 n, eye;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        n = normalMatrix * normal;
        eye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 n, eye;
      void main() {
        vec3 normal = normalize(n);
        float rim = 1. - max(dot(normal, normalize(eye)), 0.);
        float key = pow(max(dot(normal, normalize(vec3(-.49,.76,.45))), 0.), 40.);
        float bounce = pow(max(dot(normal, normalize(vec3(0., -1., .33))), 0.), 38.);
        vec3 color = vec3(.005,.036,.022)
          + vec3(.035,.5,.2) * pow(rim, 2.)
          + vec3(.48,.95,.47) * pow(rim, 10.)
          + vec3(.13,.56,.21) * (key + 1.5 * bounce);
        gl_FragColor = vec4(color, 1.);
      }`,
  }));
  scene.add(shell);

  const additive = {
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  };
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
        p.xy += vec2(-dir.y, dir.x) * side * (.0013 + .0025 * light) * p.w;
        gl_Position = p;
      }`,
    fragmentShader: `
      varying float light;
      void main() {
        gl_FragColor = vec4(.43, 1., .53, .065 + .53 * light * light);
      }`,
  }));
  globe.add(lines);

  const nodes = new THREE.Points(new THREE.BufferGeometry().setFromPoints(positions), new THREE.ShaderMaterial({
    ...additive,
    premultipliedAlpha: true,
    uniforms: { pixels: { value: gl.drawingBufferHeight } },
    vertexShader: `
      uniform float pixels;
      varying float light;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        light = smoothstep(-.85, 1., p.z + 4.);
        gl_PointSize = pixels * (.025 + .105 * light * light);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying float light;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float core = 1. - smoothstep(.09, .16, r);
        float glow = exp(-r * 5.) * (1. - smoothstep(.65, 1., r));
        vec3 color = vec3(.97, 1., .92) * core + vec3(.23, 1., .28) * glow * 1.7;
        float intensity = .12 + .88 * light;
        gl_FragColor = vec4(color * intensity, min(1., color.g * intensity));
      }`,
  }));
  globe.add(nodes);

  let frame = 0, last = 0;
  const dispose = () => {
    cancelAnimationFrame(frame);
    for (const object of [shell, lines, nodes]) {
      object.geometry.dispose();
      object.material.dispose();
    }
    renderer.dispose();
  };
  renderer.debug.onShaderError = () => { throw new Error('Orb shader failed'); };
  const draw = (now: number) => {
    try {
      if (!last || now - last >= 32) {
        globe.rotation.y += Math.min(now - last, 100) * Math.PI / 12000;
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
