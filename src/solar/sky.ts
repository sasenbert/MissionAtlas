import {meter} from '../loading';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {bodies,day,diagram,orbit,orient,position} from './data';
import {halo,planet} from './objects';
import './sky.css';

export function sky(host:HTMLElement,preview=false){
  const loading=meter(host,'Preparing the solar system');
  const manager=new T.LoadingManager();
  manager.onProgress=(_,done,total)=>loading.update('Planet maps · '+done+' / '+total,done/total);
  let loaded=false,dirty=true;
  manager.onLoad=()=>{loaded=true;dirty=true};
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(42,1,1e-8,600);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,logarithmicDepthBuffer:true});
  host.append(renderer.domElement);
  const backdrop=new T.TextureLoader(manager).load((preview?'./':'../')+'stars.webp');
  backdrop.colorSpace=T.SRGBColorSpace;
  const stars=new T.Mesh(new T.SphereGeometry(350,48,32),new T.MeshBasicMaterial({
    map:backdrop,side:T.BackSide,color:0xaaaaaa,depthWrite:false
  }));
  stars.renderOrder=-5;
  scene.add(stars);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enablePan=false;
  controls.enableDamping=true;
  controls.maxDistance=275;
  if(preview){controls.dispose();renderer.domElement.style.touchAction='pan-y'}
  const light=new T.PointLight(0xfffaf4,2.4,0,0);
  const glow=halo();
  scene.add(light,glow,new T.AmbientLight(0xc5d7ff,.075));
  const paths=new T.Group();
  scene.add(paths);
  const items=bodies.map(([name,,period,,color],i)=>{
    const mesh=planet(i,preview?'./':'../',manager);
    if(preview)mesh.scale.setScalar([.18,.03,.051,.056,.014,.042,.131,.1,.078,.073][i]);
    scene.add(mesh);
    const label=document.createElement(preview?'span':'button');
    label.className='body-label';
    label.style.setProperty('--color',color);
    label.textContent=name;
    label.setAttribute("aria-label","Follow "+name);
    label.onclick=()=>host.dispatchEvent(new CustomEvent('focusbody',{detail:i}));
    host.append(label);
    const line=period ? new T.Line(orbit(name,period,Date.now(),preview),new T.LineBasicMaterial({
      color,transparent:true,opacity:.38,depthWrite:false
    })):null;
    if(line)paths.add(line);
    return {name,radius:mesh.scale.x,period,mesh,label,line};
  });
  const point=new T.Vector3(),center=new T.Vector3();
  let width=1,height=1,selected=-1,epoch=Date.now(),last=0;
  let labels=true,active=false,framed=false;
  function overview(){
    return (selected===-2?5.8:94)/Math.min(1,Math.max(.36,camera.aspect));
  }
  function focus(index:number){
    dirty=true;
    selected=index;
    controls.minDistance=index<0 ? .006 : items[index].radius*1.08;
    controls.target.set(0,0,0);
    if(index<0)camera.position.set(.13,.74,.66).setLength(overview());
    else {
      const dir=items[index].mesh.position.clone().negate().normalize();
      if(index===0)dir.set(0,0,1);
      dir.applyAxisAngle(T.Object3D.DEFAULT_UP,.6);
      dir.y+=.23;
      camera.position.copy(dir).setLength(items[index].radius*(index===7?8:4.7)/Math.min(1,camera.aspect));
    }
    controls.update();
  }
  new ResizeObserver(()=>{
    dirty=true;
    width=host.clientWidth;height=host.clientHeight;
    if(!width||!height)return;
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8,Math.sqrt(2300000/(width*height))));
    renderer.setSize(width,height,false);
    if(!framed){focus(selected);framed=true;}
  }).observe(host);
  new IntersectionObserver(([entry])=>{active=entry.isIntersecting}).observe(host);
  function draw(ms:number,progress=1){
    if(!active||!width||!height)return;
    if(!preview){
      const changed=controls.update();
      if(!dirty&&!changed&&Math.abs(ms-last)<160)return;
      dirty=false;
    }
    const date=new Date(ms);
    const refresh=Math.abs(epoch-ms)>day*45;
    if(refresh)epoch=ms;
    if(Math.abs(ms-last)>80||!last){
      for(const {name,mesh,line,period} of items){
        mesh.position.copy(position(name,date));
        if(preview){
          if(name==='Moon'){
            const earth=position(bodies[3][0],date);
            diagram(mesh.position.sub(earth)).multiplyScalar(4).add(diagram(earth));
          }else diagram(mesh.position);
        }
        orient(mesh,name,date);
        if(line&&refresh){
          line.geometry.dispose();
          line.geometry=orbit(name,period,ms,preview);
        }
      }
      last=ms;
    }
    const earth=items[3].mesh.position;
    items[4].line!.position.copy(earth);
    if(preview){
      const ease=T.MathUtils.smoothstep(progress,0,1);
      const d=.32*Math.pow(21/.32,ease)/Math.min(1,camera.aspect);
      center.copy(earth).multiplyScalar(1-T.MathUtils.smoothstep(ease,.08,.91));
      camera.position.copy(earth).negate().applyAxisAngle(T.Object3D.DEFAULT_UP,.67+ease*.52);
      camera.position.y=.35+ease*1.1;
      camera.position.setLength(d);
      camera.lookAt(0,0,0);
    }else{
      center.copy(items[Math.max(0,selected)].mesh.position);
    }
    scene.position.copy(center).negate();
    stars.position.copy(camera.position).add(center);
    camera.updateMatrixWorld();
    const unit=2*Math.tan(camera.fov*Math.PI/360)/height;
    const distance=point.copy(camera.position).add(center).length();
    glow.scale.setScalar(Math.max(preview?1.35:.064,distance*unit*112));
    const close=camera.position.length()<(preview?1.2:.015);

    const used:number[][]=[];
    for(const {mesh,label,radius,line,name} of items){
      point.copy(mesh.position).sub(center);
      const px=radius/(point.distanceTo(camera.position)*unit);
      if(line && preview){
        const opacity=name==='Moon' ? 1-T.MathUtils.smoothstep(progress,.25,.5)
          : T.MathUtils.smoothstep(progress,.2,.7);
        line.material.opacity=.48*opacity;
        line.visible=opacity>0;
      }else if(line){
        line.visible=(!close||name==='Moon') && px<3 && (name!=='Moon'||camera.position.length()<.15);
      }
      point.project(camera);
      const x=(point.x+1)*width/2,y=(1-point.y)*height/2;
      label.hidden=(preview&&name==="Moon"&&progress>.5)||!labels||point.z>1||point.z< -1||px>24||x<6||x>width-7||y<8||y>height-15||
        used.some(([a,b])=>Math.abs(a-x)<79&&Math.abs(b-y)<24);
      if(!label.hidden){
        const flip=x>width-76;
        label.style.flexDirection=flip?'row-reverse':'row';
        label.style.transform='translate('+x+'px,'+y+'px) translate('+(flip?'calc(-100% + 7px)':'-7px')+',-50%)';
        used.push([x,y]);
      }
    }
    renderer.render(scene,camera);
    if(loaded && !host.classList.contains('rendered')){
      host.classList.add('rendered');
      loading.finish();
    }
  }
  return {draw,focus,setPaths(on:boolean){paths.visible=on;dirty=true},setLabels(on:boolean){labels=on;dirty=true}};
}
