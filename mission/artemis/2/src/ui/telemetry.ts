import {mountIcons} from '../../../../../src/icons';
import './telemetry.css';
import type { MissionData } from '../mission/ephemeris';
import { linkAt, sampleFlight, utcClock, type FlightSample } from '../mission/telemetry';
import { AOS, CONTACT, LOS, PLASMA, events } from '../mission/timeline';

const metrics = [
  ['altitude','Earth altitude','km','#7dbcff'], ['speed','Inertial speed','km/s','#ffba7d'],
  ['lunar','Lunar altitude','km','#c3acff'], ['radial','Earth range rate','km/s','#6cd9be'],
  ['light','Solar disc visible','%','#f0cc69'],
] as const;
const format = (n:number, decimals=2) => n.toLocaleString('en-US',{maximumFractionDigits:decimals,minimumFractionDigits:decimals});
const countdown = (n:number) => Math.floor(n/60)+'m '+String(Math.floor(n%60)).padStart(2,'0')+'s';

export function telemetryPanel(data: MissionData, seek: (time:number)=>void) {
  const panel = document.querySelector<HTMLElement>('#flight-data')!;
  const button = document.querySelector<HTMLButtonElement>('#flight-toggle')!;
  const badge = document.querySelector<HTMLElement>('#link-status')!;
  panel.innerHTML = `
    <div class="fd-head"><h2>Flight data</h2><button aria-label="Close flight data" data-icon="X"></button></div>
    <div class="fd-tools"><select aria-label="Telemetry feed"><option>Onboard</option><option>Ground</option></select>
    <select aria-label="Graph history"><option value="600">10 min</option><option value="3600" selected>1 hour</option><option value="21600">6 hours</option><option value="86400">24 hours</option></select></div>
    <section class="fd-link"></section>
    <p class="fd-source"></p>
    <div class="fd-plots">${metrics.map(([,label,unit,color])=>`
      <figure style="--trace:${color}"><figcaption>${label}<strong></strong><small>${unit}</small></figcaption>
      <svg viewBox="0 0 300 44" preserveAspectRatio="none" aria-label="${label} history"><path/></svg>
      <div><small></small><small></small></div></figure>`).join('')}</div>
    <section class="fd-values"></section>
    <details><summary>Reference frames &amp; limits</summary><p>Earth-centred ICRF vectors. Latitude and longitude use a rotating WGS84 ellipsoid. Delay is one way to Earth's centre. Gravity uses point masses. Power and radio states are simulations. No measured cabin pressure, temperature or battery charge is available here.</p></details>
    <h3>Radio events · UTC</h3><div class="fd-jumps"></div>`;
  mountIcons(panel);
  const [feed,history] = panel.querySelectorAll('select');
  const charts = [...panel.querySelectorAll('figure')];
  const status = panel.querySelector<HTMLElement>('.fd-link')!;
  const values = panel.querySelector<HTMLElement>('.fd-values')!;
  let latest = 0, lastPlot = '';
  function toggle(open:boolean) {
    if(!open && panel.contains(document.activeElement))button.focus({preventScroll:true});
    panel.hidden = !open;
    button.setAttribute('aria-expanded',String(open));
    if (open) { panel.scrollTop=0; update(latest); panel.querySelector("button")!.focus({preventScroll:true}); }
  }
  button.onclick = () => { document.getElementById('mission-toggle')!.setAttribute('aria-expanded','false');
    document.getElementById('mission-panel')!.hidden=true; toggle(!!panel.hidden); };
  panel.querySelector('button')!.onclick = ()=>toggle(false);
  document.getElementById('mission-toggle')!.addEventListener('click',()=>toggle(false));
  window.addEventListener('keydown',e=>{ if(e.key==='Escape') toggle(false); });
  feed.onchange = history.onchange = ()=>update(latest);
  for (const t of [LOS,AOS,PLASMA,CONTACT]) {
    const b = document.createElement('button');
    b.textContent = utcClock(t)+'   '+events.find(e=>e.time===t)!.name;
    b.onclick = ()=>seek(t);
    panel.querySelector('.fd-jumps')!.append(b);
  }
  function plots(t:number,ground:boolean) {
    const span = Number(history.value);
    const key = [span,ground,Math.floor(t/Math.min(3,span/300)),!!linkAt(t)].join('/');
    if (lastPlot===key) return;
    lastPlot=key;
    const start = Math.max(0,t-span);
    const samples = Array.from({length:91},(_,i)=>{
      const time = start+(t-start)*i/90;
      return ground && linkAt(time) ? null : sampleFlight(data,time);
    });
    metrics.forEach(([key],k)=>{
      const chart=charts[k], path=chart.querySelector('path')!;
      const series = samples.flatMap(s=>s ? [s[key]*(key==='light'?100:1)] : []);
      if (!series.length) { path.removeAttribute('d'); chart.querySelector('div')!.textContent='No packets'; return; }
      const min=Math.min(...series),max=Math.max(...series);
      let line='';
      samples.forEach((s,i)=>{
        if (!s) return;
        const y = max===min ? 22 : 41-38*(s[key]*(key==='light'?100:1)-min)/(max-min);
        const prev = samples[i-1];
        const gap = ground && prev && [LOS,PLASMA].some(start=>prev.time < start && s.time >= start);
        line+=(prev && !gap ? 'L':'M')+(i*300/90).toFixed(1)+' '+y.toFixed(1);
      });
      path.setAttribute('d',line);
      chart.querySelector('div')!.innerHTML='<small>'+utcClock(start)+'</small><small>'+format(min,2)+' – '+format(max,2)+'</small><small>'+utcClock(t)+'</small>';
    });
  }
  function rows(s: FlightSample) {
    const vector = (v:FlightSample['p'])=>[v.x,-v.z,v.y].map(x=>format(x/1000,3)).join('  /  ');
    const sections = {
      'Navigation · computed':[
        ['Latitude',format(s.geo.latitude,4)+'°'],['Longitude',format(s.geo.longitude,4)+'°'],
        ['Earth-fixed speed',format(s.relative,3)+' km/s'],['Flight path angle',format(s.pathAngle)+'°'],
        ['Lunar range rate',format(s.moonRate,3)+' km/s'],['Moon apparent size',format(s.lunarSize,3)+'°'],
        ['Earth gravity',s.earthGravity.toPrecision(4)+' m/s²'],['Moon gravity',s.moonGravity.toPrecision(4)+' m/s²'],
        ['One-way light time',format(s.delay*1000,1)+' ms']],
      'Orientation · scene frame':[
        ['Source',s.attitude?.source ?? 'Reconstructed'],
        ['Moon offset · −Y',s.lunarOffsets ? format(s.lunarOffsets[0],1)+'°' : '—'],
        ['Moon offset · +Y',s.lunarOffsets ? format(s.lunarOffsets[1],1)+'°' : '—'],
        ['Mean angular rate',s.attitude?.rate == null ? '—' : format(s.attitude.rate,3)+'°/s'],
        ...(['x','y','z','w'] as const).map(key=>['q'+key,s.attitude?.weight===1 ? s.attitude.q[key].toFixed(5) : '—'])],
      'Systems · simulated':[['Configuration',s.mode],['Solar wings',s.wings],['Sun visible',format(s.light*100,1)+'%'],['Power source',s.power]],
      'Maneuvers · reference':[
        ['Burn status',s.burn ? 'Firing' : 'Coast / other'],
        [s.burn ? 'Active' : 'Next',s.burn?.name ?? s.nextBurn?.name ?? 'Complete'],
        ['Duration',(s.burn ?? s.nextBurn) ? (s.burn ?? s.nextBurn)!.seconds+' s' : '—'],
        ['Δv',(s.burn ?? s.nextBurn) ? (s.burn ?? s.nextBurn)!.dv+' m/s' : '—'],
        ['Entry load · estimate',s.load===null ? '—' : format(s.load)+' g']],
      'ICRF · X / Y / Z':[['Position · km',vector(s.p)],['Velocity · km/s',vector(s.v)]],
    };
    return Object.entries(sections).map(([title,list])=>'<h3>'+title+'</h3><dl>'+list.map(([name,value])=>'<dt>'+name+'</dt><dd>'+value+'</dd>').join('')+'</dl>').join('');
  }
  function update(t:number) {
    latest=t;
    const gap=linkAt(t);
    badge.hidden=!gap;
    if(gap) badge.textContent='LOS   ·   '+gap.reason+'   /   '+countdown(gap.end-t)+' to contact';
    button.classList.toggle('offline',!!gap);
    if(panel.hidden) return;
    const ground=feed.selectedIndex===1;
    const held=ground && gap;
    const s=sampleFlight(data,held ? held.start-1 : t);
    status.classList.toggle('offline',!!gap);
    status.textContent=gap ? (held?'Last packet held':'Onboard recording')+' · '+countdown(gap.end-t)+' to contact' : 'Link available  ·  '+s.mode;
    panel.querySelector('.fd-source')!.textContent=utcClock(s.time)+' UTC · '+s.source;
    metrics.forEach(([key],i)=>{charts[i].querySelector('strong')!.textContent=format(s[key]*(key==='light'?100:1),i%2 ? 3 : 1);});
    plots(t,ground);
    values.innerHTML=rows(s);
  }
  return update;
}
