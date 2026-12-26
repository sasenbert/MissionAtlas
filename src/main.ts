import {story, showRange} from './story';
import './styles.css';

interface Mission {
  name: string;
  date: string;
  cover: string;
  chapters: { id: string; name: string }[];
}

const catalog = import.meta.glob<Mission>('../mission/*/*/mission.json', { eager: true, import: 'default' });
const flights = Object.entries(catalog).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));

document.querySelector('#app')!.innerHTML = `
  <header><h1>MissionAtlas</h1></header>
  <main>${flights.map(([path, mission], index) => {
    const href = path.replace('../', './').replace('mission.json', '');
    const flight = story(path,href,`story-${index}`);
    return `
      <article><div class="hero">
        <img src="${href}public/preview/${mission.cover}" alt="" loading="${index ? 'lazy' : 'eager'}">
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
