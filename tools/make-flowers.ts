// Makes models/flower-bush-*.glb. Change the numbers and run: bun tools/make-flowers.ts
import { bodyColor, bush, type Spot } from './bush';
import { Mesh, add, between, cross, direction, mix, random, seed, sub, times, unit, type V } from './model';

/** In metres: about 1.2 wide and 0.75 high. */
const CARDS = 300;
const FLOWERS = 46;
const FLOWER_SIZE = 0.055;
const YELLOW: V = [0.85, 0.5, 0.04];

/** A round part of a bush. */
interface Lump {
  readonly center: V;
  readonly radius: V;
}

/** One in the middle and smaller ones leaning on it, none like another. */
function lumps(): Lump[] {
  const around = 6;
  const turn = random() * Math.PI * 2;
  return [
    { center: [between(-0.04, 0.04), 0.36, between(-0.04, 0.04)], radius: [0.36, 0.36, 0.34] },
    ...Array.from({ length: around }, (_, i): Lump => {
      const angle = turn + (i + between(-0.22, 0.22)) / around * Math.PI * 2;
      const r = between(0.2, 0.29);
      const far = between(0.27, 0.36);
      return { center: [Math.cos(angle) * far, r * between(0.75, 1.15), Math.sin(angle) * far], radius: [r, r * between(0.85, 1.05), r] };
    }),
  ];
}

const on = ({ center, radius }: Lump, d: V, scale = 1): V => [0, 1, 2].map((k) => center[k]! + d[k]! * radius[k]! * scale) as V;
const isInside = ({ center, radius }: Lump, p: V) => Math.hypot(...sub(p, center).map((n, k) => n / radius[k]!)) < 0.96;

/** Places all over the outside, evenly. */
function outside(all: readonly Lump[], count: number): Spot[] {
  const total = all.reduce((sum, { radius }) => sum + radius[0] ** 2, 0);
  return all.flatMap((lump) => {
    const n = Math.round(count * 1.9 * lump.radius[0] ** 2 / total);
    return Array.from({ length: n }, (_, i): Spot => {
      const y = 1 - 2 * (i + 0.5) / n;
      const r = Math.sqrt(1 - y * y);
      const out: V = [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r];
      return { at: on(lump, out), out };
    }).filter(({ at }) => at[1] > 0.04 && !all.some((other) => other !== lump && isInside(other, at)));
  });
}

function body(all: readonly Lump[], height: number): Mesh {
  const mesh = new Mesh();
  const [rows, columns] = [7, 11];
  for (const lump of all) {
    const first = mesh.positions.length / 3;
    for (let i = 0; i <= rows; i++) for (let k = 0; k <= columns; k++) {
      const [a, b] = [i / rows * Math.PI, k / columns * Math.PI * 2];
      const d: V = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      const [x, y, z] = on(lump, d, 0.93);
      mesh.vertex([x, Math.max(y, 0), z], d, [0, 0], bodyColor(Math.max(y, 0), height));
      if (i === rows || k === columns) continue;
      const at = first + i * (columns + 1) + k;
      const below = at + columns + 1;
      if (i > 0) mesh.indices.push(at, at + 1, below);
      if (i < rows - 1) mesh.indices.push(at + 1, below + 1, below);
    }
  }
  return mesh;
}

/** Five petals around a yellow middle. */
function flower(mesh: Mesh, at: V, facing: V, size: number, color: V): void {
  const side = unit(cross(facing, Math.abs(facing[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const top = cross(facing, side);
  const spin = random() * Math.PI * 2;
  const point = (angle: number, r: number, up: number): V => add(at, add(add(times(side, Math.cos(angle) * r), times(top, Math.sin(angle) * r)), times(facing, up)));
  const normal = unit(add(facing, [0, 0.5, 0]));
  const vertex = (p: V, c: V) => mesh.vertex(p, normal, [0, 0], c);
  for (let i = 0; i < 5; i++) {
    const angle = spin + i / 5 * Math.PI * 2;
    const root = vertex(at, times(color, 0.55));
    const [a, b] = [-0.5, 0.5].map((turn) => vertex(point(angle + turn, size * 0.78, size * 0.22), color));
    const tip = vertex(point(angle, size, size * 0.3), color);
    mesh.indices.push(root, a!, tip, root, tip, b!);
  }
  const middle = Array.from({ length: 5 }, (_, i) => vertex(point(spin + i / 5 * Math.PI * 2, size * 0.27, size * 0.2), YELLOW));
  mesh.indices.push(middle[0]!, middle[1]!, middle[2]!, middle[0]!, middle[2]!, middle[3]!, middle[0]!, middle[3]!, middle[4]!);
}

function flowerBush(name: string, color: V, start: number): void {
  seed(start);
  const all = lumps();
  const height = Math.max(...all.map(({ center, radius }) => center[1] + radius[1]));
  const flowers = new Mesh();
  const placed: V[] = [];
  // By chance, as in nature, but never two in one place
  for (let tries = 0; tries < 4000 && placed.length < FLOWERS; tries++) {
    const lump = all[Math.floor(random() * all.length)]!;
    const out = direction();
    const at = on(lump, out, 1.05);
    if (out[1] < -0.05 || at[1] < 0.1 || all.some((other) => other !== lump && isInside(other, at)) || placed.some((p) => Math.hypot(...sub(p, at)) < 0.1)) continue;
    placed.push(at);
    flower(flowers, at, unit(add(add(out, [0, 0.25, 0]), times(direction(), 0.25))), FLOWER_SIZE * between(0.75, 1.15), mix(color, [1, 1, 1], between(0, 0.25)));
  }
  const spots = outside(all, CARDS);
  bush(name, height, spots.length, (i) => spots[i]!, body(all, height), {
    loose: 0.42,
    extra: [{ name: 'Flowers', mesh: flowers, material: { pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.7 } } }],
  });
}

flowerBush('flower-bush-pink', [0.85, 0.16, 0.36], 21);
flowerBush('flower-bush-white', [0.88, 0.88, 0.82], 34);
