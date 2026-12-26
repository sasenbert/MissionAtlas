import type { Finish } from './materials';
import * as T from 'three';
import { asset } from '../mission/coordinates';

export function surface(path: string, color = true) {
  const texture = new T.TextureLoader().load(asset(path), undefined, undefined, (error) => console.error(path, error));
  texture.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function paint(color: number, metalness = 0, roughness = 0.75, finish?: Finish) {
  const material = new T.MeshStandardMaterial({ color, metalness, roughness });
  if (finish || metalness > .2) material.userData.finish = finish ?? 'steel';
  return material;
}

export function box(parent: T.Object3D, size: [number, number, number], position: [number, number, number], material: T.Material) {
  const mesh = new T.Mesh(new T.BoxGeometry(...size), material);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

export function tube(parent: T.Object3D, points: [number, number, number][], radius: number, material: T.Material) {
  const curve = new T.CatmullRomCurve3(points.map((point) => new T.Vector3(...point)));
  const mesh = new T.Mesh(new T.TubeGeometry(curve, Math.max(2, points.length * 4), radius, 6), material);
  parent.add(mesh);
  return mesh;
}

export function cylinder(parent: T.Object3D, top: number, base: number, length: number, y: number, material: T.Material, segments = 48) {
  const mesh = new T.Mesh(new T.CylinderGeometry(top, base, length, segments), material);
  mesh.position.y = y;
  parent.add(mesh);
  return mesh;
}

