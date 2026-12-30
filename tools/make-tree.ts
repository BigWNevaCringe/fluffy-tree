// Makes models/fluffy-tree.glb. Change the numbers and run: bun tools/make-tree.ts
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';

type V = [number, number, number];

const SEED = 7;
const HEIGHT = 10;
const LIMBS = 17;
/** Clusters of leaves in one ball of foliage. */
const CARDS = 60;
const CARD_SIZE = 1.05;

// --- Small helpers -------------------------------------------------------------

let state = SEED;
/** The same numbers on every run. */
function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a: number, b: number) => a + (b - a) * random();
const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const smooth = (a: number, b: number, n: number) => { const t = clamp((n - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: V, n: number): V => [a[0] * n, a[1] * n, a[2] * n];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => times(a, 1 / (Math.hypot(...a) || 1));
const mix = (a: V, b: V, t: number): V => add(times(a, 1 - t), times(b, t));
function direction(): V {
  const y = between(-1, 1);
  const angle = random() * Math.PI * 2;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(angle) * r, y, Math.sin(angle) * r];
}

class Mesh {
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

// --- Wood ------------------------------------------------------------------------

const wood = new Mesh();

/** A round branch along points, thinner towards the end. */
function branch(points: readonly V[], from: number, to: number, sides: number): void {
  let previous: number[] = [];
  points.forEach((point, i) => {
    const along = unit(sub(points[Math.min(i + 1, points.length - 1)]!, points[Math.max(i - 1, 0)]!));
    const right = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const up = cross(right, along);
    const t = i / (points.length - 1);
    // The foot of the trunk is wider
    const radius = (from + (to - from) * t) * (point[1] < 0.6 ? 1 + 0.5 * (1 - point[1] / 0.6) ** 2 : 1);
    const ring = Array.from({ length: sides + 1 }, (_, k) => {
      const angle = (k % sides) / sides * Math.PI * 2;
      const out = add(times(right, Math.cos(angle)), times(up, Math.sin(angle)));
      const shade = 0.8 + 0.2 * Math.sin(k * 2.4 + i * 1.3) * Math.cos(i * 2.1);
      return wood.vertex(add(point, times(out, radius)), out, [k / sides, t], [shade, shade, shade]);
    });
    if (previous.length) for (let k = 0; k < sides; k++) {
      wood.indices.push(previous[k]!, previous[k + 1]!, ring[k]!, ring[k]!, previous[k + 1]!, ring[k + 1]!);
    }
    previous = ring;
  });
}

const trunkAt = (t: number): V => [Math.sin(t * 2.6) * 0.22, t * (HEIGHT - 0.6), Math.sin(t * 3.7 + 1) * 0.14 - Math.sin(1) * 0.14];
branch(Array.from({ length: 13 }, (_, i) => trunkAt(i / 12)), 0.23, 0.06, 10);

// --- Leaves ------------------------------------------------------------------------

const leaves = new Mesh();
const CENTER: V = [0, 6.9, 0];

/** Pictures of leaf clusters on a ball. Their normals are those of the ball, which makes the light soft and round. */
function foliage(center: V, radius: number, cards = CARDS): void {
  for (let i = 0; i < cards; i++) {
    const out = direction();
    // Some stick out, so the ball has no clear edge
    const far = random() < 0.25 ? between(1, 1.3) : between(0.45, 1);
    const at = add(center, times([out[0], out[1] * 0.75, out[2]], radius * far));
    // Facing out, but not quite
    const facing = unit(add(times(out, 0.8), direction()));
    const spin = random() * Math.PI * 2;
    const side = unit(cross(facing, Math.abs(facing[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const top = cross(facing, side);
    const x = add(times(side, Math.cos(spin)), times(top, Math.sin(spin)));
    const y = cross(facing, x);
    const size = CARD_SIZE * between(0.75, 1.15) / 2;
    const tint = between(0.86, 1);
    const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => {
      const position = add(at, add(times(x, u * size), times(y, v * size)));
      const fromCenter = sub(position, CENTER);
      const normal = unit(add(mix(unit(sub(position, center)), unit(fromCenter), 0.45), [0, 0.3, 0]));
      // Dark inside and below, yellowish where the sun comes in
      const depth = smooth(0.5, 1.15, Math.hypot(fromCenter[0] / 3.6, fromCenter[1] / 4, fromCenter[2] / 3.6));
      const ball = smooth(-1, 0.8, (position[1] - center[1]) / radius);
      const light = clamp(0.34 + 0.3 * depth + 0.4 * ball) * tint;
      return { position, normal, uv: [(u + 1) / 2, (1 - v) / 2] as [number, number], color: [light * (0.8 + 0.2 * ball), light, light * (0.95 - 0.3 * ball)] as V };
    });
    // Both sides on their own: a two-sided material would turn the normals of the back around
    for (const order of [[0, 1, 2, 0, 2, 3], [0, 2, 1, 0, 3, 2]]) {
      const first = corners.map((c) => leaves.vertex(c.position, c.normal, c.uv, c.color));
      leaves.indices.push(...order.map((k) => first[k]!));
    }
  }
}

for (let i = 0; i < LIMBS; i++) {
  const t = i / (LIMBS - 1);
  const start = trunkAt(0.4 + t * 0.53);
  const angle = i * 2.4 + between(-0.3, 0.3);
  const length = (1.3 + 1.7 * Math.sin((0.22 + t * 0.72) * Math.PI)) * between(0.88, 1.12);
  const rise = 0.35 + t * 0.75;
  const points = Array.from({ length: 6 }, (_, k): V => {
    const s = k / 5;
    const r = length * s;
    const bend = angle + Math.sin(s * 3 + i) * 0.12;
    return add(start, [Math.cos(bend) * r, r * rise * (0.55 + 0.45 * s), Math.sin(bend) * r]);
  });
  branch(points, 0.085 - t * 0.035, 0.02, 6);
  foliage(points[5]!, between(1.1, 1.4) - t * 0.15);
  if (i % 2 === 0 && t < 0.85) foliage(add(points[3]!, [0, 0.35, 0]), 0.95, Math.round(CARDS * 0.6));
}
foliage(add(trunkAt(1), [0, 0.35, 0]), 1.15);

/** The outer leaves first: they hide those further in, which the graphics card then skips. */
function outsideIn({ positions, indices }: Mesh): void {
  const faces = Array.from({ length: indices.length / 6 }, (_, i) => indices.slice(i * 6, i * 6 + 6));
  const distance = (face: number[]) => Math.hypot(...sub(positions.slice(face[0]! * 3, face[0]! * 3 + 3) as V, CENTER));
  indices.splice(0, indices.length, ...faces.sort((p, q) => distance(q) - distance(p)).flat());
}
outsideIn(leaves);

// --- The picture of a cluster of leaves ------------------------------------------------

const SIZE = 512;

function picture(): Buffer {
  const pixels = new Float32Array(SIZE * SIZE * 4);
  // Green also where nothing is, or the edges turn dark from afar
  for (let i = 0; i < pixels.length; i += 4) pixels.set([125, 165, 50, 0], i);
  const leaf = (x: number, y: number, angle: number, length: number, shade: number) => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const reach = Math.ceil(length);
    for (let py = Math.max(0, Math.floor(y - reach)); py < Math.min(SIZE, y + reach); py++) {
      for (let px = Math.max(0, Math.floor(x - reach)); px < Math.min(SIZE, x + reach); px++) {
        const u = ((px - x) * cos + (py - y) * sin) / length;
        const v = (-(px - x) * sin + (py - y) * cos) / length;
        if (u <= 0 || u >= 1) continue;
        // An oval that ends in a point
        const half = 0.25 * Math.sin(Math.PI * u ** 0.85) ** 0.8 * (1 - 0.25 * u);
        const cover = clamp((half - Math.abs(v)) * length + 0.5);
        if (!cover) continue;
        const rib = Math.abs(v) < 0.012 ? 1.18 : 1;
        const vein = 1 + 0.04 * Math.sin((u - Math.abs(v) * 0.9) * 48);
        const light = shade * rib * vein * (v > 0 ? 1.06 : 0.92) * (0.88 + 0.18 * u);
        const at = (py * SIZE + px) * 4;
        [150 * light, 188 * light, 58 * light].forEach((c, k) => { pixels[at + k] = pixels[at + k]! * (1 - cover) + c * cover; });
        pixels[at + 3] = Math.max(pixels[at + 3]!, cover * 255);
      }
    }
  };
  // The outer leaves first; the ones in the middle lie on top of them
  for (const [count, from, length, shade] of [[13, 0.2, 0.3, 0.8], [10, 0.1, 0.29, 0.95], [7, 0.01, 0.26, 1.12]] as const) {
    for (let i = 0; i < count; i++) {
      const angle = (i + between(-0.25, 0.25)) / count * Math.PI * 2 + from * 20;
      const r = from * SIZE * between(0.85, 1.05);
      leaf(SIZE / 2 + Math.cos(angle) * r, SIZE / 2 + Math.sin(angle) * r, angle + between(-0.7, 0.7), length * SIZE * between(0.85, 1), shade * between(0.88, 1.1));
    }
  }
  return png(pixels);
}

function crc(data: Buffer): number {
  let c = ~0;
  for (const byte of data) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

function png(pixels: Float32Array): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(SIZE, 0);
  head.writeUInt32BE(SIZE, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.alloc(SIZE * (SIZE * 4 + 1));
  for (let y = 0; y < SIZE; y++) for (let i = 0; i < SIZE * 4; i++) rows[y * (SIZE * 4 + 1) + 1 + i] = clamp(Math.round(pixels[y * SIZE * 4 + i]!), 0, 255);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// --- The .glb file ------------------------------------------------------------------------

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
  if (count > 65535) throw new Error('too many vertices: lower CARDS');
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

const image = view(picture());
const json = {
  asset: { version: '2.0', generator: 'fluffy-tree' },
  scene: 0,
  scenes: [{ nodes: [0, 1] }],
  nodes: [{ name: 'Wood', mesh: 0 }, { name: 'Leaves', mesh: 1 }],
  meshes: [{ name: 'Wood', primitives: [primitive(wood, 0)] }, { name: 'Leaves', primitives: [primitive(leaves, 1)] }],
  materials: [
    { name: 'Wood', pbrMetallicRoughness: { baseColorFactor: [0.1, 0.075, 0.055, 1], metallicFactor: 0, roughnessFactor: 0.95 } },
    { name: 'Leaves', alphaMode: 'MASK', alphaCutoff: 0.35, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.7 },
      // Light that shines through the leaves
      emissiveTexture: { index: 0 }, emissiveFactor: [0.07, 0.07, 0.05] },
  ],
  textures: [{ source: 0, sampler: 0 }],
  samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
  images: [{ name: 'Leaves', mimeType: 'image/png', bufferView: image }],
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
const file = path.join(import.meta.dirname, '../models/fluffy-tree.glb');
writeFileSync(file, Buffer.concat([start, header(text.length, 0x4e4f534a), text, header(binary.length, 0x004e4942), binary]));
console.log(`${file}: ${(wood.indices.length + leaves.indices.length) / 3} triangles, ${((28 + text.length + binary.length) / 1024).toFixed(0)} KB`);
