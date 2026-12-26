import {meter} from './loading';
import {solarPreview} from './solar/preview';
import {scrollRail} from './scrollRail';
import { motion } from './motion';
import {story, showRange} from './story';
import './styles.css';

interface Mission {
  name: string;
  summary?: string;
  intro?: string;
  date: string;
  cover: string;
  model?: string;
  chapters: { id: string; name: string }[];
}

const catalog = import.meta.glob<Mission>('../mission/*/*/mission.json', { eager: true, import: 'default' });
const flights = Object.entries(catalog).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));

const current = flights.find(([path])=>location.pathname.replace(/index\.html$/, '').endsWith(path.slice(2,-'mission.json'.length)));
document.title = current ? current[1].name+' · MissionAtlas' : 'MissionAtlas · Missions';
const root = current ? '../../../' : './';
const [path,mission] = current ?? flights[0];
const href = current ? './' : path.replace('../','./').replace('mission.json','');
const flight = current ? story(path,href,'flight') : null;
document.body.classList.add(current ? 'journey' : 'catalog');
document.querySelector('#app')!.innerHTML = `
  <header><a class="brand" href="${root}"><h1><svg viewBox="0 0 42 42" width="32" height="32" aria-hidden="true" fill="none" stroke-width="1.7"><circle cx="21" cy="21" r="13" stroke="currentColor"/><ellipse cx="21" cy="21" rx="23" ry="6" transform="rotate(-36 21 21)" stroke="#ffb476"/><circle cx="36" cy="10" r="2.6" fill="#ffb476"/></svg> MissionAtlas</h1></a>
  <div class="links">${current ? '<a href="../../../">Missions</a>' : ''}<a href="${root}#solar">Solar System</a></div></header>
  <aside class="stage" data-stars="${root}stars.webp" data-base="${href}public/" data-model="${mission.model ?? ''}">
    <img src="${href}public/preview/${mission.cover}" alt="">
  </aside>
  <main>
    <div class="hero">
      <div>
        ${flight ? `
          <h2 class="ts-title">${mission.name}</h2>
          <p>${mission.date}</p>
          <p class="summary">${mission.summary ?? ""}</p>
          <div class="actions">
            <a class="launch ts-button" href="${href}simulator/">Start simulator</a>
            ${flight.link}
          </div>
          <nav aria-label="Start the replay at a chapter">
            ${mission.chapters.map(({id,name})=>`<a aria-label="Replay from ${name}" href="${href}simulator/?chapter=${id}">${name}</a>`).join('')}
          </nav>` : `
          <div class="missions" aria-label="Missions">${flights.map(([file,m])=>`
            <article>
              <h2 class="ts-title">${m.name}</h2>
              <p>${m.date}</p>
              ${m.intro ? `<p class="summary">${m.intro}</p>` : ''}
              <a class="mission ts-button" aria-label="Mission story for ${m.name}" href="${file.replace('../','./').replace('mission.json','')}">Mission story</a>
              <a class="direct" href="${file.replace('../','./').replace('mission.json','simulator/')}">Start simulator</a>
            </article>`).join('')}</div>`}
      </div>
      ${!current ? '<a class="descend" href="#solar">Scroll to the Solar System</a>' : ''}
    </div>
    ${flight?.content ?? `<section class="solar-preview" id="solar">
      <article><div class="solar-sky" aria-hidden="true"></div>
        <div class="solar-copy"><div><h2 class="ts-title">Solar System</h2><p>Sizes and distances are compressed in this preview.</p></div><a class="ts-button" href="./solar-system/">Open simulator</a></div>
      </article>
    </section>`}
  </main>`;

document.querySelectorAll<HTMLImageElement>('.story img').forEach(image=>{
  const reveal=()=>image.classList.add('decoded');
  const decode=()=>image.decode().then(reveal,reveal);
  if(image.complete) decode();
  else {
    image.addEventListener('load',decode,{once:true});
    image.addEventListener('error',reveal,{once:true});
  }
});

if(current){
  const anchors=document.querySelectorAll<HTMLAnchorElement>('.chapter-index a');
  const sections=[...document.querySelectorAll('.story section')];
  let active=-1;
  function locate(){
    const next=Math.max(0,sections.findLastIndex(s=>s.getBoundingClientRect().top<=innerHeight/2));
    if(active===next)return;
    anchors[active]?.removeAttribute('aria-current');
    anchors[next]?.setAttribute('aria-current','location');
    active=next;
  }
  window.addEventListener('scroll',locate,{passive:true});
  window.addEventListener('resize',locate);
  locate();
}

const observer = new IntersectionObserver(entries=>{
  for (const entry of entries) if(entry.isIntersecting){
    observer.unobserve(entry.target);
    showRange(entry.target as HTMLElement).catch(()=>{
      entry.target.textContent='Flight data unavailable.';
    });
  }
},{rootMargin:'500px'});
document.querySelectorAll('.range').forEach(chart=>observer.observe(chart));

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  if(current) motion();
  void import('./smooth').then(({smooth})=>smooth());
}
{
  const preload=new IntersectionObserver(entries=>{
    for(const entry of entries) if(entry.isIntersecting){
      preload.unobserve(entry.target);
      const host=entry.target as HTMLElement;
      if(!host.dataset.model)continue;
      const loading=meter(host,'Loading Orion');
      void import('./preview').then(({preview})=>preview(host,loading.update))
        .catch(()=>console.warn('Using the still mission preview.'))
        .finally(loading.finish);
    }
  });
  document.querySelectorAll('.stage').forEach(el=>preload.observe(el));
}

if(!current) solarPreview(document.querySelector(".solar-preview")!);
if(matchMedia('(prefers-reduced-motion: reduce)').matches) scrollRail(top=>window.scrollTo(0,top));
