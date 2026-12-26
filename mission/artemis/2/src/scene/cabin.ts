import { ECLIPSE, SUNRISE } from '../mission/timeline';
import type { MissionData } from '../mission/ephemeris';
import { finishGroup } from './materials';
import { fittings } from './cabinFittings';
import * as T from 'three';
import { pressureShell, batchCabin } from './cabinShell';
import { instruments } from './instruments';
import { box, paint, tube } from './geometry';

const seats = [[-0.69, -0.51], [0.69, -0.51], [-0.74, 0.79], [0.74, 0.79]];
export const CABIN_RESET = new T.Vector3(0, .32, .35);

export function cabin() {
  const room = new T.Group();
  const wall = paint(0x9ca9b7), trim = paint(0x32404d, 0.22), steel = paint(0xa6b3be, 0.21);
  const cloth = paint(0x24457a), belts = paint(0x252a32), accent = paint(0xcb8d54);
  const floor = paint(0x535f6c);
  pressureShell(room);
  fittings(room);
  const displays = instruments(room);
  const deck = new T.Mesh(new T.CylinderGeometry(1.79, 1.79, .1, 48), floor);
  deck.position.y = -1.32;
  room.add(deck);
  for (const [x, z] of seats) {
    box(room, [0.42, 0.12, 0.44], [x, -0.98, z - 0.09], cloth);
    box(room, [0.48, 0.13, 0.48], [x, -1.105, z - 0.08], trim);
    box(room, [0.45, 0.67, 0.12], [x, -0.68, z + 0.17], cloth).rotation.x = 0.23;
    box(room, [0.29, 0.2, 0.14], [x, -0.31, z + 0.24], cloth);
    for (const sign of [-1, 1]) {
      box(room, [0.053, 0.55, 0.029], [x + sign * 0.11, -0.69, z + 0.091], belts).rotation.z = sign * 0.18;
      tube(room, [[x + sign * 0.24, -1.24, z - 0.31], [x + sign * 0.24, -0.89, z - 0.29],
        [x + sign * 0.24, -0.89, z + 0.22]], 0.029, steel);
    }
  }
  for (const s of [-1, 1]) {
    for (const z of [-0.5, 0.1, 0.7]) {
      box(room, [0.18, 0.44, 0.49], [1.51 * s, -0.71, z], wall);
      box(room, [0.063, 0.045, 0.17], [1.385 * s, -0.62, z], accent);
    }
    tube(room, [[1.24 * s, 0.9, -0.66], [1.28 * s, 0.93, 0.52], [1.24 * s, 0.9, 0.87]], 0.027, accent);
  }
  // Estimated controller positions on the two forward seat armrests.
  for (const [x,z] of seats.slice(0,2)) {
    for (const side of [-1,1]) {
      const cx=x+side*.276;
      box(room,[.112,.12,.245],[cx,-.56,z-.105],trim);
      const ball=new T.Mesh(new T.SphereGeometry(.041,16,12),side<0 ? steel : belts);
      ball.position.set(cx,-.493,z-.15);
      room.add(ball);
      if(side>0) {
        tube(room,[[cx,-.49,z-.15],[cx,-.38,z-.13],[cx,-.35,z-.14]],.025,belts);
        box(room,[.062,.062,.083],[cx,-.35,z-.14],trim);
        box(room,[.021,.009,.023],[cx,-.316,z-.14],accent);
      } else for(const dx of [-.025,.025]) box(room,[.037,.012,.048],[cx+dx,-.494,z-.067],steel);
    }
  }
  const fill = new T.PointLight(0xfff5e5, 1.65, 5);
  fill.position.set(0, 1.06, .36);
  room.add(fill);
  batchCabin(room);
  finishGroup(room, new Map([
    [cloth, 'textile'], [belts, 'weave'], [floor, 'tread'], [accent, 'rubber'], [wall, 'textile'],
  ]), 'polymer');
  const taskLight = new T.SpotLight(0xfff4de, 4.1, 5, 1.12, .68);
  taskLight.position.set(-.42, 1.18, .42);
  taskLight.target.position.set(.13, -.2, -.85);
  taskLight.castShadow = true;
  taskLight.shadow.mapSize.set(1024,1024);
  taskLight.shadow.camera.near = .08;
  taskLight.shadow.normalBias = .002;
  taskLight.shadow.bias = -.00012;
  room.add(taskLight, taskLight.target);
  room.traverse(node => {
    if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial) {
      node.castShadow = node.receiveShadow = true;
    }
  });
  function update(t:number, mission: MissionData, attitude:T.Quaternion) {
    // Dim the simulated work lights for eclipse viewing.
    const dim = T.MathUtils.smoothstep(t,ECLIPSE-120,ECLIPSE) * (1-T.MathUtils.smoothstep(t,SUNRISE,SUNRISE+90));
    taskLight.intensity = 4.1*(1-.94*dim);
    fill.intensity = 1.65*(1-.86*dim);
    displays.update(t,mission,attitude);
  }
  return { room, ...displays, update };
}

export function constrainCabin(position: T.Vector3) {
  position.y = T.MathUtils.clamp(position.y, -.40, 1.16);
  position.z = Math.max(position.z, position.y < .24 ? -.83 : -1.41);
  const radius = Math.hypot(position.x, position.z);
  const limit = 1.40 - Math.max(0,position.y-.96);
  if (radius > limit) {
    position.x *= limit / radius;
    position.z *= limit / radius;
  }
  if (position.y > .025) return;
  for (const [x, z] of seats) {
    const dx = position.x - x, dz = position.z - z;
    if (Math.abs(dx) >= 0.31 || Math.abs(dz) >= 0.30) continue;
    if (0.31 - Math.abs(dx) < 0.30 - Math.abs(dz)) position.x = x + Math.sign(dx || 1) * 0.31;
    else position.z = z + Math.sign(dz || 1) * 0.30;
  }
}
