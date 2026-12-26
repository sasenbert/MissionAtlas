import * as T from 'three';
import { ecef } from '../mission/coordinates';

const zoom = 12;
const count = 2 ** zoom;
const limit = 85.05112878;
const segments = 64;
const wrap = (index: number) => ((index % count) + count) % count;
const tileKey = (x: number, y: number) => wrap(x) + '/' + y;
const latitudeAt = (tileY: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * tileY / count))) * 180 / Math.PI;
const longitudeAt = (tileX: number) => 360 * tileX / count - 180;

function tileAt(latitude: number, longitude: number) {
  const phi = T.MathUtils.degToRad(T.MathUtils.clamp(latitude, -limit, limit));
  return new T.Vector2(
    (longitude + 180) * count / 360,
    T.MathUtils.clamp((1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2 * count, 0, count - 1e-8),
  );
}

interface Tile {
  x: number;
  y: number;
  fixed: T.Vector3;
  heights: Float32Array;
  offset: T.Vector2;
  mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
}

async function elevation(x: number, y: number) {
  const response = await fetch(`https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${zoom}/${x}/${y}.png`, {
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error('Elevation tile unavailable');
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(256, 256);
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const data = context.getImageData(0, 0, 256, 256).data;
  const values = new Float32Array(256 * 256);
  for (let i = 0; i < values.length; i++) {
    values[i] = Math.max(0, data[i * 4] * 256 + data[i * 4 + 1] + data[i * 4 + 2] / 256 - 32768);
  }
  return values;
}

async function imagery(x: number, y: number) {
  const response = await fetch(`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${zoom}/${y}/${x}.jpg`, {
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error('Imagery tile unavailable');
  const image = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY' });
  const texture = new T.Texture(image);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function sample(values: Float32Array, u: number, v: number) {
  const x = T.MathUtils.clamp(u * 256 - 0.5, 0, 255);
  const y = T.MathUtils.clamp(v * 256 - 0.5, 0, 255);
  const a = Math.floor(x), b = Math.floor(y);
  const c = Math.min(255, a + 1), d = Math.min(255, b + 1);
  return T.MathUtils.lerp(
    T.MathUtils.lerp(values[b * 256 + a], values[b * 256 + c], x - a),
    T.MathUtils.lerp(values[d * 256 + a], values[d * 256 + c], x - a), y - b,
  );
}

function makeTile(x: number, y: number, heights: Float32Array, image: T.Texture | null, baseMap: T.Texture): Tile {
  const nx = wrap(x);
  const fixed = ecef(latitudeAt(y + 0.5), longitudeAt(nx + 0.5));
  const positions: number[] = [], flat: number[] = [], tileCoords: number[] = [], uv: number[] = [], indices: number[] = [];
  const point = new T.Vector3();
  function vertex(u: number, v: number, skirt: number) {
    const latitude = latitudeAt(y + v), longitude = longitudeAt(nx + u);
    ecef(latitude, longitude, sample(heights, u, v) + 0.35 - skirt, point).sub(fixed);
    positions.push(point.x, point.y, point.z);
    ecef(latitude, longitude, skirt ? -4 : 0.35, point).sub(fixed);
    flat.push(point.x, point.y, point.z);
    tileCoords.push(u, v);
    uv.push(image ? u : (longitude + 180) / 360, image ? 1 - v : (latitude + 90) / 180);
  }

  for (let row = 0; row <= segments; row++) for (let col = 0; col <= segments; col++) {
    vertex(col / segments, row / segments, 0);
  }

  const stride = segments + 1;
  for (let row = 0; row < segments; row++) for (let col = 0; col < segments; col++) {
    const a = row * stride + col;
    indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
  }

  const borders = [
    (i: number) => i, (i: number) => i * stride + segments,
    (i: number) => segments * stride + segments - i, (i: number) => (segments - i) * stride,
  ];
  for (const border of borders) {
    const first = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const index = border(i);
      vertex(index % stride / segments, Math.floor(index / stride) / segments, 45);
      if (i < segments) indices.push(index, border(i + 1), first + i, first + i, border(i + 1), first + i + 1);
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('basePosition', new T.Float32BufferAttribute(flat, 3));
  geometry.setAttribute('tileCoord', new T.Float32BufferAttribute(tileCoords, 2));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const offset = new T.Vector2();
  const material = new T.MeshStandardMaterial({ map: image ?? baseMap, roughness: 1, transparent: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tileOffset = { value: offset };
    shader.vertexShader = `attribute vec3 basePosition;
      attribute vec2 tileCoord;
      uniform vec2 tileOffset;
      varying vec2 groundTile;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      groundTile = tileCoord + tileOffset;
      vec2 edge = abs(groundTile);
      float terrainWeight = 1.0 - smoothstep(1.15, 2.0, max(edge.x, edge.y));
      vec3 transformed = mix(basePosition, position, terrainWeight);
    `);
    shader.fragmentShader = 'varying vec2 groundTile;\n' + shader.fragmentShader.replace('#include <alphatest_fragment>', `
      vec2 edge = abs(groundTile);
      diffuseColor.a *= 1.0 - smoothstep(1.55, 2.0, max(edge.x, edge.y));
      if (diffuseColor.a < 0.015) discard;
      #include <alphatest_fragment>
    `);
  };
  const mesh = new T.Mesh(geometry, material);
  return { x: nx, y, fixed, heights, offset, mesh };
}

export class GroundTerrain {
  readonly group = new T.Group();
  private readonly cache = new Map<string, Tile>();
  private readonly pending = new Set<string>();
  private readonly failed = new Set<string>();
  private needed = new Set<string>();
  private requests = 0;
  private tileCenter = '';
  private position = new T.Vector2();
  private enabled = false;

  constructor(private readonly baseMap: T.Texture) {}

  height(latitude: number, longitude: number) {
    const point = tileAt(latitude, longitude);
    const x = Math.floor(point.x), y = Math.floor(point.y);
    const tile = this.cache.get(tileKey(x, y));
    if (!tile) return undefined;
    const col = (point.x - x) * segments, row = (point.y - y) * segments;
    const left = Math.floor(col), top = Math.floor(row), u = col - left, v = row - top;
    const a = sample(tile.heights, left / segments, top / segments);
    const b = sample(tile.heights, (left + 1) / segments, top / segments);
    const c = sample(tile.heights, left / segments, (top + 1) / segments);
    const d = sample(tile.heights, (left + 1) / segments, (top + 1) / segments);
    return 0.35 + (u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d));
  }

  get status() {
    if (!this.enabled) return '';
    if (this.requests || this.pending.size) return 'Loading terrain';
    return [...this.needed].some((key) => this.cache.has(key)) ? '' : 'Offline Earth imagery';
  }

  update(latitude: number, longitude: number, origin: T.Vector3, rotation: T.Quaternion, enabled: boolean) {
    this.enabled = enabled && Math.abs(latitude) <= limit;
    this.group.visible = this.enabled;
    if (!this.enabled) {
      this.needed.clear();
      this.tileCenter = '';
      return;
    }
    const position = this.position.copy(tileAt(latitude, longitude));
    const x = Math.floor(position.x), y = Math.floor(position.y);
    const center = tileKey(x, y);
    if (center !== this.tileCenter) {
      this.tileCenter = center;
      this.needed = new Set([center]);
      for (let row = -1; row <= 1; row++) for (let col = -1; col <= 1; col++) {
        if (y + row >= 0 && y + row < count) this.needed.add(tileKey(x + col, y + row));
      }
      for (let row = -2; row <= 2; row++) for (let col = -2; col <= 2; col++) {
        if (y + row >= 0 && y + row < count) this.needed.add(tileKey(x + col, y + row));
      }
    }
    this.pump();
    for (const [key, tile] of this.cache) {
      tile.mesh.visible = this.needed.has(key);
      if (!tile.mesh.visible) continue;
      tile.mesh.position.copy(tile.fixed).applyQuaternion(rotation).sub(origin);
      tile.mesh.quaternion.copy(rotation);
      tile.offset.set(((tile.x - position.x + count * 1.5) % count) - count / 2, tile.y - position.y);
    }
  }

  private pump() {
    for (const key of this.needed) {
      if (this.requests >= 4) return;
      if (this.cache.has(key) || this.pending.has(key) || this.failed.has(key)) continue;
      const [x, y] = key.split('/').map(Number);
      this.requests++;
      this.pending.add(key);
      void Promise.allSettled([elevation(x, y), imagery(x, y)]).then(([height, image]) => {
        if (height.status === 'rejected' && image.status === 'rejected') {
          if (this.failed.size >= 45) this.failed.delete(this.failed.values().next().value!);
          this.failed.add(key);
          return;
        }
        const tile = makeTile(x, y, height.status === 'fulfilled' ? height.value : new Float32Array(256 * 256),
          image.status === 'fulfilled' ? image.value : null, this.baseMap);
        tile.mesh.visible = false;
        this.cache.set(key, tile);
        this.group.add(tile.mesh);
        if (this.cache.size > 46) this.evict();
      }).finally(() => {
        this.requests--;
        this.pending.delete(key);
        this.pump();
      });
    }
  }

  private evict() {
    for (const [key, tile] of this.cache) {
      if (this.needed.has(key)) continue;
      this.group.remove(tile.mesh);
      tile.mesh.geometry.dispose();
      const map = tile.mesh.material.map;
      if (map && map !== this.baseMap) {
        if (map.image instanceof ImageBitmap) map.image.close();
        map.dispose();
      }
      tile.mesh.material.dispose();
      this.cache.delete(key);
      break;
    }
  }
}
