import { ICPS_SEP } from './timeline';
import { MathUtils, Quaternion, Vector3 } from 'three';
import { asset } from './coordinates';

// Five little-endian floats per record: MET seconds and scene quaternion xyzw.
export class FrameTrack {
  constructor(private rows = new Float32Array(), private maxStep=48) {}
  // First CK record is already partway through the pitch-over. Extend the
  // measured turn back to a stationary pre-release attitude, then blend in.
  spacecraft(t:number) {
    const start=this.rows[0];
    if (!start || t>=start || t<ICPS_SEP-180) return this.sample(t);
    const first=this.read(0);
    const end=this.sample(start+64)!.q;
    const before=end.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI));
    const u=MathUtils.clamp((t-ICPS_SEP-45)/(start-ICPS_SEP-45),0,1);
    const q=before.slerp(first,u*u*(2-u));
    return {q,weight:MathUtils.smoothstep(t,ICPS_SEP-180,ICPS_SEP-60),rate:null,source:'Estimated turn'};
  }
  private read(i:number) { return new Quaternion().fromArray(this.rows,i+1).normalize(); }
  sample(t:number) {
    const a=this.rows;
    if (!a.length) return;
    const last=a.length-5;
    let lo=0, hi=last;
    while (hi-lo>5) {
      const mid=5*Math.floor((hi+lo)/10);
      if (a[mid]<=t) lo=mid;
      else hi=mid;
    }
    const dt=a[hi]-a[lo];
    const outside=Math.max(a[0]-t,t-a[last],0);
    const gap=dt>this.maxStep && t>a[lo] && t<a[hi];
    const weight=1-MathUtils.smoothstep(outside,0,60);
    if (!weight) return;
    const start=this.read(lo), end=this.read(hi);
    const rate=outside || gap ? null : MathUtils.radToDeg(start.angleTo(end))/dt;
    const q=start.slerp(end,MathUtils.clamp((t-a[lo])/dt,0,1));
    return {q,weight,rate,source:outside ? 'Transition' : gap ? 'Gap · SLERP' : 'NAIF CK'};
  }
}

export async function loadFrames() {
  return Promise.all(['attitude','wing1','wing2','wing3','wing4'].map(async name=>{
    try {
      const response=await fetch(asset('data/'+name+'.bin'));
      if (!response.ok) throw Error(name);
      const bytes=await response.arrayBuffer();
      if (bytes.byteLength<40 || bytes.byteLength%20) throw Error(name);
      return new FrameTrack(new Float32Array(bytes),name==='attitude' ? 48 : 160);
    } catch { console.warn('Using reconstructed motion for '+name); return new FrameTrack(); }
  }));
}

// Structural (X,Y,Z) maps to model (-Y,-X,-Z). Viewed from the nose,
// SAW1 is on the +X, -Z side, then SAW2, SAW3 and SAW4 clockwise.
export function wingTransform(radial:Vector3, tracks:FrameTrack[], t:number) {
  const index=radial.x>0 ? (radial.z<0 ? 1 : 2) : (radial.z>0 ? 3 : 4);
  const sample=tracks[index]?.sample(t);
  if (!sample) return;
  const rest=new Quaternion().setFromUnitVectors(new Vector3(1,0,0),radial);
  return new Quaternion().slerp(sample.q.multiply(rest.invert()),sample.weight);
}
