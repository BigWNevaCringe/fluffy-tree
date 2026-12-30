// Makes models/hedge.glb. Change the numbers and run: bun tools/make-hedge.ts
import { bodyColor, bush, type Spot } from './bush';
import { Mesh, seed, type V } from './model';

/** In metres. Put next to each other every `length` metres, hedges look like one. */
const HEDGE = { length: 1, height: 0.5, depth: 0.4, cards: 250 };
/** A block with straight sides. */
function hedge(): void {
  const { length, height, depth, cards } = HEDGE;
  const half: V = [length / 2, height / 2, depth / 2];
  /** Axis of a side, which way it faces, and its size. */
  const sides = ([[1, 1], [0, 1], [0, -1], [2, 1], [2, -1]] as const).map(([axis, sign]) => ({ axis, sign, area: 4 * half[(axis + 1) % 3]! * half[(axis + 2) % 3]! }));
  const total = sides.reduce((sum, side) => sum + side.area, 0);
  const core = new Mesh();
  for (const { axis, sign } of sides) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const out: V = [0, 0, 0];
    out[axis] = sign;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const p: V = [0, 0, 0];
      // As long as the hedge, so that there is no gap to the next one
      const reach = (k: number) => half[k]! - (k === 0 ? 0 : 0.02);
      p[axis] = sign * reach(axis);
      p[u] = a! * reach(u);
      p[v] = b! * reach(v);
      const y = p[1] < 0 ? 0 : p[1] + half[1];
      return core.vertex([p[0], y, p[2]], out, [0, 0], bodyColor(y, height));
    });
    core.indices.push(...(sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => corners[k]!));
  }
  // Leaves keep away from the edges, which stay straight, but not from the ends, where the next hedge goes on
  const inset = [0.035, 0.085, 0.085];
  const spots = sides.flatMap(({ axis, sign, area }): Spot[] => Array.from({ length: Math.round(cards * area / total) }, (_, i) => {
    const at: V = [0, 0, 0];
    const out: V = [0, 0, 0];
    out[axis] = sign;
    at[axis] = sign * half[axis]!;
    // Numbers that spread evenly over a rectangle
    [0.7548777, 0.5698403].forEach((step, n) => {
      const k = (axis + 1 + n) % 3;
      at[k] = (((i * step + 0.5) % 1) * 2 - 1) * (half[k]! - inset[k]!);
    });
    return { at: [at[0], at[1] + half[1], at[2]], out };
  }));
  bush('hedge', height, spots.length, (i) => spots[i]!, core);
}

seed(11);
hedge();
