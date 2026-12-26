import * as T from 'three';
import {MissionData} from '../mission/artemis/2/src/mission/ephemeris';
import {earthRotation, EQUATOR, MOON_RADIUS} from '../mission/artemis/2/src/mission/coordinates';
import {ICPS_SEP, TLI, FLYBY, ENTRY, SPLASHDOWN} from '../mission/artemis/2/src/mission/timeline';

const {lerp,smoothstep}=T.MathUtils;
export async function flightTour(scene:T.Scene,base:string) {
  const data=await MissionData.load(base+'data/artemis-ii.json',false);
  const sections=[...document.querySelectorAll<HTMLElement>('.story section')];
  const track=new T.Group();
  scene.add(track);
  const times=[0,0,180,ICPS_SEP,TLI+96000,FLYBY,SPLASHDOWN];
  const stops=[0,...sections.map(()=>0)];
  function measure(){
    sections.forEach((s,i)=>stops[i+1]=s.getBoundingClientRect().top+scrollY+s.offsetHeight/2-innerHeight/2);
  }
  new ResizeObserver(measure).observe(document.body);
  measure();
  const segments=[0,500,ICPS_SEP,TLI,FLYBY-12000,FLYBY,FLYBY+12000,ENTRY,SPLASHDOWN].slice(1).map((end,i,ends)=>{
    const start=ends[i-1]??0;
    const points=Array.from({length:401},(_,j)=>data.orion(lerp(start,end,j/400)).position);
    const line=new T.Line(new T.BufferGeometry().setFromPoints(points),
      new T.LineBasicMaterial({color:end<=FLYBY?0xffb476:0x91ceff,transparent:true}));
    track.add(line);
    return {start,end,line};
  });
  const marker=new T.Mesh(new T.SphereGeometry(1,20,16),new T.MeshBasicMaterial({color:0xffffff}));
  track.add(marker);
  const view=new T.PerspectiveCamera();
  const north=new T.Vector3(.12,1,.28).normalize();
  return (pageY:number,camera:T.PerspectiveCamera,moon:T.Mesh,ship:T.Group,rotation:T.Quaternion,light:T.Vector3)=>{
    const next=stops.findIndex(y=>y>=pageY);
    const i=next<0 ? stops.length-1 : Math.max(1,next);
    const u=smoothstep(pageY,stops[i-1],stops[i]);
    const blend=smoothstep(pageY,0,stops[1]);
    let t=lerp(times[i-1],times[i],u);
    if(i===6) t=u<.8?lerp(FLYBY,ENTRY,u/.8):lerp(ENTRY,SPLASHDOWN,(u-.8)*5);
    const pos=data.orion(t).position;
    const lunar=data.moon(t).position;
    const altitude=pos.length()-EQUATOR;
    const approach=smoothstep(pos.distanceTo(lunar),7e6,100e6);
    const distance=lerp(20e6/Math.min(1,camera.aspect),Math.min(190e6,17e6+altitude*.95),approach);
    const direction=north.clone().addScaledVector(pos.clone().normalize(),1.7*(1-smoothstep(altitude,0,45e6))).normalize();
    const focus=pos.clone().lerp(lunar,.5*(1-smoothstep(pos.distanceTo(lunar),9e6,35e6)));
    view.position.copy(focus).addScaledVector(direction,distance);
    view.up.set(0,0,-1);
    view.lookAt(focus);
    camera.position.lerp(view.position,blend);
    camera.quaternion.slerp(view.quaternion,blend);
    moon.position.lerp(lunar,blend);
    moon.scale.lerp(new T.Vector3().setScalar(MOON_RADIUS/7.6),blend);
    ship.scale.multiplyScalar(1-blend);
    ship.visible=blend<.999;
    rotation.slerp(earthRotation(t),blend);
    light.lerp(data.sun(t).position.normalize(),blend).normalize();
    track.visible=blend>.98;
    marker.position.copy(pos);
    marker.scale.setScalar(distance*.005);
    for(const {start,end,line} of segments){
      line.geometry.setDrawRange(0,1+Math.floor(400*T.MathUtils.clamp((t-start)/(end-start),0,1)));
    }
    return t;
  };
}
