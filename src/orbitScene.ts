import * as T from 'three';
import {earthGlobe} from '../mission/artemis/2/src/scene/earthGlobe';

export function orbitScene(scene:T.Scene, base:string, redraw:()=>void, maxSize:number, manager:T.LoadingManager, skyUrl:string) {
  const loader=new T.TextureLoader(manager).setPath(base);
  const stars=new T.TextureLoader(manager);
  const globe=earthGlobe((path,color=true)=>{
    // The preview never approaches the ground. Load one day map and the compact sky.
    if(path==='textures/blue-marble.jpg' && maxSize>=8192 && innerWidth>900)
      path='textures/earth-day-8k.webp';
    const map=path==='textures/stars-8k.webp'
      ? stars.load(skyUrl,redraw)
      : loader.load(path,redraw);
    map.colorSpace=color ? T.SRGBColorSpace : T.NoColorSpace;
    map.anisotropy=8;
    return map;
  },true);
  scene.add(globe.mesh);
  globe.configure(false);
  return globe;
}
