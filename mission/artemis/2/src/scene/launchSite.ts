import { finishGroup } from './materials';
import * as T from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { asset, PAD } from '../mission/coordinates';
import { box, paint, surface } from './geometry';

export function launchSite() {
  const site = new T.Group();
  const concrete = paint(0x747c80), steel = paint(0x47535d, 0.35), light = paint(0x919ba0, 0.22);
  const rail = paint(0xa6a477, 0.25), dark = paint(0x252b30, 0.25);
  const normal = surface('textures/concrete-normal.jpg', false);
  const roughness = surface('textures/concrete-roughness.jpg', false);
  for (const map of [normal, roughness]) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(28, 28);
  }
  concrete.normalMap = normal;
  concrete.normalScale.setScalar(0.35);
  concrete.roughnessMap = roughness;
  box(site, [119, 1.8, 118], [2, 0.9, 0], concrete);
  const shadow = new T.Mesh(new T.PlaneGeometry(800, 800), new T.ShadowMaterial({ opacity: 0.28 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  shadow.receiveShadow = true;
  site.add(shadow);
  const platform = new T.Group();
  site.add(platform);
  for (const x of [-14, 14]) {
    for (const z of [-17, 0, 17]) box(platform, [5, 6.7, 5], [x, 3.35, z], concrete);
  }
  box(platform, [41.1, 7.6, 50.3], [0, 10.5, 4], steel);
  box(platform, [41.3, 0.25, 50.3], [0, 14.22, 4], light);
  for (const x of [-7.8, -4.6, 4.6, 7.8]) {
    for (const z of [-1.6, 1.6]) box(site, [0.72, 2.45, 0.72], [x, 15.52, z], steel);
  }
  for (const z of [-15, -10, -5, 0, 5, 10, 15, 20, 25]) {
    box(platform, [0.35, 7.1, 0.2], [-20.65, 10.7, z], light);
    box(platform, [0.35, 7.1, 0.2], [20.65, 10.7, z], light);
  }
  const tower = new T.Group();
  tower.position.set(0, 14.3, 16);
  site.add(tower);
  const height = 105.2;
  for (const x of [-6.1, 6.1]) for (const z of [-6.1, 6.1]) {
    box(tower, [0.9, height, 0.9], [x, height / 2, z], light);
  }
  const diagonal = Math.hypot(12.2, 6.1);
  for (let y = 0; y < 102; y += 6.1) {
    box(tower, [12.4, 0.22, 12.4], [0, y, 0], steel);
    for (const sign of [-1, 1]) {
      box(tower, [12.6, 0.35, 0.45], [0, y, sign * 6.1], light);
      box(tower, [0.45, 0.35, 12.6], [sign * 6.1, y, 0], light);
      box(tower, [diagonal, 0.22, 0.26], [0, y + 3.05, sign * 6.1], light).rotation.z = 0.46365 * sign;
      box(tower, [0.26, 0.22, diagonal], [sign * 6.1, y + 3.05, 0], light).rotation.x = 0.46365 * sign;
    }
  }
  box(tower, [2.4, 102, 2.4], [-4.3, 51, 3.9], dark);
  const arms = [26, 44, 66, 77].map((y) => {
    const arm = new T.Group();
    arm.position.set(0, y, -5.7);
    box(arm, [2.2, 1.5, 7.2], [0, 0, -3.55], rail);
    box(arm, [0.22, 0.9, 7.2], [1.05, 1.1, -3.55], light);
    tower.add(arm);
    return arm;
  });
  for (const [x, z] of [[-126, -90], [-87, 136], [116, 87]]) {
    box(site, [0.43, 182, 0.43], [x, 91, z], light);
    box(site, [0.12, 12, 0.12], [x, 183, z], rail);
  }
  finishGroup(site, new Map(), 'steel', 4);
  site.traverse((object) => {
    if (object instanceof T.Mesh && object !== shadow) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  const moving: { positions: T.BufferAttribute; points: { index: number; x: number; z: number; angle: number }[] }[] = [];
  let armTime = -1;
  async function loadOfficial(loader: GLTFLoader) {
    try {
      const { scene } = await loader.loadAsync(asset('models/nasa-mobile-launcher.glb'));
      const deck = 29.5;
      scene.traverse((object) => {
        if (!(object instanceof T.Mesh)) return;
        const geometry = object.geometry.clone();
        object.geometry = geometry;
        const positions = geometry.attributes.position as T.BufferAttribute;
        const points: { index: number; x: number; z: number; angle: number }[] = [];
        for (let i = 0; i < positions.count; i++) {
          const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
          if (y > 80 && x < 30) points.push({ index: i, x, z, angle: T.MathUtils.smoothstep(30 - x, 0, 11) });
          // The source is in presentation units. Fit the deck and tower to NASA's published elevations.
          const height = y < deck ? y * PAD.deck / deck : PAD.deck + (y - deck) * (115.824 - PAD.deck) / (246.4 - deck);
          positions.setY(i, height / 0.47);
        }
        geometry.computeBoundingSphere();
        positions.needsUpdate = true;
        if (points.length) moving.push({ positions, points });
        object.castShadow = true;
        object.receiveShadow = true;
      });
      scene.scale.setScalar(47);
      scene.rotation.y = -Math.PI / 2;
      platform.visible = tower.visible = false;
      finishGroup(scene, new Map(), 'steel');
      site.add(scene);
      armTime = -1;
    } catch (error) {
      console.warn('Using the lightweight launch tower.', error);
    }
  }

  function update(time: number) {
    for (const [i, arm] of arms.entries()) {
      arm.rotation.y = Math.PI * 0.48 * T.MathUtils.smoothstep(time, -0.15 + i * 0.11, 3.2 + i * 0.17);
    }
    const stage = Math.min(4, time);
    if (armTime === stage || moving.length === 0) return;
    armTime = stage;
    const fold = 1.5 * T.MathUtils.smoothstep(stage, 0.12, 3.85);
    for (const { positions, points } of moving) {
      for (const { index, x, z, angle } of points) {
        const c = Math.cos(fold * angle), s = Math.sin(fold * angle);
        positions.setX(index, 30 + (x - 30) * c - z * s);
        positions.setZ(index, (x - 30) * s + z * c);
      }
      positions.needsUpdate = true;
    }
  }
  return { site, update, loadOfficial };
}

