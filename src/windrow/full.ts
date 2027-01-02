/** the normal renderer; src/lean/kit.ts has the same names for Chromebooks */
import { baked, MASK } from './world'; import { unzip } from './root';
export const MASKS = MASK, world = async () => baked(await unzip('world.bin'));
export { Shadows } from './light'; export { Lake, land, sky } from './ground'; export { Grass } from './grass'; export { Film, Light } from './stage'; export { Trees } from './trees'; export { Garden } from './garden'; export { Mower } from './mower';
