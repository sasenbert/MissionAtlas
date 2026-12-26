import { motion } from './motion';
import {story, showRange} from './story';
import './styles.css';

interface Mission {
  name: string;
  date: string;
  cover: string;
  model?: string;
  chapters: { id: string; name: string }[];
}

const catalog = import.meta.glob<Mission>('../mission/*/*/mission.json', { eager: true, import: 'default' });
const flights = Object.entries(catalog).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));

document.querySelector('#app')!.innerHTML = `
  <header><h1><svg viewBox="0 0 42 42" width="32" height="32" aria-hidden="true" fill="none" stroke-width="1.7"><circle cx="21" cy="21" r="13" stroke="currentColor"/><ellipse cx="21" cy="21" rx="23" ry="6" transform="rotate(-36 21 21)" stroke="#ffb476"/><circle cx="36" cy="10" r="2.6" fill="#ffb476"/></svg> MissionAtlas</h1></header>
  <main>${flights.map(([path, mission], index) => {
    const href = path.replace('../', './').replace('mission.json', '');
    const flight = story(path,href,`story-${index}`);
    return `
      <article><div class="hero">
        <aside class="stage" data-base="${href}public/" data-model="${mission.model ?? ''}"><img src="${href}public/preview/${mission.cover}" alt="" loading="${index ? 'lazy' : 'eager'}">
        </aside>
        <div>
          <h2><a class="open" href="${href}">${mission.name}</a></h2>
          <p>${mission.date}</p>
          <nav aria-label="${mission.name}">
            <a href="${href}">Launch</a>
            ${mission.chapters.map(({ id, name }) =>
              `<a href="${href}?chapter=${encodeURIComponent(id)}">${name}</a>`
            ).join('')}
          </nav>
          ${flight.link}
        </div>
      </div>
      ${flight.content}</article>`;
  }).join('')}</main>`;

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
  motion();
  const preload=new IntersectionObserver(entries=>{
    for(const entry of entries) if(entry.isIntersecting){
      preload.unobserve(entry.target);
      const host=entry.target as HTMLElement;
      if(host.dataset.model) void import('./preview').then(({preview})=>preview(host))
        .catch(()=>console.warn('Using the still mission preview.'));
    }
  });
  document.querySelectorAll('.stage').forEach(el=>preload.observe(el));
}
