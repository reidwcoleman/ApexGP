/**
 * What a player's car is equipped with: the body, the accent paint, a decal, a finish, the boost
 * trail and the goal explosion. All of it rides in the one `color` number every roster already
 * carries (lobbies, the start message, the world), so online opponents see your loadout and the host
 * builds your car's hitbox from it:
 *
 *   bits  0–23  accent (rgb)       bits 32–35  body
 *   bits 24–27  decal              bits 36–39  boost trail
 *   bits 28–31  finish             bits 40–43  goal explosion
 *
 * (arithmetic, not bit operators: the number runs past 32 bits)
 */

export interface Body {
  name: string;
  blurb: string;
  /** RocketSim's hitbox class: 0 octane, 1 dominus, 2 plank, 3 breakout, 4 hybrid, 5 merc */
  preset: number;
}

/** original cars, one on each of the genre's hitbox classes */
export const BODIES: Body[] = [
  { name: 'Striker', blurb: 'Open-wheel battle buggy, V8 out back', preset: 0 },
  { name: 'Mako', blurb: 'Muscle car with a blower through the bonnet', preset: 1 },
  { name: 'Stingray', blurb: 'Flat hypercar with fins and a turbine', preset: 2 },
  { name: 'Viper', blurb: 'Poster-car wedge with a big wing', preset: 3 },
  { name: 'Comet', blurb: 'Rally hatch, wide arches, roof rack', preset: 4 },
  { name: 'Bulldog', blurb: 'Armoured van with a bull bar', preset: 5 },
];
export const DECALS = ['Twin stripes', 'Blade', 'Le Mans', 'Two-tone', 'Hex', 'Clean', 'Flames', 'Checker', 'Camo', 'Tiger'];
export const FINISHES = ['Gloss', 'Matte', 'Metallic', 'Pearl', 'Satin', 'Chrome'];
/** a boost trail: its name, what it does, its garage tile (CSS) and the jet's colour at the nozzle
 * (a hex, or the team's / the accent's / every colour) */
export interface TrailDef {
  name: string;
  blurb: string;
  art: string;
  jet: number | 'team' | 'accent' | 'rainbow';
}
const tile = (glow: string, bg = '#0d1018') => `radial-gradient(120% 70% at 0% 50%, ${glow}, transparent 70%), ${bg}`;
export const TRAIL_DEFS: TrailDef[] = [
  { name: 'Standard', blurb: 'Thick yellow fire, billowing out behind you', art: 'radial-gradient(40% 60% at 16% 50%,#fffbe0,#ffe24a 45%,transparent),radial-gradient(34% 62% at 40% 46%,#ffe86a,#ffb01e 60%,transparent),radial-gradient(34% 56% at 66% 54%,#ffc637,#f07a10 62%,transparent),#14100a', jet: 0xffc23a },
  { name: 'Plasma', blurb: 'Knots of charge in your accent paint', art: 'repeating-linear-gradient(90deg,#fff 0 3px,transparent 3px 14px),linear-gradient(90deg,#c8ffe0,#39e07a 60%,transparent),#0d1018', jet: 'accent' },
  { name: 'Rainbow', blurb: 'Every colour, in crisp bands', art: 'linear-gradient(90deg,#ff3b5c,#ffb53b,#f6ff3b,#3bff7a,#3bd5ff,#8a5bff,transparent),#0d1018', jet: 'rainbow' },
  { name: 'Lightning', blurb: 'Forked bolts that strike and flicker', art: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 40'%3E%3Cpath d='M0 20 L18 14 L30 24 L44 10 L58 26 L70 16 L84 22 L100 12' stroke='%23e8f6ff' stroke-width='2.5' fill='none'/%3E%3Cpath d='M44 10 L50 2 M58 26 L64 36' stroke='%2378c8ff' stroke-width='1.5' fill='none'/%3E%3C/svg%3E") center/100% 100% no-repeat,${tile('#2a6bff')}`, jet: 0x9fe6ff },
  { name: 'Inferno', blurb: 'Licking flames, embers and heat', art: 'radial-gradient(60% 50% at 10% 55%,#fff6c8,#ffb020 30%,#ff4a10 60%,#5a0a00 85%,transparent),#140a08', jet: 0xff5a10 },
  { name: 'Stardust', blurb: 'Twinkling stars that hang in the air', art: 'radial-gradient(circle at 20% 40%,#fff 0 2px,transparent 3px),radial-gradient(circle at 45% 65%,#ffe6a0 0 2px,transparent 3px),radial-gradient(circle at 70% 30%,#fff 0 1.5px,transparent 2.5px),radial-gradient(circle at 85% 60%,#ffd27a 0 1.5px,transparent 2.5px),#12101a', jet: 0xffd27a },
  { name: 'Frost', blurb: 'An icy beam shedding snowflakes', art: 'linear-gradient(90deg,#fff 0 8%,#bfefff 25%,#5ac8ff 60%,transparent),#0b1420', jet: 0xbfefff },
  { name: 'Toxic', blurb: 'Bubbling green ooze, dripping', art: 'radial-gradient(circle at 30% 70%,#b6ff6a 0 5px,transparent 6px),radial-gradient(circle at 60% 30%,transparent 4px,#7dff3a 5px,transparent 7px),linear-gradient(90deg,#d8ff9a,#4fd61a 50%,transparent),#0c140a', jet: 0x7dff3a },
  { name: 'Neon', blurb: 'Twin tubes of pink and cyan light', art: 'linear-gradient(#0000 34%,#3ff0ff 36% 42%,#0000 44% 56%,#ff3fd8 58% 64%,#0000 66%),#100b1a', jet: 0xff3fd8 },
  { name: 'Void', blurb: 'A hollow tube of dark matter, pulling in', art: 'linear-gradient(#0000 28%,#b47bff 32%,#1a0830 40% 60%,#b47bff 68%,#0000 72%),#07050c', jet: 0x9a4bff },
  { name: 'Sakura', blurb: 'Cherry blossom petals on the wind', art: 'radial-gradient(ellipse 7px 4px at 25% 40%,#ffc2da 90%,transparent),radial-gradient(ellipse 7px 4px at 55% 62%,#fff0f6 90%,transparent),radial-gradient(ellipse 6px 3px at 80% 35%,#ff9cc4 90%,transparent),linear-gradient(90deg,#ffd6e8,#ff8ab8 40%,transparent),#1a0f16', jet: 0xffa8cc },
  { name: 'Comet', blurb: 'A long icy tail of dust and light', art: 'radial-gradient(circle at 8% 50%,#fff 0 6px,transparent 9px),linear-gradient(90deg,#e8f4ff,#7fb6ff 30%,#2a4a8a 70%,transparent),#080c16', jet: 0xcfe8ff },
  { name: 'Bubbles', blurb: 'Soap bubbles that wobble up and pop', art: 'radial-gradient(circle at 30% 50%,transparent 6px,#9ff2ff 7px,transparent 8.5px),radial-gradient(circle at 60% 35%,transparent 4px,#c8f8ff 5px,transparent 6.5px),radial-gradient(circle at 80% 62%,transparent 3px,#7ee8ff 4px,transparent 5.5px),#081418', jet: 0x7ee8ff },
  { name: 'Gold rush', blurb: 'Spinning gold coins and glints', art: 'radial-gradient(ellipse 5px 7px at 30% 45%,#ffe58a 60%,#b07a10 90%,transparent),radial-gradient(ellipse 3px 7px at 62% 60%,#ffd34a 60%,#a06a10 90%,transparent),linear-gradient(90deg,#fff3c0,#ffc93a 40%,transparent),#16110a', jet: 0xffc93a },
  { name: 'Pixel', blurb: 'Retro 8-bit blocks', art: 'linear-gradient(90deg,#39ff88 0 12%,#0000 12% 18%,#2ee6e6 18% 30%,#0000 30% 36%,#39ff88 36% 44%,#0000 44% 52%,#2ee6e6 52% 58%,#0000 58%),#0a140e', jet: 0x39ff88 },
  { name: 'Hyperspace', blurb: 'Starlight stretched into warp streaks', art: 'repeating-linear-gradient(90deg,#0000 0 6px,#cfe0ff 6px 30px,#0000 30px 40px),linear-gradient(#0000 30%,#a6c8ff22 50%,#0000 70%),#05070f', jet: 0xa6c8ff },
];
export const TRAILS = TRAIL_DEFS.map((t) => t.name);

/** a goal explosion: its name, what it does and its garage tile (CSS) */
export interface BoomDef {
  name: string;
  blurb: string;
  art: string;
}
export const BOOM_DEFS: BoomDef[] = [
  { name: 'Supernova', blurb: 'A star collapses, then blows apart', art: 'radial-gradient(circle,#fff 0 10%,#ffd080 18%,#ff6a20 32%,#3a0e30 55%,#0a0610 75%)' },
  { name: 'Shockwave', blurb: 'Ring after ring of force over the floor', art: 'repeating-radial-gradient(circle,#0000 0 8px,#8fd8ff 9px 10px,#0000 11px 16px),#081220' },
  { name: 'Fireworks', blurb: 'Shells that burst, split and crackle', art: 'radial-gradient(circle at 30% 35%,#ff4f7a 0 2px,transparent 14px),radial-gradient(circle at 70% 40%,#ffe04a 0 2px,transparent 14px),radial-gradient(circle at 50% 70%,#4fd0ff 0 2px,transparent 12px),#0b0a18' },
  { name: 'Vortex', blurb: 'A twister of light up to the roof', art: 'conic-gradient(from 0deg,#2f7bff,#b07cff,#2f7bff,#b07cff,#2f7bff),#0a0818' },
  { name: 'Confetti', blurb: 'Confetti cannons and streamers', art: 'linear-gradient(30deg,#0000 45%,#ff4060 45% 52%,#0000 52%),linear-gradient(-40deg,#0000 30%,#40d0ff 30% 36%,#0000 36%),linear-gradient(70deg,#0000 62%,#ffe040 62% 68%,#0000 68%),linear-gradient(-10deg,#0000 75%,#60ff80 75% 81%,#0000 81%),#1a1d2e' },
  { name: 'Black hole', blurb: 'Light spirals in, then a blinding jet', art: 'radial-gradient(circle,#000 0 20%,#ffcf8a 24%,#b05cff 32%,#2a0a44 50%,#05030a 72%)' },
  { name: 'Thunderstorm', blurb: 'Lightning strikes the goal again and again', art: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'%3E%3Cpath d='M30 0 L24 22 L34 26 L22 60 M24 22 L12 34' stroke='%23eaf6ff' stroke-width='2.5' fill='none'/%3E%3C/svg%3E") center/70% no-repeat,radial-gradient(circle at 50% 30%,#3a5a9a,#0a1020 70%)` },
  { name: 'Meteor shower', blurb: 'Fireballs rain down and crater the floor', art: 'linear-gradient(135deg,#0000 40%,#ffb040 47%,#fff 49%,#0000 51%),linear-gradient(135deg,#0000 15%,#ff7a20 20%,#ffe0a0 22%,#0000 24%),linear-gradient(135deg,#0000 65%,#ff6010 70%,#ffd080 71.5%,#0000 73%),#120a10' },
  { name: 'Frost nova', blurb: 'An ice blast that freezes everything', art: 'radial-gradient(circle,#fff 0 8%,#bff0ff 16%,#4aa8e0 34%,#0a1a2a 62%),#0a1a2a' },
  { name: 'Dragon', blurb: 'A spiral of dragon fire and embers', art: 'conic-gradient(from 90deg,#ff3a10,#ffcf40,#ff3a10 40%,#3a0800 60%,#ff6a10 80%,#ff3a10),#140804' },
  { name: 'Galaxy', blurb: 'A spiral galaxy is born and spins away', art: 'radial-gradient(circle,#fff 0 6%,#ffd6f0 10%,transparent 22%),conic-gradient(from 0deg,#5a3aff44,#ff7ae0aa,#5a3aff44,#7ad0ffaa,#5a3aff44),#080616' },
  { name: 'Bloom', blurb: 'A giant flower of light opens up', art: 'radial-gradient(ellipse 8px 18px at 50% 30%,#ffb0d8,transparent),radial-gradient(ellipse 18px 8px at 70% 50%,#ffb0d8,transparent),radial-gradient(ellipse 8px 18px at 50% 70%,#ffb0d8,transparent),radial-gradient(ellipse 18px 8px at 30% 50%,#ffb0d8,transparent),radial-gradient(circle,#fff6a0 0 5px,transparent 7px),#160a14' },
  { name: 'Pixel burst', blurb: 'An 8-bit explosion, block by block', art: 'linear-gradient(90deg,#0000 40%,#ffe04a 40% 60%,#0000 60%),linear-gradient(#0000 40%,#ffe04a 40% 60%,#0000 60%),linear-gradient(45deg,#0000 20%,#ff4f4f 20% 30%,#0000 30% 70%,#ff4f4f 70% 80%,#0000 80%),#100a1a' },
  { name: 'Hyperdrive', blurb: 'The jump to light speed', art: 'repeating-conic-gradient(from 0deg,#cfe0ff 0 2deg,#0000 2deg 14deg),radial-gradient(circle,#fff 0 6%,#0000 30%),#05070f' },
  { name: 'Tidal', blurb: 'A splash, ripples and rising bubbles', art: 'repeating-radial-gradient(circle at 50% 70%,#0000 0 6px,#6ad8ff 7px 8px,#0000 9px 14px),linear-gradient(#0a2a40,#062030)' },
  { name: 'Jackpot', blurb: 'A fountain of gold coins', art: 'radial-gradient(ellipse 6px 8px at 30% 40%,#ffe58a 60%,#a06a10 90%,transparent),radial-gradient(ellipse 4px 8px at 60% 25%,#ffd34a 60%,#a06a10 90%,transparent),radial-gradient(ellipse 6px 8px at 70% 62%,#ffe58a 60%,#a06a10 90%,transparent),radial-gradient(circle at 50% 90%,#ffcf40,#3a2400 60%)' },
];
export const BOOMS = BOOM_DEFS.map((b) => b.name);

export interface Loadout {
  accent: number;
  decal: number;
  finish: number;
  body: number;
  trail: number;
  boom: number;
}

const B24 = 2 ** 24;
const B32 = 2 ** 32;
const pick = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v) || 0));

export function packLoadout(l: Partial<Loadout>): number {
  const accent = (l.accent ?? 0xffffff) % B24;
  const lo = pick(l.decal ?? 0, 16) + pick(l.finish ?? 0, 16) * 16;
  const hi = pick(l.body ?? 0, 16) + pick(l.trail ?? 0, 16) * 16 + pick(l.boom ?? 0, 16) * 256;
  return accent + lo * B24 + hi * B32;
}

export function unpackLoadout(color: number): Loadout {
  const c = Math.max(0, Math.floor(color) || 0);
  const lo = Math.floor(c / B24) % 256;
  const hi = Math.floor(c / B32);
  return {
    accent: c % B24,
    decal: pick(lo % 16, DECALS.length),
    finish: pick(Math.floor(lo / 16), FINISHES.length),
    body: pick(hi % 16, BODIES.length),
    trail: pick(Math.floor(hi / 16) % 16, TRAILS.length),
    boom: pick(Math.floor(hi / 256) % 16, BOOMS.length),
  };
}

/**
 * The rest of a car's look, in a second number every roster carries beside `color` (`paint`):
 *
 *   bits  0–23  the main paint (rgb)     bits 29–31  window tint
 *   bit   24    main paint on (else the   bits 32–35  underglow
 *               team's colour)           bits 36–39  antenna topper
 *   bits 25–28  rim colour
 */
export interface Paint {
  /** the main paint, or -1: the team's colour */
  main: number;
  rim: number;
  tint: number;
  glow: number;
  topper: number;
}

export const RIMS: { name: string; c: number | 'accent' }[] = [
  { name: 'Silver', c: 0xb4bac4 },
  { name: 'Black', c: 0x1a1c20 },
  { name: 'Gunmetal', c: 0x4a4e56 },
  { name: 'White', c: 0xf2f4f8 },
  { name: 'Gold', c: 0xd8a83a },
  { name: 'Bronze', c: 0x9a6a3a },
  { name: 'Red', c: 0xd82a2a },
  { name: 'Blue', c: 0x2a6ad8 },
  { name: 'Green', c: 0x2ab85a },
  { name: 'Pink', c: 0xff5aa8 },
  { name: 'Orange', c: 0xff7a1a },
  { name: 'Accent', c: 'accent' },
];
export const TINTS: { name: string; c: number }[] = [
  { name: 'Dark', c: 0x05070c },
  { name: 'Smoke', c: 0x2a2e36 },
  { name: 'Gold', c: 0x5a4210 },
  { name: 'Blue', c: 0x0a2a5a },
  { name: 'Purple', c: 0x2a0e4a },
  { name: 'Green', c: 0x0a3a1e },
  { name: 'Rose', c: 0x4a0e22 },
];
export const GLOWS: { name: string; c: number | 'team' | 'accent' | null }[] = [
  { name: 'Night only', c: null },
  { name: 'Team', c: 'team' },
  { name: 'Accent', c: 'accent' },
  { name: 'White', c: 0xffffff },
  { name: 'Cyan', c: 0x2ee6ff },
  { name: 'Pink', c: 0xff3fb8 },
  { name: 'Green', c: 0x39ff7a },
  { name: 'Purple', c: 0x9a4bff },
  { name: 'Gold', c: 0xffc93a },
  { name: 'Red', c: 0xff2a2a },
];
export const TOPPERS = ['Ball', 'None', 'Cone', 'Cube', 'Ring', 'Star', 'Flag'];

export function packPaint(p: Partial<Paint>): number {
  const main = p.main ?? -1;
  const on = main >= 0 ? 1 : 0;
  const lo = (on ? main % B24 : 0) + on * B24 + pick(p.rim ?? 0, 16) * 2 ** 25 + pick(p.tint ?? 0, 8) * 2 ** 29;
  const hi = pick(p.glow ?? 0, 16) + pick(p.topper ?? 0, 16) * 16;
  return lo + hi * B32;
}

export function unpackPaint(v: number | undefined): Paint {
  const c = Math.max(0, Math.floor(v ?? 0) || 0);
  const lo = c % B32;
  const hi = Math.floor(c / B32);
  const on = Math.floor(lo / B24) % 2;
  return {
    main: on ? lo % B24 : -1,
    rim: pick(Math.floor(lo / 2 ** 25) % 16, RIMS.length),
    tint: pick(Math.floor(lo / 2 ** 29) % 8, TINTS.length),
    glow: pick(hi % 16, GLOWS.length),
    topper: pick(Math.floor(hi / 16) % 16, TOPPERS.length),
  };
}
