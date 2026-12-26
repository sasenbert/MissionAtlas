import * as T from 'three';
import { asset, DEG, MOON_RADIUS } from '../mission/coordinates';
import { MissionData } from '../mission/ephemeris';
import { FLYBY, SPLASHDOWN } from '../mission/timeline';
import { surface } from './geometry';

export function createWorld(data: MissionData) {
  const moonMap = surface('textures/lro.jpg');
  const distant = new T.SphereGeometry(MOON_RADIUS, 48, 32);
  let detailRequested = false;
  let terrain: T.SphereGeometry | undefined;
  const moon = new T.Mesh(distant, new T.MeshStandardMaterial({
    map: moonMap, roughness: 0.98, metalness: 0.04, envMapIntensity: 0.04,
  }));

  const lines = new T.Group();
  for (const [start, end, color] of [[0, FLYBY, 0xeeaa76], [FLYBY, SPLASHDOWN, 0x7c9fce]]) {
    const points = [];
    for (let i = 0; i <= 980; i++) {
      const t = start + (end - start) * i / 980;
      points.push(data.orion(t).position);
    }
    const geometry = new T.BufferGeometry().setFromPoints(points);
    lines.add(new T.Line(geometry, new T.LineBasicMaterial({ color, transparent: true, opacity: 0.78 })));
  }

  function detailMoon(pixels: number, high: boolean) {
    const near = pixels > (moon.geometry === distant ? 96 : 72);
    if (!near) { moon.geometry = distant; return; }
    // A 2K equirectangular map resolves a disk about 650 pixels wide.
    if (high && pixels > 600 && !detailRequested) {
      detailRequested = true;
      const loader = new T.TextureLoader();
      void Promise.all(['moon-lroc-8k.webp','moon-lola-normal.webp'].map(file =>
        loader.loadAsync(asset('textures/'+file)))).then(([color,normal]) => {
        color.colorSpace = T.SRGBColorSpace;
        color.anisotropy = normal.anisotropy = 8;
        moon.material.map = color;
        moon.material.normalMap = normal;
        moon.material.needsUpdate = true;
        moonMap.dispose();
      }).catch(() => console.warn('Using the base lunar texture.'));
    }

    if (terrain) { moon.geometry = terrain; return; }
    const relief = new T.SphereGeometry(MOON_RADIUS, 256, 160);
    terrain = moon.geometry = relief;
    void fetch(asset('data/moon-lola.u16')).then((response) => {
      if (!response.ok) throw new Error('LOLA height grid unavailable');
      return response.arrayBuffer();
    }).then((data) => {
      const sizes = [720, 360];
      const heights = new DataView(data);
      if (heights.byteLength !== sizes[0] * sizes[1] * 2) throw new Error('Invalid LOLA grid size');
      const { uv, position } = relief.attributes;
      const point = new T.Vector3();
      const heightAt = (x: number, y: number) => heights.getUint16(((y * sizes[0]) + (x + sizes[0]) % sizes[0]) * 2, true);
      for (let i = 0; i < position.count; i++) {
        const x = uv.getX(i) * sizes[0] - 0.5;
        const y = T.MathUtils.clamp((1 - uv.getY(i)) * sizes[1] - 0.5, 0, sizes[1] - 1);
        const left = Math.floor(x), top = Math.floor(y);
        const bottom = Math.min(sizes[1] - 1, top + 1);
        const above = T.MathUtils.lerp(heightAt(left, top), heightAt(left + 1, top), x - left);
        const below = T.MathUtils.lerp(heightAt(left, bottom), heightAt(left + 1, bottom), x - left);
        const offset = T.MathUtils.lerp(above, below, y - top) / 2 - 10000;
        point.fromBufferAttribute(position, i).setLength(MOON_RADIUS + offset);
        position.setXYZ(i, point.x, point.y, point.z);
      }
      position.needsUpdate = true;
      relief.computeBoundingSphere();
    }).catch((error: unknown) => console.warn('Using the spherical lunar surface.', error));
  }

  return { moon, lines, detailMoon };
}

const lunarNorth = new T.Vector3(
  Math.cos(66.54 * DEG) * Math.cos(269.99 * DEG),
  Math.sin(66.54 * DEG),
  -Math.cos(66.54 * DEG) * Math.sin(269.99 * DEG),
);

export function pointMoon(moon: T.Object3D, geocentric: T.Vector3) {
  const near = geocentric.clone().negate().projectOnPlane(lunarNorth).normalize();
  moon.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(near, lunarNorth, near.clone().cross(lunarNorth)));
}

