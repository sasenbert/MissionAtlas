import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import type { StateVector } from './ephemeris';
import { CORE_SEP, DROGUES, ENTRY, OBSERVE, AOS, THERMAL, ECLIPSE, SUNRISE, ICPS_SEP, PROX_DURATION, SERVICE_SEP } from './timeline';

const north = new Vector3(0,1,0), pitch = new Vector3(1,0,0);
const ramp = MathUtils.smoothstep;

// Reconstructed keyframes in the release frame. Distances are centre to
// centre, allowing for the capsule nose and upper-stage target offsets.
export function proximity(elapsed: number) {
  const keys = [[0,10.3],[270,97],[480,97],[1350,15.5],[1580,15.5],
    [2140,52],[2490,52],[3340,14],[3600,14],[PROX_DURATION,105]];
  let range = keys[0][1];
  for (let i=1;i<keys.length;i++) {
    const [start,a] = keys[i-1], [end,b] = keys[i];
    range += (b-a)*ramp(elapsed,start,end);
  }
  return {
    range: range + Math.max(0,elapsed-PROX_DURATION)*.65,
    slew: Math.PI/2*ramp(elapsed,2140,2480),
    turn: -Math.PI*ramp(elapsed,45,130),
  };
}

function frame(axis: Vector3, back: Vector3) {
  const y = axis.clone().normalize();
  let x = y.clone().cross(back);
  if (x.lengthSq()<1e-10) x = y.clone().cross(Math.abs(y.y)<.9 ? north : pitch);
  x.normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,x.clone().cross(y)));
}

export function flightRotation(t: number, state: StateVector, moon: Vector3, pad: Quaternion, release?: Quaternion, sun?: Vector3) {
  const { position, velocity } = state;
  const radial = position.clone().normalize();
  const orbital = frame(velocity,radial);
  if (t <= CORE_SEP) {
    const vertical = north.clone().applyQuaternion(pad);
    const airspeed = velocity.clone().sub(north.clone().cross(position).multiplyScalar(7.292115e-5));
    const axis = vertical.clone().lerp(airspeed.normalize(),ramp(t,6,74)).normalize();
    return new Quaternion().setFromUnitVectors(vertical,axis).multiply(pad);
  }
  if (t < CORE_SEP+105 && release) return release.clone().slerp(orbital,ramp(t,CORE_SEP+8,CORE_SEP+105));
  const elapsed = t-ICPS_SEP;
  if (elapsed>=0 && elapsed<PROX_DURATION+300 && release) {
    const pointing = release.clone().multiply(new Quaternion().setFromAxisAngle(pitch,proximity(elapsed).turn));
    return pointing.slerp(orbital,ramp(elapsed,PROX_DURATION,PROX_DURATION+300));
  }
  if (t >= OBSERVE-1200 && t <= SUNRISE+1800) {
    const view = (back: Vector3) => frame(velocity.clone().projectOnPlane(back),back);
    const lunar = view(position.clone().sub(moon).normalize());
    const earth = view(radial);
    const thermal = sun ? frame(position.clone().sub(sun), north) : orbital;
    const eclipseStart = ECLIPSE - 216;
    // Approximate NASA's observation and thermal recovery pointing windows.
    if (t < AOS) return orbital.slerp(lunar,ramp(t,OBSERVE-1200,OBSERVE));
    if (t < THERMAL-300) return lunar.slerp(earth,ramp(t,AOS,AOS+240));
    if (t < eclipseStart) return earth.slerp(thermal,ramp(t,THERMAL-300,THERMAL));
    if (t < SUNRISE+600) return thermal.slerp(lunar,ramp(t,eclipseStart,ECLIPSE));
    return lunar.slerp(thermal,ramp(t,SUNRISE+600,SUNRISE+900))
      .slerp(orbital,ramp(t,SUNRISE+900,SUNRISE+1800));
  }
  if (t>=SERVICE_SEP) {
    const shield = frame(velocity.clone().negate(),radial);
    const upright = frame(radial,north);
    const turn = ramp(t,SERVICE_SEP+20,ENTRY-60);
    return orbital.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI*turn))
      .slerp(shield,ramp(t,ENTRY-60,ENTRY))
      .slerp(upright,ramp(t,DROGUES-6,DROGUES+9));
  }
  return orbital;
}
