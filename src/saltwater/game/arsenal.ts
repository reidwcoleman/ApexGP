import { LITE } from '../lite/lite';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Game } from './game';
import type { Human } from '../entities/human';
import { Vehicle } from '../entities/vehicle';
import type { AiDriver } from './traffic';
import type { Audio } from '../audio/audio';
import { rayCapsule, rayCar, rayBody } from './rays';
import { Insane, INSANE, type InsaneId } from './insane';
import { INSANE_MUZZLE, INSANE_SUPPORT } from './insaneModels';
import { betterGun } from './gunModels';
import { dressGun, muzzleLength, tuned, type GunMods } from './gunmods';
import { inStory, readSave, writeSave } from './mode';

/**
 * The arsenal: ten weapons on the number keys (and the mouse wheel), each held in Nico's hands (the
 * scanned guns Last Frame uses, and modelled ones for the rest), the arms brought onto it by IK.
 * Hitscan guns, rockets and grenades that blow up whatever is near them, and the Skyward ray: whoever
 * it hits turns into a little aeroplane or a firework rocket, takes off, and goes off in the sky.
 */

export type WeaponId =
  | 'fists' | 'bat' | 'knife' | 'katana' | 'chainsaw'
  | 'pistol' | 'revolver' | 'deagle' | 'mpistol' | 'flaregun'
  | 'smg' | 'micro' | 'tommy' | 'pdw'
  | 'shotgun' | 'sawnoff' | 'autoshot' | 'dbarrel'
  | 'rifle' | 'ak' | 'bullpup' | 'battle' | 'lmg'
  | 'sniper' | 'heavysniper' | 'railgun'
  | 'minigun' | 'flamer' | 'laser'
  | 'rpg' | 'gl' | 'homing' | 'firework'
  | 'grenade' | 'sticky' | 'molotov'
  | 'skyward' | 'yeet' | 'hole'
  | InsaneId;
type Model =
  | 'pistol' | 'smg' | 'carbine' | 'shotgun' | 'rifle' | 'minigun' | 'rpg' | 'grenade' | 'skyward'
  | 'bat' | 'knife' | 'katana' | 'chainsaw' | 'revolver' | 'flaregun' | 'tommy' | 'lmg' | 'flamer' | 'laser' | 'railgun'
  | 'gl' | 'homing' | 'firework' | 'sticky' | 'molotov' | 'yeet' | 'hole' | 'sawnoff' | InsaneId;
type Sound = Parameters<Audio['gun']>[0];
type Fire = 'melee' | 'hit' | 'rocket' | 'throw' | 'ray' | 'beam' | 'flame' | 'gl' | 'homing' | 'firework' | 'sticky' | 'molotov' | 'yeet' | 'hole' | 'flare' | 'insane';

export interface Spec {
  name: string;
  /** which number key (slot 0 = key 1 ... slot 9 = key 0) */
  slot: number;
  model: Model | null;
  /** a scanned/modelled gun at another size and finish */
  scale?: number;
  tint?: number;
  /** seconds between shots, held down for more */
  cycle: number;
  auto: boolean;
  dmg: number;
  pellets: number;
  /** spread (rad) aimed; from the hip it doubles, on the move it grows */
  spread: number;
  mag: number;
  reload: number;
  /** spare rounds (beyond a full magazine) at the start, and the most you can carry */
  start: number;
  max: number;
  range: number;
  /** muzzle climb (rad) and camera shake per shot */
  kick: number;
  shake: number;
  sound: Sound;
  fire: Fire;
  /** held at the shoulder (two hands); pistols are held out in front; melee in the hands, swung */
  hold: 'pistol' | 'long' | 'hip' | 'shoulder' | 'hand' | 'melee';
  zoom?: number;
  /** walking speed while it is out */
  slow?: number;
  /** damage to cars, per hit, as a share of dmg */
  car: number;
  /** the chance a round through a cruiser's glass hits the officer driving */
  crew: number;
  /** can be fired out of a car window */
  driveBy?: boolean;
  /** goes through this many people (and cars) */
  pierce?: number;
  /** a blast this big where it lands (launchers) */
  blastR?: number;
  /** one-handed melee (the knife) */
  oneHand?: boolean;
  /** with parts on it (gunmods.ts): suppressed; spread from the hip, a share of the usual; the view when aiming; a beam */
  quiet?: boolean;
  hip?: number;
  fov?: number;
  laser?: boolean;
}

const W = (o: Partial<Spec> & Pick<Spec, 'name' | 'slot' | 'model' | 'fire' | 'hold' | 'sound'>): Spec => ({
  cycle: 0.2, auto: false, dmg: 0, pellets: 0, spread: 0, mag: 0, reload: 0, start: 0, max: 0, range: 100, kick: 0, shake: 0, car: 0, crew: 0, ...o,
});

export const WEAPONS: Record<WeaponId, Spec> = {
  // 1: hands and blades
  fists: W({ name: 'Fists', slot: 0, model: null, cycle: 0.45, range: 1.6, sound: 'swing', fire: 'melee', hold: 'hand', dmg: 18 }),
  bat: W({ name: 'Bat', slot: 0, model: 'bat', cycle: 0.6, range: 2.1, sound: 'swing', fire: 'melee', hold: 'melee', dmg: 55, car: 1.2 }),
  knife: W({ name: 'Knife', slot: 0, model: 'knife', cycle: 0.32, range: 1.7, sound: 'swing', fire: 'melee', hold: 'melee', dmg: 70, oneHand: true }),
  katana: W({ name: 'Katana', slot: 0, model: 'katana', cycle: 0.55, range: 2.5, sound: 'swing', fire: 'melee', hold: 'melee', dmg: 140, car: 0.6 }),
  chainsaw: W({ name: 'Chainsaw', slot: 0, model: 'chainsaw', cycle: 0.09, auto: true, range: 2.0, sound: 'saw', fire: 'melee', hold: 'melee', dmg: 34, car: 0.8, slow: 0.85 }),
  // 2: handguns
  pistol: W({ name: 'Pistol', slot: 1, model: 'pistol', cycle: 0.2, dmg: 55, pellets: 1, spread: 0.01, mag: 15, reload: 1.1, start: 120, max: 300, range: 120, kick: 0.025, shake: 0.1, sound: 'pistol', fire: 'hit', hold: 'pistol', car: 1.2, crew: 0.3, driveBy: true }),
  revolver: W({ name: 'Bull .44', slot: 1, model: 'revolver', cycle: 0.55, dmg: 120, pellets: 1, spread: 0.006, mag: 6, reload: 2.0, start: 60, max: 150, range: 140, kick: 0.08, shake: 0.25, sound: 'revolver', fire: 'hit', hold: 'pistol', car: 1.6, crew: 0.6, driveBy: true }),
  deagle: W({ name: 'Hand Cannon', slot: 1, model: 'pistol', scale: 1.22, tint: 0xc9ccd2, cycle: 0.42, dmg: 150, pellets: 1, spread: 0.008, mag: 7, reload: 1.5, start: 56, max: 140, range: 150, kick: 0.1, shake: 0.3, sound: 'revolver', fire: 'hit', hold: 'pistol', car: 2, crew: 0.7, driveBy: true, pierce: 1 }),
  mpistol: W({ name: 'Machine Pistol', slot: 1, model: 'pistol', scale: 1.08, tint: 0x55585e, cycle: 0.055, auto: true, dmg: 22, pellets: 1, spread: 0.035, mag: 20, reload: 1.2, start: 260, max: 520, range: 70, kick: 0.014, shake: 0.05, sound: 'smg', fire: 'hit', hold: 'pistol', car: 0.9, crew: 0.12, driveBy: true }),
  flaregun: W({ name: 'Flare Gun', slot: 1, model: 'flaregun', cycle: 0.8, mag: 1, reload: 1.2, start: 24, max: 60, range: 160, kick: 0.05, shake: 0.12, sound: 'thump', fire: 'flare', hold: 'pistol', driveBy: true }),
  // 3: SMGs
  smg: W({ name: 'Viper SMG', slot: 2, model: 'smg', cycle: 0.068, auto: true, dmg: 26, pellets: 1, spread: 0.028, mag: 32, reload: 1.6, start: 320, max: 640, range: 90, kick: 0.012, shake: 0.05, sound: 'smg', fire: 'hit', hold: 'long', car: 1.0, crew: 0.15, driveBy: true }),
  micro: W({ name: 'Micro SMG', slot: 2, model: 'carbine', scale: 0.5, tint: 0x3a3c40, cycle: 0.05, auto: true, dmg: 20, pellets: 1, spread: 0.04, mag: 30, reload: 1.3, start: 360, max: 720, range: 70, kick: 0.012, shake: 0.05, sound: 'smg', fire: 'hit', hold: 'pistol', car: 0.9, crew: 0.12, driveBy: true }),
  tommy: W({ name: 'Drum Gun', slot: 2, model: 'tommy', cycle: 0.075, auto: true, dmg: 34, pellets: 1, spread: 0.03, mag: 50, reload: 2.6, start: 300, max: 600, range: 95, kick: 0.015, shake: 0.07, sound: 'tommy', fire: 'hit', hold: 'long', car: 1.1, crew: 0.2, driveBy: true }),
  pdw: W({ name: 'Combat PDW', slot: 2, model: 'carbine', scale: 0.8, tint: 0xa38f6a, cycle: 0.06, auto: true, dmg: 29, pellets: 1, spread: 0.022, mag: 40, reload: 1.7, start: 320, max: 640, range: 110, kick: 0.011, shake: 0.05, sound: 'smg', fire: 'hit', hold: 'long', car: 1.1, crew: 0.18, driveBy: true }),
  // 4: shotguns
  shotgun: W({ name: 'Pump Shotgun', slot: 3, model: 'shotgun', cycle: 0.85, dmg: 24, pellets: 9, spread: 0.075, mag: 7, reload: 2.6, start: 56, max: 120, range: 45, kick: 0.09, shake: 0.32, sound: 'shotgun', fire: 'hit', hold: 'long', car: 1.6, crew: 0.12 }),
  sawnoff: W({ name: 'Sawn-Off', slot: 3, model: 'sawnoff', cycle: 0.32, dmg: 26, pellets: 12, spread: 0.13, mag: 2, reload: 1.6, start: 60, max: 120, range: 25, kick: 0.12, shake: 0.38, sound: 'shotgun', fire: 'hit', hold: 'pistol', car: 1.6, crew: 0.2, driveBy: true }),
  autoshot: W({ name: 'Auto Shotgun', slot: 3, model: 'shotgun', scale: 0.95, tint: 0x2a2b2e, cycle: 0.22, auto: true, dmg: 20, pellets: 8, spread: 0.085, mag: 20, reload: 2.8, start: 100, max: 200, range: 40, kick: 0.06, shake: 0.25, sound: 'shotgun', fire: 'hit', hold: 'long', car: 1.5, crew: 0.12 }),
  dbarrel: W({ name: 'Double Barrel', slot: 3, model: 'shotgun', scale: 1.05, tint: 0x8a5a34, cycle: 0.25, dmg: 30, pellets: 14, spread: 0.06, mag: 2, reload: 1.9, start: 60, max: 120, range: 50, kick: 0.15, shake: 0.45, sound: 'shotgun', fire: 'hit', hold: 'long', car: 1.8, crew: 0.2 }),
  // 5: rifles
  rifle: W({ name: 'Carbine Rifle', slot: 4, model: 'carbine', cycle: 0.092, auto: true, dmg: 38, pellets: 1, spread: 0.014, mag: 30, reload: 1.9, start: 300, max: 600, range: 180, kick: 0.016, shake: 0.08, sound: 'rifle', fire: 'hit', hold: 'long', car: 1.4, crew: 0.25 }),
  ak: W({ name: 'Kalash', slot: 4, model: 'carbine', scale: 1.04, tint: 0x6b4a2c, cycle: 0.1, auto: true, dmg: 44, pellets: 1, spread: 0.02, mag: 30, reload: 2.1, start: 300, max: 600, range: 170, kick: 0.022, shake: 0.09, sound: 'rifle', fire: 'hit', hold: 'long', car: 1.5, crew: 0.28 }),
  bullpup: W({ name: 'Bullpup Rifle', slot: 4, model: 'carbine', scale: 0.88, tint: 0x5a6340, cycle: 0.08, auto: true, dmg: 36, pellets: 1, spread: 0.012, mag: 30, reload: 1.8, start: 300, max: 600, range: 180, kick: 0.013, shake: 0.07, sound: 'rifle', fire: 'hit', hold: 'long', car: 1.4, crew: 0.25 }),
  battle: W({ name: 'Battle Rifle', slot: 4, model: 'rifle', scale: 0.86, tint: 0x3d4148, cycle: 0.2, dmg: 80, pellets: 1, spread: 0.006, mag: 20, reload: 2.2, start: 160, max: 320, range: 260, kick: 0.04, shake: 0.14, sound: 'rifle', fire: 'hit', hold: 'long', zoom: 30, car: 2, crew: 0.5, pierce: 1 }),
  lmg: W({ name: 'Hammer LMG', slot: 4, model: 'lmg', cycle: 0.075, auto: true, dmg: 42, pellets: 1, spread: 0.03, mag: 100, reload: 4, start: 500, max: 1000, range: 170, kick: 0.012, shake: 0.09, sound: 'rifle', fire: 'hit', hold: 'hip', slow: 0.75, car: 1.6, crew: 0.25 }),
  // 6: long guns
  sniper: W({ name: 'Marksman Rifle', slot: 5, model: 'rifle', cycle: 1.1, dmg: 260, pellets: 1, spread: 0.0015, mag: 5, reload: 2.6, start: 40, max: 80, range: 420, kick: 0.07, shake: 0.25, sound: 'sniper', fire: 'hit', hold: 'long', zoom: 12, car: 3, crew: 1, pierce: 1 }),
  heavysniper: W({ name: 'Anvil .50', slot: 5, model: 'rifle', scale: 1.22, tint: 0x2b2d31, cycle: 1.4, dmg: 600, pellets: 1, spread: 0.001, mag: 6, reload: 3.0, start: 36, max: 72, range: 600, kick: 0.12, shake: 0.5, sound: 'heavy', fire: 'hit', hold: 'long', zoom: 8, slow: 0.8, car: 4, crew: 1, pierce: 4 }),
  railgun: W({ name: 'Rail Gun', slot: 5, model: 'railgun', cycle: 1.6, dmg: 999, pellets: 1, spread: 0.0005, mag: 4, reload: 2.8, start: 28, max: 60, range: 700, kick: 0.1, shake: 0.6, sound: 'rail', fire: 'beam', hold: 'long', zoom: 14, slow: 0.8, car: 20, crew: 1, pierce: 99 }),
  // 7: heavy
  minigun: W({ name: 'Buzzsaw Minigun', slot: 6, model: 'minigun', cycle: 0.04, auto: true, dmg: 30, pellets: 1, spread: 0.04, mag: 500, reload: 3.5, start: 1500, max: 3000, range: 140, kick: 0.004, shake: 0.07, sound: 'minigun', fire: 'hit', hold: 'hip', slow: 0.6, car: 1.4, crew: 0.12 }),
  flamer: W({ name: 'Flamethrower', slot: 6, model: 'flamer', cycle: 0.05, auto: true, dmg: 9, mag: 200, reload: 2.5, start: 800, max: 1600, range: 11, shake: 0.03, sound: 'flame', fire: 'flame', hold: 'hip', slow: 0.75, car: 2.5 }),
  laser: W({ name: 'Photon Laser', slot: 6, model: 'laser', cycle: 0.11, auto: true, dmg: 70, pellets: 1, spread: 0.004, mag: 40, reload: 2.0, start: 280, max: 560, range: 260, kick: 0.006, shake: 0.04, sound: 'laser', fire: 'beam', hold: 'long', car: 2.2, crew: 0.4, driveBy: true, pierce: 2 }),
  // 8: launchers
  rpg: W({ name: 'RPG', slot: 7, model: 'rpg', cycle: 0.6, spread: 0.004, mag: 1, reload: 2.0, start: 20, max: 40, range: 300, kick: 0.06, shake: 0.4, sound: 'launch', fire: 'rocket', hold: 'shoulder', slow: 0.8, driveBy: true, blastR: 8.5 }),
  gl: W({ name: 'Grenade Launcher', slot: 7, model: 'gl', cycle: 0.5, spread: 0.01, mag: 6, reload: 3.0, start: 36, max: 72, range: 200, kick: 0.05, shake: 0.2, sound: 'thump', fire: 'gl', hold: 'long', driveBy: true, blastR: 6.5 }),
  homing: W({ name: 'Homing Launcher', slot: 7, model: 'homing', cycle: 1.0, spread: 0.004, mag: 1, reload: 2.2, start: 16, max: 32, range: 400, kick: 0.06, shake: 0.4, sound: 'launch', fire: 'homing', hold: 'shoulder', slow: 0.8, driveBy: true, blastR: 8.5 }),
  firework: W({ name: 'Firework Launcher', slot: 7, model: 'firework', cycle: 0.7, spread: 0.02, mag: 1, reload: 1.2, start: 30, max: 60, range: 250, kick: 0.04, shake: 0.2, sound: 'whoosh', fire: 'firework', hold: 'shoulder', driveBy: true, blastR: 5 }),
  // 9: thrown
  grenade: W({ name: 'Grenades', slot: 8, model: 'grenade', cycle: 0.9, mag: 1, reload: 0.5, start: 14, max: 25, range: 60, sound: 'throw', fire: 'throw', hold: 'hand', blastR: 7.5 }),
  sticky: W({ name: 'Sticky Bombs', slot: 8, model: 'sticky', cycle: 0.7, mag: 1, reload: 0.5, start: 12, max: 25, range: 60, sound: 'throw', fire: 'sticky', hold: 'hand', blastR: 8 }),
  molotov: W({ name: 'Molotovs', slot: 8, model: 'molotov', cycle: 0.8, mag: 1, reload: 0.5, start: 12, max: 25, range: 60, sound: 'throw', fire: 'molotov', hold: 'hand' }),
  // 0: the strange ones
  skyward: W({ name: 'Skyward Ray', slot: 9, model: 'skyward', cycle: 0.45, spread: 0.004, mag: 12, reload: 1.4, start: 96, max: 200, range: 160, kick: 0.03, shake: 0.08, sound: 'zap', fire: 'ray', hold: 'pistol', driveBy: true }),
  yeet: W({ name: 'Yeet Cannon', slot: 9, model: 'yeet', cycle: 0.5, spread: 0.006, mag: 10, reload: 1.6, start: 80, max: 160, range: 160, kick: 0.05, shake: 0.15, sound: 'thump', fire: 'yeet', hold: 'long', driveBy: true }),
  hole: W({ name: 'Singularity', slot: 9, model: 'hole', cycle: 2.5, spread: 0.002, mag: 1, reload: 2.5, start: 8, max: 16, range: 120, kick: 0.05, shake: 0.2, sound: 'zap', fire: 'hole', hold: 'shoulder', slow: 0.85 }),
  // X: the insane ones (insane.ts), one to a number key (slots 10-19)
  orbital: W({ name: 'Judgement', slot: 10, model: 'orbital', cycle: 1, mag: 1, reload: 2.2, start: 40, max: 80, range: 260, sound: 'zap', fire: 'insane', hold: 'pistol' }),
  nuke: W({ name: 'Pocket Nuke', slot: 11, model: 'nuke', cycle: 1.2, mag: 1, reload: 2.4, start: 20, max: 40, range: 260, kick: 0.07, shake: 0.4, sound: 'thump', fire: 'insane', hold: 'shoulder', slow: 0.8, driveBy: true }),
  shark: W({ name: 'Great White', slot: 12, model: 'shark', cycle: 0.8, mag: 2, reload: 1.8, start: 40, max: 80, range: 200, kick: 0.07, shake: 0.35, sound: 'launch', fire: 'insane', hold: 'shoulder', driveBy: true }),
  twister: W({ name: 'Twister', slot: 13, model: 'twister', cycle: 1, mag: 1, reload: 2, start: 24, max: 48, range: 200, kick: 0.05, shake: 0.2, sound: 'thump', fire: 'insane', hold: 'hip', driveBy: true }),
  zeus: W({ name: 'Zeus', slot: 14, model: 'zeus', cycle: 0.24, auto: true, mag: 40, reload: 1.6, start: 400, max: 800, range: 60, kick: 0.012, shake: 0.1, sound: 'zap', fire: 'insane', hold: 'long', driveBy: true }),
  ripper: W({ name: 'Ripper', slot: 15, model: 'ripper', cycle: 0.3, auto: true, mag: 12, reload: 1.8, start: 120, max: 240, range: 200, kick: 0.02, shake: 0.12, sound: 'saw', fire: 'insane', hold: 'hip', driveBy: true }),
  hive: W({ name: 'Hornet Hive', slot: 16, model: 'hive', cycle: 1.1, mag: 1, reload: 1.9, start: 30, max: 60, range: 150, kick: 0.05, shake: 0.3, sound: 'launch', fire: 'insane', hold: 'shoulder', driveBy: true }),
  frost: W({ name: 'Absolute Zero', slot: 17, model: 'frost', cycle: 0.05, auto: true, mag: 160, reload: 2, start: 1200, max: 2400, range: 17, shake: 0.02, sound: 'flame', fire: 'insane', hold: 'hip', slow: 0.85 }),
  inflator: W({ name: 'Inflator', slot: 18, model: 'inflator', cycle: 0.4, mag: 8, reload: 1.2, start: 80, max: 160, range: 60, kick: 0.02, shake: 0.05, sound: 'reel', fire: 'insane', hold: 'pistol', driveBy: true }),
  gravity: W({ name: 'Gravity Gun', slot: 19, model: 'gravity', cycle: 0.35, range: 55, kick: 0.02, shake: 0.05, sound: 'zap', fire: 'insane', hold: 'long' }),
};
export const WEAPON_ORDER = Object.keys(WEAPONS) as WeaponId[];
/** the number keys: each holds a few weapons, pressing it again goes to the next */
export const SLOTS: WeaponId[][] = Array.from({ length: 20 }, (_, k) => WEAPON_ORDER.filter((id) => WEAPONS[id].slot === k));
const SLOT_NAMES = ['Melee', 'Handguns', 'SMGs', 'Shotguns', 'Rifles', 'Snipers', 'Heavy', 'Launchers', 'Thrown', 'Special'];
const isInsane = (id: WeaponId): id is InsaneId => WEAPONS[id].slot >= 10;

/** the model's own frame: +z out of the muzzle, +y up, origin at the grip. Muzzle and support hand there */
const MUZZLE: Record<Model, [number, number, number]> = {
  pistol: [0, 0.058, 0.19], smg: [0, 0.031, 0.5], carbine: [0, 0.043, 0.695], shotgun: [0, 0.036, 0.68], rifle: [0, 0.075, 0.93],
  minigun: [0, 0.02, 0.78], rpg: [0, 0.11, 0.66], grenade: [0, 0, 0], skyward: [0, 0.06, 0.34],
  bat: [0, 0, 0.8], knife: [0, 0, 0.28], katana: [0, 0, 0.95], chainsaw: [0, 0.02, 0.85], revolver: [0, 0.06, 0.3], flaregun: [0, 0.05, 0.24],
  tommy: [0, 0.04, 0.72], lmg: [0, 0.05, 0.95], flamer: [0, 0.02, 0.8], laser: [0, 0.05, 0.75], railgun: [0, 0.06, 1.15],
  gl: [0, 0.07, 0.62], homing: [0, 0.11, 0.7], firework: [0, 0.12, 0.6], sticky: [0, 0, 0], molotov: [0, 0, 0], yeet: [0, 0.08, 0.8], hole: [0, 0.1, 0.62], sawnoff: [0, 0.04, 0.42], ...INSANE_MUZZLE,
};
const SUPPORT: Record<Model, [number, number, number]> = {
  pistol: [0, -0.02, 0], smg: [0, 0.008, 0.21], carbine: [0, 0.012, 0.29], shotgun: [0, 0.012, 0.34], rifle: [0, 0.02, 0.3],
  minigun: [0, 0.17, 0.2], rpg: [0, 0.03, 0.3], grenade: [0, 0, 0], skyward: [0, -0.02, 0],
  bat: [0, 0, 0.13], knife: [0, 0, 0], katana: [0, 0, 0.16], chainsaw: [0, 0.14, 0.1], revolver: [0, -0.02, 0], flaregun: [0, -0.02, 0],
  tommy: [0, -0.02, 0.32], lmg: [0, 0.01, 0.38], flamer: [0, 0.0, 0.34], laser: [0, 0.0, 0.3], railgun: [0, 0.0, 0.4],
  gl: [0, 0.0, 0.3], homing: [0, 0.03, 0.3], firework: [0, 0.03, 0.28], sticky: [0, 0, 0], molotov: [0, 0, 0], yeet: [0, 0.0, 0.34], hole: [0, 0.02, 0.28], sawnoff: [0, -0.02, 0.18], ...INSANE_SUPPORT,
};

const UP = new THREE.Vector3(0, 1, 0);

interface Rocket { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number; from: 'me' }
interface Nade { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number }
interface Bolt { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number; hue: number }
interface Flyer { mesh: THREE.Group; prop: THREE.Object3D | null; kind: 'plane' | 'rocket'; pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; t: number; life: number; col: THREE.Color; seed: number }
interface Launch { v: Vehicle; t: number }
/** everything else that flies out of a launcher or a hand */
interface Proj {
  kind: 'gl' | 'homing' | 'firework' | 'sticky' | 'molotov' | 'yeet' | 'hole' | 'flare';
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  t: number;
  target?: Vehicle | null;
  stuck?: { car?: Vehicle; h?: Human; local: THREE.Vector3 } | null;
  col?: THREE.Color;
  life?: number;
}
/** a black hole, while it lasts */
interface Hole { mesh: THREE.Group; pos: THREE.Vector3; t: number; eaten: number }
/** a patch of burning ground (a molotov, a flare, the flamethrower) */
interface FireZone { x: number; y: number; z: number; r: number; t: number }
interface Box { mesh: THREE.Mesh; x: number; z: number; t: number }

/** what the arsenal needs of the game beyond its public face */
interface G {
  shake: number;
  camYaw: number;
  camPitch: number;
  aiming: boolean;
  punch(): void;
  dropCash(x: number, z: number, n: number): void;
}

export class Arsenal {
  weapon: WeaponId = 'pistol';
  /** rounds in the gun, and spare rounds, per weapon */
  readonly clip = {} as Record<WeaponId, number>;
  readonly ammo = {} as Record<WeaponId, number>;
  reloadT = 0;
  private fireT = 0;
  /** seconds since the last shot still count as a fight (peds.ts) */
  hot = 0;
  private triggerHeld = false;
  /** 0..1: the gun comes up when you aim or shoot, and goes back down after */
  private aimK = 0;
  sinceShot = 9;
  /** how far the muzzle has climbed and not yet come back (rad), and how hot the barrel is: 0 steady .. 1 all over the place */
  private climb = 0;
  private sway = 0;
  hotK = 0;
  private spin = 0;
  private kickK = 0;
  /** the hit marker: seconds left */
  hitT = 0;
  private shotN = 0;
  readonly insane: Insane;
  /** the number keys pick from the insane arsenal (X swaps) */
  private bank = 0;
  private lastPick: WeaponId[] = ['pistol', 'orbital'];
  private stripT = 0;
  private guns = new Map<Model, THREE.Group>();
  private held: THREE.Group | null = null;
  private template: Map<string, THREE.Object3D> | null = null;
  private rockets: Rocket[] = [];
  private nades: Nade[] = [];
  private bolts: Bolt[] = [];
  private flyers: Flyer[] = [];
  private launches: Launch[] = [];
  private chain: Launch[] = [];
  private boxes: Box[] = [];
  private projs: Proj[] = [];
  private holes: Hole[] = [];
  private fires: FireZone[] = [];
  /** people on fire: seconds burning */
  private burning = new Map<Human, { t: number; life: number }>();
  /** the last weapon used in each slot (the number key goes back to it) */
  private slotPick: WeaponId[] = SLOTS.map((l) => l[0]);
  /** a melee swing: 1 at the start, down to 0 */
  private swingK = 0;
  private flameGroundT = 0;
  private sawT = 0;
  private el: HTMLDivElement;
  private scope: HTMLDivElement;
  private readonly aimDir = new THREE.Vector3(0, 0, 1);
  private readonly muzzleW = new THREE.Vector3();
  private readonly v1 = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();

  constructor(private g: Game) {
    this.insane = new Insane(g, this);
    this.refill(true);
    void this.loadGuns();
    // the weapon strip (shown for a moment when you switch) and the scope
    const css = document.createElement('style');
    css.textContent = `
#arsenal { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); display: flex; gap: 6px; pointer-events: none; transition: opacity .35s; z-index: 20; font-family: 'Barlow Condensed', sans-serif; }
#arsenal .w { min-width: 74px; padding: 6px 8px 7px; border-radius: 8px; background: rgba(12,14,20,.55); color: rgba(255,255,255,.7); text-align: center; border: 1px solid rgba(255,255,255,.08); }
#arsenal .w b { display: block; font: 800 12px/1 'Barlow Condensed', sans-serif; color: rgba(255,255,255,.45); margin-bottom: 4px; }
#arsenal .w span { font: 700 14px/1.05 'Barlow Condensed', sans-serif; letter-spacing: .02em; text-transform: uppercase; }
#arsenal .w i { display: block; font: 600 11px/1 'Barlow', sans-serif; font-style: normal; margin-top: 3px; color: rgba(255,255,255,.5); }
#arsenal .w u { display: block; text-decoration: none; font: 400 9px/1 sans-serif; letter-spacing: 2px; margin-top: 4px; opacity: .7; }
#arsenal .w b { white-space: nowrap; }
#arsenal .w.on { background: rgba(255,209,102,.92); color: #1b1408; border-color: #ffd166; }
#arsenal .w.on b, #arsenal .w.on i { color: rgba(27,20,8,.7); }
#arsenal .w.out { opacity: .35; }
#arsenal.mad .w { border-color: rgba(255,60,120,.45); background: rgba(40,6,22,.62); }
#arsenal.mad .w.on { background: linear-gradient(135deg, #ff3b6b, #ff9f1c); color: #fff; border-color: #fff; }
#arsenal.mad .w.on b, #arsenal.mad .w.on i { color: rgba(255,255,255,.85); }
#arsenal .swap { position: absolute; left: 50%; bottom: calc(100% + 8px); transform: translateX(-50%); white-space: nowrap; font: 700 14px/1 'Barlow', sans-serif; color: #fff; text-shadow: 0 1px 4px #000; }
#arsenal .swap kbd { padding: 2px 7px; margin-right: 6px; border-radius: 4px; background: #fff; color: #111; font: 800 12px/1 'Barlow', sans-serif; }
#sw-scope { position: fixed; inset: 0; pointer-events: none; display: none; z-index: 15;
  background: radial-gradient(circle at 50% 50%, transparent 0, transparent 36vh, rgba(0,0,0,.55) 36.4vh, #000 37.5vh); }
#sw-scope::before, #sw-scope::after { content: ''; position: absolute; background: rgba(0,0,0,.85); }
#sw-scope::before { left: 50%; top: 14vh; bottom: 14vh; width: 1.5px; transform: translateX(-50%); }
#sw-scope::after { top: 50%; left: calc(50% - 37vh); right: calc(50% - 37vh); height: 1.5px; transform: translateY(-50%); }
`;
    document.head.appendChild(css);
    this.el = document.createElement('div');
    this.el.id = 'arsenal';
    this.el.style.opacity = '0';
    document.body.appendChild(this.el);
    this.scope = document.createElement('div');
    this.scope.id = 'sw-scope';
    document.body.appendChild(this.scope);
    this.drawStrip();
  }

  get spec() {
    return this.stat(this.weapon);
  }

  // =============================================================================== what is his (mode.ts)
  /** bought (Story); in Free Play everything is there for the taking */
  readonly owned = new Set<WeaponId>(['fists', 'pistol']);
  /** somebody else's, for one job */
  private lent = new Set<WeaponId>();
  /** what is on each gun, and the parts already paid for ("smg:muzzle:quiet") */
  fitted: Partial<Record<WeaponId, GunMods>> = {};
  readonly paid = new Set<string>();
  has(id: WeaponId) {
    return !inStory() || this.owned.has(id) || this.lent.has(id);
  }
  private mine(slot: number) {
    return SLOTS[slot].filter((id) => this.has(id));
  }
  private tunedBy = new Map<WeaponId, Spec>();
  /** the gun as it shoots, parts and all */
  stat(id: WeaponId): Spec {
    let t = this.tunedBy.get(id);
    if (!t) this.tunedBy.set(id, (t = tuned(id, WEAPONS[id], this.fitted[id])));
    return t;
  }
  fit(id: WeaponId, m: GunMods) {
    this.fitted[id] = m;
    this.tunedBy.delete(id);
    const v = this.variants.get(id);
    if (v) {
      if (v === this.held) (v.removeFromParent(), (this.held = null));
      this.variants.delete(id);
    }
    this.clip[id] = Math.min(this.clip[id], this.stat(id).mag);
    this.drawStrip();
  }
  buy(id: WeaponId) {
    this.owned.add(id);
    const s = this.stat(id);
    this.clip[id] = s.mag;
    this.ammo[id] = Math.max(this.ammo[id], s.mag <= 1 ? 2 : s.mag * 2);
    this.select(id);
  }
  /** a gun for the length of a job (a bank crew's), and back it goes */
  lend(id: WeaponId, n: number) {
    if (!this.has(id)) (this.lent.add(id), (this.clip[id] = this.stat(id).mag), (this.ammo[id] = 0));
    this.give(id, n);
  }
  giveBack() {
    if (!this.lent.size) return;
    this.lent.clear();
    if (!this.has(this.weapon)) this.select('pistol');
    this.drawStrip();
  }
  /** this mode's guns, as they were left */
  load(fresh = false) {
    const d = fresh ? null : readSave<{ owned?: WeaponId[]; clip?: Record<string, number>; ammo?: Record<string, number>; fitted?: Partial<Record<WeaponId, GunMods>>; paid?: string[] }>('guns');
    this.lent.clear();
    this.owned.clear();
    for (const id of ['fists', 'pistol', ...(d?.owned ?? [])] as WeaponId[]) if (WEAPONS[id] && !isInsane(id)) this.owned.add(id);
    this.fitted = {};
    for (const [id, m] of Object.entries(d?.fitted ?? {})) if (WEAPONS[id as WeaponId] && m && typeof m === 'object') this.fitted[id as WeaponId] = m;
    this.paid.clear();
    for (const k of d?.paid ?? []) this.paid.add(String(k));
    this.tunedBy.clear();
    this.held?.removeFromParent();
    this.held = null;
    this.variants.clear();
    if (inStory())
      for (const id of WEAPON_ORDER) {
        const s = this.stat(id);
        this.clip[id] = this.has(id) ? Math.min(s.mag, +(d?.clip?.[id] ?? s.mag) || 0) : s.mag;
        this.ammo[id] = this.has(id) ? Math.min(s.max, +(d?.ammo?.[id] ?? (id === 'pistol' ? 45 : 0)) || 0) : 0;
      }
    else {
      for (const id of WEAPON_ORDER) this.ammo[id] = 0;
      this.refill(true);
    }
    this.slotPick = SLOTS.map((l, k) => this.mine(k)[0] ?? l[0]);
    this.lastPick = ['pistol', 'orbital'];
    this.bank = 0;
    this.weapon = 'pistol';
    this.reloadT = 0;
    this.drawStrip();
  }
  save() {
    const keep = (r: Record<WeaponId, number>) => Object.fromEntries([...this.owned].filter((id) => WEAPONS[id].mag > 0).map((id) => [id, r[id]]));
    writeSave('guns', inStory() ? { owned: [...this.owned], clip: keep(this.clip), ammo: keep(this.ammo), fitted: this.fitted, paid: [...this.paid] } : { fitted: this.fitted });
  }
  /** patched up and let go, in Story: never without a few rounds for the pistol */
  scrape() {
    this.giveBack();
    this.ammo.pistol = Math.max(this.ammo.pistol, 30);
    this.reloadT = 0;
    this.drawStrip();
  }

  /** back from hospital or the lockup: a full kit again (fresh = the very start) */
  refill(fresh = false) {
    for (const id of WEAPON_ORDER) {
      const s = this.stat(id);
      if (!fresh && !this.has(id)) continue;
      this.clip[id] = s.mag;
      this.ammo[id] = fresh ? s.start : Math.max(this.ammo[id] ?? 0, s.start);
    }
    this.reloadT = 0;
  }

  give(id: WeaponId, n: number) {
    if (!this.has(id)) return;
    const s = this.stat(id);
    this.ammo[id] = Math.min(s.max, (this.ammo[id] ?? 0) + n);
  }

  select(id: WeaponId) {
    if (id === this.weapon || !this.has(id)) return;
    this.insane.letGo();
    this.weapon = id;
    this.bank = isInsane(id) ? 1 : 0;
    this.lastPick[this.bank] = id;
    this.slotPick[WEAPONS[id].slot] = id;
    this.reloadT = 0;
    this.fireT = Math.max(this.fireT, 0.25);
    this.spin = 0;
    this.stripT = 2.2;
    this.drawStrip();
    this.g.audio.gun('reload', 0.5);
  }

  private drawStrip() {
    const cur = WEAPONS[this.weapon].slot;
    this.el.classList.toggle('mad', this.bank === 1);
    this.el.innerHTML = (inStory() ? '' : `<div class="swap"><kbd>X</kbd>${this.bank ? 'back to the ordinary guns' : 'the insane arsenal'}</div>`) + SLOTS.slice(this.bank * 10, this.bank * 10 + 10).map((_, k0) => {
      const k = k0 + this.bank * 10, ids = this.mine(k);
      if (!ids.length) return '';
      const id = k === cur ? this.weapon : ids.includes(this.slotPick[k]) ? this.slotPick[k] : ids[0];
      const s = this.stat(id);
      const n = s.mag === 0 ? '' : `${this.clip[id] + this.ammo[id]}`;
      const out = s.mag > 0 && this.clip[id] + this.ammo[id] <= 0;
      const dots = ids.length > 1 ? `<u>${ids.map((x) => (x === id ? '●' : '○')).join('')}</u>` : '';
      return `<div class="w${k === cur ? ' on' : ''}${out ? ' out' : ''}"><b>${(k + 1) % 10}${this.bank ? '' : ` · ${SLOT_NAMES[k]}`}</b><span>${s.name}</span>${n ? `<i>${n}</i>` : ''}${dots}</div>`;
    }).join('');
  }

  /** the HUD's weapon line */
  get label() {
    const s = this.spec;
    if (s.mag === 0) return s.name;
    if (s.fire === 'throw' || s.fire === 'sticky' || s.fire === 'molotov') return `${s.name}  ${this.clip[this.weapon] + this.ammo[this.weapon]}`;
    return `${s.name}  ${this.clip[this.weapon]} / ${this.ammo[this.weapon]}${this.reloadT > 0 ? '  · reloading' : ''}`;
  }

  // =============================================================================== models
  private async loadGuns() {
    try {
      const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + (LITE ? 'saltwater/guns_lite.glb' : 'saltwater/guns.glb');
      const gl = await new GLTFLoader().loadAsync(base);
      const t = new Map<string, THREE.Object3D>();
      gl.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
          // a carried gun is dull: parkerised steel and polymer, not a showroom gloss
          mat.roughness = Math.min(1, Math.max(0.45, mat.roughness * 1.4));
          mat.envMapIntensity = 0.7;
        }
      });
      for (const c of gl.scene.children) t.set(c.name, c);
      this.template = t;
      this.warm();
    } catch (e) {
      console.warn('Saltwater: guns.glb did not load, using the modelled guns', e);
    }
  }

  /** compile every gun's, projectile's and flyer's shader now, off to the side, so the first time one is drawn
   *  doesn't stall a frame (a new program is ~50-200 ms on the M1) */
  private warm() {
    const g = this.g;
    const grp = new THREE.Group();
    for (const id of WEAPON_ORDER) {
      const o = this.modelFor(id);
      if (o) grp.add(o.clone());
    }
    grp.add(rocketMesh(), nadeMesh(), boltMesh(), planeMesh(new THREE.Color(0xff5d8f)).group, skyrocketMesh(new THREE.Color(0x7cc6ff)).group, new THREE.Mesh(BOX_GEO, BOX_MAT));
    grp.add(...g.fishing.warmables(), ...g.gore.warmables(), ...this.insane.warmables());
    grp.position.set(g.d.camera.position.x, -400, g.d.camera.position.z); // (out of sight under the ground while it compiles)
    g.d.scene.add(grp);
    void (LITE ? g.d.pipe.compile(grp) : g.d.pipe.renderer.compileAsync(grp, g.d.camera, g.d.scene))
      .catch(() => undefined)
      .finally(() => grp.removeFromParent());
  }

  private variants = new Map<WeaponId, THREE.Group>();
  /** the gun a weapon is held as: its model, at its size and finish */
  modelFor(id: WeaponId): THREE.Group | null {
    const s = this.stat(id);
    if (!s.model) return null;
    const base = this.model(s.model);
    const m = this.fitted[id], on = !!m && Object.values(m).some(Boolean);
    if (!base || (!on && !s.scale && s.tint === undefined)) return base;
    let v = this.variants.get(id);
    if (v) return v;
    let inner = base.clone(true);
    // (the shared model may be in his hands right now: its pose stays behind)
    inner.position.set(0, 0, 0);
    inner.quaternion.identity();
    if (s.tint !== undefined) {
      const tint = new THREE.Color(s.tint);
      const seen = new Map<THREE.Material, THREE.Material>();
      inner.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const swap = (mat: THREE.Material) => {
          let c = seen.get(mat);
          if (!c) {
            c = mat.clone();
            const sm = c as THREE.MeshStandardMaterial;
            if (sm.color) sm.color.lerp(tint, 0.55);
            seen.set(mat, c);
          }
          return c;
        };
        m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
      });
    }
    if (on) {
      const w = new THREE.Group(); // (the model's own root may have a scale of its own)
      w.add(inner);
      dressGun(w, id, WEAPONS[id], m!, MUZZLE[s.model], SUPPORT[s.model]);
      inner = w;
    }
    v = new THREE.Group();
    inner.scale.setScalar(s.scale ?? 1);
    v.add(inner);
    v.traverse((o) => (o.frustumCulled = false));
    this.variants.set(id, v);
    return v;
  }

  private muzzleLocal(id: WeaponId) {
    const s = this.stat(id);
    const k = s.scale ?? 1;
    const m = MUZZLE[s.model!];
    return [m[0] * k, m[1] * k, (m[2] + muzzleLength(id, WEAPONS[id], this.fitted[id])) * k] as [number, number, number];
  }

  /** one for somebody else to hold (armed.ts): a copy, or null while the guns are still on their way */
  spare(m: 'pistol' | 'carbine' | 'smg' | 'shotgun'): THREE.Group | null {
    if (!this.template) return null;
    const g = this.model(m);
    return g ? g.clone(true) : null;
  }
  private model(m: Model): THREE.Group | null {
    let g: THREE.Group | null = this.guns.get(m) ?? null;
    if (g) return g;
    const T = this.template;
    const take = (names: string[]) => {
      const out = new THREE.Group();
      for (const n of names) {
        const o = T?.get(n);
        if (o) out.add(o.clone());
      }
      return out.children.length ? out : null;
    };
    if ((INSANE as string[]).includes(m)) g = this.insane.gun(m as InsaneId);
    else if (m === 'pistol') g = take(['pistol', 'pistol_slide', 'pistol_mag', 'pistol_hammer', 'pistol_trigger']);
    else if (m === 'carbine') g = take(['carbine', 'carbine_lens', 'carbine_mag', 'carbine_bolt']);
    else if (m === 'shotgun') g = take(['shotgun', 'shotgun_pump']);
    else if (m === 'rifle') g = take(['rifle', 'rifle_bolt', 'rifle_scope', 'rifle_trigger']);
    else if (m === 'smg') {
      // a short, stockless carbine: the same receiver, cut down
      g = take(['carbine', 'carbine_mag', 'carbine_bolt']);
      if (g) {
        g.scale.setScalar(0.72);
        const w = new THREE.Group();
        w.add(g);
        g = w;
      }
    } else g = built(m);
    if (!g && (m === 'pistol' || m === 'carbine' || m === 'shotgun' || m === 'rifle')) {
      if (!T) return null; // still loading
      g = built(m);
    }
    if (!g) return null;
    g.traverse((o) => {
      o.frustumCulled = false;
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true;
    });
    this.guns.set(m, g);
    return g;
  }

  // =============================================================================== per frame
  /** on foot: switching, reloading, firing (call before the player moves) */
  footInput(dt: number, alive: boolean) {
    const i = this.g.input;
    const G = this.g as unknown as G;
    const s = this.spec;
    if (alive) {
      this.slotKeys();
      if (i.wheel) {
        const list = WEAPON_ORDER.filter((w) => isInsane(w) === isInsane(this.weapon) && this.has(w));
        const k = list.indexOf(this.weapon);
        this.select(list[(k + (i.wheel > 0 ? 1 : -1) + list.length) % list.length]);
      }
      if (i.hit('KeyR') && s.mag > 0 && this.clip[this.weapon] < s.mag && this.ammo[this.weapon] > 0 && this.reloadT <= 0) this.startReload();
    }
    G.aiming = alive && i.mouse(2) && s.fire !== 'melee';
    this.tickReload(dt);
    this.fireT -= dt;
    this.hot -= dt;
    this.sinceShot += dt;
    this.hotK = Math.max(0, this.hotK - dt * (this.sinceShot > 0.16 ? 2.6 : 0.5));
    if (this.sinceShot > 0.07 && (this.climb || this.sway)) {
      const G = this.g as unknown as G, k = 1 - Math.exp(-dt * 7.5), p = this.climb * k, y = this.sway * k;
      G.camPitch -= p * 0.72;
      G.camYaw -= y * 0.72;
      this.climb = Math.abs(this.climb - p) < 1e-5 ? 0 : this.climb - p;
      this.sway = Math.abs(this.sway - y) < 1e-5 ? 0 : this.sway - y;
    }
    const trigger = alive && i.locked && i.mouse(0);
    if (this.weapon === 'minigun') {
      // the barrels wind up before it fires, and run down after
      this.spin = THREE.MathUtils.clamp(this.spin + (trigger || G.aiming ? dt * 1.8 : -dt * 0.8), 0, 1);
    }
    if (trigger && (s.auto || !this.triggerHeld)) this.pull();
    this.triggerHeld = trigger;
  }

  /** the number keys: a slot, and the next weapon in it when pressed again */
  private slotKeys() {
    const i = this.g.input;
    if (i.hit('KeyX') && !inStory()) {
      this.select(this.lastPick[1 - this.bank]);
      this.stripT = 5;
      this.drawStrip();
    }
    for (let n = 0; n < 10; n++) {
      if (!i.hit('Digit' + ((n + 1) % 10))) continue;
      const k = n + this.bank * 10;
      const list = this.mine(k);
      if (!list.length) continue;
      const cur = WEAPONS[this.weapon].slot;
      if (cur === k) this.select(list[(list.indexOf(this.weapon) + 1) % list.length]);
      else this.select(list.includes(this.slotPick[k]) ? this.slotPick[k] : list[0]);
      this.stripT = 2.2;
      this.drawStrip();
    }
  }

  private startReload() {
    this.reloadT = this.spec.reload;
    this.g.audio.gun('reload', 0.7);
  }

  private tickReload(dt: number) {
    if (this.reloadT <= 0) return;
    this.reloadT -= dt;
    if (this.reloadT <= 0) {
      const s = this.spec;
      const n = Math.min(s.mag - this.clip[this.weapon], this.ammo[this.weapon]);
      this.clip[this.weapon] += n;
      this.ammo[this.weapon] -= n;
      this.drawStrip();
    }
  }

  /** the trigger: one shot (or throw, or punch) if the gun is ready */
  private pull(fromCar: Vehicle | null = null) {
    const id = fromCar ? this.driveByWeapon() : this.weapon;
    const s = this.stat(id);
    const G = this.g as unknown as G;
    this.hot = 5;
    if (this.fireT > 0 || (this.reloadT > 0 && !fromCar)) return;
    if (s.fire === 'melee') {
      if (fromCar) return;
      this.fireT = s.cycle;
      this.swingK = 1;
      if (id === 'fists') G.punch();
      else this.melee(id);
      return;
    }
    if (id === 'minigun' && this.spin < 0.85) return;
    if (s.mag > 0 && this.clip[id] <= 0) {
      if (this.ammo[id] > 0) {
        if (!fromCar) this.startReload();
        else {
          // out of a window: a fresh magazine without the wait
          const n = Math.min(s.mag, this.ammo[id]);
          this.clip[id] += n;
          this.ammo[id] -= n;
        }
      } else {
        this.g.audio.gun('click', 0.8);
        this.fireT = 0.3;
      }
      return;
    }
    if (s.mag > 0) this.clip[id]--;
    this.fireT = s.cycle;
    this.sinceShot = 0;
    this.kickK = 1;
    // where the camera points (the crosshair), and where the gun's muzzle is
    const cam = this.g.d.camera;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const muzzle = fromCar ? this.windowPos(fromCar, dir) : this.muzzlePos();
    const thrown = s.fire === 'throw' || s.fire === 'sticky' || s.fire === 'molotov';
    if (s.fire === 'insane') {
      if (!this.insane.fire(id as InsaneId, dir, muzzle) && s.mag > 0) this.clip[id]++;
    } else if (s.fire === 'hit') {
      for (let p = 0; p < s.pellets; p++) this.hitscan(id, dir, muzzle, fromCar, p === 0);
      this.g.audio.gun(s.quiet ? 'hush' : s.sound, s.quiet && s.pellets > 1 ? 1.3 : 1);
    } else if (s.fire === 'rocket') this.fireRocket(dir, muzzle);
    else if (s.fire === 'throw') this.throwNade(dir);
    else if (s.fire === 'ray') this.fireRay(dir, muzzle);
    else if (s.fire === 'beam') this.fireBeam(id, dir, muzzle, fromCar);
    else if (s.fire === 'flame') this.fireFlame(dir, muzzle);
    else this.launch(id, dir, muzzle);
    if (s.fire !== 'flame' && !thrown && !['orbital', 'frost', 'inflator', 'gravity', 'zeus'].includes(id)) s.quiet ? this.g.fx.trail(muzzle, 0.18, 0.5) : this.g.fx.muzzle(muzzle, dir);
    if (s.fire === 'hit') {
      const side = new THREE.Vector3().crossVectors(dir, UP).normalize();
      this.g.fx.brass(muzzle.clone().addScaledVector(dir, -0.3), side);
    }
    G.shake = Math.max(G.shake, s.shake);
    // it climbs (more the longer you hold it down, less from the shoulder) and wanders to one side, then settles back
    const up = s.kick * (0.7 + Math.random() * 0.6) * (G.aiming ? 0.85 : 1.1) * (1 + this.hotK * 0.6), was = G.camPitch;
    G.camPitch = THREE.MathUtils.clamp(G.camPitch + up, -1.2, 0.6);
    this.climb += G.camPitch - was;
    const off = (Math.random() - 0.5 + Math.sin(this.shotN++ * 0.55) * 0.45) * s.kick * 0.6;
    G.camYaw += off;
    this.sway += off;
    this.hotK = Math.min(1, this.hotK + (s.auto ? Math.min(0.16, s.cycle * 1.5 + 0.03) : Math.min(0.5, 0.12 + s.kick * 4)));
    // (how far it carries: a street and a half, or with a suppressor the next few steps)
    this.g.peds.scare(this.g.player.pos.x, this.g.player.pos.z, s.quiet ? 9 : 45);
    this.g.story.hear(this.g.player.pos, s.quiet ? 11 : thrown ? 8 : 90);
    this.g.gangs.hear(this.g.player.pos, s.quiet ? 8 : thrown ? 6 : 30);
    const copsNear = this.g.police.cops.some((c) => c.car.pos.distanceTo(this.g.player.pos) < (s.quiet ? 16 : 70));
    if (copsNear) this.g.police.crime(0.2, this.g.player.pos);
    if (this.clip[id] === 0 && this.ammo[id] > 0 && !fromCar && !thrown) this.startReload();
    if (thrown && this.clip[id] === 0 && this.ammo[id] > 0) {
      this.clip[id] = 1;
      this.ammo[id]--;
    }
    this.drawStrip();
  }

  /** a gun bolted to a car (garage.ts): one round of it, through the crosshair */
  mounted(id: 'minigun' | 'rpg', muzzle: THREE.Vector3, car: Vehicle) {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.g.d.camera.quaternion);
    const s = this.stat(id), G = this.g as unknown as G;
    if (s.fire === 'hit') {
      this.hitscan(id, dir, muzzle, car, true);
      this.g.audio.gun(s.sound, 0.9);
      this.g.fx.brass(muzzle.clone().addScaledVector(dir, -0.9), new THREE.Vector3().crossVectors(dir, UP).normalize());
    } else this.launch(id, this.insane.aimPoint(240).sub(muzzle).normalize(), muzzle);
    this.g.fx.muzzle(muzzle, dir);
    G.shake = Math.max(G.shake, s.shake * 0.5);
    this.g.peds.scare(car.pos.x, car.pos.z, 45);
    if (this.g.police.cops.some((c) => c.car.pos.distanceTo(car.pos) < 70)) this.g.police.crime(0.2, car.pos);
  }

  private driveByWeapon(): WeaponId {
    if (WEAPONS[this.weapon].driveBy && this.clip[this.weapon] + this.ammo[this.weapon] > 0) return this.weapon;
    return this.has('smg') && this.clip.smg + this.ammo.smg > 0 ? 'smg' : 'pistol';
  }

  private windowPos(v: Vehicle, dir: THREE.Vector3) {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    // the side of the car the shot goes out of
    const lx = fz, lz = -fx;
    const side = dir.x * lx + dir.z * lz > 0 ? 1 : -1;
    return new THREE.Vector3(v.pos.x + lx * side * (v.halfW + 0.15), v.pos.y + v.meta.H * 0.78, v.pos.z + lz * side * (v.halfW + 0.15)).addScaledVector(dir, 0.3);
  }

  muzzlePos(out = new THREE.Vector3()) {
    const m = this.spec.model;
    const g = this.held;
    if (!m || !g || !g.visible || this.spec.hold === 'hand') {
      const me = this.g.me;
      return out.copy(me.pos).add(this.v1.set(0, 1.35, 0)).addScaledVector(this.v2.set(Math.sin(me.heading), 0, Math.cos(me.heading)), 0.6);
    }
    g.updateMatrixWorld(true);
    return out.set(...this.muzzleLocal(this.weapon)).applyMatrix4(g.matrixWorld);
  }

  // =============================================================================== bullets
  /** the ray from the camera through the crosshair (with spread): where the world stops it, and everyone
   *  and everything along it before that, nearest first */
  private castShot(id: WeaponId, aim: THREE.Vector3, fromCar: Vehicle | null) {
    const s = this.stat(id);
    const g = this.g;
    const G = g as unknown as G;
    const cam = g.d.camera;
    const origin = cam.position.clone();
    const dir = aim.clone();
    const moving = fromCar ? 1.6 : g.me.vel.length() > 2 ? 1.8 : 1;
    const spread = s.spread * (G.aiming ? 1 : (s.pellets > 1 ? 1.2 : 2.2) * (s.hip ?? 1)) * moving * (1 + this.hotK * (s.pellets > 1 ? 0.2 : 1.5));
    // a disc of spread round the aim
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
    const ux = new THREE.Vector3().crossVectors(dir, UP).normalize();
    const uy = new THREE.Vector3().crossVectors(ux, dir).normalize();
    dir.addScaledVector(ux, Math.cos(a) * r).addScaledVector(uy, Math.sin(a) * r).normalize();
    // start the ray at the player (not behind him at the camera)
    const skip = Math.max(0, this.v1.copy(g.player.pos).sub(origin).dot(dir));
    origin.addScaledVector(dir, skip);
    let wall = s.range;
    let normal: THREE.Vector3 | null = null;
    const L = Math.hypot(dir.x, dir.z) || 1e-6;
    const sh = g.d.city.collide.ray(origin.x, origin.y, origin.z, dir.x / L, dir.y / L, dir.z / L, wall * L);
    if (sh.t < Infinity) {
      wall = sh.t / L;
      normal = new THREE.Vector3(sh.nx, 0, sh.nz);
    }
    if (dir.y < 0) {
      const tg = -(origin.y - 0.05) / dir.y;
      if (tg < wall) {
        wall = tg;
        normal = new THREE.Vector3(0, 1, 0);
      }
    }
    const hits: { t: number; ped: Human | null; car: Vehicle | null; air?: boolean }[] = [];
    const ta = g.heli.ray(origin, dir);
    if (ta >= 0 && ta < wall) hits.push({ t: ta, ped: null, car: null, air: true });
    g.peds.wake(origin, dir, wall);
    for (const h of this.targets()) {
      if (h.gibbed || h === g.me) continue;
      // (a limp body is hit where it lies, dead or not)
      const t = h.rag ? rayBody(origin, dir, h.rag.p, 0.17) : h.alive ? rayCapsule(origin, dir, h.pos, h.state === 'cower' ? 1.12 : 1.8, 0.34) : -1;
      if (t > 0 && t < wall) hits.push({ t, ped: h, car: null });
    }
    for (const v of g.allVehicles) {
      if (v === g.inCar || v === fromCar) continue;
      const t = rayCar(origin, dir, v);
      if (t > 0 && t < wall) hits.push({ t, ped: null, car: v });
    }
    hits.sort((x, y) => x.t - y.t);
    return { origin, dir, wall, normal, hits };
  }

  private hitscan(id: WeaponId, aim: THREE.Vector3, muzzle: THREE.Vector3, fromCar: Vehicle | null, first: boolean) {
    const s = this.stat(id);
    const g = this.g;
    const cam = g.d.camera;
    const { origin, dir, wall, normal, hits } = this.castShot(id, aim, fromCar);
    // a round goes through (pierce) people and cars; past them it stops
    const n = Math.min(hits.length, 1 + (s.pierce ?? 0));
    const endT = n === 0 || (s.pierce && n >= hits.length) ? wall : hits[n - 1].t;
    const end = origin.clone().addScaledVector(dir, endT);
    if (first || Math.random() < 0.4) g.fx.tracer(muzzle, end);
    if (first) g.police.tactics.whizz(origin, dir, endT);
    for (let k = 0; k < n; k++) {
      const hp = origin.clone().addScaledVector(dir, hits[k].t);
      const hitPed = hits[k].ped, hitCar = hits[k].car;
      if (hits[k].air) {
        g.heli.hit(s.dmg);
        g.fx.sparks(hp, 8);
        this.hitT = 0.2;
      }
      if (hitPed) {
        g.fx.hit(hp);
        // the round goes on into them: where it really went in, and what is there
        const z = g.gore.zone(hitPed, hp, dir);
        const close = s.pellets > 1 && hits[k].t < 12;
        g.gore.shot(hitPed, z.at, dir, s.dmg * (s.pellets > 1 ? 1.5 : 1));
        this.damagePerson(hitPed, s.dmg * (z.part === 'head' ? 4 : 1), dir, close ? 6 : s.dmg >= 200 ? 5 : 2);
        g.gore.wreck(hitPed, z.part, dir, close ? Math.max(90, s.dmg * 3) : s.dmg);
        this.hitT = 0.2;
      } else if (hitCar) {
        const police = hitCar.driver === 'police';
        hitCar.damage(s.dmg * s.car * (police ? 1.4 : 1));
        g.fx.sparks(hp, 6);
        if (hitCar.puncture(hp)) {
          // a tyre: it goes with a bang and a puff
          g.audio.burst('thud', 1, hp.distanceTo(cam.position) * 0.5);
          g.fx.trail(hp, 0.7);
          this.hitT = 0.2;
          const ai = hitCar.driver === 'ai' ? (hitCar.ai as AiDriver | null) : null;
          if (ai) ai.cruise *= 0.6;
        }
        // through the glass: whoever is driving
        if (hp.y - hitCar.pos.y > hitCar.meta.H * 0.6 && Math.random() < s.crew) {
          if (police && g.police.hitCrew(hitCar)) {
            g.police.crime(0.6, g.player.pos);
            g.audio.burst('glass', 0.6, hp.distanceTo(cam.position) * 0.4);
            g.fx.hit(hp);
            this.dropBox(hitCar.pos.x + 2, hitCar.pos.z);
          }
        }
        if (hitCar.driver === 'ai') {
          const ai = hitCar.ai as AiDriver | null;
          if (ai) ai.fleeing = true;
        }
      }
    }
    if (n === 0 || (s.pierce && n >= hits.length)) {
      if (wall < s.range) g.fx.sparks(origin.clone().addScaledVector(dir, wall), s.pellets > 1 ? 2 : 6, normal ?? undefined);
    }
  }

  /** everyone a bullet or a blast can hit */
  targets(): Human[] {
    const g = this.g;
    return [...g.peds.list, ...g.police.officers, ...g.police.fallen, ...g.story.gangHumans, ...g.gangs.humans];
  }

  /** done with a suppressor, with nobody near enough to say so */
  private unseen(h: Human) {
    const g = this.g;
    if (!this.spec.quiet || g.inCar || g.police.watching(h.pos, 60) || g.police.level > 0) return false;
    return !g.peds.list.some((o) => o !== h && o.alive && o.pos.distanceTo(h.pos) < 15);
  }

  damagePerson(h: Human, dmg: number, dir: THREE.Vector3, force: number) {
    const g = this.g;
    if (!h.alive || h.gibbed) return;
    if (h.frozen) return h.knock(dir.x, dir.z, force, true);
    const wasCop = g.police.officers.includes(h);
    const wasGang = g.story.gangHumans.includes(h) || g.gangs.humans.includes(h);
    if (g.gangs.humans.includes(h)) g.gangs.struck(h);
    h.health -= dmg;
    if (h.health <= 0) {
      h.knock(dir.x, dir.z, force, true);
      if (wasCop || !this.unseen(h)) g.police.crime(wasCop ? 0.8 : wasGang ? 0.1 : 0.5, g.player.pos);
      if (wasCop) this.dropBox(h.pos.x + 0.6, h.pos.z);
      else if (!wasGang && Math.random() < 0.7) (g as unknown as G).dropCash(h.pos.x, h.pos.z, 5 + Math.floor(Math.random() * 40));
    } else if (!wasGang && !wasCop) h.knock(dir.x, dir.z, 2);
    else {
      // it stops them in their tracks, and somebody hit hard goes down on one hand
      h.vel.set(dir.x * 2.2, dir.z * 2.2);
      g.police.tactics.struck(h);
      if (dmg > 70 && Math.random() < 0.6) h.knock(dir.x, dir.z, 2);
    }
  }

  // =============================================================================== rockets, grenades, the ray
  private fireRocket(dir: THREE.Vector3, at: THREE.Vector3) {
    const m = rocketMesh();
    this.g.d.scene.add(m);
    const pos = at.clone().addScaledVector(dir, 0.4);
    this.rockets.push({ mesh: m, pos, vel: dir.clone().multiplyScalar(62), t: 0, from: 'me' });
    this.g.audio.gun('launch', 1);
    for (let k = 0; k < 8; k++) this.g.fx.trail(at.clone().addScaledVector(dir, -0.8 - k * 0.15), 1.4);
  }

  private throwNade(dir: THREE.Vector3) {
    const me = this.g.me;
    const pos = (this.g.inCar ? this.g.inCar.pos : me.pos).clone().add(new THREE.Vector3(0, 1.6, 0));
    const vel = dir.clone().multiplyScalar(17).add(new THREE.Vector3(0, 4.5, 0));
    if (!this.g.inCar) vel.add(new THREE.Vector3(me.vel.x, 0, me.vel.y));
    const m = nadeMesh();
    m.position.copy(pos);
    this.g.d.scene.add(m);
    this.nades.push({ mesh: m, pos, vel, t: 2.6 });
    this.g.audio.gun('throw', 0.8);
  }

  private fireRay(dir: THREE.Vector3, at: THREE.Vector3) {
    const m = boltMesh();
    this.g.d.scene.add(m);
    this.bolts.push({ mesh: m, pos: at.clone(), vel: dir.clone().multiplyScalar(85), t: 0, hue: Math.random() });
    this.g.audio.gun('zap', 1);
  }

  /** move a projectile from a to b: what it hits first (static, ground or water, a person, a car) */
  sweep(a: THREE.Vector3, b: THREE.Vector3, r = 0.3): { t: number; ped: Human | null; car: Vehicle | null; water: boolean } | null {
    const g = this.g;
    const d = this.v1.copy(b).sub(a);
    const len = d.length();
    if (len < 1e-5) return null;
    d.divideScalar(len);
    let best = len;
    let ped: Human | null = null, car: Vehicle | null = null, water = false, any = false;
    const L = Math.hypot(d.x, d.z);
    if (L > 1e-4) {
      const sh = g.d.city.collide.ray(a.x, a.y, a.z, d.x / L, d.y / L, d.z / L, best * L, (bx) => bx.kind === 'soft');
      if (sh.t < Infinity && sh.t / L < best) {
        best = sh.t / L;
        any = true;
      }
    }
    const gy = g.groundY(b.x, b.z);
    if (gy < -2 ? b.y < -0.7 : b.y < gy + 0.05) {
      // (somewhere along: near enough to the end for a fast thing)
      const ga = g.groundY(a.x, a.z);
      const ya = a.y - (ga < -2 ? -0.7 : ga), yb = b.y - (gy < -2 ? -0.7 : gy + 0.05);
      const t = ya > 0 ? (ya / Math.max(1e-4, ya - yb)) * len : 0;
      if (t < best) {
        best = t;
        any = true;
        water = gy < -2;
      }
    }
    for (const h of this.targets()) {
      if (!h.alive) continue;
      const t = h.rag ? rayBody(a, d, h.rag.p, 0.22 + r) : rayCapsule(a, d, h.pos, 1.8, 0.4 + r);
      if (t >= 0 && t < best) {
        best = t;
        ped = h;
        car = null;
        any = true;
      }
    }
    {
      const t = g.heli.ray(a, d, r);
      if (t >= 0 && t < best) (best = t), (ped = null), (car = null), (any = true);
    }
    for (const v of g.allVehicles) {
      if (v === g.inCar) continue;
      const t = rayCar(a, d, v);
      if (t >= 0 && t < best) {
        best = t;
        car = v;
        ped = null;
        any = true;
      }
    }
    if (!any) return null;
    return { t: best, ped, car, water };
  }

  // =============================================================================== melee, beams, flame, launchers
  /** a swing (bat, knife, katana) or the chainsaw's bite: everyone in front of him within reach */
  private melee(id: WeaponId) {
    const g = this.g;
    const s = this.stat(id);
    const me = g.me;
    const fx = Math.sin(me.heading), fz = Math.cos(me.heading);
    const blade = id !== 'bat';
    let hitAny = false;
    if (id === 'chainsaw') {
      this.sawT -= s.cycle;
      if (this.sawT <= 0) {
        this.sawT = 0.3;
        g.audio.gun('saw', 0.8);
      }
    } else g.audio.gun('swing', 0.8);
    for (const h of this.targets()) {
      if (!h.alive || h.gibbed) continue;
      const dx = h.pos.x - me.pos.x, dz = h.pos.z - me.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > s.range || (dx * fx + dz * fz) / (d || 1) < 0.35) continue;
      const dir = new THREE.Vector3(dx / (d || 1), 0, dz / (d || 1));
      const at = h.pos.clone().setY(h.pos.y + (h.state === 'down' ? 0.3 : 1.2));
      const wasCop = g.police.officers.includes(h);
      h.health -= s.dmg;
      hitAny = true;
      if (blade) g.gore.shot(h, at, dir.clone().add(new THREE.Vector3(0, 0.3, 0)), s.dmg * (id === 'chainsaw' ? 1.5 : 1));
      else g.audio.burst('thud', 1, 0);
      if (id === 'chainsaw' && Math.random() < 0.3) g.gore.wreck(h, (['armL', 'armR', 'legL', 'legR', 'head'] as const)[Math.floor(Math.random() * (h.health <= 0 ? 5 : 2))], dir, 100, true);
      if (h.health <= 0) {
        if (id === 'chainsaw' && Math.random() < 0.35) g.gore.burst(h, dir.clone().multiplyScalar(4).add(new THREE.Vector3(0, 2, 0)), 0.8);
        else h.knock(dir.x, dir.z, id === 'bat' ? 6 : 2, true);
        // a clean cut, a cracked skull, an opened throat
        if (id === 'katana') g.gore.wreck(h, Math.random() < 0.65 ? 'head' : Math.random() < 0.5 ? 'armL' : 'armR', dir, 100, true);
        else if (id === 'bat' && Math.random() < 0.5) g.gore.headshot(h, dir, 0.5);
        g.police.crime(wasCop ? 0.8 : 0.5, g.player.pos);
        if (wasCop) this.dropBox(h.pos.x + 0.6, h.pos.z);
        else if (Math.random() < 0.6) (g as unknown as G).dropCash(h.pos.x, h.pos.z, 5 + Math.floor(Math.random() * 40));
      } else if (id === 'bat') h.knock(dir.x, dir.z, 4);
      else h.vel.set(dir.x * 1.5, dir.z * 1.5);
      g.peds.scare(me.pos.x, me.pos.z, 20);
      if (id === 'bat' || id === 'knife') break;
    }
    if (!hitAny && s.car > 0) {
      for (const v of g.allVehicles) {
        if (v.pos.distanceTo(me.pos) > v.halfL + s.range) continue;
        const dx = v.pos.x - me.pos.x, dz = v.pos.z - me.pos.z;
        if ((dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1) < 0.2) continue;
        v.damage(s.dmg * s.car);
        g.fx.sparks(me.pos.clone().add(new THREE.Vector3(fx * 1.2, 0.9, fz * 1.2)), 6);
        if (id === 'bat') g.audio.burst('impact', 0.6, 0);
        break;
      }
    }
    if (hitAny && this.g.police.cops.some((c) => c.car.pos.distanceTo(me.pos) < 50)) g.police.crime(0.3, me.pos);
  }

  /** a beam (laser, rail gun): instant, straight, through people (and for the rail gun through cars, which go up) */
  private fireBeam(id: WeaponId, aim: THREE.Vector3, muzzle: THREE.Vector3, fromCar: Vehicle | null) {
    const g = this.g;
    const s = this.stat(id);
    const rail = id === 'railgun';
    const { origin, dir, wall, hits } = this.castShot(id, aim, fromCar);
    const n = Math.min(hits.length, 1 + (s.pierce ?? 0));
    const endT = rail || n === 0 ? wall : hits[n - 1].t;
    const end = origin.clone().addScaledVector(dir, Math.min(endT, s.range));
    const col = rail ? new THREE.Color(0.35, 0.9, 1.6) : new THREE.Color(1.6, 0.15, 0.2);
    g.fx.beam(muzzle, end, col, rail ? 80 : 26, rail ? 0.22 : 0.1);
    g.audio.gun(s.sound, 1);
    for (let k = 0; k < n; k++) {
      const hp = origin.clone().addScaledVector(dir, hits[k].t);
      const h = hits[k].ped, v = hits[k].car;
      if (h) {
        if (rail) {
          g.gore.burst(h, dir.clone().multiplyScalar(18), 1.1);
          g.police.crime(g.police.officers.includes(h) ? 0.8 : 0.5, g.player.pos);
        } else {
          g.gore.shot(h, hp, dir, s.dmg);
          this.damagePerson(h, s.dmg, dir, 3);
          if (!h.alive) this.ignite(h);
        }
        this.hitT = 0.2;
      } else if (v) {
        if (rail) {
          if (v !== g.inCar) g.extras.blowUp(v);
        } else v.damage(s.dmg * s.car);
        g.fx.sparks(hp, 10);
      }
    }
    if (rail) {
      this.blast(end.clone().setY(Math.max(end.y, 0.3)), 4);
      (g as unknown as G).shake = Math.max((g as unknown as G).shake, 0.5);
    } else if (wall < s.range) g.fx.sparks(end, 8);
  }

  /** the flamethrower: a jet of fire; people in it burn, cars in it catch */
  private fireFlame(aim: THREE.Vector3, muzzle: THREE.Vector3) {
    const g = this.g;
    const s = WEAPONS.flamer;
    const dir = aim.clone();
    for (let k = 0; k < 4; k++) g.fx.flameJet(muzzle.clone().addScaledVector(dir, 0.1 + k * 0.2), dir.clone().multiplyScalar(13 + Math.random() * 4), 1);
    this.sawT -= s.cycle;
    if (this.sawT <= 0) {
      this.sawT = 0.22;
      g.audio.gun('flame', 0.9);
    }
    const reach = s.range;
    for (const h of this.targets()) {
      if (h.gibbed || h === g.me) continue;
      this.v1.copy(h.pos).setY(h.pos.y + 1).sub(muzzle);
      const d = this.v1.length();
      if (d > reach) continue;
      if (this.v1.normalize().dot(dir) < 0.88) continue;
      this.ignite(h);
      h.health -= s.dmg;
    }
    for (const v of g.allVehicles) {
      if (v === g.inCar) continue;
      this.v1.copy(v.pos).setY(v.pos.y + 0.8).sub(muzzle);
      const d = this.v1.length();
      if (d > reach + v.halfL || this.v1.normalize().dot(dir) < 0.8) continue;
      v.damage(s.dmg * s.car);
    }
    // where it splashes on the ground, the ground burns a while
    this.flameGroundT -= s.cycle;
    if (this.flameGroundT <= 0 && dir.y < 0.15) {
      this.flameGroundT = 0.35;
      const p = muzzle.clone().addScaledVector(dir, reach * (0.7 + Math.random() * 0.3));
      const gy = g.groundY(p.x, p.z);
      if (gy > -2) this.fires.push({ x: p.x, y: Math.max(gy, g.kerbY(p.x, p.z)), z: p.z, r: 1.4, t: 3 });
    }
    g.peds.scare(muzzle.x, muzzle.z, 30);
    if (g.police.cops.some((c) => c.car.pos.distanceTo(muzzle) < 60)) g.police.crime(0.05, muzzle);
  }

  /** set somebody alight */
  ignite(h: Human) {
    if (h.gibbed || h === this.g.me) return;
    if (!this.burning.has(h)) this.burning.set(h, { t: 0, life: h.life });
  }

  /** everything that leaves a launcher (or a hand) and flies */
  private launch(id: WeaponId, aim: THREE.Vector3, muzzle: THREE.Vector3) {
    const g = this.g;
    const s = this.stat(id);
    const dir = aim.clone();
    const me = g.me;
    const hand = (g.inCar ? g.inCar.pos : me.pos).clone().add(new THREE.Vector3(0, 1.6, 0));
    const add = (kind: Proj['kind'], mesh: THREE.Object3D, pos: THREE.Vector3, vel: THREE.Vector3, extra: Partial<Proj> = {}) => {
      mesh.position.copy(pos);
      g.d.scene.add(mesh);
      this.projs.push({ kind, mesh, pos, vel, t: 0, ...extra });
    };
    g.audio.gun(s.sound, 1);
    if (s.fire === 'gl') add('gl', nadeMesh(), muzzle.clone(), dir.clone().multiplyScalar(34).add(new THREE.Vector3(0, 2.5, 0)));
    else if (s.fire === 'homing') {
      // locks on to the car nearest the crosshair
      let best: Vehicle | null = null, bd = 0.3;
      for (const v of g.allVehicles) {
        if (v === g.inCar || v.health <= 0) continue;
        this.v1.copy(v.pos).setY(v.pos.y + 0.8).sub(muzzle);
        const d = this.v1.length();
        if (d > s.range) continue;
        const ang = Math.acos(THREE.MathUtils.clamp(this.v1.normalize().dot(dir), -1, 1));
        if (ang < bd) {
          bd = ang;
          best = v;
        }
      }
      if (best) g.hud.toast(`Locked: <b>${best.spec.name}</b>`, 1.2);
      add('homing', rocketMesh(), muzzle.clone().addScaledVector(dir, 0.4), dir.clone().multiplyScalar(40), { target: best });
    } else if (s.fire === 'firework') {
      const col = new THREE.Color().setHSL(Math.random(), 1, 0.6);
      const m = skyrocketMesh(col).group;
      m.scale.setScalar(0.25);
      add('firework', m, muzzle.clone(), dir.clone().multiplyScalar(42), { col, life: 0.9 + Math.random() * 0.6 });
    } else if (s.fire === 'sticky') {
      const vel = dir.clone().multiplyScalar(16).add(new THREE.Vector3(0, 4, 0));
      if (!g.inCar) vel.add(new THREE.Vector3(me.vel.x, 0, me.vel.y));
      add('sticky', stickyMesh(), hand, vel, { life: 3 });
    } else if (s.fire === 'molotov') {
      const vel = dir.clone().multiplyScalar(16).add(new THREE.Vector3(0, 4.5, 0));
      if (!g.inCar) vel.add(new THREE.Vector3(me.vel.x, 0, me.vel.y));
      add('molotov', molotovMesh(), hand, vel);
    } else if (s.fire === 'flare') add('flare', flareMesh(), muzzle.clone(), dir.clone().multiplyScalar(60), { life: 9 });
    else if (s.fire === 'yeet') add('yeet', yeetMesh(), muzzle.clone(), dir.clone().multiplyScalar(80));
    else if (s.fire === 'hole') add('hole', holeOrbMesh(), muzzle.clone(), dir.clone().multiplyScalar(24), { life: 1.4 });
  }

  /** the projectiles above, the fires, the burning, the black holes (every frame) */
  private updateSpecials(dt: number) {
    const g = this.g;
    const fx = g.fx;
    const scene = g.d.scene;
    for (let k = this.projs.length - 1; k >= 0; k--) {
      const p = this.projs[k];
      p.t += dt;
      const done = () => {
        scene.remove(p.mesh);
        this.projs.splice(k, 1);
      };
      // stuck (a sticky bomb on a car or a person): ride along, then go off
      if (p.stuck) {
        if (p.stuck.car) {
          const v = p.stuck.car;
          const c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
          const l = p.stuck.local;
          p.pos.set(v.pos.x + l.x * c + l.z * sn, v.pos.y + l.y, v.pos.z - l.x * sn + l.z * c);
        } else if (p.stuck.h) p.pos.copy(p.stuck.h.pos).add(p.stuck.local);
        p.mesh.position.copy(p.pos);
        if (p.kind === 'flare') {
          fx.sparkle(p.pos, new THREE.Color(3, 0.35, 0.2), 0.4);
          if (Math.random() < 0.3) fx.trail(p.pos, 0.8, 0.85);
          if (p.t >= (p.life ?? 6)) done();
          continue;
        }
        if (Math.floor(p.t * 6) % 2 === 0) fx.sparkle(p.pos, new THREE.Color(3, 0.2, 0.2), 0.18);
        if (p.t >= (p.life ?? 3)) {
          if (p.stuck.car && p.stuck.car !== g.inCar) g.extras.blowUp(p.stuck.car);
          this.blast(p.pos.clone().setY(Math.max(p.pos.y, 0.3)), WEAPONS.sticky.blastR);
          done();
        }
        continue;
      }
      const grav = p.kind === 'gl' || p.kind === 'sticky' || p.kind === 'molotov' ? 9.8 : p.kind === 'flare' ? 3 : p.kind === 'firework' ? 1.5 : 0;
      p.vel.y -= grav * dt;
      if (p.kind === 'homing' && p.target && g.allVehicles.includes(p.target) && p.t > 0.15) {
        // turn towards the target, a couple of radians a second
        const want = this.v1.copy(p.target.pos).setY(p.target.pos.y + 0.7).sub(p.pos).normalize().multiplyScalar(58);
        const k2 = Math.min(1, dt * 3.2);
        p.vel.lerp(want, k2);
        p.vel.setLength(Math.min(58, p.vel.length() + dt * 30));
      }
      if (p.kind === 'firework') {
        p.vel.x += Math.sin(p.t * 14) * 8 * dt;
        p.vel.z += Math.cos(p.t * 11) * 8 * dt;
      }
      const next = p.pos.clone().addScaledVector(p.vel, dt);
      const hit = this.sweep(p.pos, next, 0.12);
      const dir = p.vel.clone().normalize();
      // trails
      if (p.kind === 'homing') {
        fx.flame(p.pos.clone().addScaledVector(dir, -0.35), dir, 0.8);
        fx.trail(p.pos.clone().addScaledVector(dir, -0.5), 1.1);
      } else if (p.kind === 'firework') {
        fx.sparkle(p.pos, p.col!, 0.3);
        fx.flame(p.pos.clone().addScaledVector(dir, -0.2), dir, 0.5);
      } else if (p.kind === 'flare') {
        fx.sparkle(p.pos, new THREE.Color(3, 0.4, 0.2), 0.35);
        fx.trail(p.pos, 0.6, 0.9);
      } else if (p.kind === 'yeet') {
        fx.sparkle(p.pos, new THREE.Color(1.2, 0.55, 0.1), 0.18);
      } else if (p.kind === 'hole') {
        for (let i = 0; i < 2; i++) fx.sparkle(p.pos, new THREE.Color(1.2, 0.3, 2.5), 0.3);
      } else if (p.kind === 'molotov') fx.fire(p.pos);
      const at = hit ? p.pos.clone().addScaledVector(dir, hit.t) : next;
      const expired = p.kind === 'flare' ? false : p.t > (p.kind === 'firework' ? p.life! : p.kind === 'hole' ? p.life! : 6);
      if (hit || expired) {
        if (p.kind === 'gl' || p.kind === 'homing') {
          if (hit?.car && hit.car !== g.inCar) g.extras.blowUp(hit.car);
          this.blast(at.setY(Math.max(at.y, 0.3)), WEAPONS[p.kind].blastR, hit?.water ?? false);
          done();
          continue;
        }
        if (p.kind === 'firework') {
          fx.burstColour(at, p.col!.clone().multiplyScalar(1.6), 140);
          fx.burstColour(at, new THREE.Color(1, 0.9, 0.6), 50);
          this.blast(at.setY(Math.max(at.y, 0.3)), WEAPONS.firework.blastR, hit?.water ?? false);
          done();
          continue;
        }
        if (p.kind === 'sticky') {
          if (hit?.car) {
            const v = hit.car;
            const dx = at.x - v.pos.x, dz = at.z - v.pos.z;
            const c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
            p.stuck = { car: v, local: new THREE.Vector3(dx * c - dz * sn, at.y - v.pos.y, dx * sn + dz * c) };
          } else if (hit?.ped) p.stuck = { h: hit.ped, local: at.clone().sub(hit.ped.pos) };
          else p.stuck = { local: new THREE.Vector3() };
          if (!p.stuck.car && !p.stuck.h) {
            p.pos.copy(at);
            const gy = g.groundY(at.x, at.z);
            if (gy > -2) p.pos.y = Math.max(p.pos.y, gy + 0.05);
            p.stuck = { h: undefined, car: undefined, local: new THREE.Vector3() };
            // stuck to the world: hold still (a fake person-less anchor)
            const anchor = p.pos.clone();
            p.stuck.local = anchor;
            p.stuck.h = { pos: new THREE.Vector3() } as unknown as Human;
          }
          g.audio.gun('click', 0.6, at.distanceTo(g.d.camera.position) * 0.3);
          continue;
        }
        if (p.kind === 'molotov') {
          g.audio.burst('glass', 0.8, at.distanceTo(g.d.camera.position) * 0.4);
          const gy = g.groundY(at.x, at.z);
          if (gy > -2 && !hit?.water) {
            this.fires.push({ x: at.x, y: Math.max(gy, g.kerbY(at.x, at.z)), z: at.z, r: 3.6, t: 9 });
            for (let i = 0; i < 30; i++) fx.flameJet(at, new THREE.Vector3((Math.random() - 0.5) * 6, 2 + Math.random() * 3, (Math.random() - 0.5) * 6), 1.4);
            if (hit?.car) hit.car.damage(500);
            if (hit?.ped) this.ignite(hit.ped);
            g.peds.scare(at.x, at.z, 40);
            if (g.police.cops.some((c) => c.car.pos.distanceTo(at) < 80)) g.police.crime(0.5, at);
          } else fx.splash(at, 1);
          done();
          continue;
        }
        if (p.kind === 'flare') {
          if (hit?.ped) this.ignite(hit.ped);
          if (hit?.car) hit.car.damage(450);
          // lies where it lands, burning red
          p.vel.set(0, 0, 0);
          p.pos.copy(at);
          const gy = g.groundY(at.x, at.z);
          if (gy > -2) p.pos.y = Math.max(gy, g.kerbY(at.x, at.z)) + 0.05;
          p.kind = 'flare';
          p.stuck = { local: new THREE.Vector3(0, 0, 0), h: { pos: p.pos.clone() } as unknown as Human };
          p.life = p.t + 6;
          this.fires.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z, r: 1.1, t: 6 });
          continue;
        }
        if (p.kind === 'yeet') {
          if (hit?.ped) g.gore.yeet(hit.ped, dir);
          else if (hit?.car && hit.car !== g.inCar) {
            const v = hit.car;
            v.vy = 24 + Math.random() * 6;
            v.airborne = true;
            v.air = 0;
            v.takeoff.copy(v.pos);
            v.vel.x += dir.x * 12;
            v.vel.y += dir.z * 12;
            v.yawRate = (Math.random() - 0.5) * 8;
            v.damage(300);
            if (v.driver === 'ai' && v.ai) (v.ai as AiDriver).loose = 8;
            g.police.crime(0.3, g.player.pos);
          }
          fx.burstColour(at, new THREE.Color(1.6, 0.8, 0.2), 40);
          g.audio.gun('whoosh', 1, at.distanceTo(g.d.camera.position) * 0.3);
          done();
          continue;
        }
        if (p.kind === 'hole') {
          const hp = at.clone();
          hp.y = Math.max(hp.y, g.groundY(hp.x, hp.z) + 3);
          const mesh = holeMesh();
          mesh.position.copy(hp);
          scene.add(mesh);
          this.holes.push({ mesh, pos: hp, t: 0, eaten: 0 });
          g.audio.gun('whoosh', 1, 0);
          done();
          continue;
        }
      }
      p.pos.copy(next);
      p.mesh.position.copy(p.pos);
      if (p.kind === 'homing' || p.kind === 'firework') p.mesh.lookAt(this.v2.copy(p.pos).add(dir));
      else {
        p.mesh.rotation.x += dt * 8;
        p.mesh.rotation.z += dt * 5;
      }
    }
    // patches of fire
    const P = g.player.pos;
    for (let k = this.fires.length - 1; k >= 0; k--) {
      const f = this.fires[k];
      f.t -= dt;
      const n = Math.max(1, Math.round(f.r * 0.8));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * f.r;
        fx.groundFire(new THREE.Vector3(f.x + Math.cos(a) * rr, f.y + 0.05, f.z + Math.sin(a) * rr));
      }
      if (Math.random() < 0.15) fx.smoke(new THREE.Vector3(f.x, f.y + 1, f.z), 0.8);
      for (const h of this.targets()) if (h.alive && Math.hypot(h.pos.x - f.x, h.pos.z - f.z) < f.r) this.ignite(h);
      for (const v of g.allVehicles) if (Math.hypot(v.pos.x - f.x, v.pos.z - f.z) < f.r + v.halfW) v.damage(120 * dt);
      if (!g.inCar && Math.hypot(P.x - f.x, P.z - f.z) < f.r && Math.abs(P.y - f.y) < 2) g.hurt(22 * dt);
      if (f.t <= 0) this.fires.splice(k, 1);
    }
    // people on fire: they run, they burn, they fall
    for (const [h, b] of this.burning) {
      b.t += dt;
      const t = b.t;
      if (h.gibbed || t > 9 || h.life !== b.life || !h.root.parent) {
        this.burning.delete(h);
        continue;
      }
      const top = h.alive && h.state !== 'down' ? 1.0 : 0.3;
      for (let i = 0; i < 2; i++) fx.groundFire(new THREE.Vector3(h.pos.x + (Math.random() - 0.5) * 0.5, h.pos.y + top * Math.random() * 1.4 + 0.1, h.pos.z + (Math.random() - 0.5) * 0.5));
      if (Math.random() < 0.2) fx.smoke(h.pos.clone().setY(h.pos.y + 1.6), 0.9);
      if (h.alive) {
        h.health -= 28 * dt;
        if (h.state !== 'down') {
          // running about in a panic
          const a = Math.sin(t * 2.3 + h.pos.x) * 2;
          h.vel.set(Math.sin(a) * 5, Math.cos(a) * 5);
        }
        if (h.health <= 0) {
          h.knock(Math.random() - 0.5, Math.random() - 0.5, 1.5, true);
          g.police.crime(g.police.officers.includes(h) ? 0.6 : 0.3, g.player.pos);
        }
      } else if (t > 6) this.burning.delete(h);
    }
    // black holes: everything near falls in
    for (let k = this.holes.length - 1; k >= 0; k--) {
      const b = this.holes[k];
      b.t += dt;
      const life = 5.5;
      const grow = Math.min(1, b.t / 0.6) * (b.t > life - 0.4 ? Math.max(0, (life - b.t) / 0.4) : 1);
      b.mesh.scale.setScalar(0.2 + grow * 1.0 + b.eaten * 0.02);
      b.mesh.children[1].rotation.z += dt * 4;
      b.mesh.lookAt(g.d.camera.position);
      const R = 34;
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 12;
        const p0 = b.pos.clone().add(new THREE.Vector3(Math.cos(a) * r, (Math.random() - 0.5) * 4, Math.sin(a) * r));
        const v = b.pos.clone().sub(p0).multiplyScalar(2.2).add(new THREE.Vector3(-Math.sin(a) * 9, 0, Math.cos(a) * 9));
        fx.sparkle(p0, new THREE.Color(1.2 + Math.random(), 0.3, 2.6), 0.28);
        void v;
      }
      for (const h of this.targets()) {
        if (h.gibbed) continue;
        const d = h.pos.distanceTo(b.pos);
        if (d > R) continue;
        const pull = (1 - d / R) * 22 + 3;
        if (h.alive) h.knock(b.pos.x - h.pos.x, b.pos.z - h.pos.z, 2, false);
        h.vel.x += ((b.pos.x - h.pos.x) / d) * pull * dt * 4;
        h.vel.y += ((b.pos.z - h.pos.z) / d) * pull * dt * 4;
        if (!h.airborne && d < 18) h.launch(3 + (1 - d / R) * 6, 9);
        else if (h.airborne) h.airVy += ((b.pos.y - h.pos.y) / Math.max(d, 1)) * pull * dt * 2.2 + 9.8 * dt * 0.8;
        if (d < 3) {
          g.gore.burst(h, new THREE.Vector3(0, 2, 0), 0.6);
          b.eaten++;
          g.police.crime(0.3, g.player.pos);
        }
      }
      for (const v of g.allVehicles) {
        if (v === g.inCar) continue;
        const d = v.pos.distanceTo(b.pos);
        if (d > R) continue;
        const pull = (1 - d / R) * 30 + 4;
        v.vel.x += ((b.pos.x - v.pos.x) / d) * pull * dt;
        v.vel.y += ((b.pos.z - v.pos.z) / d) * pull * dt;
        v.yawRate += (Math.random() - 0.5) * dt * 6;
        if (v.driver === 'ai' && v.ai) (v.ai as AiDriver).loose = 4;
        if (d < 14 && !v.airborne) {
          v.vy = 6 + Math.random() * 4;
          v.airborne = true;
          v.air = 0;
          v.takeoff.copy(v.pos);
        }
        if (v.airborne) v.vy += 12 * dt * Math.sign(b.pos.y - v.pos.y);
        if (d < 4.5 && v.health > 0) {
          g.extras.blowUp(v);
          b.eaten += 3;
        }
      }
      // you, a little
      if (!g.inCar) {
        const d = P.distanceTo(b.pos);
        if (d < 22 && d > 4) {
          g.me.vel.x += ((b.pos.x - P.x) / d) * (1 - d / 22) * dt * 14;
          g.me.vel.y += ((b.pos.z - P.z) / d) * (1 - d / 22) * dt * 14;
        }
      }
      (g as unknown as G).shake = Math.max((g as unknown as G).shake, 0.12 * grow);
      if (b.t >= life) {
        // it goes out with a bang
        this.blast(b.pos.clone().setY(Math.max(1, b.pos.y - 2)), 12 + Math.min(10, b.eaten * 0.5));
        fx.burstColour(b.pos, new THREE.Color(1.4, 0.4, 2.8), 260);
        fx.burstColour(b.pos, new THREE.Color(1, 1, 1), 80);
        scene.remove(b.mesh);
        this.holes.splice(k, 1);
      }
    }
  }

  /** a blast at `at`, radius R: cars, people, you, the furniture; heard and seen for blocks */
  blast(at: THREE.Vector3, R = 8, water = false) {
    // cars at the kerb come loose and go up with the rest
    this.g.heli.blast(at, R);
    if (R >= 5.5) for (const i of this.g.kerbside.within(at.x, at.z, R * 0.75).slice(0, LITE ? 2 : 4)) Vehicle.unpark?.(i);
    const g = this.g;
    const G = g as unknown as G;
    if (water) {
      g.fx.splash(at, 3);
      g.fx.explode(at.clone().setY(Math.max(at.y, -0.6)));
    } else if (R < 4.5) g.fx.pop(at);
    else g.fx.explode(at);
    const dc = at.distanceTo(g.d.camera.position);
    g.audio.burst('boom', R < 4.5 ? 0.6 : 1, dc * 0.45);
    G.shake = Math.max(G.shake, Math.max(0, (R < 4.5 ? 0.35 : 1.0) - dc / 70));
    g.peds.wakeNear(at.x, at.z, R * 1.15, LITE ? 6 : 14);
    g.peds.scare(at.x, at.z, 70);
    g.banks?.onBlast(at, R);
    for (const v of g.allVehicles) {
      const dd = v.pos.distanceTo(at);
      if (dd > R) continue;
      const k = 1 - dd / R;
      v.damage(2600 * k);
      const ux = (v.pos.x - at.x) / (dd || 1), uz = (v.pos.z - at.z) / (dd || 1);
      // close to a blast a car goes over, further off it's shoved and slewed round
      if (dd > 0.5 && k > (v === g.inCar ? 0.72 : 0.42)) v.rollOver(v.vel.x + ux * k * 8, 3 + k * 6.5, v.vel.y + uz * k * 8, uz * k * 5 + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3, -ux * k * 5 + (Math.random() - 0.5) * 2);
      else v.push(ux * k * 9, uz * k * 9, v.pos.x + (Math.random() - 0.5) * 2, v.pos.z + (Math.random() - 0.5) * 2);
      if (v.driver === 'ai' && v.ai) (v.ai as AiDriver).loose = 4;
      if (v.health <= 0 && v !== g.inCar) this.chain.push({ v, t: 0.15 + Math.random() * 0.45 });
    }
    for (const h of this.targets()) {
      if (!h.alive) continue;
      const dd = Math.hypot(h.pos.x - at.x, h.pos.z - at.z);
      if (dd > R + 2 || Math.abs(h.pos.y - at.y) > R) continue;
      const wasCop = g.police.officers.includes(h);
      const kill = dd < R * 0.75;
      h.knock((h.pos.x - at.x) / (dd || 1), (h.pos.z - at.z) / (dd || 1), kill ? 7 : 3, kill);
      if (kill) g.gore.blast(h, at, 1 - dd / R);
      else if (!h.gibbed) h.launch(2 + (1 - dd / (R + 2)) * 5, 3);
      if (kill) {
        if (wasCop) this.dropBox(h.pos.x, h.pos.z);
        g.police.crime(wasCop ? 0.8 : 0.4, g.player.pos);
      }
    }
    // the ones already down are thrown about (and come apart)
    for (const h of this.targets()) {
      if (h.alive || h.gibbed || !h.rag) continue;
      const dd = h.pos.distanceTo(at);
      if (dd > R) continue;
      const k = 1 - dd / R;
      if (k > 0.6 && R > 5) g.gore.burst(h, new THREE.Vector3(h.pos.x - at.x, 5, h.pos.z - at.z).normalize().multiplyScalar(12), 1);
      else h.rag.shove(((h.pos.x - at.x) / (dd || 1)) * k * 12, 2 + k * 8, ((h.pos.z - at.z) / (dd || 1)) * k * 12);
    }
    // you
    const me = g.player.pos;
    const dm = Math.hypot(me.x - at.x, me.z - at.z);
    const jet = g.jets?.flying;
    if (dm < (jet ? R * 0.35 : R + 3) && Math.abs(me.y - at.y) < (jet ? R * 0.35 : R)) {
      g.hurt((jet ? 20 : g.inCar ? 30 : 95) * (1 - dm / (R + 3)), at);
      if (!g.inCar && !jet && g.health > 0) g.me.knock((me.x - at.x) / (dm || 1), (me.z - at.z) / (dm || 1), 1.8);
    }
    // the street furniture
    for (const b of g.d.city.collide.near(at.x, at.z, R * 0.8)) {
      if (b.kind !== 'breakable' || !b.alive) continue;
      b.alive = false;
      const dx = b.x - at.x, dz = b.z - at.z, d = Math.hypot(dx, dz) || 1, k = Math.max(0.3, 1 - d / (R * 0.8));
      g.d.city.knock(b.ref as Parameters<Game['d']['city']['knock']>[0], new THREE.Vector3((dx / d) * 16 * k, 5 + 9 * k, (dz / d) * 16 * k));
      g.fx.debris(new THREE.Vector3(b.x, 0.6, b.z), [0.8, 0.7, 0.2], 5);
    }
    const copsSee = g.police.cops.some((c) => c.car.pos.distanceTo(at) < 90);
    if (copsSee) g.police.crime(0.5, at);
  }

  /** the Skyward ray hit a person: they become an aeroplane or a firework rocket and take off */
  transform(h: Human, dir: THREE.Vector3) {
    const g = this.g;
    const wasCop = g.police.officers.includes(h);
    const look = (h.person as unknown as { look?: { topColor?: number | string } }).look;
    const col = new THREE.Color(typeof look?.topColor === 'number' || typeof look?.topColor === 'string' ? look.topColor : 0xff5d8f);
    // too dark to see in the sky: a brighter version
    const hsl = { h: 0, s: 0, l: 0 };
    col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0.55, hsl.s), THREE.MathUtils.clamp(hsl.l, 0.42, 0.62));
    const kind: Flyer['kind'] = Math.random() < 0.5 ? 'plane' : 'rocket';
    const pos = h.pos.clone();
    pos.y = Math.max(pos.y, g.groundY(pos.x, pos.z)) + (kind === 'plane' ? 1.0 : 0.2);
    // the person is gone
    h.health = 0;
    h.state = 'dead';
    h.root.visible = false;
    h.visible = false;
    if (g.peds.list.includes(h)) g.peds.despawn(h);
    g.police.crime(wasCop ? 0.8 : 0.5, g.player.pos);
    if (wasCop) this.dropBox(h.pos.x, h.pos.z);
    const yaw = Math.atan2(dir.x, dir.z) + (Math.random() - 0.5) * 1.2;
    const { group, prop } = kind === 'plane' ? planeMesh(col) : skyrocketMesh(col);
    group.position.copy(pos);
    g.d.scene.add(group);
    const vel = kind === 'plane' ? new THREE.Vector3(Math.sin(yaw) * 9, 3, Math.cos(yaw) * 9) : new THREE.Vector3(0, 4, 0);
    this.flyers.push({ mesh: group, prop, kind, pos, vel, yaw, t: 0, life: kind === 'plane' ? 3.2 + Math.random() * 2 : 2.2 + Math.random() * 1.2, col, seed: Math.random() * 10 });
    // the change: a pop of smoke and glitter
    for (let k = 0; k < 14; k++) g.fx.trail(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 1.6, (Math.random() - 0.5) * 1.2)), 1.6, 0.95);
    for (let k = 0; k < 24; k++) g.fx.sparkle(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, Math.random() * 1.8, (Math.random() - 0.5) * 1.4)), col, 0.3);
    g.audio.gun('whoosh', 1, pos.distanceTo(g.d.camera.position) * 0.4);
    g.peds.scare(pos.x, pos.z, 40);
  }

  /** the Skyward ray hit a car: it goes straight up like a rocket, and goes off up there */
  private launchCar(v: Vehicle) {
    const g = this.g;
    if (v === g.inCar || this.launches.some((l) => l.v === v)) return;
    v.damage(v.health);
    if (v.driver === 'ai' && v.ai) (v.ai as AiDriver).loose = 8;
    v.vy = 26;
    v.airborne = true;
    v.air = 0;
    v.takeoff.copy(v.pos);
    v.yawRate = (Math.random() - 0.5) * 6;
    this.launches.push({ v, t: 1.3 + Math.random() * 0.4 });
    g.audio.gun('whoosh', 1, v.pos.distanceTo(g.d.camera.position) * 0.4);
    g.police.crime(0.4, g.player.pos);
  }

  private dropBox(x: number, z: number) {
    const m = new THREE.Mesh(BOX_GEO, BOX_MAT);
    m.position.set(x, 0.35, z);
    m.castShadow = true;
    this.g.d.scene.add(m);
    this.boxes.push({ mesh: m, x, z, t: 40 });
  }

  /** the world's part: projectiles, flyers, launched cars, ammo boxes (call every frame) */
  update(dt: number) {
    const g = this.g;
    const fx = g.fx;
    const scene = g.d.scene;
    this.hitT -= dt;
    this.stripT -= dt;
    this.swingK = Math.max(0, this.swingK - dt * 3.2);
    this.updateSpecials(dt);
    this.insane.update(dt);
    this.el.style.opacity = this.stripT > 0 && !g.inCar ? '1' : '0';
    // rockets
    for (let k = this.rockets.length - 1; k >= 0; k--) {
      const r = this.rockets[k];
      r.t += dt;
      r.vel.y -= 1.2 * dt;
      const next = r.pos.clone().addScaledVector(r.vel, dt);
      const hit = this.sweep(r.pos, next, 0.15);
      const dir = r.vel.clone().normalize();
      fx.flame(r.pos.clone().addScaledVector(dir, -0.35), dir, 0.8);
      fx.trail(r.pos.clone().addScaledVector(dir, -0.5), 1.1);
      if (hit || r.t > 5) {
        const at = hit ? r.pos.clone().addScaledVector(dir, hit.t) : next;
        if (hit?.car) {
          const v = hit.car;
          if (v !== g.inCar) g.extras.blowUp(v);
        }
        this.blast(at.setY(Math.max(at.y, 0.3)), WEAPONS.rpg.blastR, hit?.water ?? false);
        scene.remove(r.mesh);
        this.rockets.splice(k, 1);
        continue;
      }
      r.pos.copy(next);
      r.mesh.position.copy(r.pos);
      r.mesh.lookAt(this.v2.copy(r.pos).add(dir));
    }
    // grenades: bounce, roll, go off
    for (let k = this.nades.length - 1; k >= 0; k--) {
      const n = this.nades[k];
      n.t -= dt;
      n.vel.y -= 9.8 * dt;
      n.pos.addScaledVector(n.vel, dt);
      const gy = g.groundY(n.pos.x, n.pos.z);
      const floor = gy < -2 ? -0.9 : gy + 0.06;
      if (n.pos.y < floor) {
        n.pos.y = floor;
        if (gy < -2) n.vel.multiplyScalar(0.3);
        else {
          n.vel.y = Math.abs(n.vel.y) * 0.35;
          n.vel.x *= 0.6;
          n.vel.z *= 0.6;
        }
      }
      const wall = g.d.city.collide.pushCircle(n.pos.x, n.pos.z, 0.08, n.pos.y);
      if (wall) {
        n.pos.x += wall.dx;
        n.pos.z += wall.dz;
        const vn = n.vel.x * wall.nx + n.vel.z * wall.nz;
        if (vn < 0) {
          n.vel.x -= 1.6 * vn * wall.nx;
          n.vel.z -= 1.6 * vn * wall.nz;
        }
      }
      n.mesh.position.copy(n.pos);
      n.mesh.rotation.x += n.vel.length() * dt * 2;
      n.mesh.rotation.z += n.vel.length() * dt * 1.3;
      if (n.t <= 0) {
        this.blast(n.pos.clone().setY(Math.max(n.pos.y, 0.3)), 7.5, gy < -2);
        scene.remove(n.mesh);
        this.nades.splice(k, 1);
      }
    }
    // the ray's bolts
    for (let k = this.bolts.length - 1; k >= 0; k--) {
      const b = this.bolts[k];
      b.t += dt;
      const next = b.pos.clone().addScaledVector(b.vel, dt);
      const hit = this.sweep(b.pos, next, 0.25);
      const col = new THREE.Color().setHSL((b.hue + b.t * 2) % 1, 1, 0.6);
      for (let s = 0; s < 3; s++) fx.sparkle(b.pos.clone().lerp(next, s / 3), col, 0.22);
      if (hit || b.t > 2) {
        if (hit?.ped) this.transform(hit.ped, b.vel.clone().normalize());
        else if (hit?.car) this.launchCar(hit.car);
        else if (hit) {
          const at = b.pos.clone().addScaledVector(b.vel.clone().normalize(), hit.t);
          for (let s = 0; s < 16; s++) fx.sparkle(at, col, 0.3);
        }
        scene.remove(b.mesh);
        this.bolts.splice(k, 1);
        continue;
      }
      b.pos.copy(next);
      b.mesh.position.copy(b.pos);
      ((b.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial).color.copy(col).multiplyScalar(6);
    }
    // the people who became aeroplanes and rockets
    for (let k = this.flyers.length - 1; k >= 0; k--) {
      const f = this.flyers[k];
      f.t += dt;
      const m = f.mesh;
      if (f.kind === 'plane') {
        // a take-off run, then a climbing, weaving, rolling flight
        const sp = Math.min(46, 9 + f.t * 14);
        f.yaw += Math.sin(f.t * 1.7 + f.seed) * 0.9 * dt;
        const climb = Math.min(12, 3 + f.t * 5);
        f.vel.set(Math.sin(f.yaw) * sp, climb, Math.cos(f.yaw) * sp);
        f.pos.addScaledVector(f.vel, dt);
        m.position.copy(f.pos);
        m.rotation.set(0, 0, 0);
        m.rotation.y = f.yaw;
        m.rotateX(-Math.atan2(climb, sp));
        m.rotateZ(Math.sin(f.t * 1.7 + f.seed) * 0.7 + (f.t > 2 ? (f.t - 2) * 2.5 : 0));
        if (f.prop) f.prop.rotation.z += dt * 60;
        const tail = this.v2.set(0, 0, -1.7).applyQuaternion(m.quaternion).add(f.pos);
        fx.trail(tail, 0.9, 0.95);
      } else {
        // straight up, faster and faster, spinning, a little corkscrew
        f.vel.y = Math.min(62, f.vel.y + 30 * dt);
        f.vel.x = Math.sin(f.t * 6 + f.seed) * 2.5;
        f.vel.z = Math.cos(f.t * 6 + f.seed) * 2.5;
        f.pos.addScaledVector(f.vel, dt);
        m.position.copy(f.pos);
        m.rotation.y += dt * 9;
        const tail = this.v2.copy(f.pos).add(this.v1.set(0, -0.2, 0));
        fx.flame(tail, UP, 1.2);
        fx.trail(tail, 1.3, 0.8);
        fx.sparkle(tail, f.col, 0.25);
      }
      if (f.t >= f.life) {
        // up there: a fireball and a burst of their colour
        fx.explode(f.pos);
        fx.burstColour(f.pos, f.col.clone().multiplyScalar(1.4), 110);
        fx.burstColour(f.pos, new THREE.Color(1, 0.85, 0.4), 40);
        const dc = f.pos.distanceTo(g.d.camera.position);
        g.audio.burst('boom', 0.9, dc * 0.35);
        (g as unknown as G).shake = Math.max((g as unknown as G).shake, Math.max(0, 0.5 - dc / 120));
        // low enough to hurt somebody
        if (f.pos.y - g.groundY(f.pos.x, f.pos.z) < 5) this.blast(f.pos.clone(), 6);
        scene.remove(m);
        this.flyers.splice(k, 1);
      }
    }
    // cars on their way up
    for (let k = this.launches.length - 1; k >= 0; k--) {
      const l = this.launches[k];
      l.t -= dt;
      const v = l.v;
      if (l.t > 0.3) {
        // keep pushing (gravity would bring it straight back down)
        v.vy = Math.max(v.vy, 20);
        v.airborne = true;
      }
      fx.flame(v.pos.clone().setY(v.pos.y + 0.2), UP, 2);
      fx.trail(v.pos.clone(), 2.2, 0.75);
      if (l.t <= 0) {
        g.extras.blowUp(v);
        fx.burstColour(v.pos.clone().setY(v.pos.y + 1), new THREE.Color(1, 0.6, 0.2), 80);
        this.launches.splice(k, 1);
      }
    }
    // a wreck the blast set off sets off the next
    for (let k = this.chain.length - 1; k >= 0; k--) {
      const c = this.chain[k];
      c.t -= dt;
      if (c.t <= 0) {
        if (g.allVehicles.includes(c.v)) g.extras.blowUp(c.v);
        this.chain.splice(k, 1);
      }
    }
    // ammo boxes the police drop
    const P = g.player.pos;
    for (let k = this.boxes.length - 1; k >= 0; k--) {
      const b = this.boxes[k];
      b.t -= dt;
      b.mesh.rotation.y += dt * 2;
      b.mesh.position.y = 0.35 + Math.sin(performance.now() / 300 + k) * 0.06;
      if (!g.inCar && Math.hypot(P.x - b.x, P.z - b.z) < 1.4) {
        for (const id of WEAPON_ORDER) if (WEAPONS[id].mag > 0) this.give(id, WEAPONS[id].mag <= 2 ? 3 : Math.ceil(WEAPONS[id].mag * (inStory() ? 0.7 : 1.5)));
        g.audio.burst('cash', 0.6);
        g.hud.toast('Ammo', 1.5);
        this.drawStrip();
        b.t = 0;
      }
      if (b.t <= 0) {
        scene.remove(b.mesh);
        this.boxes.splice(k, 1);
      }
    }
  }

  /** in a car: hold the right mouse to lean out and aim, the left to fire (pistol, SMG, RPG or the ray) */
  carInput(dt: number, alive: boolean) {
    const i = this.g.input;
    const G = this.g as unknown as G;
    this.fireT -= dt;
    this.tickReload(dt);
    if (alive && dt > 0) this.slotKeys();
    G.aiming = alive && i.mouse(2);
    if (G.aiming && i.locked && i.mouse(0) && this.g.inCar) {
      const id = this.driveByWeapon();
      if (WEAPONS[id].auto || !this.triggerHeld) this.pull(this.g.inCar);
      this.triggerHeld = true;
    } else this.triggerHeld = false;
    if (this.held) this.held.visible = false;
    this.scope.style.display = 'none';
  }

  /** how far apart the crosshair's arms are: what the next shot's spread comes to on the screen */
  get crossGap() {
    const s = this.spec, g = this.g, G = g as unknown as G, cam = g.d.camera;
    const sp = (s.spread || 0.004) * (G.aiming ? 1 : (s.pellets > 1 ? 1.2 : 2.2) * (s.hip ?? 1)) * (g.inCar ? 1.6 : g.me.vel.length() > 2 ? 1.8 : 1) * (1 + this.hotK * (s.pellets > 1 ? 0.2 : 1.5));
    return Math.min(46, 3 + (sp / Math.tan((cam.fov * Math.PI) / 360)) * innerHeight * 0.5);
  }
  get crosshairOn() {
    const G = this.g as unknown as G;
    if (this.g.inCar) return G.aiming || (!!this.g.inCar.gun && !this.g.garage.open);
    return this.spec.fire !== 'melee' && (G.aiming || this.sinceShot < 1.5);
  }
  get hitMarker() {
    return this.hitT > 0;
  }
  /** the field of view to aim with (the scope's is narrow) */
  get aimFov() {
    return this.spec.zoom ?? this.spec.fov ?? (this.weapon === 'minigun' ? 54 : 46);
  }
  get speedK() {
    return this.spec.slow ?? 1;
  }

  /** a blade or a bat: held up ready, wound back and brought down across him on a swing; the saw out in front */
  private poseMelee(P: Human['person'], sR: THREE.Vector3, want: THREE.Group) {
    const me = this.g.me;
    const ph = this.swingK > 0 ? 1 - this.swingK : 0;
    const saw = this.weapon === 'chainsaw';
    const fwd = new THREE.Vector3(Math.sin(me.heading), 0, Math.cos(me.heading));
    const right = new THREE.Vector3().crossVectors(fwd, UP).normalize();
    let bdir: THREE.Vector3;
    const gp = sR.clone();
    if (saw) {
      bdir = fwd.clone().addScaledVector(UP, -0.12 + Math.sin(performance.now() / 25) * 0.015 * (this.swingK > 0 ? 3 : 1)).normalize();
      gp.addScaledVector(fwd, 0.32).addScaledVector(UP, -0.38).addScaledVector(right, -0.1);
    } else {
      const ready = UP.clone().multiplyScalar(0.85).addScaledVector(fwd, 0.2).addScaledVector(right, 0.25).normalize();
      const wound = UP.clone().multiplyScalar(0.55).addScaledVector(fwd, -0.5).addScaledVector(right, 0.55).normalize();
      const struck = fwd.clone().multiplyScalar(0.85).addScaledVector(UP, -0.4).addScaledVector(right, -0.5).normalize();
      if (ph === 0) bdir = ready;
      else if (ph < 0.2) bdir = ready.clone().lerp(wound, ph / 0.2).normalize();
      else bdir = wound.clone().lerp(struck, Math.min(1, (ph - 0.2) / 0.35)).normalize();
      const k = ph > 0.2 ? Math.min(1, (ph - 0.2) / 0.35) : 0;
      gp.addScaledVector(fwd, 0.26 + k * 0.2).addScaledVector(UP, -0.3 - k * 0.1).addScaledVector(right, -0.05 - k * 0.18);
    }
    const side = new THREE.Vector3().crossVectors(UP, bdir);
    if (side.lengthSq() < 1e-4) side.copy(right);
    side.normalize();
    const gup = new THREE.Vector3().crossVectors(bdir, side).normalize();
    want.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, gup, bdir));
    want.position.copy(gp);
    want.updateMatrixWorld(true);
    const L = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(want.quaternion);
    reach(P, 'R', new THREE.Vector3(-0.03, -0.02, -0.02).applyMatrix4(want.matrixWorld), right);
    hold(P, 'R', L(0.9, 0, 0.1).normalize(), L(0, 0, 1), 1);
    if (!WEAPONS[this.weapon].oneHand) {
      const su = SUPPORT[WEAPONS[this.weapon].model!];
      reach(P, 'L', new THREE.Vector3(su[0] + 0.03, su[1] - 0.02, su[2]).applyMatrix4(want.matrixWorld), right.clone().negate());
      hold(P, 'L', L(-0.9, 0, 0.1).normalize(), L(0, 0, 1), 1);
    }
  }

  // =============================================================================== in his hands
  /** pose the gun and bring his arms onto it (call after the player has moved and been animated) */
  /** put away (fishing): nothing in his hands */
  holster = false;

  pose(dt: number) {
    const g = this.g;
    const G = g as unknown as G;
    const me = g.me;
    const s = this.spec;
    const alive = me.alive && me.state !== 'down' && g.health > 0 && !this.holster;
    const want = s.model ? this.modelFor(this.weapon) : null;
    if (want !== this.held) {
      if (this.held) this.held.removeFromParent();
      this.held = want;
      if (want) g.d.scene.add(want);
    }
    const scoped = G.aiming && !!s.zoom && alive && this.reloadT <= 0;
    this.scope.style.display = scoped ? 'block' : 'none';
    if (!want || !alive) {
      if (want) want.visible = false;
      return;
    }
    want.visible = !scoped;
    const up = G.aiming || this.sinceShot < 1.2;
    this.aimK += ((up ? 1 : 0) - this.aimK) * Math.min(1, dt * (up ? 14 : 4));
    this.kickK = Math.max(0, this.kickK - dt * 9);
    const P = me.person;
    if (!P.bones.Bip01_R_UpperArm) return;
    // the way he faces, and the way the camera looks
    const fwd = this.v1.set(Math.sin(me.heading), 0, Math.cos(me.heading));
    const cam = g.d.camera;
    const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    // aim at what the crosshair is on (30 m out), from about his shoulders
    const shoulder = P.worldOf('Bip01_R_UpperArm', new THREE.Vector3());
    const aimPt = cam.position.clone().addScaledVector(camDir, 30 + Math.max(0, shoulder.clone().sub(cam.position).dot(camDir)));
    const aimDir = aimPt.sub(shoulder).normalize();
    // lowered: pointing at the ground a few steps ahead
    const low = fwd.clone().multiplyScalar(0.75).addScaledVector(UP, -0.65).normalize();
    if (s.hold === 'hip') low.copy(fwd).addScaledVector(UP, -0.12).normalize();
    const dir = low.lerp(aimDir, this.aimK).normalize();
    this.aimDir.lerp(dir, 1 - Math.exp(-dt * 30)).normalize();
    dir.copy(this.aimDir);
    const right = new THREE.Vector3().crossVectors(dir, UP).normalize();
    // the chest follows the aim up and down
    const pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.9, 0.9)) * this.aimK;
    if (P.bones.Bip01_Spine1) P.rotateWorld('Bip01_Spine1', right, pitch * 0.35);
    if (P.bones.Bip01_Spine2) P.rotateWorld('Bip01_Spine2', right, pitch * 0.3);
    const sR = P.worldOf('Bip01_R_UpperArm', new THREE.Vector3());
    const sL = P.worldOf('Bip01_L_UpperArm', new THREE.Vector3());
    const grip = new THREE.Vector3();
    const kick = this.kickK * (s.kick > 0.05 ? 0.09 : 0.03);
    if (s.hold === 'melee') {
      this.poseMelee(P, sR, want);
      return;
    }
    if (s.hold === 'long') grip.copy(sR).addScaledVector(dir, 0.22 - kick).addScaledVector(UP, -0.1).addScaledVector(right, -0.04);
    else if (s.hold === 'pistol') grip.copy(sR).add(sL).multiplyScalar(0.5).addScaledVector(dir, 0.44 - kick).addScaledVector(UP, -0.07);
    else if (s.hold === 'hip') grip.copy(sR).addScaledVector(dir, 0.18 - kick).addScaledVector(UP, -0.42).addScaledVector(right, -0.06);
    else if (s.hold === 'shoulder') grip.copy(sR).addScaledVector(dir, 0.12 - kick).addScaledVector(UP, -0.02).addScaledVector(right, 0.07);
    else {
      // a grenade, in the hand as it hangs
      P.worldOf('Bip01_R_Hand', grip);
      grip.addScaledVector(fwd, 0.04).addScaledVector(UP, -0.06);
      want.position.copy(grip);
      want.quaternion.identity();
      want.updateMatrixWorld(true);
      return;
    }
    const gdir = dir.clone().addScaledVector(UP, this.kickK * (s.kick > 0.05 ? 0.25 : 0.08)).normalize();
    const side = new THREE.Vector3().crossVectors(UP, gdir).normalize();
    const gup = new THREE.Vector3().crossVectors(gdir, side).normalize();
    want.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, gup, gdir));
    if (s.model === 'minigun') {
      const barrels = want.getObjectByName('barrels');
      if (barrels) barrels.rotation.z += dt * this.spin * 45;
    }
    if (s.fire === 'insane') this.insane.pose(want, dt);
    want.position.copy(grip);
    want.updateMatrixWorld(true);
    // his hands onto it
    const L = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(want.quaternion);
    const palm = new THREE.Vector3(-0.038, -0.03, -0.05).applyMatrix4(want.matrixWorld);
    reach(P, 'R', palm, right);
    hold(P, 'R', L(0.8, 0, 0.6).normalize(), L(0, -1, 0), 1);
    const sk = s.scale ?? 1;
    const su = SUPPORT[s.model!].map((x) => x * sk);
    const pistol = s.hold === 'pistol';
    const sup = new THREE.Vector3(su[0] + (pistol ? 0.05 : 0.04), su[1] - (pistol ? 0.03 : 0.052), su[2] - 0.06).applyMatrix4(want.matrixWorld);
    reach(P, 'L', sup, right.clone().negate());
    hold(P, 'L', L(-0.62, -0.08, 0.78).normalize(), L(0, pistol ? -0.5 : 0, -1).normalize(), pistol ? 0.9 : 0.72);
  }
}

// =============================================================================== IK (after Last Frame's soldier.ts)
type PersonLike = Human['person'];
const TH_R = [0.8, 0, 0.4], TH_L = [0.3, -0.7, 0.4];

export function reach(P: PersonLike, s: 'L' | 'R', target: THREE.Vector3, out: THREE.Vector3) {
  const ua = `Bip01_${s}_UpperArm`, fa = `Bip01_${s}_Forearm`, ha = `Bip01_${s}_Hand`;
  if (!P.bones[ua] || !P.bones[fa] || !P.bones[ha]) return;
  const S = P.worldOf(ua, new THREE.Vector3());
  const E0 = P.worldOf(fa, new THREE.Vector3());
  const H0 = P.worldOf(ha, new THREE.Vector3());
  const a = S.distanceTo(E0), b = E0.distanceTo(H0);
  const toT = target.clone().sub(S);
  const d = THREE.MathUtils.clamp(toT.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
  const dn = toT.normalize();
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const pole = out.clone().multiplyScalar(0.7).addScaledVector(UP, -1);
  pole.addScaledVector(dn, -pole.dot(dn)).normalize();
  const E = S.clone().addScaledVector(dn, a * cosA).addScaledVector(pole, a * sinA);
  P.aim(ua, fa, E.clone().sub(S));
  const E1 = P.worldOf(fa, new THREE.Vector3());
  P.aim(fa, ha, target.clone().sub(E1));
}

export function hold(P: PersonLike, s: 'L' | 'R', f: THREE.Vector3, side: THREE.Vector3, curl: number) {
  const H = `Bip01_${s}_Hand`;
  if (!P.bones[`Bip01_${s}_Finger2`]) return;
  P.aim(H, `Bip01_${s}_Finger2`, f);
  const a = P.worldOf(`Bip01_${s}_Finger1`, new THREE.Vector3()), b = P.worldOf(`Bip01_${s}_Finger4`, new THREE.Vector3());
  const cur = b.sub(a);
  cur.addScaledVector(f, -cur.dot(f)).normalize();
  const want = side.clone().addScaledVector(f, -side.dot(f)).normalize();
  const ang = Math.atan2(new THREE.Vector3().crossVectors(cur, want).dot(f), cur.dot(want));
  P.rotateWorld(H, f, ang);
  const axis = want.clone().multiplyScalar(s === 'R' ? -1 : 1);
  const td = s === 'R' ? TH_R : TH_L;
  const sg = s === 'R' ? -1 : 1;
  P.rotateWorld(`Bip01_${s}_Finger0`, f, sg * td[0] * curl);
  P.rotateWorld(`Bip01_${s}_Finger0`, axis, td[1] * curl);
  P.rotateWorld(`Bip01_${s}_Finger01`, axis, td[2] * curl);
  P.rotateWorld(`Bip01_${s}_Finger02`, axis, td[2] * curl);
  for (let k = 1; k < 5; k++) {
    P.rotateWorld(`Bip01_${s}_Finger${k}`, axis, 0.95 * curl);
    P.rotateWorld(`Bip01_${s}_Finger${k}1`, axis, 0.95 * curl);
    P.rotateWorld(`Bip01_${s}_Finger${k}2`, axis, 0.6 * curl);
  }
}

// =============================================================================== the modelled guns and things
const steel = new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.8, roughness: 0.42 });
const black = new THREE.MeshStandardMaterial({ color: 0x141516, metalness: 0.2, roughness: 0.62 });
const olive = new THREE.MeshStandardMaterial({ color: 0x4a5236, metalness: 0.15, roughness: 0.7 });
const brassM = new THREE.MeshStandardMaterial({ color: 0xb08a3a, metalness: 0.9, roughness: 0.35 });
const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 1, roughness: 0.18 });
const BOX_GEO = new THREE.BoxGeometry(0.5, 0.3, 0.32);
const BOX_MAT = new THREE.MeshStandardMaterial({ color: 0x3d4a2a, emissive: 0x3a6cff, emissiveIntensity: 0.35, roughness: 0.7 });

function part(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  return m;
}
/** a cylinder lying along +z */
function tube(r0: number, r1: number, len: number, seg = 16) {
  return new THREE.CylinderGeometry(r1, r0, len, seg).rotateX(Math.PI / 2);
}

const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a34, metalness: 0.05, roughness: 0.55 });
const lightWood = new THREE.MeshStandardMaterial({ color: 0xc9935a, metalness: 0.02, roughness: 0.5 });
const orange = new THREE.MeshStandardMaterial({ color: 0xff6a1a, metalness: 0.1, roughness: 0.45 });
const red = new THREE.MeshStandardMaterial({ color: 0xc8102e, metalness: 0.2, roughness: 0.4 });
const whiteP = new THREE.MeshStandardMaterial({ color: 0xeef0f2, metalness: 0.15, roughness: 0.3 });
const glowRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.3), toneMapped: false });
const glowCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.6, 3.4), toneMapped: false });
const glowPurple = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.6, 3.6), toneMapped: false });
const glowOrange = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.6, 0.3), toneMapped: false });
const bottleGlass = new THREE.MeshStandardMaterial({ color: 0x3d6b3a, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.8 });

/** the modelled weapons beyond the first ten (+z along the barrel or blade, origin at the grip) */
function builtMore(m: Model, g: THREE.Group): boolean {
  if (m === 'bat') {
    g.add(part(new THREE.SphereGeometry(0.024, 10, 8), lightWood, 0, 0, -0.13));
    g.add(part(tube(0.016, 0.017, 0.36, 12), lightWood, 0, 0, 0.05));
    g.add(part(tube(0.018, 0.034, 0.32, 14), lightWood, 0, 0, 0.39));
    g.add(part(tube(0.034, 0.034, 0.22, 14), lightWood, 0, 0, 0.66));
    g.add(part(new THREE.SphereGeometry(0.034, 12, 8), lightWood, 0, 0, 0.77));
    g.add(part(tube(0.018, 0.018, 0.14, 10), black, 0, 0, -0.04));
  } else if (m === 'katana') {
    g.add(part(tube(0.017, 0.017, 0.27, 10), black, 0, 0, 0.0));
    for (let k = 0; k < 6; k++) g.add(part(new THREE.TorusGeometry(0.018, 0.004, 4, 10), whiteP, 0, 0, -0.11 + k * 0.045));
    g.add(part(new THREE.CylinderGeometry(0.045, 0.045, 0.01, 16).rotateX(Math.PI / 2), brassM, 0, 0, 0.15));
    g.add(part(new THREE.BoxGeometry(0.006, 0.03, 0.78), chrome, 0, 0.004, 0.55));
    g.add(part(new THREE.BoxGeometry(0.0062, 0.006, 0.78), steel, 0, 0.018, 0.55));
    g.add(part(new THREE.ConeGeometry(0.017, 0.07, 4).rotateX(Math.PI / 2).scale(0.3, 1, 1), chrome, 0, 0.004, 0.97));
  } else if (m === 'chainsaw') {
    g.add(part(new THREE.BoxGeometry(0.13, 0.17, 0.32), orange, 0, 0.04, 0.02));
    g.add(part(new THREE.BoxGeometry(0.135, 0.06, 0.2), black, 0, -0.06, 0.0));
    g.add(part(new THREE.TorusGeometry(0.07, 0.012, 6, 16, Math.PI).rotateY(Math.PI / 2), black, 0, 0.13, 0.02));
    g.add(part(new THREE.BoxGeometry(0.03, 0.05, 0.12), black, 0, 0.0, -0.16));
    g.add(part(new THREE.BoxGeometry(0.012, 0.075, 0.62), steel, 0.0, 0.02, 0.48));
    g.add(part(new THREE.BoxGeometry(0.016, 0.012, 0.64), black, 0.0, 0.062, 0.48));
    g.add(part(new THREE.BoxGeometry(0.016, 0.012, 0.64), black, 0.0, -0.022, 0.48));
    g.add(part(new THREE.CylinderGeometry(0.038, 0.038, 0.016, 14).rotateZ(Math.PI / 2), steel, 0, 0.02, 0.79));
  } else if (m === 'flaregun') {
    g.add(part(new THREE.BoxGeometry(0.03, 0.1, 0.045), orange, 0, -0.04, -0.01, 0.25));
    g.add(part(tube(0.024, 0.024, 0.22, 14), orange, 0, 0.05, 0.12));
    g.add(part(tube(0.026, 0.026, 0.03, 14), black, 0, 0.05, 0.23));
  } else if (m === 'flamer') {
    g.add(part(tube(0.03, 0.03, 0.5, 14), steel, 0, 0.02, 0.4));
    g.add(part(tube(0.04, 0.022, 0.08, 14), black, 0, 0.02, 0.68));
    g.add(part(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 16).rotateX(Math.PI / 2), red, 0, -0.07, 0.16));
    g.add(part(new THREE.BoxGeometry(0.03, 0.1, 0.04), black, 0, -0.05, -0.02, 0.25));
    g.add(part(new THREE.BoxGeometry(0.03, 0.09, 0.04), black, 0, -0.04, 0.34));
    g.add(part(new THREE.SphereGeometry(0.012, 8, 6), glowOrange, 0, -0.01, 0.74));
  } else if (m === 'laser') {
    g.add(part(new THREE.BoxGeometry(0.06, 0.08, 0.6), whiteP, 0, 0.03, 0.25));
    g.add(part(new THREE.BoxGeometry(0.062, 0.012, 0.5), glowRed, 0, 0.05, 0.25));
    g.add(part(new THREE.BoxGeometry(0.03, 0.1, 0.04), black, 0, -0.05, -0.02, 0.25));
    g.add(part(new THREE.BoxGeometry(0.04, 0.07, 0.22), whiteP, 0, 0.01, -0.15));
    g.add(part(tube(0.022, 0.03, 0.14, 14), black, 0, 0.05, 0.62));
    g.add(part(new THREE.SphereGeometry(0.016, 10, 8), glowRed, 0, 0.05, 0.7));
  } else if (m === 'railgun') {
    g.add(part(new THREE.BoxGeometry(0.05, 0.1, 0.4), black, 0, 0.02, 0.05));
    g.add(part(new THREE.BoxGeometry(0.03, 0.1, 0.04), black, 0, -0.06, -0.02, 0.25));
    g.add(part(new THREE.BoxGeometry(0.04, 0.08, 0.26), steel, 0, 0.01, -0.28));
    for (const x of [-0.025, 0.025]) g.add(part(new THREE.BoxGeometry(0.012, 0.05, 0.9), steel, x, 0.06, 0.65));
    for (let k = 0; k < 7; k++) g.add(part(new THREE.TorusGeometry(0.045, 0.008, 6, 14), glowCyan, 0, 0.06, 0.3 + k * 0.12));
    g.add(part(new THREE.BoxGeometry(0.02, 0.04, 0.18), black, 0, 0.13, 0.08));
  } else if (m === 'gl') {
    g.add(part(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 6).rotateX(Math.PI / 2), black, 0, 0.0, 0.18));
    g.add(part(tube(0.04, 0.04, 0.4, 14), olive, 0, 0.07, 0.42));
    g.add(part(new THREE.BoxGeometry(0.03, 0.1, 0.04), black, 0, -0.06, -0.02, 0.25));
    g.add(part(new THREE.BoxGeometry(0.04, 0.07, 0.24), olive, 0, 0.02, -0.17));
    g.add(part(new THREE.BoxGeometry(0.03, 0.08, 0.04), black, 0, -0.03, 0.3));
  } else if (m === 'homing') {
    g.add(part(tube(0.055, 0.055, 1.0, 18), black, 0, 0.11, 0.1));
    g.add(part(tube(0.065, 0.065, 0.12, 18), steel, 0, 0.11, 0.6));
    g.add(part(new THREE.BoxGeometry(0.08, 0.07, 0.12), black, -0.08, 0.15, 0.12));
    g.add(part(new THREE.BoxGeometry(0.004, 0.05, 0.08), glowRed, -0.122, 0.15, 0.12));
    g.add(part(new THREE.BoxGeometry(0.03, 0.12, 0.045), black, 0, 0.03, 0.0, 0.25));
    g.add(part(new THREE.BoxGeometry(0.03, 0.11, 0.04), black, 0, 0.04, 0.3, 0.1));
  } else if (m === 'firework') {
    for (let k = 0; k < 5; k++) g.add(part(tube(0.06, 0.06, 0.18, 16), k % 2 ? whiteP : red, 0, 0.12, -0.25 + k * 0.18));
    g.add(part(new THREE.BoxGeometry(0.03, 0.12, 0.045), black, 0, 0.03, 0.0, 0.25));
    g.add(part(new THREE.BoxGeometry(0.03, 0.11, 0.04), black, 0, 0.04, 0.3, 0.1));
  } else if (m === 'sticky') {
    g.add(part(new THREE.BoxGeometry(0.08, 0.05, 0.11), olive, 0, 0, 0));
    g.add(part(new THREE.BoxGeometry(0.02, 0.012, 0.02), glowRed, 0, 0.03, 0.02));
  } else if (m === 'molotov') {
    g.add(part(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 12), bottleGlass, 0, 0.06, 0));
    g.add(part(new THREE.CylinderGeometry(0.012, 0.03, 0.06, 10), bottleGlass, 0, 0.17, 0));
    g.add(part(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8), whiteP, 0, 0.22, 0));
    g.add(part(new THREE.SphereGeometry(0.02, 8, 6), glowOrange, 0, 0.26, 0));
  } else if (m === 'yeet') {
    g.add(part(tube(0.07, 0.08, 0.55, 18), orange, 0, 0.08, 0.35));
    g.add(part(tube(0.08, 0.13, 0.12, 18), orange, 0, 0.08, 0.68));
    g.add(part(new THREE.TorusGeometry(0.075, 0.012, 8, 18), black, 0, 0.08, 0.2));
    g.add(part(new THREE.TorusGeometry(0.075, 0.012, 8, 18), black, 0, 0.08, 0.5));
    g.add(part(new THREE.BoxGeometry(0.03, 0.1, 0.04), black, 0, -0.03, -0.02, 0.25));
    g.add(part(new THREE.BoxGeometry(0.03, 0.09, 0.04), black, 0, 0.0, 0.34));
    g.add(part(new THREE.SphereGeometry(0.05, 12, 8), glowOrange, 0, 0.08, 0.7));
  } else if (m === 'hole') {
    g.add(part(new THREE.TorusGeometry(0.11, 0.018, 8, 24), steel, 0, 0.1, 0.45));
    g.add(part(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, 0.1, 0.45));
    g.add(part(new THREE.TorusGeometry(0.085, 0.006, 6, 24), glowPurple, 0, 0.1, 0.45));
    g.add(part(tube(0.035, 0.035, 0.45, 14), black, 0, 0.1, 0.12));
    g.add(part(new THREE.BoxGeometry(0.03, 0.12, 0.045), black, 0, 0.03, 0.0, 0.25));
    g.add(part(new THREE.BoxGeometry(0.03, 0.11, 0.04), black, 0, 0.04, 0.28, 0.1));
  } else return false;
  return true;
}

function stickyMesh(): THREE.Object3D {
  const g = new THREE.Group();
  builtMore('sticky', g);
  g.scale.setScalar(1.6);
  return g;
}
function molotovMesh(): THREE.Object3D {
  const g = new THREE.Group();
  builtMore('molotov', g);
  return g;
}
function flareMesh(): THREE.Object3D {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.6, 0.3), toneMapped: false }));
  m.frustumCulled = false;
  return m;
}
function yeetMesh(): THREE.Object3D {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.8, 0.3), toneMapped: false }));
  m.frustumCulled = false;
  return m;
}
function holeOrbMesh(): THREE.Object3D {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 10), new THREE.MeshBasicMaterial({ color: 0x000000 })));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 8, 24), glowPurple));
  return g;
}
let discT: THREE.Texture | null = null;
/** the glow round the hole: bright at the edge of the black, fading out in swirls */
function discTex() {
  if (discT) return discT;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  const gr = x.createRadialGradient(128, 128, 36, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.2, 'rgba(255,255,255,.75)');
  gr.addColorStop(0.55, 'rgba(255,255,255,.18)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 256, 256);
  // swirl streaks
  x.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 40; k++) {
    x.beginPath();
    const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 70;
    x.arc(128, 128, r, a, a + 0.6 + Math.random());
    x.lineWidth = 2 + Math.random() * 5;
    x.strokeStyle = `rgba(0,0,0,${0.2 + Math.random() * 0.4})`;
    x.stroke();
  }
  discT = new THREE.CanvasTexture(c);
  return discT;
}

/** the hole itself: a black sphere, a bright disc of stuff falling in round it (turned to face the camera) */
function holeMesh(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 20), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })));
  const disc = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 7.5, 64, 1),
    new THREE.MeshBasicMaterial({ map: discTex(), color: new THREE.Color(2.2, 0.8, 3.0), transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }),
  );
  g.add(disc);
  const halo = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 64, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3, 6), transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  g.add(halo);
  g.traverse((o) => (o.frustumCulled = false));
  return g;
}

function built(m: Model): THREE.Group {
  const fine = betterGun(m);
  if (fine) return fine;
  const g = new THREE.Group();
  if (builtMore(m, g)) return g;
  if (m === 'minigun') {
    // six barrels round a spinning hub, the motor housing, a carry handle on top, the belt box below
    const barrels = new THREE.Group();
    barrels.name = 'barrels';
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      barrels.add(part(tube(0.014, 0.014, 0.62, 10), steel, Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.38));
    }
    barrels.add(part(tube(0.062, 0.062, 0.03, 18), steel, 0, 0, 0.66));
    barrels.add(part(tube(0.062, 0.062, 0.03, 18), steel, 0, 0, 0.36));
    barrels.add(part(tube(0.07, 0.07, 0.12, 18), black, 0, 0, 0.08));
    barrels.position.set(0, 0.02, 0);
    g.add(barrels);
    g.add(part(new THREE.BoxGeometry(0.15, 0.16, 0.32), black, 0, 0.02, -0.12));
    g.add(part(tube(0.05, 0.05, 0.1, 14), steel, 0, 0.02, -0.32));
    g.add(part(new THREE.BoxGeometry(0.03, 0.03, 0.24), black, 0, 0.17, 0.12));
    g.add(part(new THREE.BoxGeometry(0.03, 0.1, 0.03), black, 0, 0.12, 0.02));
    g.add(part(new THREE.BoxGeometry(0.03, 0.1, 0.03), black, 0, 0.12, 0.22));
    g.add(part(new THREE.BoxGeometry(0.035, 0.12, 0.04), black, 0, -0.08, -0.06, -0.3));
    g.add(part(new THREE.BoxGeometry(0.16, 0.16, 0.2), olive, 0.0, -0.17, -0.12));
    for (let k = 0; k < 8; k++) g.add(part(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), brassM, 0.09, -0.09 + k * 0.012, -0.05 + k * 0.012));
  } else if (m === 'rpg') {
    // the tube, a sight, two grips, and the warhead's cone sticking out of the front
    g.add(part(tube(0.045, 0.045, 1.05, 18), olive, 0, 0.11, 0.08));
    g.add(part(tube(0.055, 0.055, 0.14, 18), black, 0, 0.11, -0.42));
    g.add(part(tube(0.055, 0.05, 0.08, 18), black, 0, 0.11, 0.6));
    g.add(part(tube(0.06, 0.02, 0.22, 16), olive, 0, 0.11, 0.74));
    g.add(part(tube(0.025, 0.06, 0.06, 16), olive, 0, 0.11, 0.6));
    g.add(part(new THREE.BoxGeometry(0.03, 0.12, 0.045), black, 0, 0.03, 0.0, 0.25));
    g.add(part(new THREE.BoxGeometry(0.03, 0.11, 0.04), black, 0, 0.04, 0.3, 0.1));
    g.add(part(new THREE.BoxGeometry(0.02, 0.07, 0.04), black, -0.06, 0.17, 0.1));
  } else if (m === 'skyward') {
    // a chrome raygun: a bulb of light in coils, fins, a long nozzle
    g.add(part(new THREE.BoxGeometry(0.03, 0.11, 0.045), black, 0, -0.04, -0.01, 0.25));
    g.add(part(tube(0.032, 0.02, 0.3, 18), chrome, 0, 0.06, 0.12));
    g.add(part(tube(0.012, 0.012, 0.12, 12), chrome, 0, 0.06, 0.32));
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.4, 3.2), toneMapped: false });
    g.add(part(new THREE.SphereGeometry(0.03, 16, 12), glow, 0, 0.06, -0.02));
    for (let k = 0; k < 4; k++) g.add(part(new THREE.TorusGeometry(0.038, 0.006, 8, 20), brassM, 0, 0.06, 0.05 + k * 0.05));
    for (let k = 0; k < 3; k++) {
      const fin = part(new THREE.BoxGeometry(0.004, 0.05, 0.08), chrome, 0, 0.06, 0.0);
      fin.rotation.z = (k / 3) * Math.PI * 2;
      fin.translateY(0.04);
      g.add(fin);
    }
    g.add(part(new THREE.SphereGeometry(0.014, 10, 8), glow, 0, 0.06, 0.38));
  } else {
    // (the scanned gun didn't load) a plain stand-in of the right size
    const len = m === 'pistol' ? 0.2 : m === 'rifle' ? 1.1 : m === 'shotgun' ? 0.95 : 0.85;
    g.add(part(new THREE.BoxGeometry(0.035, 0.05, len), black, 0, 0.04, len / 2 - 0.12));
    g.add(part(new THREE.BoxGeometry(0.03, 0.11, 0.04), black, 0, -0.03, 0, 0.25));
  }
  return g;
}

function rocketMesh(): THREE.Object3D {
  const g = new THREE.Group();
  g.add(part(tube(0.04, 0.04, 0.5, 12), olive, 0, 0, -0.1));
  g.add(part(tube(0.055, 0.0, 0.22, 14), olive, 0, 0, 0.26));
  g.add(part(tube(0.06, 0.06, 0.08, 14), olive, 0, 0, 0.13));
  for (let k = 0; k < 4; k++) {
    const fin = part(new THREE.BoxGeometry(0.004, 0.1, 0.1), steel, 0, 0, -0.32);
    fin.rotation.z = (k / 4) * Math.PI * 2;
    g.add(fin);
  }
  return g;
}

function nadeMesh(): THREE.Object3D {
  const g = new THREE.Group();
  g.add(part(new THREE.SphereGeometry(0.06, 14, 10), olive, 0, 0, 0));
  g.add(part(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8), steel, 0, 0.065, 0));
  for (const o of g.children) (o as THREE.Mesh).castShadow = true;
  return g;
}

function boltMesh(): THREE.Object3D {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 4, 6), toneMapped: false }));
  m.frustumCulled = false;
  return m;
}

/** a little single-engined aeroplane in the colours of the shirt they were wearing */
function planeMesh(col: THREE.Color): { group: THREE.Group; prop: THREE.Object3D } {
  const paint = new THREE.MeshStandardMaterial({ color: col, metalness: 0.3, roughness: 0.35 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, metalness: 0.2, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1c2a38, metalness: 0.6, roughness: 0.08 });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.add(part(new THREE.CapsuleGeometry(0.32, 2.4, 6, 16).rotateX(Math.PI / 2), paint, 0, 0, 0));
  body.add(part(tube(0.3, 0.12, 0.9, 16), paint, 0, 0.04, -1.55));
  body.add(part(new THREE.SphereGeometry(0.28, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.9, 0.8, 1.7), glass, 0, 0.2, 0.35));
  body.add(part(new THREE.BoxGeometry(4.4, 0.07, 0.75), white, 0, 0.05, 0.25));
  body.add(part(new THREE.BoxGeometry(1.6, 0.05, 0.45), white, 0, 0.1, -1.85));
  body.add(part(new THREE.BoxGeometry(0.05, 0.6, 0.5), paint, 0, 0.38, -1.85));
  body.add(part(new THREE.BoxGeometry(4.42, 0.075, 0.12), paint, 0, 0.05, 0.56));
  body.add(part(new THREE.SphereGeometry(0.13, 12, 10), chrome, 0, 0, 1.55));
  // the wheels
  for (const x of [-0.5, 0.5]) body.add(part(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 12).rotateZ(Math.PI / 2), black, x, -0.48, 0.6));
  body.add(part(new THREE.BoxGeometry(1.0, 0.04, 0.06), steel, 0, -0.33, 0.6));
  const prop = new THREE.Group();
  prop.add(part(new THREE.BoxGeometry(0.08, 1.5, 0.03), black, 0, 0, 0));
  prop.position.set(0, 0, 1.64);
  body.add(prop);
  g.add(body);
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : 0));
  return { group: g, prop };
}

/** a firework rocket standing on its tail: striped tube, a cone, four fins */
function skyrocketMesh(col: THREE.Color): { group: THREE.Group; prop: null } {
  const paint = new THREE.MeshStandardMaterial({ color: col, metalness: 0.2, roughness: 0.45 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 });
  const g = new THREE.Group();
  for (let k = 0; k < 4; k++) g.add(part(new THREE.CylinderGeometry(0.28, 0.28, 0.45, 18), k % 2 ? white : paint, 0, 0.25 + k * 0.45, 0));
  g.add(part(new THREE.ConeGeometry(0.3, 0.8, 18), paint, 0, 2.43, 0));
  g.add(part(new THREE.CylinderGeometry(0.2, 0.26, 0.2, 14), steel, 0, -0.07, 0));
  for (let k = 0; k < 4; k++) {
    const fin = part(new THREE.BoxGeometry(0.04, 0.6, 0.5), paint, 0, 0.25, 0);
    fin.rotation.y = (k / 4) * Math.PI * 2;
    fin.translateZ(0.38);
    g.add(fin);
  }
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : 0));
  return { group: g, prop: null };
}
