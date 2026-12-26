import {meter} from '../../../../src/loading';
import {DefaultLoadingManager} from 'three';
import './styles.css';
import { playbackClock } from './frameClock';
import { telemetryPanel } from './ui/telemetry';
import { earthAltitude, MOON_RADIUS } from './mission/coordinates';
import { MissionData, stateVector } from './mission/ephemeris';
import { APOGEE_RAISE, PERIGEE_RAISE, ARRAY_DEPLOY, BOOSTER_SEP, CORE_CUTOFF, CORE_SEP, DROGUES, ENTRY, events, FLYBY, ICPS_SEP, MAINS,
  SERVICE_SEP, SPLASHDOWN, TLI, TOWER_SEP, PROX_DURATION, burns, LOS, AOS, ECLIPSE, SUNRISE } from './mission/timeline';
import { ReplayScene } from './scene/replayScene';
import type { View } from './scene/controls';
import { mountPanel } from './ui/panel';

const ui = mountPanel(document.querySelector<HTMLElement>('#app')!);

const slowZones = [
  { start: BOOSTER_SEP - 6, end: BOOSTER_SEP + 14, rate: 2 },
  { start: TOWER_SEP - 6, end: TOWER_SEP + 11, rate: 2 },
  { start: CORE_CUTOFF - 4, end: CORE_SEP + 60, rate: 2.5 },
  { start: ARRAY_DEPLOY - 4, end: ARRAY_DEPLOY + 148, rate: 12 },
  { start: PERIGEE_RAISE-20, end: PERIGEE_RAISE+8, rate: 4 },
  { start: APOGEE_RAISE-49, end: APOGEE_RAISE+20, rate: 6 },
  { start: ICPS_SEP - 180, end: ICPS_SEP - 12, rate: 28 },
  { start: ICPS_SEP - 12, end: ICPS_SEP + 75, rate: 5 },
  { start: ICPS_SEP + 75, end: ICPS_SEP + 250, rate: 14 },
  { start: ICPS_SEP + 250, end: ICPS_SEP + PROX_DURATION + 300, rate: 75 },
  { start: TLI-10, end: TLI+360, rate: 28 },
  { start: burns[1].start-10, end: burns[1].start+28, rate: 3 },
  { start: LOS-120, end: AOS+120, rate: 110 },
  { start: ECLIPSE-120, end: SUNRISE+120, rate: 180 },
  ...burns.slice(2,5).map(b=>({start:b.start-5,end:b.start+b.seconds+5,rate:2})),
  { start: SERVICE_SEP - 11, end: SERVICE_SEP + 75, rate: 5 },
  { start: burns[5].start-6, end: burns[5].start+25, rate: 2 },
  { start: DROGUES - 15, end: DROGUES + 10, rate: 3 },
  { start: MAINS - 6, end: MAINS + 18, rate: 3 },
  { start: SPLASHDOWN - 15, end: SPLASHDOWN, rate: 2 },
];

function autoSpeed(time: number) {
  if (time < 18) return 1;
  if (time < CORE_SEP) return 16;
  if (time < TLI - 600) return 2000;
  if (time < TLI + 500) return 36;
  if (time < FLYBY - 9000) return 6200;
  if (time < FLYBY + 9000) return 400;
  if (time < ENTRY - 1800) return 6400;
  if (time < ENTRY + 550) return 18;
  return 7;
}

const loading=meter(document.body,'Loading flight data');

async function start() {
  const data = await MissionData.load();
  loading.update('Preparing Orion',.22);
  DefaultLoadingManager.onProgress=(_,done,total)=>loading.update('Flight assets · '+done+' / '+total,.22+.7*done/total);
  const scene = await ReplayScene.create(ui.canvas, data);
  const state = stateVector(), moon = stateVector();
  const chapters = new Map([['orbit', ICPS_SEP + 900], ['flyby', FLYBY], ['return', SERVICE_SEP - 3600]]);
  chapters.set('pad', 0);
  chapters.set('ascent', 1);
  chapters.set('separation', ICPS_SEP + 40);
  chapters.set('transfer', TLI);
  chapters.set('earthset', LOS - 30);
  chapters.set('descent', DROGUES - 12);
  const params = new URLSearchParams(location.search);
  const met = Number(params.get('met') ?? NaN);
  const startTime = Number.isFinite(met) && met >= 0 && met <= SPLASHDOWN
    ? met : chapters.get(params.get('chapter') ?? '') ?? 0;
  let time = startTime, playing = false, dirty = true, lastFrame = 0, lastHud = -Infinity;
  let view: View = 'track', lastGroundHud = -Infinity;

  const updateData = telemetryPanel(data, seek);
  function hud() {
    updateData(time);
    data.orion(time, state);
    data.moon(time, moon);
    ui.update(time, playing, {
      altitude: earthAltitude(state.position, time),
      speed: time >= SPLASHDOWN ? 0 : state.velocity.length(),
      moonDistance: state.position.distanceTo(moon.position) - MOON_RADIUS,
      origin: data.provenance(time),
    });
  }

  function seek(target: number) {
    time = Math.max(0, Math.min(target, SPLASHDOWN));
    if (time >= SPLASHDOWN) playing = false;
    dirty = true;
    hud();
  }

  function toggle() {
    if (time >= SPLASHDOWN) seek(0);
    playing = !playing;
    hud();
  }

  ui.play.addEventListener('click', toggle);
  ui.scrub.addEventListener('input', () => seek(ui.sliderToTime(Number(ui.scrub.value))));
  ui.previous.addEventListener('click', () => seek(events.findLast((event) => event.time < time - 1)?.time ?? 0));
  ui.next.addEventListener('click', () => seek(events.find((event) => event.time > time + 0.01)?.time ?? SPLASHDOWN));
  ui.chapters.forEach((chapter) => chapter.addEventListener('click', () => {
    seek(Number(chapter.dataset.time));
    ui.closeMission();
  }));
  ui.onLocation((lat, lon, heading) => scene.setGround(lat, lon, heading));
  ui.camera.forEach((button) => button.addEventListener('click', () => {
    view = button.dataset.mode as View;
    scene.setView(view);
    ui.setView(view);
    dirty = true;
  }));
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Escape') ui.closeMission();
    if (event.code !== 'Space' || event.defaultPrevented || event.repeat
        || event.target instanceof HTMLElement && event.target.matches('button, input, select, summary, a')) return;
    event.preventDefault();
    toggle();
  });
  ui.canvas.addEventListener('webglcontextlost', () => {
    playing = false;
    hud();
    ui.error('The 3D context was lost. Reload to restore the viewport.');
  });

  const shouldRender = playbackClock(ui.canvas);
  document.addEventListener('visibilitychange', () => { lastFrame = 0; });
  function frame(now: number) {
    requestAnimationFrame(frame);
    if (!shouldRender(now, playing || dirty || scene.animating)) return;
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0;
    lastFrame = now;
    if (playing) {
      if (ui.rate.value === 'auto') {
        const zone = slowZones.find((candidate) => time >= candidate.start && time < candidate.end);
        const boundary = zone?.end ?? slowZones.find((candidate) => time < candidate.start)?.start ?? SPLASHDOWN;
        time = Math.min(boundary, time + dt * (zone?.rate ?? autoSpeed(time)));
      } else {
        time = Math.min(SPLASHDOWN, time + dt * Number(ui.rate.value));
      }
      if (time === SPLASHDOWN) {
        playing = false;
        dirty = true;
      }
    }
    scene.render(time, dt);
    if ((view === 'free' || view === 'cabin') && now - lastGroundHud > 140) {
      const help = document.getElementById('camera-help')!;
      const hint = scene.cameraHint;
      if (help.textContent !== hint) help.textContent = hint;
      lastGroundHud = now;
    }
    if (view === 'earth' && now - lastGroundHud > 140) {
      const { latitude, longitude, status } = scene.groundTelemetry;
      ui.ground(latitude, longitude, status);
      lastGroundHud = now;
    }
    if (dirty || playing && now - lastHud >= 100) {
      hud();
      lastHud = now;
      dirty = false;
    }
  }

  DefaultLoadingManager.onProgress=()=>{};
  loading.update('Rendering the first frame',.95);
  requestAnimationFrame(now=>{
    frame(now);
    ui.ready();
    loading.finish();
    ui.canvas.classList.add('rendered');
  });
}

start().catch((error: unknown) => {
  loading.finish();
  console.error(error);
  ui.error(error instanceof Error ? 'Unable to start the replay. ' + error.message : 'Unable to start the replay.');
});
