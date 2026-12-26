import { Matrix4, Quaternion, Vector3 } from 'three';
import { LAUNCH_UTC } from './timeline';

export const EQUATOR = 6_378_137;
export const POLE = 6_356_752.314;
export const MOON_RADIUS = 1_737_400;
export const PAD = { latitude: 28.62711233, longitude: -80.62101503, deck: 14.3 };
export const DEG = Math.PI / 180;
const spin = new Vector3(0, 1, 0);
const e2 = 1 - (POLE / EQUATOR) ** 2;

export function earthRotation(time: number, out = new Quaternion()) {
  const jd = (LAUNCH_UTC + time * 1000) / 86_400_000 + 2440587.5;
  const days = jd - 2451545;
  const t = days / 36525;
  const gmst = (280.46061837 + 360.98564736629 * days + 0.000387933 * t ** 2 - t ** 3 / 38710000) % 360;
  const zeta = (2306.2181 * t + 0.30188 * t ** 2) / 3600;
  const z = (2306.2181 * t + 1.09468 * t ** 2) / 3600;
  const theta = (2004.3109 * t - 0.42665 * t ** 2) / 3600;
  return out.setFromAxisAngle(spin, -zeta * DEG)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, -1), theta * DEG))
    .multiply(new Quaternion().setFromAxisAngle(spin, (gmst - z) * DEG));
}

export function ecef(latitude: number, longitude: number, height = 0, out = new Vector3()) {
  const lat = latitude * DEG, lon = longitude * DEG;
  const n = EQUATOR / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  return out.set(
    (n + height) * Math.cos(lat) * Math.cos(lon),
    (n * (1 - e2) + height) * Math.sin(lat),
    -(n + height) * Math.cos(lat) * Math.sin(lon),
  );
}

export function earthAltitude(position: Vector3, time: number) {
  const fixed = position.clone().applyQuaternion(earthRotation(time).invert());
  return geographic(fixed).height;
}

export function geographic(fixed: Vector3) {
  const horizontal = Math.hypot(fixed.x, fixed.z);
  const beta = Math.atan2(fixed.y * EQUATOR, horizontal * POLE);
  const latitude = Math.atan2(fixed.y + e2 * EQUATOR ** 2 / POLE * Math.sin(beta) ** 3,
    horizontal - e2 * EQUATOR * Math.cos(beta) ** 3);
  const height = horizontal * Math.cos(latitude) + fixed.y * Math.sin(latitude)
    - EQUATOR * Math.sqrt(1 - e2 * Math.sin(latitude) ** 2);
  return { latitude: latitude / DEG, longitude: Math.atan2(-fixed.z, fixed.x) / DEG, height };
}

export const padOrigin = ecef(PAD.latitude, PAD.longitude);
export const padFrame = localFrame(PAD.latitude, PAD.longitude);

export function localFrame(latitude: number, longitude: number) {
  const lat = latitude * DEG, lon = longitude * DEG;
  const east = new Vector3(-Math.sin(lon), 0, -Math.cos(lon));
  const up = new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
  const south = east.clone().cross(up);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(east, up, south));
}

const assets = typeof document === 'undefined' ? './public/' : '../public/';
export const asset = (path: string) => assets + path;
