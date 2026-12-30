// Leaves on a body, for hedges and bushes.
import { LEAVES, card, leafColor, picture } from './leaves';
import { Mesh, add, between, clamp, direction, mix, smooth, sub, times, unit, writeModel, type Shape, type V } from './model';

const CARD_SIZE = 0.23;

export interface Spot {
  readonly at: V;
  /** Away from the bush. */
  readonly out: V;
}

interface Options {
  /** How much the leaves stand off: 0 is trimmed. */
  readonly loose?: number;
  /** What else is on the bush. */
  readonly extra?: readonly Shape[];
}

/** The green of the picture of the leaves, for the body under them. */
const GREEN: V = [0.3, 0.5, 0.045];
const light = (y: number, height: number) => 0.4 + 0.5 * smooth(0, 1, y / height);
export const bodyColor = (y: number, height: number): V => leafColor(light(y, height), smooth(0, 1, y / height)).map((c, k) => c * GREEN[k]!) as V;

/** A body as green as the leaves that lie flat on it: the outline stays trim, and nothing shows between them. */
export function bush(name: string, height: number, cards: number, spot: (i: number) => Spot, core: Mesh, { loose = 0.2, extra = [] }: Options = {}): void {
  const leaves = new Mesh();
  const center: V = [0, height * 0.45, 0];
  for (let i = 0; i < cards; i++) {
    const { at, out } = spot(i);
    card(leaves, sub(at, times(out, between(0.005, 0.03))), unit(add(out, times(direction(), loose))), CARD_SIZE, (position, tint) => {
      const sun = smooth(0, 1, position[1] / height);
      const normal = unit(add(mix(out, unit(sub(position, center)), 0.35), [0, 0.2, 0]));
      return { normal, color: leafColor(clamp(light(position[1], height)) * tint, sun) };
    });
  }
  writeModel(name, [
    { name: 'Core', mesh: core, material: { pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.8 } } },
    { name: 'Leaves', mesh: leaves, material: LEAVES },
    ...extra,
  ], picture());
}
