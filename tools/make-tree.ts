// Makes models/fluffy-tree.glb. Change the numbers and run: bun tools/make-tree.ts
import { LEAVES, card, leafColor, picture } from './leaves';
import { Mesh, add, between, clamp, cross, direction, mix, random, seed, smooth, sub, times, unit, writeModel, type V } from './model';

const SEED = 7;
const HEIGHT = 10;
const LIMBS = 17;
/** Clusters of leaves in one ball of foliage. */
const CARDS = 60;
const CARD_SIZE = 1.05;

seed(SEED);

// --- Wood ------------------------------------------------------------------------

const wood = new Mesh();

/** A round branch along points, thinner towards the end. */
function branch(points: readonly V[], from: number, to: number, sides: number): void {
  let previous: number[] = [];
  // One for the whole branch, or it would be wrung where this changes
  const reference: V = Math.abs(unit(sub(points.at(-1)!, points[0]!))[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0];
  points.forEach((point, i) => {
    const along = unit(sub(points[Math.min(i + 1, points.length - 1)]!, points[Math.max(i - 1, 0)]!));
    const right = unit(cross(along, reference));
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
      wood.indices.push(previous[k]!, ring[k]!, previous[k + 1]!, ring[k]!, ring[k + 1]!, previous[k + 1]!);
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
    card(leaves, at, facing, CARD_SIZE, (position, tint) => {
      const fromCenter = sub(position, CENTER);
      const normal = unit(add(mix(unit(sub(position, center)), unit(fromCenter), 0.45), [0, 0.3, 0]));
      // Dark inside and below, yellowish where the sun comes in
      const depth = smooth(0.5, 1.15, Math.hypot(fromCenter[0] / 3.6, fromCenter[1] / 4, fromCenter[2] / 3.6));
      const ball = smooth(-1, 0.8, (position[1] - center[1]) / radius);
      return { normal, color: leafColor(clamp(0.34 + 0.3 * depth + 0.4 * ball) * tint, ball) };
    });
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

writeModel('fluffy-tree', [
  { name: 'Wood', mesh: wood, material: { pbrMetallicRoughness: { baseColorFactor: [0.2, 0.155, 0.12, 1], metallicFactor: 0, roughnessFactor: 0.95 } } },
  { name: 'Leaves', mesh: leaves, material: LEAVES },
], picture());
