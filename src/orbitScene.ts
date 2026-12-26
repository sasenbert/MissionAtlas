import * as T from 'three';

export function orbitScene(scene:T.Scene, base:string) {
  const globe = new T.SphereGeometry(1,96,64);
  const surface = new T.MeshStandardMaterial({color:0x8595ae,roughness:1,envMapIntensity:.18});
  const earth = new T.Mesh(globe,surface);
  earth.visible=false;
  scene.add(earth);
  const atmosphere=new T.Mesh(globe,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying float rim;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        rim=1.-clamp(dot(normalMatrix*normal,normalize(-p.xyz)),0.,1.);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying float rim;
      void main(){
        gl_FragColor=vec4(.17,.48,1.,.75*pow(rim,3.));
      }`
  }));
  atmosphere.scale.setScalar(1.012);
  earth.add(atmosphere);
  const positions=[];
  const random=T.MathUtils.seededRandom;
  random(51);
  for(let i=0;i<7500;i++){
    const angle=random()*Math.PI*2;
    const radius=14+random()*135;
    positions.push(Math.cos(angle)*radius,Math.sin(angle)*radius,30-random()*430);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  scene.add(new T.Points(geometry,new T.PointsMaterial({color:0xb5cfee,size:1.12,
    sizeAttenuation:false,transparent:true,opacity:.48,depthWrite:false})));
  return (wake:()=>void)=>{
    new T.TextureLoader().load(base+'textures/blue-marble.jpg',map=>{
      map.colorSpace=T.SRGBColorSpace;
      surface.map=map;
      surface.needsUpdate=true;
      earth.visible=true;
      wake();
    });
    return earth;
  };
}
