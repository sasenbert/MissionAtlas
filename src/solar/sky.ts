import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {AU,bodies,day,orbit,orient,position} from './data';
import {halo,planet} from './objects';
import './sky.css';

export function sky(host:HTMLElement,preview=false){
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(42,1,1e-8,600);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,logarithmicDepthBuffer:true});
  host.append(renderer.domElement);
  const backdrop=new T.TextureLoader().load((preview?'./':'../')+'stars.webp');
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
  const items=bodies.map(([name,radius,period,,color],i)=>{
    const mesh=planet(i,preview?'./':'../');
    scene.add(mesh);
    const label=document.createElement(preview?'span':'button');
    label.className='body-label';
    label.style.setProperty('--color',color);
    label.textContent=name;
    label.onclick=()=>host.dispatchEvent(new CustomEvent('focusbody',{detail:i}));
    host.append(label);
    const line=period ? new T.Line(orbit(name,period,Date.now()),new T.LineBasicMaterial({
      color,transparent:true,opacity:.38,depthWrite:false
    })):null;
    if(line)paths.add(line);
    return {name,radius:radius/AU,period,mesh,label,line};
  });
  const point=new T.Vector3(),center=new T.Vector3();
  let width=1,height=1,selected=-1,epoch=Date.now(),last=0;
  let labels=true,active=false;
  function overview(){
    return (selected===-2?5.8:94)/Math.min(1,Math.max(.36,camera.aspect));
  }
  function focus(index:number){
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
    width=host.clientWidth;height=host.clientHeight;
    if(!width||!height)return;
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8,Math.sqrt(2300000/(width*height))));
    renderer.setSize(width,height,false);
    focus(selected);
  }).observe(host);
  new IntersectionObserver(([entry])=>{active=entry.isIntersecting}).observe(host);
  function draw(ms:number,progress=1){
    if(!active||!width||!height)return;
    const date=new Date(ms);
    const refresh=Math.abs(epoch-ms)>day*45;
    if(refresh)epoch=ms;
    if(Math.abs(ms-last)>80||!last){
      for(const {name,mesh,line,period} of items){
        mesh.position.copy(position(name,date));
        orient(mesh,name,date);
        if(line&&refresh){
          line.geometry.dispose();
          line.geometry=orbit(name,period,ms);
        }
      }
      last=ms;
    }
    const earth=items[3].mesh.position;
    items[4].line!.position.copy(earth);
    if(preview){
      center.copy(earth).multiplyScalar(1-T.MathUtils.smoothstep(progress,.63,.83));
      const d=.00026*Math.pow(overview()/.00026,progress);
      camera.position.copy(earth).negate().applyAxisAngle(T.Object3D.DEFAULT_UP,.58+progress);
      camera.position.y=.23+progress;
      camera.position.setLength(d);
      camera.lookAt(0,0,0);
    }else{
      center.copy(items[Math.max(0,selected)].mesh.position);
      controls.update();
    }
    scene.position.copy(center).negate();
    stars.position.copy(camera.position).add(center);
    camera.updateMatrixWorld();
    const unit=2*Math.tan(camera.fov*Math.PI/360)/height;
    const distance=point.copy(camera.position).add(center).length();
    glow.scale.setScalar(Math.max(.064,distance*unit*112));
    const close=camera.position.length()<.015;
    const used:number[][]=[];
    for(const {mesh,label,radius,line,name} of items){
      point.copy(mesh.position).sub(center);
      const px=radius/(point.distanceTo(camera.position)*unit);
      if(line)line.visible=(!close||name==='Moon') && px<3 && (name!=='Moon'||camera.position.length()<.15);
      point.project(camera);
      const x=(point.x+1)*width/2,y=(1-point.y)*height/2;
      label.hidden=!labels||point.z>1||point.z< -1||px>24||x<6||x>width-7||y<8||y>height-15||
        used.some(([a,b])=>Math.abs(a-x)<79&&Math.abs(b-y)<24);
      if(!label.hidden){
        const flip=x>width-76;
        label.style.flexDirection=flip?'row-reverse':'row';
        label.style.transform='translate('+x+'px,'+y+'px) translate('+(flip?'calc(-100% + 7px)':'-7px')+',-50%)';
        used.push([x,y]);
      }
    }
    renderer.render(scene,camera);
  }
  return {draw,focus,paths,setLabels:(on:boolean)=>labels=on};
}
