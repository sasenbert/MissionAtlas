import * as T from 'three';
import {earthGlobe} from '../mission/artemis/2/src/scene/earthGlobe';

export function orbitScene(scene:T.Scene, base:string, redraw:()=>void, maxSize:number, manager:T.LoadingManager) {
  const loader=new T.TextureLoader(manager).setPath(base);
  const globe=earthGlobe((path,color=true)=>{
    const map=loader.load(path,redraw);
    map.colorSpace=color ? T.SRGBColorSpace : T.NoColorSpace;
    map.anisotropy=8;
    return map;
  },true);
  scene.add(globe.mesh);
  globe.configure(maxSize>=8192 && innerWidth>900,path=>base+path,redraw,manager);
  return globe;
}
