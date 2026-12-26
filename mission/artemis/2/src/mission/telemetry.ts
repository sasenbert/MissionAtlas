import { MathUtils, Vector3 } from 'three';
import { earthRotation, geographic, MOON_RADIUS, EQUATOR, DEG } from './coordinates';
import type { MissionData } from './ephemeris';
import { AOS, burns, ARRAY_DEPLOY, CONTACT, CORE_SEP, DROGUES, ECLIPSE, ENTRY, ICPS_SEP, LAUNCH_UTC,
  LOS, MAINS, OBSERVE, PLASMA, SERVICE_SEP, SPLASHDOWN, SUNRISE, THERMAL } from './timeline';

export const utcClock = (t: number) => new Date(LAUNCH_UTC + 1000*t).toISOString().slice(11,19);
export function linkAt(t: number) {
  if (t >= LOS && t < AOS) return { reason: 'Lunar occultation', start: LOS, end: AOS };
  if (t >= PLASMA && t < CONTACT) return { reason: 'Entry plasma · estimate', start: PLASMA, end: CONTACT };
  return null;
}

export function vehicleMode(t: number) {
  if (t < CORE_SEP) return 'SLS ascent';
  if (t < ICPS_SEP) return 'ICPS attached';
  if (t >= SPLASHDOWN) return 'Splashdown';
  if (t >= MAINS) return 'Main chutes';
  if (t >= DROGUES) return 'Drogues';
  if (t >= ENTRY) return 'Guided entry';
  if (t >= SERVICE_SEP) return 'Crew module';
  if (t >= OBSERVE && t < AOS) return 'Lunar viewing';
  if (t >= AOS && t < THERMAL) return 'Earth viewing';
  if (t >= THERMAL && t < ECLIPSE-216) return 'Thermal recovery';
  if (t >= ECLIPSE-216 && t < SUNRISE+600) return 'Eclipse viewing';
  return 'Orion + ESM';
}

// Apparent angular radii and disc overlap as viewed from the spacecraft.
export function sunlight(observer: Vector3, moon: Vector3, sun: Vector3) {
  const ray = sun.clone().sub(observer);
  const a = Math.asin(695700000 / ray.length());
  let light = 1;
  for (const [body,radius] of [[observer.clone().negate(),EQUATOR],[moon.clone().sub(observer),MOON_RADIUS]] as const) {
    const b = Math.asin(Math.min(1,radius/body.length()));
    const d = ray.angleTo(body);
    if (d>=a+b) continue;
    if (d<=Math.abs(a-b)) return Math.max(0,1-(b*b)/(a*a));
    const arc = (x:number,y:number) => Math.acos(MathUtils.clamp((d*d+x*x-y*y)/(2*d*x),-1,1));
    const overlap = a*a*arc(a,b) + b*b*arc(b,a)
      - .5*Math.sqrt(Math.max(0,(-d+a+b)*(d+a-b)*(d-a+b)*(d+a+b)));
    light = Math.min(light,MathUtils.clamp(1-overlap/(Math.PI*a*a),0,1));
  }
  return light;
}

export function sampleFlight(data: MissionData, time: number) {
  const { position:p, velocity:v } = data.orion(time);
  const moon = data.moon(time);
  const delta = p.clone().sub(moon.position);
  const attitude=data.frames[0]?.spacecraft(time);
  const localMoon=attitude?.weight===1
    ? delta.clone().negate().applyQuaternion(attitude.q.clone().invert()) : null;
  const geo = geographic(p.clone().applyQuaternion(earthRotation(time).invert()));
  const distance = p.length();
  const radial = v.dot(p)/distance;
  const rotating = v.clone().sub(new Vector3(0,7.292115e-5,0).cross(p));
  const light = sunlight(p,moon.position,data.sun(time).position);
  const wings = time >= SERVICE_SEP ? 'Separated' : time < ARRAY_DEPLOY ? 'Stowed'
    : time < ARRAY_DEPLOY+140 ? 'Deploying' : 'Extended';
  const power = time >= SERVICE_SEP || time < ARRAY_DEPLOY+140 || light < .01 ? 'Battery' : 'Solar';
  const burn = burns.find(b=>time >= b.start && time < b.start+b.seconds);
  const nextBurn = burns.find(b=>time < b.start);
  // One-second mean specific force. Do not differentiate the early impulse
  // model or splice this estimate across the final splashdown state.
  let load: number | null = null;
  if (time >= ENTRY+1 && time < SPLASHDOWN-1) {
    const dv = data.orion(time+.5).velocity.sub(data.orion(time-.5).velocity);
    load = dv.addScaledVector(p,3.986004418e14/distance**3).length()/9.80665;
  }
  return {
    load, burn, nextBurn, time, p, v, geo, light, wings, power, link:linkAt(time), mode:vehicleMode(time),
    altitude:Math.max(0,geo.height/1000), speed:v.length()/1000,
    relative:time>=SPLASHDOWN ? 0 : rotating.length()/1000, radial:radial/1000,
    pathAngle:Math.asin(MathUtils.clamp(radial/Math.max(1,v.length()),-1,1))/DEG,
    lunar:(delta.length()-MOON_RADIUS)/1000, moonRate:v.clone().sub(moon.velocity).dot(delta.normalize())/1000,
    lunarSize:2*Math.asin(MOON_RADIUS/p.distanceTo(moon.position))/DEG,
    range:distance/1000, delay:distance/299792458,
    earthGravity:3.986004418e14/distance**2, moonGravity:4.90487e12/p.distanceToSquared(moon.position),
    attitude, lunarOffsets:localMoon ? [
      localMoon.angleTo(new Vector3(.119824,.687279,-.716443))/DEG,
      localMoon.angleTo(new Vector3(-.119831,.687320,-.716402))/DEG,
    ] : null,
    source:data.provenance(time),
  };
}
export type FlightSample = ReturnType<typeof sampleFlight>;
