import { wingTransform, type FrameTrack } from '../mission/flightFrames';
import { separateUpper } from './upperStage';
import { finishGroup, finishMesh } from './materials';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { asset } from '../mission/coordinates';
import { STACK_REFERENCE } from '../mission/ephemeris';
import { APOGEE_RAISE, COVER, PILOTS, burns, ARRAY_DEPLOY, BOOSTER_SEP, CORE_CUTOFF, CORE_SEP, FAIRING_SEP, PROX_DURATION, DROGUES, ENTRY, ICPS_SEP, MAINS, PERIGEE_RAISE, SERVICE_SEP, SPLASHDOWN, TOWER_SEP } from '../mission/timeline';
import { box, cylinder, paint, tube } from './geometry';
import { orionDetail } from './orionDetail';

function plumeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [stop, opacity] of [[0, 1], [0.19, 0.8], [0.45, 0.34], [0.7, 0.09], [1, 0]]) {
    gradient.addColorStop(stop, 'rgba(255,255,255,' + opacity + ')');
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, 96, 96);
  return new T.CanvasTexture(canvas);
}

function makePlume(texture: T.Texture, x: number, y: number, width: number, length: number, color: number) {
  const sprite = new T.Sprite(new T.SpriteMaterial({
    map: texture, color, transparent: true, depthWrite: false, opacity: 0.88, blending: T.AdditiveBlending, toneMapped: false,
  }));
  sprite.center.set(0.5, 0.9);
  sprite.position.set(x, y, 0);
  sprite.scale.set(width, length, 1);
  return sprite;
}

function flameColumn(x: number, y: number, radius: number, length: number, color: number) {
  const geometry = new T.LatheGeometry([
    new T.Vector2(0, -length), new T.Vector2(radius * 0.6, -length * 0.68),
    new T.Vector2(radius * 1.65, -length * 0.27), new T.Vector2(radius, 0), new T.Vector2(0, 0),
  ], 28);
  const material = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(color) }, clock: { value: 0 }, length: { value: length } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
    vertexShader: `
      varying vec3 plumePoint;
      varying vec3 plumeNormal;
      varying vec3 viewPoint;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        plumePoint = position;
        plumeNormal = normalize(normalMatrix * normal);
        viewPoint = -mvPosition.xyz;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float clock;
      uniform float length;
      varying vec3 plumePoint;
      varying vec3 plumeNormal;
      varying vec3 viewPoint;
      #include <logdepthbuf_pars_fragment>
      void main() {
        float distanceFromNozzle = -plumePoint.y / length;
        float edge = smoothstep(0., .9, abs(dot(normalize(viewPoint), normalize(plumeNormal))));
        float flicker = .86 + .14 * sin(plumePoint.y * 1.7 + clock * 31.);
        float opacity = (1. - smoothstep(.10, 1., distanceFromNozzle)) * (.25 + .75 * edge) * flicker;
        gl_FragColor = vec4(mix(vec3(1., .96, .84), tint, distanceFromNozzle) * (3.4 - 2.3 * distanceFromNozzle), opacity);
        #include <logdepthbuf_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, 0);
  return mesh;
}

export async function makeVehicles(tracks: FrameTrack[]) {
  const loader = new GLTFLoader();
  const [stackModel, capsuleModel] = await Promise.all([
    loader.loadAsync(asset('models/nasa-sls-block-1.glb')),
    loader.loadAsync(asset('models/nasa-orion-capsule.glb')),
  ]);
  const stack = new T.Group(), core = new T.Group(), abort = new T.Group(), icps = new T.Group();
  const panelsOutward = [new T.Group(), new T.Group(), new T.Group()];
  const boosters = [new T.Group(), new T.Group()];
  const stackParts = new T.Group();
  stackParts.position.y = -STACK_REFERENCE;
  stack.add(stackParts);
  stackParts.add(core, abort, ...panelsOutward, ...boosters);
  for (const mesh of [...stackModel.scene.children[0].children]) {
    if (mesh.name.startsWith('Upper') && mesh instanceof T.Mesh) {
      separateUpper(mesh, core, icps, abort, panelsOutward);
      continue;
    }
    const parent = mesh.name.startsWith('BoosterLeft') ? boosters[0] : mesh.name.startsWith('BoosterRight') ? boosters[1]
      : mesh.name.startsWith('Abort') ? abort : core;
    parent.add(mesh);
  }

  const white = paint(0xd5dce2, 0.16), foil = paint(0xb9a893, 0.37, 0.52), graphite = paint(0x282e37, 0.22);
  const gold = paint(0xb89c62, 0.24), panelFrame = paint(0xa6aeb6, 0.28);
  const orion = new T.Group();
  const capsule = capsuleModel.scene;
  orion.add(capsule);
  const forwardCover = new T.Group();
  cylinder(forwardCover, 0.65, 1.06, 0.34, 1.51, white);
  cylinder(forwardCover, 0.61, 0.65, 0.08, 1.72, foil);
  orion.add(forwardCover);
  const service = new T.Group();
  orion.add(service);
  cylinder(service, 2.45, 2.21, 0.37, -1.6, white);
  cylinder(service, 2.11, 2.11, 3.78, -3.58, foil);
  cylinder(service, 2.14, 2.14, 0.24, -4.95, white);
  cylinder(service, 2.17, 1.94, 0.42, -5.57, white);
  cylinder(service, 0.39, 0.69, 0.8, -6.04, graphite);
  cylinder(service, 0.68, 0.69, 0.12, -6.47, foil);
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    const rib = box(service, [0.17, 3.27, 0.12], [2.12 * Math.sin(angle), -3.57, 2.12 * Math.cos(angle)], i % 4 === 0 ? white : gold);
    rib.rotation.y = angle;
  }
  const insulation = paint(0xd7b68a, 0.1);
  orion.add(icps);
  cylinder(icps, 2.68, 2.68, .12, -5.91, white);
  cylinder(icps, 2.53, 2.53, 5.86, -8.95, insulation);
  cylinder(icps, 2.48, 1.1, .84, -12.22, graphite);
  cylinder(icps, 1.1, 0.81, 2.1, -13.6, foil);
  cylinder(icps, 0.58, 0.64, 0.9, -15.0, graphite);

  const solarCanvas = document.createElement('canvas');
  solarCanvas.width = 384;
  solarCanvas.height = 160;
  const context = solarCanvas.getContext('2d')!;
  context.fillStyle = '#303d52';
  context.fillRect(0, 0, 384, 160);
  for (let x = 0; x < 18; x++) for (let y = 0; y < 8; y++) {
    context.fillStyle = ['#222d50', '#24345c', '#273c64', '#29375d'][(x * 7 + y * 3) % 4];
    context.fillRect(3 + 21 * x, 3 + 19.5 * y, 19, 17.5);
  }
  const solarTexture = new T.CanvasTexture(solarCanvas);
  solarTexture.colorSpace = T.SRGBColorSpace;
  solarTexture.anisotropy = 8;
  const solar = new T.MeshStandardMaterial({ map: solarTexture, metalness: 0.36, roughness: 0.46, side: T.DoubleSide });
  const panels: T.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const base = new T.Group();
    base.rotation.y = [1, -1, -5, 5][i] * Math.PI / 6;
    base.position.y = -4.35;
    service.add(base);
    const pivot = new T.Group();
    pivot.position.x = 2.1;
    base.add(pivot);
    panels.push(pivot);
    box(pivot, [1.35, 0.16, 0.21], [0.68, 0, 0], panelFrame);
    for (let j = 0; j < 3; j++) {
      const x = 2.2 + j * 1.62;
      box(pivot, [1.56, 0.046, 1.82], [x, 0, 0], panelFrame);
      for (const sign of [-1, 1]) {
        const cells = new T.Mesh(new T.PlaneGeometry(1.51, 1.77), solar);
        cells.rotation.x = -sign * Math.PI / 2;
        cells.position.set(x, sign * 0.026, 0);
        pivot.add(cells);
      }
    }
  }

  const texture = plumeTexture();
  const flame = new T.Group();
  const flames = [
    flameColumn(0, 3.4, 2.45, 37, 0xff9f40),
    flameColumn(0, 3.1, 1.55, 24, 0xffead1),
    flameColumn(-6.3, 5, 1.63, 53, 0xffa45c),
    flameColumn(6.3, 5, 1.63, 53, 0xffa45c),
  ];
  flame.position.y = -STACK_REFERENCE;
  flame.add(...flames);
  stack.add(flame);

  const engine = makePlume(texture, 0, -6.1, 2.8, 15, 0x9acfff);
  const upperEngine = makePlume(texture, 0, -15.0, 3.2, 20, 0xe7d5ff);
  const heating = makePlume(texture, 0, -1.7, 8, 11, 0xff7331);
  orion.add(engine, upperEngine, heating);

  const exhaust = new T.Group();
  const puffs: T.Sprite[] = [];
  for (let i = 0; i < 46; i++) {
    const material = new T.SpriteMaterial({ map: texture, color: i % 4 === 0 ? 0xb8a897 : 0xe7dcd1, transparent: true, depthWrite: false });
    const puff = new T.Sprite(material);
    exhaust.add(puff);
    puffs.push(puff);
  }
  const chute = new T.Group(), drogues = new T.Group();
  const pilots = new T.Group(), extraction = new T.Group();
  orion.add(chute, drogues, pilots);
  const canopyMaterial = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.88 });
  const canvasColors = [new T.Color(0xdf692f), new T.Color(0xece7dd)];
  const canopyGeometry = new T.SphereGeometry(11, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2.7).toNonIndexed();
  const uv = canopyGeometry.attributes.uv;
  const colors = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i += 3) {
    const stripe = Math.floor((uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3 * 20) % 2;
    for (let j = 0; j < 3; j++) canvasColors[stripe].toArray(colors, (i + j) * 3);
  }
  canopyGeometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  function parachute(target: T.Group, x: number, z: number, size: number, height: number) {
    const canopy = new T.Mesh(canopyGeometry, canopyMaterial);
    canopy.scale.set(size, size * 0.66, size);
    canopy.position.set(x, height, z);
    const cords = new T.Group();
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      tube(cords, [[0, 1.5, 0], [x + 10 * size * Math.cos(angle), height + 3 * size, z + 10 * size * Math.sin(angle)]], 0.032, white);
    }
    const rig = new T.Group();
    rig.add(canopy, cords);
    target.add(rig);
  }
  for (const [x, z] of [[0, -8], [-8, 5], [8, 5]]) parachute(chute, x, z, 1, 25);
  for (let i=0;i<3;i++) {
    const x=Math.sin(i*2*Math.PI/3), z=-Math.cos(i*2*Math.PI/3);
    parachute(pilots,5*x,5*z,.153,20);
    parachute(extraction,2*x,2*z,.097,8);
  }
  for (const x of [-3.8, 3.8]) parachute(drogues, x, 0, 0.34, 15);

  const panelsOut = (root: T.Group) => {
    const copy = root.clone(true);
    for (const base of copy.children.slice(-4)) if (base.children.length) base.children[0].rotation.z = 0;
    return copy;
  };
  stack.traverse(mesh => {
    if (mesh instanceof T.Mesh) finishMesh(mesh, mesh.name === 'CoreTank' ? 'foam' : 'steel', 3);
  });
  finishGroup(orion, new Map([[insulation, 'foam'], [canopyMaterial, 'textile']]), 'steel', 2);
  const debris = [
    ...panelsOutward.map((source,i) => {
      const angle = 2 * Math.PI * i / 3;
      const x = Math.cos(angle), z = Math.sin(angle);
      return { source, epoch: FAIRING_SEP, span: 36, pivot: [2.4*x,80.4-STACK_REFERENCE,2.4*z],
        sourceOffset: -STACK_REFERENCE, kick: [5*x,-1,5*z], spin: .43, axis: [z,0,-x] };
    }),
    { source: boosters[0], epoch: BOOSTER_SEP, span: 48, pivot: [-6.25, 28 - STACK_REFERENCE, 0], sourceOffset: -STACK_REFERENCE, kick: [-5.0, -3.2, 0.4], spin: .19, axis: [0,0,1] },
    { source: boosters[1], epoch: BOOSTER_SEP, span: 48, pivot: [6.25, 28 - STACK_REFERENCE, 0], sourceOffset: -STACK_REFERENCE, kick: [5.0, -3.2, -0.3], spin: -.19, axis: [0,0,1] },
    { source: abort, epoch: TOWER_SEP, span: 26, pivot: [0, 93 - STACK_REFERENCE, 0], sourceOffset: -STACK_REFERENCE, kick: [3, 35, -2], spin: .045 },
    { source: core, epoch: CORE_SEP, span: 80, pivot: [0, 33 - STACK_REFERENCE, 0], sourceOffset: -STACK_REFERENCE, kick: [-.03, -1.65, .025], spin: -.004 },
    { source: icps, epoch: ICPS_SEP, span: PROX_DURATION + 900, pivot: [0, -10.3, 0], sourceOffset: 0, kick: [0.20, -0.36, 0.14], spin: 0, axis: [1,0,0] },
    { source: panelsOut(service), epoch: SERVICE_SEP, span: 140, pivot: [0, -4, 0], sourceOffset: 0, kick: [-0.32, -0.84, 0.15], spin: -0.08 },
    { source: forwardCover, epoch: COVER, span: 25, pivot: [0, 1.6, 0], sourceOffset: 0, kick: [2.4, 4.5, -1.3], spin: 0.62 },
  ].map(({ source, pivot, sourceOffset, kick, ...event }) => {
    const object = new T.Group();
    const pivotVector = new T.Vector3().fromArray(pivot);
    const model = source.clone(true);
    model.position.set(0, sourceOffset, 0).sub(pivotVector);
    object.add(model);
    object.visible = false;
    const axis = new T.Vector3().fromArray('axis' in event ? event.axis as number[] : [.35,.21,.913]).normalize();
    return { ...event, axis, object, pivot: pivotVector, kick: new T.Vector3().fromArray(kick) };
  });
  const coverRig = debris.find(part=>part.epoch===COVER)!;
  extraction.position.y=-1.5;
  coverRig.object.add(extraction);
  let detailed: Awaited<ReturnType<typeof orionDetail>> | undefined;
  let loadingDetail = false;
  async function loadDetail(detailLoader: GLTFLoader) {
    if (detailed || loadingDetail) return;
    loadingDetail = true;
    try {
      detailed = await orionDetail(detailLoader);
      detailed.capsule.visible = detailed.service.visible = false;
      orion.add(detailed.capsule, detailed.service);
      // The separated service module uses the same textured mesh with its solar wings deployed.
      detailed.deploy(1,tracks,SERVICE_SEP);
      const released = debris.find((part) => part.epoch === SERVICE_SEP)!;
      const releasedService = detailed.service.clone(true);
      releasedService.visible = true;
      releasedService.position.sub(released.pivot);
      released.object.clear();
      released.object.add(releasedService);
    } catch (error) {
      console.warn('Using the lightweight Orion model.', error);
    }
  }

  function update(time: number, interior: boolean, close: boolean) {
    const useDetail = close && !!detailed;
    const isStack = time < CORE_SEP;
    stack.visible = isStack && !interior;
    orion.visible = !interior;
    core.visible = isStack;
    panelsOutward.forEach(panel => { panel.visible = time < FAIRING_SEP; });
    boosters.forEach((booster) => { booster.visible = time < BOOSTER_SEP; });
    abort.visible = time < TOWER_SEP;
    flame.visible = time > 0 && time < CORE_CUTOFF;
    for (const column of flames) column.material.uniforms.clock.value = time;
    flame.scale.y = 0.93 + 0.07 * Math.cos(time * 20);
    flames[2].visible = flames[3].visible = time < BOOSTER_SEP;
    icps.visible = time < ICPS_SEP;
    capsule.visible = !useDetail && time >= TOWER_SEP;
    service.visible = time >= FAIRING_SEP && time < SERVICE_SEP && !useDetail;
    if (detailed) {
      detailed.capsule.visible = close && time >= TOWER_SEP;
      detailed.service.visible = close && time >= FAIRING_SEP && time < SERVICE_SEP;
    }
    forwardCover.visible = time >= TOWER_SEP && time < COVER && !useDetail;
    const deployed = T.MathUtils.smoothstep(time, ARRAY_DEPLOY, ARRAY_DEPLOY + 140);
    if (!useDetail && !interior && service.visible) for (const panel of panels) {
      panel.rotation.set(0,0,(1-deployed)*Math.PI/2);
      const base = panel.parent!.quaternion;
      const rotation = wingTransform(new T.Vector3(1,0,0).applyQuaternion(base),tracks,time);
      if (rotation) panel.quaternion.copy(base).invert().multiply(rotation).multiply(base);
    }
    if (useDetail && !interior) detailed?.deploy(deployed,tracks,time);
    const burn = burns.find(b=>time >= b.start && time < b.start+b.seconds);
    engine.visible = !!burn && time < SERVICE_SEP;
    if (engine.visible) engine.scale.set(2.8,15,1).multiplyScalar(burn===burns[0] ? 1 : .22);
    upperEngine.visible = time >= PERIGEE_RAISE - 17 && time <= PERIGEE_RAISE + 4
      || time >= APOGEE_RAISE - 45 && time <= APOGEE_RAISE + 16;
    heating.visible = time >= ENTRY + 18 && time < ENTRY + 300;
    if (heating.visible) heating.material.opacity = 0.4 * Math.sin((time - ENTRY - 18) * Math.PI / 282);
    extraction.scale.setScalar(T.MathUtils.smoothstep(time,COVER,COVER+1.6));
    pilots.visible = time>=PILOTS && time<MAINS+7;
    if (pilots.visible) {
      pilots.scale.setScalar(T.MathUtils.smoothstep(time,PILOTS,MAINS));
      pilots.position.y=Math.max(0,time-MAINS)*10;
    }
    drogues.visible = time >= DROGUES && time < MAINS;
    drogues.scale.setScalar(Math.max(0.12, T.MathUtils.smoothstep(time, DROGUES, DROGUES + 4.5)));
    chute.visible = time >= MAINS && time < SPLASHDOWN + 5;
    for (const [index, rig] of chute.children.entries()) {
      const start = MAINS + index * 0.54;
      const reefed = T.MathUtils.smoothstep(time, start, start + 3.1);
      const opened = T.MathUtils.smoothstep(time, start + 6, start + 15);
      const drop = 1 - T.MathUtils.smoothstep(time, SPLASHDOWN, SPLASHDOWN + 5);
      rig.visible = time >= start;
      rig.scale.set((0.05 + 0.36 * reefed + 0.59 * opened) * drop,
        (0.25 + 0.5 * reefed + 0.25 * opened) * drop, (0.05 + 0.36 * reefed + 0.59 * opened) * drop);
      rig.rotation.z = 0.08 * Math.sin(time * 1.7 + index * 1.8);
      rig.rotation.x = 0.05 * Math.cos(time * 1.9 - index);
    }

    exhaust.visible = time > 0 && time < 38 && !interior;
    if (exhaust.visible) puffs.forEach((puff, index) => {
      const age = time - (index % 16) * 0.78;
      const angle = index * 2.39996;
      puff.visible = age > 0 && age < 28;
      if (!puff.visible) return;
      const spread = age * (3 + index % 4) + 2;
      puff.position.set(Math.cos(angle) * spread - age * 0.75, 4 + age * (0.32 + index % 3 * 0.27), Math.sin(angle) * spread);
      const size = 8 + age * (2.6 + index % 5 * 0.4);
      puff.scale.set(size, size * 0.58, 1);
      puff.material.opacity = 0.78 * (1 - age / 28) * Math.min(1, age * 2);
    });
  }

  for (const vehicle of [stack, orion]) vehicle.traverse((object) => {
    if (object instanceof T.Mesh && !(object.material instanceof T.ShaderMaterial)) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return { stack, orion, exhaust, debris, update, loadDetail };
}
