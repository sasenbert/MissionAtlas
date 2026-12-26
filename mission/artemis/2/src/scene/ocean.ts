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
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 water;
      void main() {
        water = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec3 water;
      uniform float clock;
      uniform float daylight;
      uniform float impact;
      // Fade waves smaller than the current pixel footprint.
      float swell(vec2 p, vec2 k, float speed) {
        float phase = dot(p,k);
        return sin(phase + clock * speed) * (1. - smoothstep(.7, 3., fwidth(phase)));
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = water.xz;
        float range = length(p);
        float a = swell(p,vec2(.19,.31),1.6);
        float b = swell(p,vec2(.53,-.083),-1.4);
        float c = swell(p,vec2(-1.07,1.43),2.65);
        float d = swell(p,vec2(4.3,1.66),-4.1);
        float e = swell(p,vec2(8.7,-9.6),5.2);
        float wave = .34*a + .28*b + .18*c + .12*d + .08*e;
        float glint = pow(max(0.,wave), 4.) * (1. - smoothstep(25., 450., range));
        vec3 color = mix(vec3(.018,.062,.1),vec3(.048,.15,.19), .5 + wave*.5);
        color += glint * vec3(.38,.47,.54);
        color = mix(color, vec3(.24,.36,.48), smoothstep(100.,3800.,range)) * daylight;
        if (impact >= 0. && impact < 15.) {
          float ring = (range - impact * 3.8) / (0.8 + impact * 0.2);
          float wake = exp(-ring * ring);
          color += wake * vec3(0.31, .37, .39) * (1. - smoothstep(1., 15., impact));
        }
        gl_FragColor = vec4(color, 1.0 - smoothstep(5500.0, 6900.0, range));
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
