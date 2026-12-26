import {mountIcons,playbackLabel} from '../../../../../src/icons';
import { proximity } from '../mission/attitude';
import type { View } from '../scene/controls';
import { ICPS_SEP, PROX_DURATION, ENTRY, events, FLYBY, LAUNCH_UTC, SPLASHDOWN, TLI } from '../mission/timeline';
import layout from './layout.html?raw';

const scale = [0, 494, ICPS_SEP, TLI, FLYBY - 7200, FLYBY + 7200, ENTRY, SPLASHDOWN];
const viewHelp: Record<View, string> = {
  track: 'Drag to orbit · Scroll to zoom',
  earth: 'WASD to walk · Drag to look · Q/E to descend or climb',
  cabin: 'WASD + Q/E · Drag to look · V windows 3/2 · 1/2/3 displays · C reset',
  map: 'Drag to orbit · Scroll to zoom',
  free: 'WASD to fly · Drag to look · Scroll to set speed',
};

const utc = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function formatMet(seconds: number) {
  const part = (value: number) => String(Math.floor(value)).padStart(2, '0');
  return `T+ ${part(seconds / 86400)}:${part(seconds / 3600 % 24)}:${part(seconds / 60 % 60)}:${part(seconds % 60)}`;
}

function timeToSlider(time: number) {
  const i = scale.findIndex((tick) => time < tick);
  if (i < 0) return 7000;
  return (i - 1 + (time - scale[i - 1]) / (scale[i] - scale[i - 1])) * 1000;
}

function sliderToTime(value: number) {
  if (value >= 7000) return SPLASHDOWN;
  const i = Math.floor(value / 1000);
  return scale[i] + (scale[i + 1] - scale[i]) * (value / 1000 - i);
}

interface Telemetry {
  altitude: number;
  speed: number;
  moonDistance: number;
  origin: string;
}

export function mountPanel(root: HTMLElement) {
  root.innerHTML = layout;
  mountIcons(root);
  const get = <E extends HTMLElement>(id: string) => root.querySelector<E>('#' + id)!;
  const canvas = root.querySelector('canvas')!;
  const play = get<HTMLButtonElement>('play');
  const previous = get<HTMLButtonElement>('previous');
  const next = get<HTMLButtonElement>('next');
  const scrub = get<HTMLInputElement>('scrub');
  const rate = get<HTMLSelectElement>('time-rate');
  root.querySelector('.chapters')!.insertAdjacentHTML('beforeend', events.filter((event) => event.chapter).map((event) => `
    <button type="button" class="chapter" data-time="${event.time}">
      <span>${event.chapter}</span><small>${utc.format(LAUNCH_UTC + 1000 * event.time).replace(/:\d{2}$/, '')}</small>
    </button>`).join(''));
  const chapters = [...root.querySelectorAll<HTMLButtonElement>('.chapter')];
  const camera = [...root.querySelectorAll<HTMLButtonElement>('[data-mode]')];
  const status = get('load-status');
  const eventTitle = get('event-title'), eventDetail = get('event-detail'), dataOrigin = get('data-origin');
  const altitude = get('altitude'), speed = get('speed'), moonDistance = get('moon-distance');
  const missionTime = get('met'), calendar = get('utc');
  const missionToggle = get<HTMLButtonElement>('mission-toggle'), missionPanel = get('mission-panel');
  const earthTools = get('earth-tools'), earthPosition = get('earth-position');
  const imageryCredit = get('imagery-credit');
  const location = get<HTMLSelectElement>('earth-location'), coordinates = get<HTMLFormElement>('coordinate-form');
  const coordinateToggle = get<HTMLButtonElement>('coordinate-toggle');
  const latitude = get<HTMLInputElement>('latitude'), longitude = get<HTMLInputElement>('longitude');
  let currentEvent = -1;
  let currentView: View = 'track';
  let currentTime = 0;
  function updateAttribution() {
    imageryCredit.hidden = currentView !== 'earth' && currentView !== 'free'
      && (currentView !== 'track' || currentTime > 500);
  }

  function togglePanel(button: HTMLButtonElement, panel: HTMLElement, open = panel.hidden) {
    if(!open && panel.contains(document.activeElement))button.focus({preventScroll:true});
    panel.hidden = !open;
    if(open && panel===missionPanel){
      const target=panel.querySelector<HTMLElement>('[aria-current]') ?? panel.querySelector<HTMLElement>('.chapter');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'nearest'});
    }
    button.setAttribute('aria-expanded', String(open));
  }
  missionToggle.addEventListener('click', () => togglePanel(missionToggle, missionPanel));
  coordinateToggle.addEventListener('click', () => togglePanel(coordinateToggle, coordinates));
  const closeMission = () => togglePanel(missionToggle, missionPanel, false);

  get('close-mission').onclick=closeMission;
  function setView(view: View) {
    currentView = view;
    camera.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === view)));
    get('camera-help').textContent = matchMedia('(pointer:coarse)').matches
      ? (view==='track'||view==='map' ? 'Drag to orbit · Pinch to zoom' : 'Drag to look around')
      : viewHelp[view];
    earthTools.hidden = view !== 'earth';
    updateAttribution();
  }

  function ground(latitude: number, longitude: number, status: string) {
    earthPosition.textContent = `${Math.abs(latitude).toFixed(4)}° ${latitude >= 0 ? 'N' : 'S'} · ${Math.abs(longitude).toFixed(4)}° ${longitude >= 0 ? 'E' : 'W'}`
      + (status ? ' · ' + status : '');
  }

  function update(time: number, playing: boolean, telemetry: Telemetry) {
    currentTime = time;
    updateAttribution();
    const index = events.findLastIndex((event) => time >= event.time);
    if (index !== currentEvent) {
      currentEvent = index;
      eventTitle.textContent = events[index].name;
      eventDetail.textContent = events[index].detail;
      chapters.forEach((chapter, i) => {
        const active = time >= Number(chapter.dataset.time) && time < Number(chapters[i + 1]?.dataset.time ?? Infinity);
        if (active) chapter.setAttribute('aria-current', 'step');
        else chapter.removeAttribute('aria-current');
      });
    }
    const elapsed = time - ICPS_SEP;
    if (elapsed >= 0 && elapsed < PROX_DURATION) {
      eventTitle.textContent = events[index].name + ' · ~' + Math.round(proximity(elapsed).range) + ' m to ICPS (est.)';
    }
    const progress = timeToSlider(time);
    scrub.value = String(progress);
    scrub.style.setProperty('--progress', (progress / 70).toFixed(2) + '%');
    const met = formatMet(time);
    scrub.setAttribute('aria-valuetext', met);
    missionTime.textContent = met;
    calendar.textContent = utc.format(LAUNCH_UTC + 1000 * time) + ' UTC';
    const alt = Math.max(0, telemetry.altitude / 1000);
    altitude.textContent = alt < 10 ? alt.toFixed(2) : number.format(alt);
    speed.textContent = (telemetry.speed / 1000).toFixed(2);
    moonDistance.textContent = number.format(telemetry.moonDistance / 1000);
    dataOrigin.textContent = telemetry.origin;
    playbackLabel(play,playing ? 'Pause' : time >= SPLASHDOWN ? 'Replay' : 'Play');
    previous.disabled = time <= 0;
    next.disabled = time >= SPLASHDOWN;
  }

  setView(currentView);
  return {
    canvas, play, previous, next, scrub, rate, chapters, camera, update, setView, sliderToTime, ground,
    closeMission,
    onLocation(change: (lat: number, lon: number, heading: number) => void) {
      location.addEventListener('change', () => {
        const [lat, lon, heading] = location.value.split(',').map(Number);
        latitude.value = String(lat);
        longitude.value = String(lon);
        change(lat, lon, heading);
      });
      coordinates.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!coordinates.checkValidity()) return;
        change(latitude.valueAsNumber, longitude.valueAsNumber, 0);
        togglePanel(coordinateToggle, coordinates, false);
      });
    },
    ready() { status.hidden = true; play.disabled = false; },
    error(message: string) { status.textContent = message; status.hidden = false; },
  };
}
