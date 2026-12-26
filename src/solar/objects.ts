import * as T from 'three';
import {AU,bodies} from './data';

export function planet(index:number,base:string,manager:T.LoadingManager){
  const [name,radius]=bodies[index];
  const group=new T.Group();
  group.scale.setScalar(radius/AU);
  const loader=new T.TextureLoader(manager).setPath(base+'solar/');
  function texture(file:string){
    const map=loader.load('2k_'+file);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    return map;
  }
  const map=texture(bodies[index][3]+'.jpg');
  const material=index===0 ? new T.MeshBasicMaterial({map,color:new T.Color(2,1.45,.95)}) :
    new T.MeshLambertMaterial({map});
  const globe=new T.Mesh(new T.SphereGeometry(1,96,64),material);
  globe.scale.y=[1,1,1,.99665,1,.994,.935,.902,.977,.983][index];
  group.add(globe);
  if(name==='Earth'){
    const earth=material as T.MeshLambertMaterial;
    earth.emissiveMap=texture('earth_nightmap.jpg');
    earth.emissive.setScalar(.52);
    const clouds=new T.Mesh(globe.geometry,new T.MeshLambertMaterial({
      alphaMap:loader.load('2k_earth_clouds.jpg'),transparent:true,opacity:.83,depthWrite:false
    }));
    clouds.scale.copy(globe.scale).multiplyScalar(1.002);
    group.add(clouds);
  }
  if(name==='Saturn'){
    const geo=new T.RingGeometry(1.11,2.32,192);
    const v=new T.Vector3();
    for(let i=0;i<geo.attributes.position.count;i++){
      v.fromBufferAttribute(geo.attributes.position,i);
      geo.attributes.uv.setXY(i,(v.length()-1.11)/1.21,.5);
    }
    const rings=new T.Mesh(geo,new T.MeshLambertMaterial({
      map:texture('saturn_ring_alpha.png'),transparent:true,side:T.DoubleSide,depthWrite:false
    }));
    rings.rotation.x=-Math.PI/2;
    group.add(rings);
  }
  return group;
}

export function halo(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const c=canvas.getContext('2d')!;
  const g=c.createRadialGradient(128,128,0,128,128,128);
  for(const [offset,color] of [[0,'#fffada'],[.11,'#ffb04eab'],[.24,'#ff842738'],[1,'#ff651000']] as const)g.addColorStop(offset,color);
  c.fillStyle=g;
  c.fillRect(0,0,256,256);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return new T.Sprite(new T.SpriteMaterial({map,blending:T.AdditiveBlending,depthWrite:false}));
}
