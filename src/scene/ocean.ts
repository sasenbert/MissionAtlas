import * as T from 'three';
import { EQUATOR } from '../mission/coordinates';

export function ocean() {
  const size = 14_000;
  const geometry = new T.PlaneGeometry(size, size, 36, 36);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, -(position.getX(i) ** 2 + position.getZ(i) ** 2) / (2 * EQUATOR));
  }
  const material = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 }, daylight: { value: 1 }, impact: { value: -1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 water;
      void main() {
        water = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 water;
      uniform float clock;
      uniform float daylight;
      uniform float impact;
      void main() {
        float a = sin(water.x * 0.19 + water.z * 0.31 + clock * 1.6);
        float b = sin(water.x * 0.53 - water.z * 0.083 - clock * 1.4);
        float c = sin(water.x * 0.091 + water.z * 0.037 - clock * 0.78);
        float wave = 0.64 * a + 0.21 * b + 0.15 * c;
        float range = length(water.xz);
        float glint = pow(max(0.0, wave), 3.0) * (1.0 - smoothstep(25.0, 900.0, range));
        vec3 color = (vec3(0.027, 0.060, 0.085) + glint * vec3(0.09, 0.105, 0.116)) * daylight;
        if (impact >= 0. && impact < 15.) {
          float wake = exp(-pow((range - impact * 3.8) / (0.8 + impact * 0.2), 2.));
          color += wake * vec3(0.31, .37, .39) * (1. - smoothstep(1., 15., impact));
        }
        gl_FragColor = vec4(color, 1.0 - smoothstep(2200.0, 6750.0, range));
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(geometry, material);
}

export function spray() {
  const count = 84;
  const points = new Float32Array(count * 3);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(points, 3));
  const material = new T.PointsMaterial({ size: 0.15, color: 0xd8e8ec, transparent: true, depthWrite: false });
  const mesh = new T.Points(geometry, material);
  mesh.frustumCulled = false;
  function update(seconds: number) {
    mesh.visible = seconds >= 0 && seconds < 3.4;
    if (!mesh.visible) return;
    material.opacity = 0.8 * (1 - T.MathUtils.smoothstep(seconds, 0.6, 3.4));
    for (let i = 0; i < count; i++) {
      const t = Math.max(0, seconds - i % 8 * 0.07);
      const angle = i * 2.39996, speed = 3.5 + (i % 7) * 1.4;
      const height = Math.max(0.08, t * (3 + i % 5 * 1.3) - t * t * 4.9);
      points.set([Math.cos(angle) * (0.8 + speed * t), height, Math.sin(angle) * (0.8 + speed * t)], i * 3);
    }
    geometry.attributes.position.needsUpdate = true;
  }
  return { mesh, update };
}
