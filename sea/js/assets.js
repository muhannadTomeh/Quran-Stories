// Asset registry. Every model in the scene is requested by name from here, so a procedural
// stand-in can be swapped for a professional model without touching the game code:
//
//   import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
//   override('palm', async () => (await new GLTFLoader().loadAsync('models/palm.glb')).scene.children[0].geometry);
//
// A builder returns a BufferGeometry whose origin is at ground level, in metres.
import { palmGeometry, rockGeometry, egyptGeometry } from './props.js';
import { personGeometry, chariotGeometry, soldierGeometry, reachGeometry, ownArmGeometry, pharaohGeometry, wheelGeometry, shieldGeometry, spearGeometry } from './people.js';

const registry = {
  man: (q) => personGeometry('man', q.cloth), woman: (q) => personGeometry('woman', q.cloth), bearer: (q) => personGeometry('bearer', q.cloth),
  soldier: (q) => soldierGeometry(q.cloth), helper: () => personGeometry('helper', 56), reach: reachGeometry, ownArm: ownArmGeometry,
  chariot: () => chariotGeometry(false), royalChariot: () => chariotGeometry(true), pharaoh: () => pharaohGeometry(), wheel: wheelGeometry, shield: shieldGeometry, spear: spearGeometry, palm: palmGeometry, rock: rockGeometry, egypt: egyptGeometry,
};
export const override = (name, builder) => { registry[name] = builder; };
export const asset = async (name, quality) => registry[name](quality);
