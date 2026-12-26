import {Body,RotationAxis} from 'astronomy-engine';
import * as T from 'three';
import {LAUNCH_UTC} from '../mission/timeline';

// EQJ (x,y,z) maps to world (x,z,-y). Longitude zero lies along +X on SphereGeometry.
export function lunarFrame(time:number,out:T.Quaternion){
  const {north,spin}=RotationAxis(Body.Moon,new Date(LAUNCH_UTC+time*1000));
  const y=new T.Vector3(north.x,north.z,-north.y).normalize();
  const x=new T.Vector3(0,1,0).cross(y).normalize().applyAxisAngle(y,T.MathUtils.degToRad(spin%360));
  return out.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)));
}

export function lunarSurface(map:T.Texture){
  const material=new T.MeshStandardMaterial({map,roughness:1,metalness:0});
  const sun={value:new T.Vector3()};
  const earth={value:new T.Vector3()};
  // The scene light follows Orion through eclipses. The Moon has its own incident rays.
  material.onBeforeCompile=shader=>{
    shader.uniforms.lunarSun=sun;
    shader.uniforms.lunarEarth=earth;
    shader.fragmentShader='uniform vec3 lunarSun, lunarEarth;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
        vec3 L = mat3(viewMatrix) * lunarSun;
        vec3 E = mat3(viewMatrix) * lunarEarth;
        vec3 V = normalize(vViewPosition);
        float incidence = max(dot(normal,L),0.);
        float emission = max(dot(normal,V),0.);
        float lunarDiffuse = 2. * incidence / max(incidence + emission,.08);
        float phase = max(dot(L,V),0.);
        float surge = 1. + .28 * pow(phase, 340.);
        float earthshine = .008 * max(dot(normal,E),0.) * (1. - dot(L,E));
        outgoingLight = diffuseColor.rgb * (
          vec3(1.,.98,.94) * mix(incidence,lunarDiffuse,.65) * surge +
          vec3(.56,.74,1.) * earthshine);
        #include <opaque_fragment>
      `);
  };
  function update(moon:T.Mesh,time:number,position:T.Vector3,solar:T.Vector3){
    lunarFrame(time,moon.quaternion);
    sun.value.subVectors(solar,position).normalize();
    earth.value.copy(position).negate().normalize();
  }
  return {material,update};
}
