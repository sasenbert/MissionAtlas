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
  const camera=new T.PerspectiveCamera(36,1,.1,100);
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
  function draw(now:number){
    frame=0;
    if(!visible)return;
    if(now-previous<15){start();return;}
    const dt=Math.min(.032,(now-previous)/1000);
    previous=now;
    const ease=1-Math.exp(-dt*12);
    x+=(dx-x)*ease;
    y+=(dy-y)*ease;
    const pos=host.getBoundingClientRect();
    const depth=T.MathUtils.clamp((innerHeight*.5-pos.top-pos.height*.5)/innerHeight,-1,1);
    scroll+=(depth-scroll)*ease;
    ship.rotation.set(1.04+y+scroll*.38,x+.14,.45+scroll*.26,'ZXY');
    ship.position.set(0,-.55+scroll*1.6,0);
    moon.position.set(1.6-Math.sin(x)*.55,1.55-y*.4-scroll*.85,-11);
    renderer.render(scene,camera);
    if(Math.abs(x-dx)+Math.abs(y-dy)+Math.abs(scroll-depth)>.0005)start();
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
    camera.position.z=Math.max(32,36/camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.65,devicePixelRatio,Math.sqrt(1500000/(w*h))));
    renderer.setSize(w,h,false);
    start();
  }).observe(host);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;start()}).observe(host);
  window.addEventListener('scroll',start,{passive:true});
  host.classList.add('ready');
}
