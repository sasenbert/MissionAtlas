import type { Quaternion } from 'three';
import type { FlightSample } from '../mission/telemetry';
import { ENTRY } from '../mission/timeline';

// Local vertical in capsule coordinates. Reference the heat shield on entry.
export function flightDisplay(c: CanvasRenderingContext2D,s:FlightSample,attitude:Quaternion) {
  const up=s.p.clone().normalize().applyQuaternion(attitude.clone().invert());
  const sign=s.time>=ENTRY ? -1 : 1;
  const pitch=Math.asin(Math.min(1,Math.max(-1,sign*up.y)))*180/Math.PI;
  const bank=Math.atan2(up.x,sign*up.z);
  c.save();
  c.translate(320,210);
  c.textAlign='center';
  c.font='bold 20px monospace';
  c.save();
  c.beginPath();
  c.arc(0,0,126,0,Math.PI*2);
  c.clip();
  c.fillStyle='#17558e';
  c.fillRect(-130,-130,260,260);
  c.rotate(bank);
  c.translate(0,pitch*3);
  c.fillStyle='#70432e';
  c.fillRect(-160,0,320,450);
  c.fillStyle='#ffffff';
  for(let degree=-90;degree<=90;degree+=5){
    const y=-degree*3;
    const w=degree===0 ? 150 : degree%10===0 ? 38 : 17;
    c.fillRect(-w,y,2*w,2);
    if(w===38) c.fillText(String(Math.abs(degree)),64,y+6);
  }
  c.restore();
  c.strokeStyle='#ff76e9';
  c.lineWidth=5;
  c.beginPath();
  for(const [x,y] of [[-90,0],[-38,0],[-22,16],[0,0],[22,16],[38,0],[90,0]]) c.lineTo(x,y);
  c.stroke();
  for(const side of [-1,1]){
    const x=side*231;
    const v=side<0 ? s.relative : s.altitude;
    const step=side<0 ? .1 : Math.max(1,10**Math.floor(Math.log10(Math.max(1,v/10))));
    c.fillStyle='#102232';
    c.fillRect(x-79,-119,158,238);
    c.fillStyle='#9ecde8';
    c.fillText(side<0?'V ECEF km/s':'ALT km',x,-92);
    for(let i=-2;i<=2;i++){
      const n=Math.floor(v/step)+i, y=(v/step-n)*38;
      if(n>=0 && Math.abs(y)<82) c.fillText((n*step).toFixed(side<0?1:0),x,y+6);
    }
    c.fillStyle='#02080d';
    c.fillRect(x-78,-21,156,42);
    c.fillStyle='#76ffb9';
    c.font='bold 29px monospace';
    c.fillText(v.toFixed(side<0?3:1),x,10,150);
    c.font='bold 20px monospace';
  }
  c.fillStyle='#a1ffd7';
  c.fillText('FPA '+s.pathAngle.toFixed(1)+'°',-227,113);
  c.fillText(s.load===null?'COAST':s.load.toFixed(2)+' G',227,113);
  c.fillText((sign<0?'SHIELD':'NOSE')+'   PITCH '+pitch.toFixed(1)+'°   BANK '+(bank*180/Math.PI).toFixed(1)+'°',0,166);
  c.restore();
}
