import * as T from 'three';
import { box, paint } from './geometry';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function outline(w: number, h: number, radius: number, y = 0) {
  const shape = new T.Shape();
  const x = w / 2 - radius, z = h / 2 - radius;
  for (let i = 0; i < 4; i++) {
    shape.absarc(i === 0 || i === 3 ? x : -x, y + (i < 2 ? z : -z), radius,
      i * Math.PI / 2, (i + 1) * Math.PI / 2, false);
  }
  shape.closePath();
  return shape;
}

export function pressureShell(room: T.Group) {
  const ivory = paint(0xc8c6b8,0,.8,'textile'), carbon = paint(0x191e26,.1,.61,'weave'), gasket = paint(0x080c10,0,.82,'rubber');
  const alloy = paint(0x87919b, .52, .35), pad = paint(0x565e67,0,.7,'textile');
  const led = new T.MeshBasicMaterial({ color: new T.Color(1.6,1.8,2) });
  const radius = 1.74, width = 2 * radius * Math.tan(Math.PI / 16);
  for (let i = -8; i < 8; i++) {
    const wall = new T.Group();
    wall.rotation.y = (i + .5) * Math.PI / 8;
    wall.translateZ(-radius);
    room.add(wall);
    const forward = i >= -2 && i <= 1, hatch = i === 4;
    const y = hatch ? .12 : forward ? .68 : .49;
    const panel = outline(width + .008, 2.34, .006, -.105);
    if (forward || hatch) {
      const w = hatch ? .33 : .625, h = hatch ? .33 : .46;
      const r = hatch ? .164 : .095;
      panel.holes.push(outline(w, h, r, y));
      for (const [extra, depth, mat] of [[.055,.046,alloy],[.033,.065,gasket]] as const) {
        const rim = outline(w + extra * 2,h + extra * 2,r + extra,y);
        rim.holes.push(outline(w,h,r,y));
        wall.add(new T.Mesh(new T.ExtrudeGeometry(rim,{depth,bevelEnabled:false}),mat));
      }
      for (const sign of [-1,1]) for (let j=-2;j<=2;j++) {
        box(wall,[.012,.012,.008],[sign*(w/2+.043),y+j*.075,.048],carbon);
      }
    }
    const liner = new T.Mesh(new T.ExtrudeGeometry(panel,{depth:.07,bevelEnabled:false}),forward ? carbon : ivory);
    liner.position.z = -.07;
    wall.add(liner);
    box(wall,[width,.712,.06],[0,1.25,.285],ivory).rotation.x = .99;
    box(wall,[width-.015,.04,.05],[0,1.058,.026],carbon);
    if (!forward && !hatch) {
      for (let k=0;k<3;k++) {
        box(wall,[.615,.53,.105],[0,k*.61-.81,.062],k===0 ? pad : ivory);
        box(wall,[.21,.04,.055],[0,k*.61-.71,.136],carbon);
        box(wall,[.12,.025,.01],[.19,k*.61-.95,.12],alloy);
      }
    }
    if (i%2===0) box(wall,[.48,.027,.055],[0,forward ? 1.10 : .965,.045],led);
  }
  const roof = new T.Shape();
  roof.absarc(0,0,1.24,0,Math.PI*2,false);
  const port = new T.Path();
  port.absarc(0,0,.135,0,Math.PI*2,true);
  roof.holes.push(port);
  const ceiling = new T.Mesh(new T.ShapeGeometry(roof),ivory);
  ceiling.rotation.x = Math.PI/2;
  ceiling.position.y = 1.415;
  room.add(ceiling);
  for (const r of [.16,.48,.54,1.14]) {
    const ring = new T.Mesh(new T.TorusGeometry(r,.026,8,64),r===.48 ? alloy : carbon);
    ring.rotation.x = Math.PI/2;
    ring.position.y = 1.39;
    room.add(ring);
  }
}

// Batch static cabin fittings by material. Keep the display textures separate.
export function batchCabin(room: T.Group) {
  room.updateMatrixWorld(true);
  const groups = new Map<T.Material,T.Mesh[]>();
  room.traverse(node => {
    if (!(node instanceof T.Mesh) || node.material.map || Array.isArray(node.material)) return;
    if (!groups.has(node.material)) groups.set(node.material,[]);
    groups.get(node.material)!.push(node);
  });
  for (const [material, meshes] of groups) {
    if (meshes.length < 2) continue;
    const parts = meshes.map(mesh => {
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      return g.applyMatrix4(mesh.matrixWorld);
    });
    const combined = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (!combined) continue;
    for (const mesh of meshes) mesh.removeFromParent();
    room.add(new T.Mesh(combined,material));
  }
}
