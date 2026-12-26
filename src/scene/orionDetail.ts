import type { FrameTrack } from '../mission/flightFrames';
import { hinges } from './solarWing';
import { finishMesh } from './materials';
import * as T from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { asset } from '../mission/coordinates';

const capsuleMeshes = new Set([
  'cmdecal002', 'cmtopdetail001', 'retopoholes', 'retoposhell', 'retoposhell003', 'retoposhell005',
  'retoposhell006', 'retoposhell008', 'retoposhell009', 'retoposhield',
]);

export async function orionDetail(loader: GLTFLoader) {
  const { scene, parser } = await loader.loadAsync(asset('models/nasa-orion-artemis-ii.glb'));
  scene.updateMatrixWorld(true);
  const capsule = new T.Group(), service = new T.Group();
  const wings = new Map<number, { root: T.Group; axis: T.Vector3 }>();
  const alignment = new T.Matrix4().compose(
    new T.Vector3(0, -1.77, 0), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI),
    new T.Vector3(0.99, 0.99, 0.99),
  );

  scene.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    // A glTF node with multiple material primitives is represented as a Group of meshes.
    let node: T.Object3D | null = object;
    let index = parser.associations.get(node)?.nodes;
    while (node.parent && index === undefined) {
      node = node.parent;
      index = parser.associations.get(node)?.nodes;
    }
    if (index === undefined) return;
    const name: string = parser.json.nodes[index].name ?? node.name;
    const id = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const model = object.clone(false);
    const transform = new T.Matrix4().multiplyMatrices(alignment, object.matrixWorld);
    transform.decompose(model.position, model.quaternion, model.scale);
    const material = model.material;
    if (material instanceof T.MeshStandardMaterial && !material.map && !/glass|mirror/i.test(material.name)) {
      finishMesh(model, /plastic/i.test(material.name) ? 'polymer' : 'steel');
    }
    model.castShadow = true;
    model.receiveShadow = true;
    if (capsuleMeshes.has(id)) {
      capsule.add(model);
    } else if (id.startsWith('solararray')) {
      let wing = wings.get(index);
      if (!wing) {
        const center = new T.Box3().setFromObject(node).getCenter(new T.Vector3()).applyMatrix4(alignment);
        const radial = new T.Vector3(center.x, 0, center.z).normalize();
        const root = new T.Group();
        root.position.copy(radial).multiplyScalar(2.12);
        root.position.y = center.y;
        service.add(root);
        wing = { root, axis: radial.cross(new T.Vector3(0, 1, 0)) };
        wings.set(index, wing);
      }
      model.position.sub(wing.root.position);
      wing.root.add(model);
    } else {
      service.add(model);
    }
  });

  if (capsule.children.length < 3 || wings.size !== 4) throw new Error(`Unexpected Orion components: ${capsule.children.length} capsule meshes, ${wings.size} solar wings`);
  const unfold: Array<ReturnType<typeof hinges>> = [];
  for (const {root,axis} of wings.values()) {
    // Let playback advance between the four independent mesh cuts.
    await new Promise<number>(resolve => requestAnimationFrame(resolve));
    unfold.push(hinges(root,axis));
  }
  return {
    capsule, service,
    deploy(fraction: number, tracks: FrameTrack[], t:number) {
      for (const deploy of unfold) deploy(fraction,tracks,t);
    },
  };
}
