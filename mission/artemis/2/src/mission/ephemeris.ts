import { loadFrames, type FrameTrack } from './flightFrames';
import { Quaternion, Vector3 } from 'three';
import { asset, earthRotation, EQUATOR, PAD, padFrame, padOrigin, POLE } from './coordinates';
import { APOGEE_RAISE, CORE_CUTOFF, CORE_SEP, PERIGEE_RAISE, SPLASHDOWN } from './timeline';

export interface StateVector {
  position: Vector3;
  velocity: Vector3;
}

export const stateVector = (): StateVector => ({ position: new Vector3(), velocity: new Vector3() });

interface Tables { orion: number[]; entry: number[]; moon: number[]; sun: number[] }
const STRIDE = 7;
const MU = 3.986004418e14;
export const STACK_REFERENCE = 84.1;
const padUp = new Vector3(0, 1, 0).applyQuaternion(padFrame);
const MU_KM = MU / 1e9;
const coastDuration = CORE_SEP - CORE_CUTOFF;
const coastClimb = (162.94 - 156.02) / coastDuration;

class Table {
  readonly start: number;
  readonly end: number;

  constructor(private readonly rows: number[]) {
    if (rows.length < STRIDE * 2 || rows.length % STRIDE !== 0) throw new Error('Invalid ephemeris data');
    this.start = rows[0];
    this.end = rows[rows.length - STRIDE];
  }

  sample(time: number, out: StateVector): StateVector {
    const rows = this.rows;
    const t = Math.max(this.start, Math.min(time, this.end));
    let low = 0, high = rows.length / STRIDE - 1;
    while (high - low > 1) {
      const middle = (high + low) >>> 1;
      if (rows[middle * STRIDE] <= t) low = middle;
      else high = middle;
    }
    const a = low * STRIDE, b = high * STRIDE;
    const seconds = rows[b] - rows[a], u = (t - rows[a]) / seconds;
    const u2 = u * u, u3 = u2 * u;
    for (let i = 0; i < 3; i++) {
      const p1 = rows[a + 1 + i], p2 = rows[b + 1 + i];
      const v1 = rows[a + 4 + i], v2 = rows[b + 4 + i];
      const position = (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * seconds * v1
        + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * seconds * v2;
      const velocity = ((6 * u2 - 6 * u) * (p1 - p2)) / seconds
        + (3 * u2 - 4 * u + 1) * v1 + (3 * u2 - 2 * u) * v2;
      const axis = [0, 2, 1][i], sign = i === 1 ? -1000 : 1000;
      out.position.setComponent(axis, position * sign);
      out.velocity.setComponent(axis, velocity * sign);
    }
    return out;
  }
}

function toRow(time: number, { position: p, velocity: v }: StateVector) {
  return [time, p.x / 1000, -p.z / 1000, p.y / 1000, v.x / 1000, -v.z / 1000, v.y / 1000];
}

function acceleration(position: Vector3) {
  const radius = position.length();
  return position.clone().multiplyScalar(-MU / radius ** 3);
}

// Velocity Verlet propagated backward from the first navigation fix.
function previousOrbit(anchors: Table) {
  const state = anchors.sample(anchors.start, stateVector());
  const rows = [toRow(anchors.start, state)];
  for (let t = anchors.start; t > CORE_SEP;) {
    const limit = t > APOGEE_RAISE ? APOGEE_RAISE : t > PERIGEE_RAISE ? PERIGEE_RAISE : CORE_SEP;
    const next = Math.max(limit, t - 8);
    const step = next - t;
    const before = acceleration(state.position);
    state.position.addScaledVector(state.velocity, step).addScaledVector(before, step ** 2 / 2);
    state.velocity.addScaledVector(before.add(acceleration(state.position)), step / 2);
    t = next;
    rows.push(toRow(t, state));
    if (t === APOGEE_RAISE || t === PERIGEE_RAISE) {
      const semimajorKm = t === APOGEE_RAISE ? 7575 : 7500;
      const speed = 1000 * Math.sqrt(MU_KM * (2 / (state.position.length() / 1000) - 1 / semimajorKm));
      state.velocity.setLength(speed);
      rows.push(toRow(t - 0.001, state));
      t -= 0.001;
    }
  }
  rows.reverse();
  // Keep the reconstructed low orbit above the ellipsoid and honor the press-kit apses.
  const altitude = (time: number) => {
    const blend = (from: number, to: number, start: number, end: number) => {
      const u = Math.max(0, Math.min(1, (time - start) / (end - start)));
      return from + (to - from) * (1 - Math.cos(Math.PI * u)) / 2;
    };
    if (time < PERIGEE_RAISE) {
      // Carry the cutoff-to-separation climb into orbit instead of forcing
      // zero radial velocity at separation. Preserve the prescribed apogee.
      const dt = time - CORE_SEP;
      return blend(162.94, 2223, CORE_SEP, PERIGEE_RAISE)
        + coastClimb * dt * Math.max(0, 1 - dt / 600) ** 2;
    }
    if (time < 6220) return blend(2223, 185, PERIGEE_RAISE, 6220);
    return blend(185, 289, 6220, APOGEE_RAISE);
  };
  const lower = rows.filter((row) => row[0] < APOGEE_RAISE);
  const [, x0, y0, z0, vx0, vy0, vz0] = lower[0];
  const normal = new Vector3(x0, z0, -y0).cross(new Vector3(vx0, vz0, -vy0)).normalize();
  const path = lower.map(([time, x, y, z]) => {
    const position = new Vector3(x, z, -y).normalize();
    const ascentCorrection = 0.145 * Math.exp(-(time - CORE_SEP) / 370);
    position.applyAxisAngle(normal, ascentCorrection);
    const fixed = position.clone().applyQuaternion(earthRotation(time).invert());
    const surface = 1 / Math.sqrt((fixed.x ** 2 + fixed.z ** 2) / EQUATOR ** 2 + fixed.y ** 2 / POLE ** 2);
    return position.multiplyScalar(surface + altitude(time) * 1000);
  });
  const seam = rows[lower.length];
  const target = new Vector3(seam[1], seam[3], -seam[2]).multiplyScalar(1000);
  const correction = target.sub(path[path.length - 1]);
  path.forEach((point, index) => {
    const u = Math.max(0, (lower[index][0] - 6250) / (APOGEE_RAISE - 6250));
    point.addScaledVector(correction, u * u);
  });
  const constrained = lower.map(([time], index) => {
    const a = Math.max(0, index - 1), b = Math.min(lower.length - 1, index + 1);
    const velocity = path[b].clone().sub(path[a]).divideScalar(lower[b][0] - lower[a][0]);
    return toRow(time, { position: path[index], velocity });
  });
  // Bridge the impulsive orbit change over the modeled engine burn. Table
  // interpolation matches both position and velocity at each retained end.
  return new Table([
    ...constrained.filter(([t])=>t<=APOGEE_RAISE-45),
    ...rows.slice(lower.length).filter(([t])=>t>=APOGEE_RAISE+16),
  ].flat());
}

const ascentProfile = [
  [0, 0, 0], [7, 0, 0.143], [56, 0.008, 7.1], [72, 0.014, 13.35],
  [129, 0.043, 45.23], [193, 0.105, 87.2], [300, 0.301, 117],
  [400, 0.579, 137], [CORE_CUTOFF, 0.933, 156.02], [CORE_SEP, 1, 162.94],
];

export class MissionData {
  private readonly cruise: Table;
  private readonly returnPath: Table;
  private readonly orbit: Table;
  private readonly moonPath: Table;
  private readonly sunPath: Table;
  private readonly insertion: StateVector;
  private readonly ascentRotation: Quaternion;
  private readonly groundHeightAtInsertion: number;
  private readonly insertionCorrection = new Vector3();
  private readonly finalProgressRate: number;
  readonly navigationBegins: number;
  readonly entryPredictionBegins: number;

  private constructor(tables: Tables, readonly frames: FrameTrack[] = []) {
    this.cruise = new Table(tables.orion);
    this.returnPath = new Table([...tables.orion.slice(-STRIDE), ...tables.entry]);
    this.orbit = previousOrbit(this.cruise);
    this.moonPath = new Table(tables.moon);
    this.sunPath = new Table(tables.sun);
    this.navigationBegins = this.cruise.start;
    this.entryPredictionBegins = this.cruise.end;
    this.insertion = this.orbit.sample(CORE_SEP, stateVector());

    const { position } = this.insertion;
    const insertionFixed = position.clone().applyQuaternion(earthRotation(CORE_SEP).invert());
    this.ascentRotation = new Quaternion().setFromUnitVectors(padOrigin.clone().normalize(), insertionFixed.clone().normalize());
    this.groundHeightAtInsertion = insertionFixed.length() - padOrigin.length();
    const surfaceVelocity = new Vector3(0, 1, 0).applyQuaternion(earthRotation(CORE_SEP))
      .cross(position).multiplyScalar(7.292115e-5);
    const horizontalSpeed = this.insertion.velocity.clone().sub(surfaceVelocity)
      .projectOnPlane(position.clone().normalize()).length();
    this.finalProgressRate = horizontalSpeed / (insertionFixed.length() * this.ascentRotation.angleTo(new Quaternion()));
    // Match the reconstructed ascent tangent to the first orbital state.
    const slope = position.clone().sub(this.ascentPosition(CORE_SEP - .001, new Vector3())).multiplyScalar(1000);
    this.insertionCorrection.copy(this.insertion.velocity).sub(slope);
  }

  static async load(path = asset("data/artemis-ii.json"), withFrames = true) {
    const [response, frames] = await Promise.all([fetch(path), withFrames ? loadFrames() : []]);
    if (!response.ok) throw new Error('Unable to load flight data.');
    return new MissionData(await response.json() as Tables, frames);
  }

  private ascentPosition(time: number, out: Vector3) {
    const t = Math.max(0, Math.min(time, CORE_SEP));
    const i = ascentProfile.findIndex(([end]) => end > t);
    if (i < 0) return out.copy(this.insertion.position);
    const knot = (index: number) => {
      const row = ascentProfile[index];
      return row[0] === CORE_CUTOFF ? [CORE_CUTOFF, 1 - coastDuration * this.finalProgressRate, row[2]] : row;
    };
    const a = knot(i-1), b = knot(i);
    const u = (t - a[0]) / (b[0] - a[0]);
    const blend = (axis: number) => {
      const before = knot(Math.max(0, i - 2)), after = knot(Math.min(ascentProfile.length - 1, i + 1));
      const coastSlope = axis === 1 ? this.finalProgressRate : coastClimb;
      const left = a[0] === CORE_CUTOFF ? coastSlope : i === 1 ? 0 : (b[axis] - before[axis]) / (b[0] - before[0]);
      const right = b[0] >= CORE_CUTOFF ? coastSlope : (after[axis] - a[axis]) / (after[0] - a[0]);
      const duration = b[0] - a[0];
      return (2 * u ** 3 - 3 * u ** 2 + 1) * a[axis] + (u ** 3 - 2 * u ** 2 + u) * left * duration
        + (-2 * u ** 3 + 3 * u ** 2) * b[axis] + (u ** 3 - u ** 2) * right * duration;
    };
    const progress = Math.max(0, blend(1));
    const height = Math.max(0, blend(2) * 1000) + progress * (this.groundHeightAtInsertion - 162_940);
    const offset = (PAD.deck + STACK_REFERENCE) * (1 - progress);
    return out.copy(padOrigin).addScaledVector(padUp, offset).setLength(padOrigin.length() + offset + height)
      .applyQuaternion(new Quaternion().slerp(this.ascentRotation, progress))
      .applyQuaternion(earthRotation(t))
      .addScaledVector(this.insertionCorrection, (t - CORE_SEP) * Math.max(0, 1 + (t - CORE_SEP) / 30) ** 2);
  }

  orion(time: number, out = stateVector()) {
    if (time < CORE_SEP) {
      this.ascentPosition(time, out.position);
      const start = Math.max(0, time - .01), end = Math.min(CORE_SEP, time + .01);
      this.ascentPosition(end, out.velocity);
      out.velocity.sub(this.ascentPosition(start, new Vector3())).divideScalar(end - start);
      return out;
    }
    if (time < this.navigationBegins) return this.orbit.sample(time, out);
    if (time <= this.entryPredictionBegins) return this.cruise.sample(time, out);
    return this.returnPath.sample(Math.min(time, SPLASHDOWN), out);
  }

  moon(time: number, out = stateVector()) { return this.moonPath.sample(time, out); }
  sun(time: number, out = stateVector()) { return this.sunPath.sample(time, out); }

  provenance(time: number) {
    if (time < this.navigationBegins) return 'Reconstruction · NASA flight profile';
    if (time <= this.entryPredictionBegins) return 'Ephemeris · NASA/JPL Horizons';
    return 'Entry prediction · NASA/JSC';
  }
}
