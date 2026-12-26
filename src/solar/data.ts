import {Body, HelioVector, RotationAxis, RotateVector, Rotation_EQJ_ECL, type Vector} from 'astronomy-engine';
import * as T from 'three';

export const AU=149597870.7;
export const day=86400000;
export const bodies=[
  [Body.Sun,695700,0,'sun','#ffbf70'],
  [Body.Mercury,2439.4,87.969,'mercury','#ccc2b6'],
  [Body.Venus,6051.8,224.701,'venus_atmosphere','#efd3a7'],
  [Body.Earth,6378.137,365.256,'earth_daymap','#7ebdff'],
  [Body.Moon,1737.4,27.32166,'moon','#e3e3e3'],
  [Body.Mars,3396.2,686.98,'mars','#f99775'],
  [Body.Jupiter,71492,4332.59,'jupiter','#efc096'],
  [Body.Saturn,60268,10759.22,'saturn','#ffe1a1'],
  [Body.Uranus,25559,30685.4,'uranus','#8de5e7'],
  [Body.Neptune,24764,60189,'neptune','#699cff']
] as const;
const frame=Rotation_EQJ_ECL();
function transform(v:Vector){
  const p=RotateVector(frame,v);
  return new T.Vector3(p.x,p.z,-p.y);
}
export function position(body:Body,date:Date){
  return transform(HelioVector(body,date));
}
export function orient(group:T.Group,body:Body,date:Date){
  const axis=RotationAxis(body,date);
  const y=transform(axis.north).normalize();
  const x=transformAxis().cross(y).normalize().applyAxisAngle(y,(axis.spin%360)*Math.PI/180);
  group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)));
}
function transformAxis(){
  const m=frame.rot[2];
  return new T.Vector3(m[0],m[2],-m[1]);
}
// Compress only the scroll illustration. The explorer uses AU throughout.
export function diagram(p:T.Vector3){
  return p.setLength(Math.pow(p.length(),.55));
}
export function orbit(body:Body,period:number,epoch:number,preview=false){
  const points=[];
  for(let i=0;i<=256;i++){
    const date=new Date(epoch+period*day*(i/256-.5));
    const p=position(body,date);
    if(body===Body.Moon)p.sub(position(Body.Earth,date));
    points.push(preview ? diagram(p).multiplyScalar(body===Body.Moon?4:1) : p);
  }
  return new T.BufferGeometry().setFromPoints(points);
}
