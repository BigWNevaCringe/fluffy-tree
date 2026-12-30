// Pictures of leaf clusters, for the tree and the bushes.
import { deflateSync } from 'node:zlib';
import { add, between, clamp, cross, random, times, unit, type Mesh, type V } from './model';

export const LEAVES = {
  alphaMode: 'MASK', alphaCutoff: 0.35, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.7 },
  // Light that shines through the leaves
  emissiveTexture: { index: 0 }, emissiveFactor: [0.07, 0.07, 0.05],
};

/** `sun` from 0 to 1 makes it more yellow. */
export const leafColor = (light: number, sun: number): V => [light * (0.8 + 0.2 * sun), light, light * (0.95 - 0.3 * sun)];

/** Put one cluster of leaves on a mesh. `look` gives the light at a corner. */
export function card(mesh: Mesh, at: V, facing: V, width: number, look: (position: V, tint: number) => { normal: V; color: V }): void {
  const spin = random() * Math.PI * 2;
  const side = unit(cross(facing, Math.abs(facing[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const top = cross(facing, side);
  const x = add(times(side, Math.cos(spin)), times(top, Math.sin(spin)));
  const y = cross(facing, x);
  const size = width * between(0.75, 1.15) / 2;
  const tint = between(0.86, 1);
  const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => {
    const position = add(at, add(times(x, u * size), times(y, v * size)));
    return { position, ...look(position, tint), uv: [(u + 1) / 2, (1 - v) / 2] as [number, number] };
  });
  // Both sides on their own: a two-sided material would turn the normals of the back around
  for (const order of [[0, 1, 2, 0, 2, 3], [0, 2, 1, 0, 3, 2]]) {
    const first = corners.map((c) => mesh.vertex(c.position, c.normal, c.uv, c.color));
    mesh.indices.push(...order.map((k) => first[k]!));
  }
}

// --- The picture of a cluster of leaves ------------------------------------------------

const SIZE = 512;

/** A PNG file. */
export function picture(): Buffer {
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
