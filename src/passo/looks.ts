import * as THREE from 'three';
import SKIES from './skies.json';
import { U } from './lit';
import type { Pipeline } from './pipeline';
import type { Fx } from './fx';
import { LEAN } from './lean';
/** weather and hour, as light: numbers a photographer would argue about */
type C = [string | number[], number];
export interface Look { id: string; name: string; sub: string; /** the photographed sky and how bright it is */ sky: string; sk: number; flood?: number; el: number; az: number; sun: C; zen: C; hor: C; gnd: C; fog: C; fd: number; cloud: number; wet: number; rain: number; night: number; ex: number; sat: number; lift: [number, number, number]; gain: [number, number, number]; mist: number; vig: number }
const S = SKIES as Record<string, { u: number; el: number; zen: number[]; hor: number[] }>;
/** light taken from the sky itself: only the sun, the ground's bounce and the lens are chosen */
const open = (id: string, name: string, sub: string, sky: string, sk: number, o: Partial<Look>): Look => ({ id, name, sub, sky, sk, el: Math.max(9, S[sky].el), az: 60, sun: ['#fff0da', 7.6], zen: [S[sky].zen, sk], hor: [S[sky].hor, sk], gnd: ['#6b6448', .42], fog: [S[sky].hor, sk * .62], fd: .0009, cloud: .5, wet: 0, rain: 0, night: 0, ex: .80, sat: 1.06, lift: [.002, .004, .006], gain: [1.02, 1.0, .97], mist: 0, vig: .30, ...o });
export const LOOKS: Look[] = [
  { id: 'schiarita', sky: 'cumulus', sk: 0.8, name: 'After the rain', sub: 'Soaked road, light breaking through', el: 40, az: 55, sun: ['#ffdcb0', 6.0], zen: ['#b4cbe4', 1.5], hor: ['#e2ebee', 1.7], gnd: ['#6a6a4c', .42], fog: ['#a9bec0', .74], fd: .0042, cloud: .74, wet: 1, rain: 0, night: 0, ex: 1.35, sat: 1.04, lift: [.004, .008, .010], gain: [1.03, 1.0, .95], mist: .8, vig: .42 },
  { id: 'pioggia', sky: 'storm', sk: 0.72, name: 'Rain', sub: 'Heavy cloud, standing water', el: 50, az: 40, sun: ['#cfd8e2', .25], zen: ['#a3b1bf', .95], hor: ['#c3ccd2', .95], gnd: ['#4b4e3c', .28], fog: ['#93a3a8', .50], fd: .0046, cloud: 1.0, wet: 1, rain: 1, night: 0, ex: 1.25, sat: .92, lift: [.004, .009, .012], gain: [1.0, 1.0, .97], mist: 1, vig: .42 },
  { id: 'tramonto', sky: 'gold', sk: 0.8, name: 'Last light', sub: 'Low sun down the valley', el: 13, az: 75, sun: ['#ffae66', 7.0], zen: ['#93add8', .95], hor: ['#ffdcb8', 1.15], gnd: ['#5c5140', .32], fog: ['#c9b3a3', .52], fd: .0030, cloud: .55, wet: .9, rain: 0, night: .25, ex: 1.2, sat: 1.0, lift: [.008, .005, .010], gain: [1.05, .99, .90], mist: .7, vig: .42 },
  { id: 'notte', sky: 'night', sk: 0.16, name: 'Night', sub: 'Headlamps and wet tarmac', el: 35, az: -60, sun: ['#9db7e6', .20], zen: ['#34486a', .30], hor: ['#3d5070', .30], gnd: ['#1a2020', .10], fog: ['#223044', .22], fd: .0036, cloud: .8, wet: 1, rain: .35, night: 1, ex: 1.7, sat: .95, lift: [.003, .006, .014], gain: [1.02, 1.0, 1.0], mist: .6, vig: .46 },
  { id: 'sereno', sky: 'clear', sk: 0.75, name: 'Clear morning', sub: 'Dry road, hard shadows', el: 48, az: 60, sun: ['#fff0d6', 8.5], zen: ['#6f9fdc', .95], hor: ['#cfe2f2', 1.15], gnd: ['#6a6844', .32], fog: ['#b3cbdd', .60], fd: .0012, cloud: .38, wet: 0, rain: 0, night: 0, ex: .86, sat: 1.06, lift: [.002, .004, .006], gain: [1.02, 1.0, .97], mist: .15, vig: .34 },
  open('estate', 'Clear day', 'High sun, dry road', 'clear', .72, { el: 46, fd: .00048 }),
  open('cumuli', 'Sunny spells', 'Big white clouds, dry road', 'cumulus', .80, { el: 48, az: 35, sun: ['#fff1de', 7.2], fd: .00055 }),
  open('dorato', 'Golden hour', 'Long shadows, warm light', 'gold', .95, { el: 17, az: 80, sun: ['#ffbe80', 8.2], ex: .98, fd: .0011, gain: [1.05, 1.0, .92], gnd: ['#6e5a3c', .36] }),
  open('crepuscolo', 'Sunset', 'The last of the sun', 'dusk', .62, { el: 11, az: 100, sun: ['#ff9f64', 5.2], night: .35, ex: 1.2, fd: .0014, lift: [.008, .005, .012], gain: [1.05, .98, .95] }),
  open('foschia', 'Morning mist', 'Damp road, sun coming through', 'morning', .72, { el: 15, az: 70, sun: ['#ffd9a8', 5.2], wet: .55, ex: 1.05, fd: .0046, mist: .55, gain: [1.04, 1.0, .95] }),
  open('coperto', 'Overcast', 'Flat light, dry road', 'grey', .86, { el: 50, sun: ['#e6ebf0', .55], ex: 1.12, sat: .98, fd: .0014 }),
  open('deserto', 'Desert afternoon', 'Hard light, heat on the road', 'desert', .72, { el: 26, az: 65, sun: ['#ffe2b6', 8.4], ex: .74, fd: .0010, gnd: ['#a07850', .55], gain: [1.04, 1.0, .93] }),
  open('riflettori', 'Floodlights', 'Night race under the lamps', 'night', .10, { el: 66, az: 20, sun: ['#eef2ff', 3.6], flood: 1, night: .55, ex: 1.45, fd: .0016, zen: [[.7, .85, 1.2], .16], hor: [[.8, .9, 1.1], .16], gnd: ['#5a5448', .20], fog: [[.5, .6, .9], .05], lift: [.002, .004, .010], vig: .40 }),
];
const set = (u: { value: THREE.Color }, [c, k]: C) => (typeof c === 'string' ? u.value.set(c) : u.value.setRGB(c[0], c[1], c[2])).multiplyScalar(k);
export function applyLook(l: Look, p: Pipeline, fx: Fx, shadows: boolean) {
  const e = l.el * Math.PI / 180, a = l.az * Math.PI / 180; U.uSunD.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize(); set(U.uSunC, l.sun); set(U.uSkyZ, l.zen); set(U.uSkyH, l.hor); set(U.uGnd, l.gnd); set(U.uFogC, l.fog); U.uFog.value.set(l.fd, .010, 0, 0); { const q = S[l.sky]; U.uCloudK.value.set(l.cloud, l.sk, q.u - ((Math.PI / 2 - a) / (2 * Math.PI) + .5), ['clear', 'desert', 'cumulus'].includes(l.sky) && !l.flood ? 1 : 0); } U.uFlood.value = l.flood ?? 0; U.uWet.value = l.wet; U.uRain.value = l.rain; U.uNight.value = l.night; U.uShOn.value = shadows && l.sun[1] > .6 ? 1 : 0; p.exposure = l.ex; p.grade.sat = l.sat; p.grade.lift.set(...l.lift); p.grade.gain.set(...l.gain); p.grade.vig = l.vig; p.air = [l.sun[1] > .6 ? Math.min(.012, l.fd * 1.1 + .0006 + l.mist * .0022) : 0, l.night > .3 && !l.flood ? .0010 + .0016 * l.mist + .0010 * l.rain : 0, 85]; fx.u.uMist.value = l.mist; fx.mist.visible = !LEAN && l.mist > .02;
}
