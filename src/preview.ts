import {flightTour} from './flightTour';
import {orbitScene} from './orbitScene';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export async function preview(host:HTMLElement, report:(text:string,ratio:number)=>void) {
  const base=host.dataset.base!;
  const renderer=new T.WebGLRenderer({logarithmicDepthBuffer:true,alpha:true,antialias:true,powerPreference:'low-power'});
  const draco=new DRACOLoader().setDecoderPath(base+'decoders/draco/').setWorkerLimit(2);
  const loader=new GLTFLoader().setDRACOLoader(draco);
  const [model,map]=await Promise.all([
    loader.loadAsync(base+host.dataset.model),
    new T.TextureLoader().loadAsync(base+'textures/lro.jpg'),
  ]).finally(()=>draco.dispose());

  report('Preparing the sky',.35);
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(36,1,100,2e9);
  const env=new RoomEnvironment();
  const pmrem=new T.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(env,.04).texture;
  scene.environmentIntensity=.27;
  env.dispose();
  pmrem.dispose();
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.92;
  const sun=new T.DirectionalLight(0xfff6ec,2.7);
  sun.position.set(-5,6,2.8);
  const rim=new T.DirectionalLight(0x87baff,2.6);
  rim.position.set(5,1,-4);
  map.colorSpace=T.SRGBColorSpace;
  const moon=new T.Mesh(new T.SphereGeometry(7.6,96,64),new T.MeshStandardMaterial({map,color:0x9ca5b5,roughness:1,envMapIntensity:.12}));
  moon.rotation.y=-1.85;
  const ship=new T.Group();
  model.scene.position.y=1.45;
  ship.add(model.scene);
  scene.add(ship,moon,sun,rim,new T.HemisphereLight(0xd5e6ff,0x243546,.12));
  const canvas=renderer.domElement;
  canvas.tabIndex=0;
  canvas.title='Drag to rotate · Double-click to reset';
  canvas.addEventListener('webglcontextlost',()=>host.classList.remove('ready'));
  canvas.addEventListener('webglcontextrestored',()=>{host.classList.add('ready');start()});
  canvas.setAttribute('aria-label','Rotate Orion with the arrow keys or drag. Press Home to reset.');
  host.append(canvas);
  let frame=0,visible=false,previous=0;
  let x=0,y=0,dx=0,dy=0;
  let manual=false;
  let drag:{id:number;x:number;y:number}|undefined;
  const start=()=>{ if(visible && !frame)frame=requestAnimationFrame(draw); };
  const manager=new T.LoadingManager();
  const maps=new Promise<void>(resolve=>{manager.onLoad=resolve});
  manager.onProgress=(_,done,total)=>report('Loading Earth and stars · '+done+' / '+total,.35+.6*done/total);
  const earth=orbitScene(scene,base,start,renderer.capabilities.maxTextureSize,manager,host.dataset.stars!);
  const story=document.body.classList.contains('journey');
  let tour:Awaited<ReturnType<typeof flightTour>>|undefined;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(story && !reduced) void flightTour(scene,base).then(fn=>{tour=fn;start()}).catch(()=>console.warn('Trajectory unavailable'));
  const rotation=new T.Quaternion(),light=new T.Vector3(),origin=new T.Vector3();
  let progress=0, lookX=0, lookY=0;
  let pointerX=0,pointerY=0;
  if(!reduced) window.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse')return;
    pointerX=e.clientX/innerWidth-.5;
    pointerY=e.clientY/innerHeight-.5;
    start();
  },{passive:true});
  function draw(now:number){
    frame=0;
    if(!visible)return;
    if(now-previous<15){start();return;}
    const dt=Math.min(.032,(now-previous)/1000);
    previous=now;
    const ease=1-Math.exp(-dt*12);
    lookX+=(pointerX-lookX)*ease;
    lookY+=(pointerY-lookY)*ease;
    x+=(dx-x)*ease;
    y+=(dy-y)*ease;
    const mobile=innerWidth<=700;
    const target=story && !reduced ? scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight) : 0;
    progress+=(target-progress)*(1-Math.exp(-dt*5));
    const zoom=mobile ? 1/camera.aspect : Math.max(1,1.35/camera.aspect);
    const distance=zoom*(story?53:46);
    const px=mobile?0:distance*camera.aspect*.133;
    const py=mobile?distance*.14:0;
    const scale=220000;
    if(story)origin.set(0,-95,-110);
    else origin.set(mobile?0:px+11,mobile?py-34:-29,mobile?-distance-39:-84);
    camera.position.set(lookX*.65,lookY*.42,0).sub(origin).multiplyScalar(scale);
    camera.rotation.set(-lookY*.018,lookX*.026,0,'YXZ');
    ship.position.set(px-(story && mobile?5:0),py,-distance).sub(origin).multiplyScalar(scale);
    ship.scale.setScalar(scale*(story ? .74 : 1));
    ship.rotation.set(1.04+y,x+.14,story?-.36:.45,'ZXY');
    moon.visible=story;
    moon.position.set(px+(mobile?4:10),py+1,-distance-34).sub(origin).multiplyScalar(scale);
    moon.scale.setScalar(scale*(mobile?2.3:2.72));
    moon.rotation.y=-1.85+progress*2;
    rotation.setFromAxisAngle(T.Object3D.DEFAULT_UP,1.15);
    light.set(-5,6,2.8).normalize();
    const time=tour?.(progress*(document.documentElement.scrollHeight-innerHeight),camera,moon,ship,rotation,light)??0;
    sun.position.copy(light);
    earth.update(camera,camera.position,rotation,light,time);
    renderer.render(scene,camera);
    if(Math.abs(lookX-pointerX)+Math.abs(lookY-pointerY)+Math.abs(x-dx)+Math.abs(y-dy)+Math.abs(progress-target)>.00015)start();
  }
  const reset=()=>{manual=false;dx=dy=0; start()};
  canvas.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0)return;
    manual=true;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  canvas.onpointermove=e=>{
    if(drag?.id===e.pointerId){
      dx+=(e.clientX-drag.x)*.009;
      dy=T.MathUtils.clamp(dy+(e.clientY-drag.y)*.009,-1.9,1.9);
      drag.x=e.clientX; drag.y=e.clientY;
    }else if(!manual && !drag && e.pointerType==='mouse'){
      dx=(e.offsetX/host.clientWidth-.5)*.6;
      dy=(e.offsetY/host.clientHeight-.5)*.4;
    }
    start();
  };
  canvas.onlostpointercapture=()=>{drag=undefined};
  canvas.onpointerleave=()=>{if(!drag && !manual)reset()};
  canvas.ondblclick=reset;
  canvas.onkeydown=e=>{
    if(e.key==='Home')reset();
    else if(e.key.startsWith('Arrow')){
      manual=true;
      e.preventDefault();
      dx+=e.key==='ArrowRight'?.2:e.key==='ArrowLeft'?-.2:0;
      dy+=e.key==='ArrowDown'?.2:e.key==='ArrowUp'?-.2:0;
      start();
    }
  };
  new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;

    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.65,devicePixelRatio,Math.sqrt(1500000/(w*h))));
    renderer.setSize(w,h,false);
    start();
  }).observe(host);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;start()}).observe(host);
  window.addEventListener('scroll',start,{passive:true});
  await maps;
  start();
  await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
  host.classList.add('ready');
}
