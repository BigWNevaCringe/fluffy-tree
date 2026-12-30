// What the makers of models share: vectors, shapes and the .glb file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';

export type V = [number, number, number];

// --- Small helpers -------------------------------------------------------------

let state = 0;
/** Choose which numbers `random` gives. */
export const seed = (n: number): void => { state = n; };
/** The same numbers on every run. */
export function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const between = (a: number, b: number) => a + (b - a) * random();
export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
export const smooth = (a: number, b: number, n: number) => { const t = clamp((n - a) / (b - a)); return t * t * (3 - 2 * t); };
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: V, n: number): V => [a[0] * n, a[1] * n, a[2] * n];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V): V => times(a, 1 / (Math.hypot(...a) || 1));
export const mix = (a: V, b: V, t: number): V => add(times(a, 1 - t), times(b, t));
export function direction(): V {
  const y = between(-1, 1);
  const angle = random() * Math.PI * 2;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(angle) * r, y, Math.sin(angle) * r];
}

export class Mesh {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  colors: number[] = [];
  indices: number[] = [];

  vertex(position: V, normal: V, uv: [number, number], color: V): number {
    this.positions.push(...position);
    this.normals.push(...normal);
    this.uvs.push(...uv);
    this.colors.push(...color);
    return this.positions.length / 3 - 1;
  }
}

// --- The .glb file ------------------------------------------------------------------------

export interface Shape {
  readonly name: string;
  readonly mesh: Mesh;
  /** As in glTF. Texture 0 is `picture`. */
  readonly material: object;
}

/** Write models/<name>.glb. `picture` is a PNG file. */
export function writeModel(name: string, shapes: readonly Shape[], picture: Buffer | null = null): void {
  const parts: Buffer[] = [];
  const views: object[] = [];
  const accessors: object[] = [];
  let offset = 0;

  function view(data: Buffer, target?: number): number {
    const padded = Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
    views.push({ buffer: 0, byteOffset: offset, byteLength: data.length, ...(target ? { target } : {}) });
    parts.push(padded);
    offset += padded.length;
    return views.length - 1;
  }
  const bytes = (array: Float32Array | Uint16Array | Uint8Array) => Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  function accessor(data: Buffer, target: number, info: object): number {
    accessors.push({ bufferView: view(data, target), ...info });
    return accessors.length - 1;
  }

  function primitive(mesh: Mesh, material: number): object {
    const count = mesh.positions.length / 3;
    if (count > 65535) throw new Error('too many vertices');
    const axis = (k: number) => mesh.positions.filter((_, i) => i % 3 === k);
    const range = (pick: (a: number, b: number) => number) => [0, 1, 2].map((k) => Math.fround(axis(k).reduce(pick)));
    const colors = Array.from({ length: count }, (_, i) => [...mesh.colors.slice(i * 3, i * 3 + 3).map((c) => Math.round(clamp(c) * 255)), 255]).flat();
    return {
      attributes: {
        POSITION: accessor(bytes(new Float32Array(mesh.positions)), 34962, { componentType: 5126, count, type: 'VEC3', min: range((a, b) => Math.min(a, b)), max: range((a, b) => Math.max(a, b)) }),
        NORMAL: accessor(bytes(new Float32Array(mesh.normals)), 34962, { componentType: 5126, count, type: 'VEC3' }),
        TEXCOORD_0: accessor(bytes(new Float32Array(mesh.uvs)), 34962, { componentType: 5126, count, type: 'VEC2' }),
        COLOR_0: accessor(bytes(new Uint8Array(colors)), 34962, { componentType: 5121, normalized: true, count, type: 'VEC4' }),
      },
      indices: accessor(bytes(new Uint16Array(mesh.indices)), 34963, { componentType: 5123, count: mesh.indices.length, type: 'SCALAR' }),
      material,
    };
  }

  const image = picture && view(picture);
  const json = {
    asset: { version: '2.0', generator: 'fluffy-tree' },
    scene: 0,
    scenes: [{ nodes: shapes.map((_, i) => i) }],
    nodes: shapes.map((shape, i) => ({ name: shape.name, mesh: i })),
    meshes: shapes.map((shape, i) => ({ name: shape.name, primitives: [primitive(shape.mesh, i)] })),
    materials: shapes.map((shape) => ({ name: shape.name, ...shape.material })),
    ...(image === null ? {} : {
      textures: [{ source: 0, sampler: 0 }],
      samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
      images: [{ name: 'Leaves', mimeType: 'image/png', bufferView: image }],
    }),
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: offset }],
  };
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
  const binary = Buffer.concat(parts);
  const header = (length: number, type: number) => { const b = Buffer.alloc(8); b.writeUInt32LE(length, 0); b.writeUInt32LE(type, 4); return b; };
  const start = Buffer.alloc(12);
  start.write('glTF', 0, 'latin1');
  start.writeUInt32LE(2, 4);
  start.writeUInt32LE(28 + text.length + binary.length, 8);
  const file = path.join(import.meta.dirname, `../models/${name}.glb`);
  writeFileSync(file, Buffer.concat([start, header(text.length, 0x4e4f534a), text, header(binary.length, 0x004e4942), binary]));
  console.log(`${file}: ${shapes.reduce((sum, { mesh }) => sum + mesh.indices.length, 0) / 3} triangles, ${((28 + text.length + binary.length) / 1024).toFixed(0)} KB`);
}
