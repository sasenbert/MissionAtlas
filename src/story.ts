import './story.css';

interface Section {
  title: string;
  label?: string;
  text: string[];
  action: string;
  chapter: string;
  credit: string;
  source: string;
  image?: string;
  alt?: string;
  width?: number;
  height?: number;
  chart?: string;
  epoch?: string;
}

const stories = import.meta.glob<Section[]>('../mission/*/*/story.json', { eager:true, import:'default' });

export function story(path:string, href:string, id:string) {
  const chapters = stories[path.replace('mission.json','story.json')];
  if (!chapters?.length) return {link:'', content:''};
  const media = href+'public/story/';
  return {
    link: `<a class="read" data-icon="ArrowDown" href="#${id}">Read the story</a>`,
    content: `<div class="story" id="${id}">
      <nav class="chapter-index" aria-label="Story chapters">
        ${chapters.map(c=>`<a href="#story-${c.chapter}">${c.label ?? c.title}</a>`).join('')}
      </nav>${chapters.map(c=>`
      <section id="story-${c.chapter}">
        <figure>
          ${c.chart
            ? `<div class="range" data-file="${media+c.chart}" data-epoch="${c.epoch}"></div>`
            : `<img width="${c.width}" height="${c.height}" loading="lazy" decoding="async" src="${media+c.image}" alt="${c.alt}">`}
          <figcaption><a data-icon="ExternalLink" data-trailing href="${c.source}">${c.credit}</a></figcaption>
        </figure>
        <div class="copy">
          <h3>${c.title}</h3>
          ${c.text.map(p=>`<p>${p}</p>`).join('')}
          <a class="replay" data-icon="Play" href="${href}simulator/?chapter=${encodeURIComponent(c.chapter)}">${c.action}</a>
        </div>
      </section>`).join('')}
      <footer><a data-icon="ArrowLeft" href="../../../">All missions</a><a href="${href}simulator/" data-icon="Rocket">Replay from launch</a></footer>
    </div>`
  };
}

export async function showRange(chart:HTMLElement) {
  const response=await fetch(chart.dataset.file!);
  if (!response.ok) throw Error('Distance data unavailable');
  const data:[number,number][]=await response.json();
  const last=data.length-1, firstTime=data[0][0], duration=data[last][0]-firstTime;
  const peak=data.reduce((best,row,i)=>row[1]>data[best][1]?i:best,0);
  const scale=Math.ceil(data[peak][1]/50000)*50000;
  const x=(i:number)=>600*(data[i][0]-firstTime)/duration;
  const y=(i:number)=>220*(1-data[i][1]/scale);
  const epoch=Date.parse(chart.dataset.epoch!);
  const format=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'});
  const replay=chart.closest('section')!.querySelector<HTMLAnchorElement>('.replay')!;
  const url=new URL(replay.href);
  chart.innerHTML=`
    <output></output>
    <svg viewBox="0 -8 600 238" aria-hidden="true">
      <path d="M0 0H600 M0 110H600 M0 220H600" stroke="#303239"/>
      <polyline fill="none" stroke="#ffb476" stroke-width="2.5" points="${data.map((_,i)=>x(i)+','+y(i)).join(' ')}"/>
      <line y2="220" stroke="#eee" stroke-dasharray="4 5"/>
      <circle r="6" fill="white"/>
    </svg>
    <input type="range" min="0" max="${last}" value="${peak}" aria-label="Time in flight">
    <div class="bounds"><span>${format.format(epoch+firstTime*1000).split(",")[0]}</span><span>Reentry</span></div>`;
  const slider=chart.querySelector('input')!;
  const line=chart.querySelector('line')!, dot=chart.querySelector('circle')!;
  function update() {
    const i=slider.valueAsNumber, [t,km]=data[i];
    const date=format.format(epoch+t*1000)+' UTC';
    const value=km.toLocaleString('en-US')+' km';
    chart.querySelector('output')!.innerHTML=`<strong>${value}</strong> ${date}`;
    slider.setAttribute('aria-valuetext',date+', '+value);
    line.setAttribute('x1',String(x(i)));
    line.setAttribute('x2',String(x(i)));
    line.setAttribute('y1',String(y(i)));
    dot.setAttribute('cx',String(x(i)));
    dot.setAttribute('cy',String(y(i)));
    url.searchParams.set('met',String(t));
    replay.href=url.href;
  }
  slider.oninput=update;
  update();
}
