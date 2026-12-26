import {orbitScene} from './orbitScene';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export async function preview(host:HTMLElement) {
  const base=host.dataset.base!;
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  const draco=new DRACOLoader().setDecoderPath(base+'decoders/draco/').setWorkerLimit(2);
  const loader=new GLTFLoader().setDRACOLoader(draco);
  const [model,map]=await Promise.all([
    loader.loadAsync(base+host.dataset.model),
    new T.TextureLoader().loadAsync(base+'textures/lro.jpg'),
  ]).finally(()=>draco.dispose());

  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(36,1,.1,480);
  const env=new RoomEnvironment();
  const pmrem=new T.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(env,.04).texture;
  scene.environmentIntensity=.27;
  env.dispose();
  pmrem.dispose();
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.92;
  const sun=new T.DirectionalLight(0xfff6ec,2.7);
  sun.position.set(7,4,1.3);
  const rim=new T.DirectionalLight(0x87baff,2.6);
  rim.position.set(-5,1,-4);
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
  let x=0,y=0,dx=0,dy=0,scroll=0;
  let manual=false;
  let drag:{id:number;x:number;y:number}|undefined;
  const start=()=>{ if(visible && !frame)frame=requestAnimationFrame(draw); };
  const earth=orbitScene(scene,base)(start);
  const story=document.body.classList.contains('journey');
  let progress=0, lookX=0, lookY=0;
  let pointerX=0,pointerY=0;
  window.addEventListener('pointermove',e=>{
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
    const depth=story ? Math.min(1,scrollY/innerHeight) : 0;
    const target=story ? scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight) : 0;
    progress+=(target-progress)*ease;
    scroll+=(depth-scroll)*ease;
    const travel=progress*172;
    const curve=Math.sin(progress*Math.PI*2);
    const home=story ? 0 : 1;
    const zoom=mobile ? 1/camera.aspect : Math.max(1,1.35/camera.aspect);
    const distance=zoom*(39+home*6+scroll*12+curve*9);
    const width=distance*camera.aspect*.65;
    const px=mobile?0:width*.205;
    const py=mobile?distance*.14:0;
    const side=scroll*Math.sin(progress*Math.PI*6);
    camera.position.set(curve*6+lookX*1.1,scroll*4+lookY*.8,-travel);
    camera.rotation.set(-lookY*.018,curve*.11+lookX*.026,curve*.075,'YXZ');
    ship.position.set(px*(1-scroll)+side*width*.3,py*(1-scroll)+scroll*4,-travel-distance);
    ship.rotation.set(1.04+y+progress*3.8,x+.14+progress*5.2,.45+progress*3.2,'ZXY');
    moon.visible=story;
    moon.position.set(px+2-Math.sin(x)*.55+curve*14,py+1.55-y*.4+scroll*3,-distance-12-progress*190);
    moon.scale.setScalar((1+scroll*1.3)*(home? .48:1));
    moon.rotation.y=-1.85+progress*2;
    earth.position.set(home ? px+14 : -18+progress*40,home ? py-25 : -76+scroll*42+progress*24,home ? -distance-30 : -104-travel*.84);
    earth.scale.setScalar(home ? 24 : 26);
    earth.rotation.y=progress*2.7+.3;
    renderer.render(scene,camera);
    if(Math.abs(lookX-pointerX)+Math.abs(lookY-pointerY)+Math.abs(x-dx)+Math.abs(y-dy)+Math.abs(scroll-depth)+Math.abs(progress-target)>.00015)start();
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
  host.classList.add('ready');
}
