import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DEG, ecef, EQUATOR, localFrame } from '../mission/coordinates';
import { CABIN_RESET, constrainCabin } from './cabin';

export type View = 'track' | 'earth' | 'cabin' | 'map' | 'free';
const up = new T.Vector3(0, 1, 0);
const forward = new T.Vector3(), right = new T.Vector3(), motion = new T.Vector3();

export class FlightControls {
  orbit: OrbitControls;
  readonly position = new T.Vector3();
  private readonly cabinPosition = CABIN_RESET.clone();
  private readonly freePosition = new T.Vector3();
  readonly ground = { latitude: 28.62585, longitude: -80.62349, elevation: 0 };
  private readonly groundFrame = new T.Quaternion();
  private groundClearance = 1.7;
  private groundSpeed = 4;
  private grounded = false;
  private readonly keys = new Set<string>();
  private readonly look = new T.Euler(0, 0, 0, 'YXZ');
  private readonly groundLook = new T.Euler(0.055, -54 * DEG, 0, 'YXZ');
  private dragPointer: number | null = null;
  private speed = 12;
  private readonly freeFrame = new T.Quaternion();
  private readonly velocity = new T.Vector3();
  private readonly delta = new T.Quaternion();
  get flightSpeed() { return this.speed; }
  view: View = 'track';

  constructor(readonly camera: T.PerspectiveCamera, private readonly canvas: HTMLCanvasElement) {
    this.orbit = this.makeOrbit();

    const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ShiftLeft', 'ShiftRight']);
    window.addEventListener('keydown', (event) => {
      if (this.view === 'cabin' && event.code === 'KeyV' && !event.repeat) {
        const left = this.cabinPosition.x > 0;
        // ART002_WINDOW±Y normals expressed in cabin coordinates.
        this.look.set(.7578, left ? .1657 : -.1657, 0);
        this.cabinPosition.set(left ? -.265 : .265,.248,-1.37);
        return;
      }
      if (this.view === 'cabin' && event.code === 'KeyC' && !event.repeat) {
        this.look.set(0, 0, 0);
        this.cabinPosition.copy(CABIN_RESET);
        return;
      }
      if (!this.isFirstPerson || !movementKeys.has(event.code)
          || (event.target instanceof HTMLElement && event.target.matches('button, input, select, summary, a'))) return;
      event.preventDefault();
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => { this.keys.delete(event.code); });
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (event) => {
      if (!this.isFirstPerson || event.button !== 0) return;
      this.dragPointer = event.pointerId;
      canvas.setPointerCapture(event.pointerId);
      canvas.focus();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, () => { this.dragPointer = null; });
    }
    canvas.addEventListener('dblclick', () => {
      if (this.isFirstPerson) {
        try {
          void canvas.requestPointerLock()?.catch(() => undefined);
        } catch { /* Drag to look remains available when pointer lock is restricted. */ }
      }
    });
    canvas.addEventListener('pointermove', (event) => {
      if (this.isFirstPerson && (this.dragPointer === event.pointerId || document.pointerLockElement === canvas)) {
        if (this.view === 'free') {
          const gain = .0022 * this.camera.fov / 54;
          this.look.set(-event.movementY * gain, -event.movementX * gain, 0);
          this.freeFrame.multiply(this.delta.setFromEuler(this.look)).normalize();
          return;
        }
        this.look.y -= event.movementX * 0.003;
        this.look.x = T.MathUtils.clamp(this.look.x - event.movementY * 0.003, -1.54, 1.54);
      }
    });
    canvas.addEventListener('wheel', (event) => {
      if (this.view !== 'free' && this.view !== 'earth') return;
      event.preventDefault();
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 600 : 1);
      const factor = Math.exp(-T.MathUtils.clamp(pixels, -300, 300) * .003);
      if (this.view === 'free' && event.shiftKey) {
        this.camera.fov = T.MathUtils.clamp(this.camera.fov / factor, 15, 95);
        this.camera.updateProjectionMatrix();
        return;
      }
      if (this.view === 'earth') this.groundSpeed = T.MathUtils.clamp(this.groundSpeed * factor, 0.7, 180);
      else this.speed = T.MathUtils.clamp(this.speed * factor, 0.5, 250_000);
    }, { passive: false });
    canvas.addEventListener('webglcontextlost', () => this.keys.clear());
  }

  get isFirstPerson() { return this.view === 'cabin' || this.view === 'free' || this.view === 'earth'; }

  setGround(latitude: number, longitude: number, heading: number) {
    this.ground.latitude = T.MathUtils.clamp(latitude, -89.999, 89.999);
    this.ground.longitude = longitude === 180 ? -180 : longitude;
    this.ground.elevation = 0;
    this.groundClearance = 1.7;
    this.grounded = false;
    this.look.set(0.055, -heading * DEG, 0);
    this.groundLook.copy(this.look);
    this.canvas.focus({ preventScroll: true });
  }

  private makeOrbit() {
    const orbit = new OrbitControls(this.camera, this.canvas);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.13;
    orbit.enablePan = false;
    orbit.minDistance = 3;
    orbit.maxDistance = 800_000_000;
    orbit.zoomSpeed = 1.1;
    return orbit;
  }

  setOrbitPose(target: T.Vector3, offset: T.Vector3, vertical: T.Vector3) {
    this.orbit.dispose();
    this.camera.up.copy(vertical);
    this.camera.position.copy(target).add(offset);
    // OrbitControls captures camera.up at construction.
    this.orbit = this.makeOrbit();
    this.orbit.target.copy(target);
    this.orbit.update();
  }

  setView(view: View, currentWorld: T.Vector3, currentAttitude = this.camera.quaternion) {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.keys.clear();
    if (this.view === 'earth') this.groundLook.copy(this.look);
    this.view = view;
    this.velocity.setScalar(0);
    this.camera.fov = view === 'cabin' ? 71 : 54;
    this.camera.updateProjectionMatrix();
    this.orbit.enabled = !this.isFirstPerson;
    this.canvas.dataset.view = view;
    if (view === 'cabin') {
      this.cabinPosition.copy(CABIN_RESET);
      this.look.set(0, 0, 0);
    }
    if (view === 'free') {
      this.freePosition.copy(currentWorld);
      this.freeFrame.copy(currentAttitude);
      this.speed = T.MathUtils.clamp(this.camera.position.length() * .28, 2, 250000);
    }
    if (view === 'earth') this.look.copy(this.groundLook);
    if (this.isFirstPerson) this.canvas.focus({ preventScroll: true });
  }

  updateGround(dt: number, rotation: T.Quaternion, altitude: (latitude: number, longitude: number) => number | undefined) {
    const held = (key: string) => Number(this.keys.has(key));
    const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = this.groundSpeed * (boost ? 5 : 1);
    forward.set(0, 0, -1).applyAxisAngle(up, this.look.y);
    right.set(1, 0, 0).applyAxisAngle(up, this.look.y);
    motion.copy(forward).multiplyScalar(held('KeyW') - held('KeyS')).addScaledVector(right, held('KeyD') - held('KeyA'));
    if (motion.lengthSq() > 0) motion.normalize().multiplyScalar(dt * speed);
    const point = this.ground;
    point.latitude = T.MathUtils.clamp(point.latitude - motion.z / (EQUATOR * DEG), -89.999, 89.999);
    const longitudeRadius = EQUATOR * Math.cos(point.latitude * DEG);
    point.longitude = ((point.longitude + motion.x / (longitudeRadius * DEG) + 540) % 360) - 180;
    this.groundClearance = T.MathUtils.clamp(this.groundClearance + dt * speed * (held('KeyE') - held('KeyQ')), 1.7, 3200);
    const height = altitude(point.latitude, point.longitude);
    if (height !== undefined) {
      point.elevation = this.grounded ? Math.max(height, T.MathUtils.damp(point.elevation, height, 10, dt)) : height;
      this.grounded = true;
    }
    this.position.copy(ecef(point.latitude, point.longitude, point.elevation + this.groundClearance)).applyQuaternion(rotation);
    this.groundFrame.copy(rotation).multiply(localFrame(point.latitude, point.longitude));
    this.camera.quaternion.setFromEuler(this.look).premultiply(this.groundFrame);
    this.camera.position.set(0, 0, 0);
  }

  update(dt: number, anchor: T.Vector3, frame: T.Quaternion) {
    if (!this.isFirstPerson) {
      this.orbit.update();
      this.position.copy(this.camera.position).add(anchor);
      return;
    }
    const inCabin = this.view === 'cabin';
    const position = inCabin ? this.cabinPosition : this.freePosition;
    if (inCabin) this.camera.quaternion.setFromEuler(this.look);
    else this.camera.quaternion.copy(this.freeFrame);
    forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);

    right.set(1, 0, 0).applyAxisAngle(up, this.look.y);
    const held = (key: string) => Number(this.keys.has(key));
    motion.copy(forward).multiplyScalar(held('KeyW') - held('KeyS')).addScaledVector(right, held('KeyD') - held('KeyA'));
    const lift = held('KeyE') + held('Space') - held('KeyQ');
    if (!inCabin) {
      motion.set(held('KeyD') - held('KeyA'), lift, held('KeyS') - held('KeyW')).applyQuaternion(this.freeFrame);
    } else motion.y += lift;
    const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    if (!inCabin) {
      motion.normalize().multiplyScalar(this.speed * (boost ? 8 : 1));
      const response = motion.lengthSq() ? 9 : 16;
      const blend = 1 - Math.exp(-response * dt);
      position.addScaledVector(this.velocity, blend / response).addScaledVector(motion, dt - blend / response);
      this.velocity.lerp(motion, blend);
    } else position.addScaledVector(motion.normalize(), dt * .85);
    if (inCabin) {
      constrainCabin(position);
      this.camera.quaternion.premultiply(frame);
      this.camera.position.copy(position).applyQuaternion(frame);
      this.position.copy(this.camera.position).add(anchor);
    } else {
      this.camera.position.set(0, 0, 0);
      this.position.copy(position);
    }
  }
}
