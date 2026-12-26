import {mountIcons,playbackLabel} from '../icons';
import {HelioState} from 'astronomy-engine';
import {sky} from './sky';
import {AU,bodies,day} from './data';
import './sim.css';

mountIcons(document);
const get=(id:string)=>document.getElementById(id)!;
const select=get('target') as HTMLSelectElement;
const utc=get('utc') as HTMLInputElement;
const speed=get('speed') as HTMLSelectElement;
const view=sky(get('sky'));
bodies.forEach(([name],i)=>select.add(new Option(name,String(i))));
for(const [label,value] of [['−30 days/s',-30*86400],['−1 day/s',-86400],['−1 hour/s',-3600],['1×',1],['1 min/s',60],['1 hour/s',3600],['1 day/s',86400],['1 week/s',604800],['30 days/s',2592000]] as const){
  speed.add(new Option(label,String(value)));
}
let live=true,paused=false,ms=Date.now(),last=performance.now(),info=-Infinity;
function sync(){
  get('live').setAttribute('aria-pressed',String(live));
  playbackLabel(get('pause'),paused?'Play':'Pause');
  last=performance.now();
  info=-Infinity;
}
speed.value='1';
speed.onchange=()=>{live=paused=false;sync()};
get('live').onclick=()=>{live=true;paused=false;speed.value='1';sync()};
get('pause').onclick=()=>{live=false;paused=!paused;sync()};
utc.onchange=()=>{
  if(utc.validity.valid&&Number.isFinite(utc.valueAsNumber)){
    ms=utc.valueAsNumber;live=false;paused=true;
  }
  sync();
};
function focus(i:number){
  select.value=String(i);
  view.focus(i);
  document.querySelector('h1')!.textContent=select.selectedOptions[0].text;
  info=-Infinity;
}
function step(offset:number){
  const next=(select.selectedIndex+offset+select.length)%select.length;
  focus(Number(select.options[next].value));
}
get('back').onclick=()=>step(-1);
get('forward').onclick=()=>step(1);
select.onchange=()=>focus(Number(select.value));
get('sky').addEventListener('focusbody',e=>focus((e as CustomEvent).detail));
get('reset').onclick=()=>focus(-1);
for(const id of ['paths','names']){
  const button=get(id);
  button.onclick=()=>{
    const on=button.getAttribute('aria-pressed')!=='true';
    button.setAttribute('aria-pressed',String(on));
    if(id==='paths')view.setPaths(on);
    else view.setLabels(on);
  };
}
sync();
function frame(now:number){
  if(live)ms=Date.now();
  else if(!paused)ms+=(now-last)*Number(speed.value);
  last=now;
  const bound=Math.max(Date.UTC(1900,0),Math.min(Date.UTC(2101,0)-1000,ms));
  if(ms!==bound){ms=bound;paused=true;live=false;sync()}
  view.draw(ms);
  if(now-info>160){
    info=now;
    if(document.activeElement!==utc)utc.value=new Date(ms).toISOString().slice(0,19);
    const i=Number(select.value);
    get('facts').hidden=i>=0;
    get('measurements').hidden=i<0;
    if(i<0){
      get('facts').textContent=matchMedia('(pointer:coarse)').matches
        ? 'Tap a planet to follow it. Pinch to zoom.'
        : 'Select a planet to follow it. Drag to rotate the view.';
    }else{
      const [name,radius]=bodies[i];
      const {x,y,z,vx,vy,vz}=HelioState(name,new Date(ms));
      const cells=get('measurements').querySelectorAll('dd');
      cells[0].textContent=radius.toLocaleString('en-US')+' km';
      cells[1].textContent=Math.hypot(x,y,z).toFixed(4)+' AU';
      cells[2].textContent=(Math.hypot(vx,vy,vz)*AU*1000/day).toFixed(2)+' km/s';
      for(const cell of [cells[1],cells[2]])cell.parentElement!.hidden=i===0;
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
