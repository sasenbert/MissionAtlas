import { sunlight } from '../mission/telemetry';
import { flightRotation, proximity } from '../mission/attitude';
import { FlightOutput } from './flightOutput';
import * as T from 'three';
import { earthAltitude, earthRotation, ecef, geographic, MOON_RADIUS, padFrame, padOrigin } from '../mission/coordinates';
import { MissionData, stateVector } from '../mission/ephemeris';
import { APOGEE_RAISE, PERIGEE_RAISE, PROX_DURATION, CORE_SEP, DROGUES, ENTRY, FLYBY, ICPS_SEP, SPLASHDOWN } from '../mission/timeline';
import { cabin } from './cabin';
import { FlightControls, type View } from './controls';
import { launchSite } from './launchSite';
import { ocean, spray } from './ocean';
import { earthGlobe } from './earthGlobe';
import { GroundTerrain } from './terrain';
import { modelLoader } from './modelLoader';
import { reflectionProbe } from './lighting';
import { makeVehicles } from './vehicle';
import { createWorld } from './world';

const north = new T.Vector3(0, 1, 0);
const black = new T.Color(0x040608);
const haze = new T.Color(0x8eabc6);
const gravity = 3.986004418e14;

const stageStep = 0.5;

export class ReplayScene {
  private readonly scene = new T.Scene();
  private readonly camera = new T.PerspectiveCamera(54, 1, 0.04, 1.8e9);
  private readonly output: FlightOutput;
  private readonly renderer: T.WebGLRenderer;
  private readonly assets: ReturnType<typeof modelLoader>;
  private readonly padModel: Promise<void>;
  private readonly highQuality: boolean;
  private readonly groundProbe = reflectionProbe(false);
  private readonly orbitalProbe = reflectionProbe(true);
  private readonly controller: FlightControls;
  private readonly base = launchSite();
  private readonly world: ReturnType<typeof createWorld>;
  private readonly earth = earthGlobe();
  private readonly terrain = new GroundTerrain(this.earth.texture);
  private readonly earthFrame = new T.Quaternion();
  private readonly groundView = { latitude: 28.62585, longitude: -80.62349, status: '' };
  private readonly interior = cabin();
  private readonly water = ocean();
  private readonly spray = spray();
  private readonly waterSite: T.Vector3;
  private readonly mapFocus: T.Vector3;
  private readonly mapNormal: T.Vector3;
  private readonly mapUp: T.Vector3;
  private readonly mapLabels: HTMLSpanElement[];
  private readonly spent: {
    stage: Awaited<ReturnType<typeof makeVehicles>>['debris'][number];
    initialFrame: T.Quaternion;
    path: T.Vector3[];
  }[];
  private readonly sun = new T.DirectionalLight(0xfff4e3, 3.0);
  private readonly ambient = new T.HemisphereLight(0xb9d6f1, 0x7d7a70, 0.95);
  private readonly origin = new T.Vector3();
  private readonly orionState = stateVector();
  private readonly moonState = stateVector();
  private readonly sunState = stateVector();
  private readonly attitude = new T.Quaternion();
  private readonly padRotation = new T.Quaternion();
  private readonly padPosition = new T.Vector3();
  private readonly target = new T.Vector3();
  private readonly lightDirection = new T.Vector3();
  private readonly background = new T.Color();
  private readonly lowFog = new T.FogExp2(0xa6bac8, 0.00006);
  private readonly temp = new T.Vector3();
  private readonly releaseFrames = new Map<number,T.Quaternion>();
  private closeVehicle = false;
  get animating() {
    return this.transition > 0 || (this.splashAge >= 0 && this.splashAge < 15);
  }
  private zoomMode = '';
  private resetCamera = true;
  private previousTime = -1;
  private splashAge = -1;
  private transition = 0;
  private readonly transitionOffset = new T.Vector3();
  private readonly transitionFocus = new T.Vector3();
  private width = 0;
  private height = 0;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly data: MissionData,
    private readonly vehicles: Awaited<ReturnType<typeof makeVehicles>>,
  ) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.highQuality = this.renderer.capabilities.maxTextureSize >= 8192 && !matchMedia('(pointer: coarse)').matches;
    this.output = new FlightOutput(this.renderer, this.highQuality);

    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.setClearColor(black);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.sun.shadow.mapSize.setScalar(this.highQuality ? 2048 : 1024);
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -210;
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = 210;
    this.sun.shadow.camera.near = 250;
    this.sun.shadow.camera.far = 1300;
    this.sun.shadow.normalBias = 0.13;
    this.sun.shadow.bias = -0.00015;
    this.sun.shadow.radius = 1.8;
    this.sun.shadow.camera.updateProjectionMatrix();
    this.assets = modelLoader(this.renderer);
    this.earth.configure(this.highQuality);
    this.padModel = this.base.loadOfficial(this.assets);
    this.controller = new FlightControls(this.camera, canvas);
    window.addEventListener('keydown', event => {
      if (this.controller.view === 'cabin' && !event.repeat && /^Digit[123]$/.test(event.code)) {
        this.interior.cycle(Number(event.code.slice(-1)) - 1);
      }
    });
    const start = new T.Vector2();
    canvas.addEventListener('pointerdown',e=>start.set(e.clientX,e.clientY));
    canvas.addEventListener('click',e=>{
      if (this.controller.view !== 'cabin' || Math.hypot(e.clientX-start.x,e.clientY-start.y)>4) return;
      const rect = canvas.getBoundingClientRect();
      const cursor = new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
      const ray = new T.Raycaster();
      ray.setFromCamera(cursor,this.camera);
      this.interior.select(ray);
    });
    this.world = createWorld(data);
    this.waterSite = data.orion(SPLASHDOWN).position.applyQuaternion(earthRotation(SPLASHDOWN).invert());
    const lunar = data.moon(FLYBY);
    this.mapFocus = lunar.position.clone().multiplyScalar(0.44);
    this.mapNormal = lunar.position.clone().cross(lunar.velocity).normalize();
    this.mapUp = this.mapNormal.clone().cross(lunar.position).normalize();
    this.mapLabels = [...canvas.parentElement!.querySelectorAll<HTMLSpanElement>('.map-labels span')];
    this.spent = vehicles.debris.map((stage) => {
      const release = stage.epoch;
      this.data.orion(release, this.orionState);
      this.data.moon(release, this.moonState);
      earthRotation(release, this.earthFrame);
      this.padRotation.copy(this.earthFrame).multiply(padFrame);
      this.flightAttitude(release);
      const initialFrame = this.attitude.clone();
      this.releaseFrames.set(release,initialFrame);
      const position = this.orionState.position.clone().add(stage.pivot.clone().applyQuaternion(initialFrame));
      const velocity = this.orionState.velocity.clone().add(stage.kick.clone().applyQuaternion(initialFrame));
      const path = [position.clone()];
      const acceleration = new T.Vector3();
      if (stage.epoch < CORE_SEP) for (let t = 0; t < stage.span; t += stageStep) {
        acceleration.copy(position).multiplyScalar(-gravity / position.length() ** 3);
        position.addScaledVector(velocity, stageStep).addScaledVector(acceleration, stageStep ** 2 / 2);
        velocity.addScaledVector(acceleration, stageStep);
        path.push(position.clone());
      }
      this.scene.add(stage.object);
      return { stage, initialFrame, path };
    });
    this.scene.add(this.earth.mesh, this.terrain.group, this.world.moon, this.world.lines,
      this.base.site, this.water, this.spray.mesh, this.vehicles.stack, this.vehicles.orion, this.vehicles.exhaust,
      this.interior.room, this.sun, this.sun.target, this.ambient);
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  static async create(canvas: HTMLCanvasElement, data: MissionData) {
    const replay = new ReplayScene(canvas, data, await makeVehicles(data.frames));
    await replay.padModel;
    return replay;
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height || (width === this.width && height === this.height)) return;
    this.width = width;
    this.height = height;
    // Supersample small viewports while bounding multisample memory on large displays.
    const ratio = this.highQuality ? Math.min(1.6, Math.max(1.25, window.devicePixelRatio),
      Math.max(1, Math.sqrt(3200000 / (width * height)))) : Math.min(window.devicePixelRatio, 1.25);
    this.renderer.setDrawingBufferSize(width, height, ratio);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setView(view: View) {
    this.controller.setView(view, this.controller.position);
    this.resetCamera = true;
    this.transition = 0;
  }

  setGround(latitude: number, longitude: number, heading = 0) {
    this.controller.setGround(latitude, longitude, heading);
  }

  get cameraHint() {
    if (this.controller.view === 'cabin') return 'WASD + Q/E · Drag to look · V windows 3/2 · 1/2/3 displays · C reset';
    return this.controller.flightSpeed.toFixed(1) + ' m/s · WASD + Q/E · Shift boost · Wheel speed · Shift + wheel FOV';
  }

  get groundTelemetry() { return this.groundView; }

  private flightAttitude(time: number) {
    const recorded = this.data.frames[0]?.spacecraft(time);
    if (recorded?.weight === 1) { this.attitude.copy(recorded.q); return; }
    const release = this.releaseFrames.get(time >= ICPS_SEP ? ICPS_SEP : CORE_SEP);
    // Blend pointing across reconstructed burn windows.
    for (const [start,end] of [[PERIGEE_RAISE-17,PERIGEE_RAISE+4],[APOGEE_RAISE-45,APOGEE_RAISE+16]]) {
      if (time>start && time<end) {
        const pose = (t: number) => flightRotation(t,this.data.orion(t),this.moonState.position,this.padRotation);
        this.attitude.copy(pose(start)).slerp(pose(end),T.MathUtils.smoothstep(time,start,end));
        return;
      }
    }
    this.attitude.copy(flightRotation(time,this.orionState,this.moonState.position,this.padRotation,release,this.sunState.position));
    if (recorded) this.attitude.slerp(recorded.q,recorded.weight);
  }

  render(time: number, dt: number) {
    this.splashAge = time >= SPLASHDOWN ? Math.min(15, Math.max(0, this.splashAge) + dt) : -1;
    this.data.orion(time, this.orionState);
    this.data.moon(time, this.moonState);
    this.data.sun(time, this.sunState);

    earthRotation(time, this.earthFrame);
    this.padPosition.copy(padOrigin).applyQuaternion(this.earthFrame);
    this.padRotation.copy(this.earthFrame).multiply(padFrame);
    this.flightAttitude(time);
    const view = this.controller.view;
    const { position: craft } = this.orionState;
    const { position: moon } = this.moonState;
    const flyby = Math.abs(time - FLYBY) < 14_400;
    const launch = time < CORE_SEP + 60;
    const prox = view === 'track' && time >= ICPS_SEP-90 && time < ICPS_SEP+PROX_DURATION+120;
    const releaseFrame = this.releaseFrames.get(ICPS_SEP)!;
    const rangeAt = (t: number) => proximity(t-ICPS_SEP).range;
    const framing = (t: number) => (48 + rangeAt(t)*.43) * Math.max(1,1.45/this.camera.aspect);
    const fromGround = launch && time < 17 && view === 'track';
    const follow = (t: number) => T.MathUtils.smoothstep(t,CORE_SEP+5,CORE_SEP+60);
    const distanceScale = (t: number) => 1 - .81 * follow(t);
    const mode = view === 'track' ? launch ? fromGround ? 'liftoff' : 'ascent' : prox ? 'proximity' : flyby ? 'flyby'
      : time >= SPLASHDOWN ? 'splash' : time >= DROGUES ? 'descent' : time >= ENTRY ? 'entry' : 'orbit' : view;
    // Do not carry a low-altitude camera transition across a large timeline seek.
    if (Math.abs(time-this.previousTime)>150 || (launch && Math.abs(time-this.previousTime)>4)) this.transition=0;
    const formerLocal = this.camera.position.clone();
    const formerTarget = this.controller.orbit.target.clone();
    const formerEye = this.controller.position.clone();
    const formerFocus = this.controller.orbit.target.clone().add(this.origin);
    this.target.set(0, 0, 0);

    if (fromGround) {
      this.origin.copy(this.padPosition);
      this.target.copy(craft).sub(this.origin)
        .add(new T.Vector3(0, -46, 0).applyQuaternion(this.attitude));
    } else if (view === 'track' || view === 'cabin') {
      this.origin.copy(craft);
      if (prox) this.target.set(0,-rangeAt(time)/2,0).applyQuaternion(releaseFrame);
      if (launch && view === 'track') this.target.set(0, -44 * (1-follow(time)), 0).applyQuaternion(this.attitude);

    } else if (view === 'map') {
      this.origin.copy(this.mapFocus);
    }

    if ((this.resetCamera || mode !== this.zoomMode) && !this.controller.isFirstPerson) {
      const offset = new T.Vector3();
      if (fromGround) {
        offset.set(-172, 2.4, 116).applyQuaternion(this.padRotation).sub(this.target);
      } else if (launch && view === 'track') {
        offset.set(-153, 24, 114).applyQuaternion(this.padRotation).multiplyScalar(distanceScale(time));
      } else if (prox) {
        offset.set(.88,.08,.46).normalize().multiplyScalar(framing(time)).applyQuaternion(releaseFrame);
      } else if (time < ICPS_SEP && view==='track') {
        offset.set(33,6,16).applyQuaternion(this.attitude);
      } else if (view === 'map') {
        offset.copy(this.mapNormal).multiplyScalar(405e6 * Math.max(1, 1.27 / this.camera.aspect));
      } else if (mode === 'flyby') {
        offset.copy(craft).sub(moon).normalize().multiplyScalar(29);
        offset.addScaledVector(north, 3.4);
      } else if (mode === 'descent' || mode === 'splash') {
        const up = craft.clone().normalize();
        offset.copy(north).projectOnPlane(up).normalize().multiplyScalar(mode === 'descent' ? Math.max(50, 42/this.camera.aspect) : 32);
        offset.addScaledVector(up, 7);
        if (time < SPLASHDOWN) this.target.addScaledVector(up, 15);
      } else {
        offset.copy(craft).normalize().multiplyScalar(time >= ENTRY ? 35 : 25);
        offset.add(new T.Vector3(4, 5, 9));
      }
      const vertical = prox ? new T.Vector3(0,0,1).applyQuaternion(releaseFrame) : view === 'map' ? this.mapUp : mode === 'descent' || mode === 'splash' ? craft.clone().normalize()
        : launch && view === 'track' ? new T.Vector3(0, 1, 0).applyQuaternion(this.padRotation) : north;
      this.controller.setOrbitPose(this.target, offset, vertical);
      this.transition = 0;
      if (view === 'track' && !this.resetCamera && Math.abs(time - this.previousTime) < (launch ? 4 : 150)) {
        this.transition = 1;
        const padChange = this.zoomMode === 'liftoff' || fromGround;
        this.transitionOffset.copy(padChange ? formerEye.sub(this.origin) : formerLocal).sub(this.camera.position);
        this.transitionFocus.copy(padChange ? formerFocus.sub(this.origin) : formerTarget).sub(this.target);
      }
    } else if (prox) {
      this.camera.position.sub(this.controller.orbit.target)
        .multiplyScalar(framing(time)/framing(this.previousTime)).add(this.target);
      this.controller.orbit.target.copy(this.target);
    } else if (view === 'track' && launch) {
      if (!fromGround) this.camera.position.sub(this.controller.orbit.target)
        .multiplyScalar(distanceScale(time)/distanceScale(this.previousTime)).add(this.target);
      this.controller.orbit.target.copy(this.target);
    }
    this.zoomMode = mode;
    this.resetCamera = false;
    this.previousTime = time;
    if (view === 'earth') {
      this.controller.updateGround(dt, this.earthFrame, (latitude, longitude) => {
        return ecef(latitude, longitude).distanceTo(padOrigin) < 2800 ? 0 : this.terrain.height(latitude, longitude);
      });
      this.origin.copy(this.controller.position);
      Object.assign(this.groundView, this.controller.ground);
    } else {
      this.controller.update(dt, this.origin, this.attitude);
      if (view === 'free') this.origin.copy(this.controller.position);
    }
    const activeCamera = this.camera;
    const renderTransition = this.transition > 0;
    const orbitPosition = renderTransition ? activeCamera.position.clone() : null;
    const orbitRotation = renderTransition ? activeCamera.quaternion.clone() : null;
    if (renderTransition) {
      const weight = T.MathUtils.smoothstep(this.transition, 0, 1);
      const focus = this.controller.orbit.target;
      const aim = this.temp.copy(focus).addScaledVector(this.transitionFocus, weight);
      const offset = activeCamera.position.clone().sub(focus);
      const previous = offset.clone().add(this.transitionOffset).sub(this.transitionFocus);
      const radius = T.MathUtils.lerp(offset.length(),previous.length(),weight);
      const arc = new T.Quaternion().setFromUnitVectors(offset.normalize(),previous.normalize());
      activeCamera.position.copy(offset).applyQuaternion(new T.Quaternion().slerp(arc,weight))
        .multiplyScalar(radius).add(aim);
      activeCamera.lookAt(aim);
      this.controller.position.copy(activeCamera.position).add(this.origin);
      this.transition = Math.max(0, this.transition - dt * 0.93);
    }
    this.world.moon.position.copy(moon).sub(this.origin);
    const eye = this.controller.position;
    const focalPixels = this.canvas.height * activeCamera.projectionMatrix.elements[5] / 2;
    const apparent = (point: T.Vector3, diameter: number) =>
      diameter * focalPixels / Math.max(1, eye.distanceTo(point));
    this.world.detailMoon(apparent(moon, 2 * MOON_RADIUS), this.highQuality);
    const craftPixels = apparent(craft, 10);
    this.closeVehicle = craftPixels > (this.closeVehicle ? 28 : 42);
    if (time > 22 && view !== 'cabin' && craftPixels > 20) void this.vehicles.loadDetail(this.assets);
    this.world.updateMoon(this.world.moon,time,moon,this.sunState.position);
    this.world.lines.visible = view === 'map';
    this.world.lines.position.copy(this.origin).negate();
    this.base.site.visible = apparent(this.padPosition, 120) > 1;
    this.base.site.position.copy(this.padPosition).sub(this.origin);
    this.base.site.quaternion.copy(this.padRotation);
    if (this.base.site.visible) this.base.update(time);
    this.vehicles.exhaust.position.copy(this.base.site.position);
    this.vehicles.exhaust.quaternion.copy(this.padRotation);
    const waterPosition = this.waterSite.clone().applyQuaternion(this.earthFrame);
    this.water.visible = this.origin.distanceTo(waterPosition) < 70_000 && time >= ENTRY;
    this.water.position.copy(waterPosition).sub(this.origin);
    this.water.quaternion.setFromUnitVectors(north, waterPosition.normalize());
    this.spray.mesh.position.copy(this.water.position);
    this.spray.mesh.quaternion.copy(this.water.quaternion);
    this.spray.update(this.splashAge);
    this.interior.room.visible = view === 'cabin';
    if (view === 'cabin') this.interior.update(time, this.data, this.attitude);
    for (const object of [this.interior.room, this.vehicles.stack, this.vehicles.orion]) {
      object.position.copy(craft).sub(this.origin);
      object.quaternion.copy(this.attitude);
    }
    this.vehicles.update(time + Math.max(0, this.splashAge), view === 'cabin', this.closeVehicle);
    if (craftPixels < .45) this.vehicles.orion.visible = false;
    if (craftPixels < .08) this.vehicles.stack.visible = false;
    for (const { stage, initialFrame, path } of this.spent) {
      const elapsed = time - stage.epoch;
      stage.object.visible = elapsed >= 0 && elapsed < stage.span;
      if (!stage.object.visible) continue;
      stage.object.quaternion.setFromAxisAngle(stage.axis, elapsed * stage.spin).premultiply(initialFrame);
      if (stage.epoch === ICPS_SEP) {
        const { range, slew } = proximity(elapsed);
        stage.object.position.set(0,-range,0).applyQuaternion(initialFrame).add(craft);
        stage.object.quaternion.setFromAxisAngle(stage.axis,slew).premultiply(initialFrame);
      } else if (path.length > 1) {
        const index = Math.floor(elapsed / stageStep);
        stage.object.position.copy(path[index]).lerp(path[index + 1], elapsed / stageStep - index);
      } else {
        stage.object.position.copy(stage.pivot).addScaledVector(stage.kick, elapsed)
          .applyQuaternion(initialFrame).add(craft);
      }
      stage.object.position.sub(this.origin);

    }

    this.lightDirection.subVectors(this.sunState.position,this.controller.position).normalize();
    const cameraWorld = this.controller.position;
    const altitude = earthAltitude(cameraWorld, time);
    const air = Math.exp(-Math.max(altitude, 0) / 13_500);
    const fixedEye = cameraWorld.clone().applyQuaternion(this.earthFrame.clone().invert());
    const nearPad = fixedEye.distanceTo(padOrigin) < 3200;
    const terrainPoint = view === 'earth' ? this.controller.ground : geographic(fixedEye);
    const loadTerrain = !nearPad && (view === 'earth' || view === 'free' && altitude < 8000);
    this.terrain.update(terrainPoint.latitude, terrainPoint.longitude, this.origin, this.earthFrame, loadTerrain);
    this.groundView.status = this.terrain.status;
    if (view === 'earth' && cameraWorld.clone().normalize().dot(this.lightDirection) < 0.3) {
      const vertical = cameraWorld.clone().normalize();
      this.lightDirection.projectOnPlane(vertical).addScaledVector(vertical, 0.8).normalize();
      this.groundView.status = [this.groundView.status, 'Daylight view'].filter(Boolean).join(' · ');
    }
    const daylight = T.MathUtils.clamp(cameraWorld.clone().normalize().dot(this.lightDirection) + 0.36, 0.12, 1);
    const padClose = this.origin.distanceToSquared(this.padPosition) < 2800 ** 2;
    const illumination = sunlight(craft,moon,this.sunState.position);
    this.sun.intensity = view === 'earth' || view === 'map' ? 3 : 3 * illumination;
    this.sun.castShadow = padClose && time < 18;
    this.sun.target.position.copy(this.sun.castShadow ? this.base.site.position : this.temp.set(0, 0, 0));
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.lightDirection, 760);
    this.water.material.uniforms.daylight.value = daylight;
    this.water.material.uniforms.clock.value = time - SPLASHDOWN + Math.max(0, this.splashAge);
    this.water.material.uniforms.impact.value = this.splashAge;
    this.lowFog.color.copy(haze).multiplyScalar(0.38 + daylight * 0.53);
    this.lowFog.density = 0.000067 * air ** 2.2;
    this.scene.fog = air > 0.04 ? this.lowFog : null;
    this.earth.update(activeCamera, cameraWorld, this.earthFrame, this.lightDirection, time, this.sunState.position.distanceTo(cameraWorld));
    this.scene.environment = altitude < 32_000 ? this.groundProbe : this.orbitalProbe;
    this.scene.environmentIntensity = view === 'cabin' ? 0.6 : 0.72;
    this.scene.environmentRotation.setFromQuaternion(new T.Quaternion().setFromUnitVectors(north, cameraWorld.clone().normalize()));
    this.ambient.intensity = view === 'cabin' ? 0.76 : 0.49 + air * 0.47;
    this.background.copy(black);
    this.scene.background = this.background;
    if (time >= SPLASHDOWN) this.vehicles.orion.position.addScaledVector(craft.clone().normalize(), 0.9);
    this.output.render(this.scene, activeCamera);
    for (const label of this.mapLabels) {
      if (view !== 'map') {
        label.style.display = 'none';
        continue;
      }
      const position = label.dataset.body === 'moon' ? moon : label.dataset.body === 'orion' ? craft : new T.Vector3();
      const point = this.temp.copy(position).sub(this.origin).project(this.camera);
      const visible = point.z < 1 && Math.abs(point.x) < 0.98 && Math.abs(point.y) < 0.98;
      label.style.display = visible ? 'block' : 'none';
      label.style.left = `${(point.x + 1) * 50}%`;
      label.style.top = `${(1 - point.y) * 50}%`;
    }
    if (orbitPosition && orbitRotation) {
      activeCamera.position.copy(orbitPosition);
      activeCamera.quaternion.copy(orbitRotation);
    }
  }
}
