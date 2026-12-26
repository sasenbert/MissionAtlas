import { flightDisplay } from './flightDisplay';
import * as T from 'three';
import type { MissionData } from '../mission/ephemeris';
import { sampleFlight, utcClock } from '../mission/telemetry';
import { events, SPLASHDOWN } from '../mission/timeline';
import { box, paint } from './geometry';

export function instruments(room: T.Group) {
  const panel = new T.Group();
  panel.position.set(0,-.088,-1.18);
  panel.rotation.x = -.21;
  room.add(panel);
  const graphite = paint(0x161b23,.24), metal = paint(0x92979c,.45);
  const ivory = paint(0xe4ddca), black = paint(0x090c13);
  box(panel,[1.78,.65,.16],[0,0,0],graphite);
  const pages = [0,1,2];
  const roles = ['CDR','SHARED','PLT'];
  const labels = ['PFD','SYS','NAV','E-PROC','COM','BURN','C&W'];
  const indicators = [0,1,2].map(i=>{
    const lamp = new T.MeshBasicMaterial({color:0x55ffe0});
    box(panel,[.049,.011,.014],[(i-1)*.567+.214,.214,.117],lamp);
    return lamp;
  });
  const screens = pages.map((_,i) => {
    const x = (i-1)*.567;
    box(panel,[.544,.43,.042],[x,.018,.093],black);
    for (let j=-4;j<=4;j++) {
      const col = x+j*.057;
      box(panel,[.037,.018,.017],[col,-.181,.119],metal);
      box(panel,[.034,.041,.016],[col,.267,.091],black);
      box(panel,[.01,.028,.023],[col,.27,.11],ivory).rotation.x = j%3 ? .38 : -.38;
      box(panel,[.037,.048,.03],[col,-.257,.098],j===-4 ? ivory : black);
      box(panel,[.024,.005,.005],[col,-.253,.115],metal);
    }
    const canvas = document.createElement('canvas');
    canvas.width=640;
    canvas.height=480;
    const ctx = canvas.getContext('2d')!;
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    const display = new T.Mesh(new T.PlaneGeometry(.4602,.354),new T.MeshBasicMaterial({map}));
    display.position.set(x,.023,.116);
    panel.add(display);
    return {map,ctx,display};
  });
  let tick = -1;
  const refresh = [-1,-1,-1];
  function cycle(index:number) {
    pages[index]=(pages[index]+1)%labels.length;
    tick=-1; refresh[index]=-1;
  }
  function select(ray: T.Raycaster) {
    for (const [i,screen] of screens.entries()) {
      const uv=ray.intersectObject(screen.display,false)[0]?.uv;
      if (!uv) continue;
      if (uv.y<.14) {
        pages[i]=Math.min(labels.length-1,Math.floor(uv.x*labels.length));
        refresh[i]=tick=-1;
      } else cycle(i);
      return;
    }
  }
  function update(time:number, mission:MissionData, attitude:T.Quaternion) {
    if (Math.floor(time*10)===tick) return;
    tick=Math.floor(time*10);
    const s = sampleFlight(mission,time);
    const utc = utcClock(time);
    const next = events.find(event=>event.time>time);
    const radio = s.link ? 'LOS' : 'CONTACT';
    const current=events.findLast(event=>event.time<=time);
    const data = [
      [['EARTH ALT',s.altitude.toFixed(1)+' KM'],['VELOCITY',s.speed.toFixed(3)+' KM/S'],['PATH ANGLE',s.pathAngle.toFixed(2)+'°']],
      [['LINK',radio],['POWER',s.power.toUpperCase()],['ARRAYS',s.wings.toUpperCase()]],
      [['MOON ALT',s.lunar.toFixed(1)+' KM'],['MOON RATE',s.moonRate.toFixed(3)+' KM/S'],['MOON SIZE',s.lunarSize.toFixed(2)+'°']],
      [['ACTIVE',current?.name ?? 'Liftoff'],['NEXT',next?.name ?? 'Complete'],['IN',next ? Math.ceil(next.time-time)+' S' : 'COMPLETE']],
      [['EARTH',s.range.toFixed(1)+' KM'],['DELAY',(s.delay*1000).toFixed(1)+' MS'],['AOS',s.link ? utcClock(s.link.end) : 'LINK UP']],
      [['MANEUVER',s.burn?.name ?? s.nextBurn?.name ?? 'COMPLETE'],['FIRING',s.burn ? 'YES' : 'NO'],['ENTRY LOAD',s.load===null ? '—' : s.load.toFixed(2)+' G']],
      [['VOICE',s.link?'LOS':'CONTACT'],['POWER',s.power.toUpperCase()],['TRACK',s.attitude?.source ?? 'MODEL']],
    ];
    indicators[0].color.setHex(s.burn ? 0xffc56a : 0x66ccff);
    indicators[1].color.setHex(s.link ? 0xff932d : 0x45ffab).multiplyScalar(2);
    indicators[2].color.setHex(s.power==='Solar' ? 0x75ffbc : 0x87bfff);
    screens.forEach(({ctx,map},i)=>{
      const p=pages[i];
      const key=Math.floor(time*(p===0 ? 10 : 4));
      if(refresh[i]===key) return;
      refresh[i]=key;
      ctx.fillStyle='#030a10';
      ctx.fillRect(0,0,640,480);
      ctx.fillStyle='#17334a';
      ctx.fillRect(0,0,640,64);
      ctx.font='bold 32px monospace';
      ctx.fillStyle='#eef7ff';
      ctx.fillText('DU'+(i+1)+' '+roles[i]+' / '+labels[p],20,43,430);
      ctx.font='26px monospace';
      ctx.fillStyle='#87dbff';
      ctx.fillText(utc,480,42);
      if (p===0) flightDisplay(ctx,s,attitude);
      else data[p].forEach(([name,value],row)=>{
        const y=135+row*82;
        ctx.fillStyle='#95bbcf';
        ctx.font='30px monospace';
        ctx.fillText(name,24,y);
        ctx.fillStyle=value==='LOS' ? '#ffae55' : '#a1ffd7';
        ctx.font='bold 36px monospace';
        ctx.textAlign='right';
        ctx.fillText(value,616,y,343);
        ctx.textAlign='left';
        ctx.fillStyle='#223d50';
        ctx.fillRect(24,y+18,592,2);
      });
      ctx.fillStyle='#f6cc78';
      ctx.font='27px monospace';
      const note = p===2 && s.lunarOffsets ? 'MOON OFFSET  -Y '+s.lunarOffsets[0].toFixed(1)+'°  +Y '+s.lunarOffsets[1].toFixed(1)+'°' : p===6 ? (s.link?.reason.toUpperCase() ?? "SIM / NO LINK ALERT") : p===1 ? 'SIM  /  '+s.mode.toUpperCase() : p===4 ? (s.link?.reason.toUpperCase() ?? 'EARTH LINK') :
        next?.name.toUpperCase() ?? 'SPLASHDOWN';
      if (p!==0) ctx.fillText(note,24,381,592);
      ctx.fillStyle='#33516b';
      ctx.fillRect(24,404,592,8);
      ctx.fillStyle='#89e9ff';
      ctx.fillRect(24,404,592*time/SPLASHDOWN,8);
      ctx.font='20px monospace';
      labels.forEach((name,j)=>{
        ctx.fillStyle = j===p ? '#f6cc78' : '#81a4b9';
        ctx.fillText(name,12+640*j/labels.length,458,78);
      });
      map.needsUpdate=true;
    });
  }
  return {cycle,update,select};
}
