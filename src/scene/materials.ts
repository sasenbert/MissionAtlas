import * as T from 'three';
import { asset } from '../mission/coordinates';

// ID, tile span in metres, mean image luminance (8-bit), contrast, normal strength.
const finishes = {
  steel: ['Metal009', .64, 149, 2.7, .52],
  textile: ['Fabric030', .32, 91, 1.65, .68],
  weave: ['Fabric004', .20, 47, 2.0, .47],
  tread: ['MetalPlates006', .84, 73, 1.8, .82],
  rubber: ['Rubber004', .26, 43, 1.35, .4],
  polymer: ['Plastic001', .39, 24, 1.35, .33],
  foam: ['Foam001', 1.6, 102, .65, .28],
} as const;
export type Finish = keyof typeof finishes;
const loader = new T.TextureLoader();
function loadMaps(id: string) {
  return Promise.all(['Color','NormalGL','Roughness'].map(async channel => {
    const texture = await loader.loadAsync(asset('textures/materials/' + id + '_1K-JPG_' + channel + '.jpg'));
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  }));
}
const library = new Map<string, ReturnType<typeof loadMaps>>();
const treated = new WeakSet<T.Material>();

// Derive UVs in local space so patterns follow the mesh during flight.
// Split indexed vertices at projection seams, keeping imported normals intact.
function project(mesh: T.Mesh, span: number) {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  mesh.geometry = geo;
  const { position, normal } = geo.attributes;
  const uv = new Float32Array(position.count * 2);
  for (let i=0; i<position.count; i+=3) {
    const x = Math.abs(normal.getX(i)), y = Math.abs(normal.getY(i)), z = Math.abs(normal.getZ(i));
    for (let j=i; j<i+3; j++) {
      uv[j*2] = (x > y && x > z ? position.getZ(j) : position.getX(j)) / span;
      uv[j*2+1] = (y >= x && y > z ? position.getZ(j) : position.getY(j)) / span;
    }
  }
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));
}

export function finishMesh(mesh: T.Mesh, finish: Finish, scale = 1) {
  const mat = mesh.material;
  if (!(mat instanceof T.MeshStandardMaterial) || mat.normalMap || mat.roughnessMap || mat.transparent) return;
  const [id, span, mean, contrast, normal] = finishes[finish];
  const authored = !!mat.map;
  if (!authored) project(mesh, span * scale);
  if (treated.has(mat)) return;
  treated.add(mat);
  if (!library.has(id)) library.set(id,loadMaps(id));
  void library.get(id)!.then(([color, bump, roughness]) => {
    mat.normalMap = bump;
    mat.normalScale.setScalar(authored ? normal * .32 : normal);
    mat.roughnessMap = roughness;
    if (!authored) mat.map = color;
    // Use luminance detail around the original paint colour. Keep NASA decals in sRGB.
    mat.customProgramCacheKey = () => authored ? 'factory' : id;
    mat.onBeforeCompile = shader => {
      if (!authored) shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        float grain = dot(texture2D(map, vMapUv).rgb, vec3(.2126,.7152,.0722));
        diffuseColor.rgb *= clamp(1. + (grain - ${mean / 255}) * ${contrast.toFixed(2)}, .48, 1.48);
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = clamp(roughness * (.68 + .52 * texture2D(roughnessMap,vRoughnessMapUv).g), .12, 1.);
      `);
    };
    mat.needsUpdate = true;
  }).catch(error => console.warn('Using base material for ' + id, error));
}

export function finishGroup(root: T.Object3D, overrides: Map<T.Material,Finish>, fallback: Finish, scale = 1) {
  root.traverse(mesh => {
    if (!(mesh instanceof T.Mesh) || Array.isArray(mesh.material)) return;
    finishMesh(mesh, overrides.get(mesh.material) ?? mesh.material.userData.finish ?? fallback, scale);
  });
}
