// Asset registry. Every model in the scene is requested by name from here, so a procedural
// stand-in can be swapped for a professional model without touching the game code:
//
//   import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
//   override('palm', async () => (await new GLTFLoader().loadAsync('models/palm.glb')).scene.children[0].geometry);
//
// A builder returns a BufferGeometry whose origin is at ground level, in metres.
import { palmGeometry, rockGeometry, egyptGeometry, blockGeometry, tuftGeometry } from './props.js';
import { distant, personGeometry, chariotGeometry, soldierGeometry, reachGeometry, ownArmGeometry, pharaohGeometry, wheelGeometry, shieldGeometry, spearGeometry } from './people.js';

// Crowd and army models come as [near, far]: the far copy is drawn beyond a few dozen metres.
const pair = (f, near, far = 15) => [f(near), distant(() => f(far))];
const registry = {
  man: (q) => pair((s) => personGeometry('man', s), q.cloth), woman: (q) => pair((s) => personGeometry('woman', s), q.cloth), bearer: (q) => pair((s) => personGeometry('bearer', s), q.cloth),
  soldier: (q) => pair((s) => soldierGeometry(s), q.cloth), chariot: () => pair(() => chariotGeometry(false)), helper: () => personGeometry('helper', 56), reach: reachGeometry, ownArm: ownArmGeometry,
  royalChariot: () => chariotGeometry(true), pharaoh: () => pharaohGeometry(), wheel: wheelGeometry, shield: shieldGeometry, spear: spearGeometry,
  palms: () => [0, 1, 2].map(palmGeometry), rocks: () => [0, 1, 2].map(rockGeometry), block: blockGeometry, tuft: tuftGeometry, egypt: egyptGeometry,
};
export const override = (name, builder) => { registry[name] = builder; };
export const asset = async (name, quality) => registry[name](quality);
