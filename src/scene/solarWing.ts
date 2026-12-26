import { wingTransform, type FrameTrack } from '../mission/flightFrames';
import * as T from 'three';

// Slice the deployed GLB at two hinge planes, interpolating the original
// texture coordinates at every cut. Each segment then moves as a rigid body.
type Vertex = { distance: number; attributes: number[] };
function clip(input: Vertex[], plane: number, sign: number) {
  const polygon: Vertex[] = [];
  for (let i=0;i<input.length;i++) {
    const a = input[i], b = input[(i+1)%input.length];
    const inside = (a.distance-plane)*sign >= 0;
    if (inside) polygon.push(a);
    if (inside !== ((b.distance-plane)*sign >= 0)) {
      const t = (plane-a.distance)/(b.distance-a.distance);
      polygon.push({distance:plane, attributes:a.attributes.map((v,j)=>T.MathUtils.lerp(v,b.attributes[j],t))});
    }
  }
  return polygon;
}

export function hinges(root: T.Group, axis: T.Vector3) {
  const radial = new T.Vector3(0,1,0).cross(axis);
  const meshes = root.children.slice() as T.Mesh[];
  const panels = [root,new T.Group(),new T.Group()];
  const step = 2.43;
  for (let i=1;i<3;i++) {
    panels[i].position.copy(radial).multiplyScalar(step);
    panels[i-1].add(panels[i]);
  }
  for (const mesh of meshes) {
    mesh.updateMatrix();
    const geometry = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrix);
    const entries = Object.entries(geometry.attributes);
    const buffers: number[][] = [[],[],[]];
    const point = new T.Vector3();
    const vertex = (i: number): Vertex => {
      const attributes: number[] = [];
      for (const [,a] of entries) {
        for (let k=0;k<a.itemSize;k++) attributes.push(a.getComponent(i,k));
      }
      return { distance: point.fromBufferAttribute(geometry.attributes.position,i).dot(radial), attributes };
    };
    for (let i=0;i<geometry.attributes.position.count;i+=3) {
      const face = [vertex(i),vertex(i+1),vertex(i+2)];
      for (let j=0;j<3;j++) {
        let poly = j ? clip(face,j*step,1) : face;
        if (j<2) poly = clip(poly,(j+1)*step,-1);
        for (let k=2;k<poly.length;k++) buffers[j].push(...poly[0].attributes,...poly[k-1].attributes,...poly[k].attributes);
      }
    }
    const stride = entries.reduce((sum,[,a])=>sum+a.itemSize,0);
    buffers.forEach((values,j)=>{
      if (!values.length) return;
      const data = new T.InterleavedBuffer(new Float32Array(values),stride);
      const part = new T.BufferGeometry();
      let offset = 0;
      for (const [name,a] of entries) {
        part.setAttribute(name,new T.InterleavedBufferAttribute(data,a.itemSize,offset));
        offset += a.itemSize;
      }
      const section = new T.Mesh(part,mesh.material);
      section.position.copy(radial).multiplyScalar(-step*j);
      section.castShadow = section.receiveShadow = true;
      panels[j].add(section);
    });
    mesh.removeFromParent();
    geometry.dispose();
  }
  return (fraction: number, tracks: FrameTrack[], t:number) => {
    const angle = (1-fraction)*1.525;
    root.quaternion.setFromAxisAngle(axis,angle);
    const rotation = wingTransform(radial,tracks,t);
    if (rotation) root.quaternion.premultiply(rotation);
    panels[1].quaternion.setFromAxisAngle(axis,-2*angle);
    panels[2].quaternion.setFromAxisAngle(axis,2*angle);
  };
}
