import { rng } from './shared.ts';
import { AMMO, ITEMS, WEAPONS } from './arms.ts';

/** What gold buys, what grows on the island, and who holds its strongholds. */
export interface Offer { kind: 'w' | 'i'; item: string; tier: number; n: number; mag: number; cost: number }
const PRICE = [25, 45, 80, 140, 240];
/** what a shop has on its shelf just now: the same for everyone, and something new after each sale */
export function offerOf(seed: number, id: number, n: number): Offer {
  const r = rng((seed ^ (id * 7919)) + n * 104729);
  if (r() < 0.62) {
    const q = r(), tier = q < 0.3 ? 1 : q < 0.65 ? 2 : q < 0.9 ? 3 : 4, l = Object.values(WEAPONS).filter((w) => w.tiers[0] <= tier && w.tiers[1] >= tier), w = l[Math.floor(r() * l.length)];
    return { kind: 'w', item: w.id, tier, n: 1, mag: w.mag, cost: PRICE[tier] };
  }
  const [item, k, cost] = ([['tonic', 2, 40], ['broth', 1, 45], ['nest', 1, 40], ['flare', 1, 90], ['grapnel', 12, 60], ['bush', 1, 35], ['gale', 4, 30], ['jar', 4, 30]] as [string, number, number][])[Math.floor(r() * 8)];
  return { kind: 'i', item, tier: ITEMS[item].tier, n: k, mag: 0, cost };
}
export const anvilCost = (tier: number) => [20, 40, 80, 150, 999][tier];
export const FORAGE: Record<string, { name: string; hp: number; sh: number }> = { apple: { name: 'Apple', hp: 10, sh: 0 }, cap: { name: 'Bluecap', hp: 0, sh: 10 }, coco: { name: 'Coconut', hp: 8, sh: 8 } };
export const CAPTAINS: Record<string, { name: string; arm: string }> = {
  grey: { name: 'The Castellan', arm: 'broadside' }, bright: { name: 'Madam Volta', arm: 'curlew' }, saffron: { name: 'The Spice Baron', arm: 'bosun' }, frost: { name: 'Old Rimebeard', arm: 'harrier' },
};
void AMMO;
