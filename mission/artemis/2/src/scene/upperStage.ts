import * as T from 'three';
import { STACK_REFERENCE } from '../mission/ephemeris';

// NASA's printable SLS has one continuous mesh from the LVSA to the
// boost protective cover. Partition it at the rings in the supplied GLB.
export function separateUpper(mesh: T.Mesh, core: T.Group, icps: T.Group, abort: T.Group, panels: T.Group[]) {
  const { position } = mesh.geometry.attributes;
  const index = mesh.geometry.index!;
  const groups = Array.from({length: 6}, () => [] as number[]);
  const center = new T.Vector3(), vertex = new T.Vector3();
  for (let i=0; i<index.count; i+=3) {
    center.setScalar(0);
    for (let j=0;j<3;j++) center.add(vertex.fromBufferAttribute(position,index.getX(i+j)));
    center.divideScalar(3);
    const sector = (Math.round(Math.atan2(center.z,center.x)*3/(2*Math.PI))+3)%3;
    const part = center.y < 72.11 ? 0 : center.y < 78.26 ? 1 : center.y >= 82.57 ? 2 : 3 + sector;
    groups[part].push(index.getX(i),index.getX(i+1),index.getX(i+2));
  }
  [core,icps,abort,...panels].forEach((parent,i) => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',position);
    geometry.setAttribute('normal',mesh.geometry.attributes.normal);
    geometry.setIndex(groups[i]);
    const part = new T.Mesh(geometry,mesh.material);
    if (parent===icps) part.position.y = -STACK_REFERENCE;
    parent.add(part);
  });
}
