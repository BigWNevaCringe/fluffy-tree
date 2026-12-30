import { Script } from 'creeper';
import { Box3, Mesh, MeshDepthMaterial, Vector2, type Material, type MeshStandardMaterial } from 'three';

const UNIFORMS = `
uniform float windTime;
uniform float windStrength;
uniform float windFlutter;
uniform float windHeight;
uniform vec2 windDirection;
`;

// The trunk and the leaves move by the same rule, so they stay together. Only leaves also flutter.
const MOVE = `
vec3 windAt = modelMatrix[3].xyz;
float windPhase = dot(windAt.xz, vec2(0.21, 0.17));
float windLift = clamp(position.y / windHeight, 0.0, 1.0);
float windBend = windLift * windLift;
float windGust = 0.5 + sin(windTime * 0.9 + windPhase) + 0.45 * sin(windTime * 2.3 + windPhase * 1.7);
vec3 windPush = transpose(mat3(modelMatrix)) * vec3(windDirection.x, 0.0, windDirection.y);
windPush /= max(length(windPush), 1e-5);
transformed += windPush * windGust * windBend * windStrength * windHeight * 0.022;
float windReach = min(length(position.xz) / windHeight * 3.0, 1.0) * windLift;
float windWave = windTime * 1.8 + windPhase + position.x * 0.6 + position.z * 0.5;
transformed += vec3(sin(windWave), 0.7 * sin(windWave * 1.3 + position.y * 0.4), cos(windWave * 0.9)) * windReach * windStrength * windHeight * 0.009;
#ifdef WIND_LEAVES
transformed += sin(windTime * vec3(5.1, 6.3, 4.7) + position.yzx * vec3(3.1, 2.7, 3.7) + windPhase) * windFlutter * windHeight * 0.0035;
#endif
`;

/** Moves a tree or a hedge in the wind. The higher and the further out, the more. */
export default class TreeWind extends Script {
  static fields = {
    strength: { min: 0, max: 5 },
    speed: { min: 0, max: 5 },
    flutter: { label: 'Leaf flutter', min: 0, max: 5 },
    direction: { label: 'Direction (degrees)', min: 0, max: 360, step: 5 },
  };

  strength = 1;
  speed = 1;
  flutter = 1;
  direction = 30;

  #uniforms = {
    windTime: { value: 0 }, windStrength: { value: 0 }, windFlutter: { value: 0 }, windHeight: { value: 1 }, windDirection: { value: new Vector2() },
  };
  #made: Material[] = [];

  start() {
    const box = new Box3();
    this.object.traverse((node) => {
      if (!(node instanceof Mesh) || Array.isArray(node.material)) return;
      node.geometry.computeBoundingBox();
      box.union(node.geometry.boundingBox!);
      const source = node.material as MeshStandardMaterial;
      const leaves = source.alphaTest > 0;
      // Trees share their material; each needs one of its own for its own wind
      node.material = this.#blow(source.clone(), leaves);
      node.customDepthMaterial = this.#blow(new MeshDepthMaterial({ map: source.map, alphaTest: source.alphaTest }), leaves);
    });
    this.#uniforms.windHeight.value = Math.max(box.max.y, 0.01);
  }

  update(dt: number) {
    const { windTime, windStrength, windFlutter, windDirection } = this.#uniforms;
    windTime.value += dt * this.speed;
    windStrength.value = this.strength;
    windFlutter.value = this.flutter;
    const angle = this.direction * Math.PI / 180;
    windDirection.value.set(Math.cos(angle), Math.sin(angle));
  }

  destroy() {
    for (const material of this.#made) material.dispose();
  }

  #blow<T extends Material>(material: T, leaves: boolean): T {
    this.#made.push(material);
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.#uniforms);
      shader.vertexShader = (leaves ? '#define WIND_LEAVES\n' : '') + UNIFORMS + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOVE}`);
    };
    // All trees use the same two programs
    material.customProgramCacheKey = () => `tree-wind-${leaves}`;
    return material;
  }
}
