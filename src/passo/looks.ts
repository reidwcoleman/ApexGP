import * as THREE from 'three';
import { U } from './lit';
import type { Pipeline } from './pipeline';
import type { Fx } from './fx';
/** weather and hour, as light: numbers a photographer would argue about */
export interface Look { id: string; name: string; sub: string; el: number; az: number; sun: [string, number]; zen: [string, number]; hor: [string, number]; gnd: [string, number]; fog: [string, number]; fd: number; cloud: number; wet: number; rain: number; night: number; ex: number; sat: number; lift: [number, number, number]; gain: [number, number, number]; mist: number; vig: number }
export const LOOKS: Look[] = [
  { id: 'schiarita', name: 'After the rain', sub: 'Soaked road, light breaking through', el: 40, az: 55, sun: ['#ffdcb0', 6.0], zen: ['#b4cbe4', 1.5], hor: ['#e2ebee', 1.7], gnd: ['#6a6a4c', .42], fog: ['#a9bec0', .74], fd: .0042, cloud: .74, wet: 1, rain: 0, night: 0, ex: 1.35, sat: 1.04, lift: [.004, .008, .010], gain: [1.03, 1.0, .95], mist: .8, vig: .42 },
  { id: 'pioggia', name: 'Rain', sub: 'Heavy cloud, standing water', el: 50, az: 40, sun: ['#cfd8e2', .25], zen: ['#a3b1bf', .95], hor: ['#c3ccd2', .95], gnd: ['#4b4e3c', .28], fog: ['#93a3a8', .50], fd: .0046, cloud: 1.0, wet: 1, rain: 1, night: 0, ex: 1.25, sat: .92, lift: [.004, .009, .012], gain: [1.0, 1.0, .97], mist: 1, vig: .42 },
  { id: 'tramonto', name: 'Last light', sub: 'Low sun down the valley', el: 13, az: 75, sun: ['#ff9a4a', 9.0], zen: ['#8fa6cf', .62], hor: ['#ffc794', 1.05], gnd: ['#5a4630', .26], fog: ['#d3a27c', .46], fd: .0027, cloud: .55, wet: .75, rain: 0, night: .25, ex: 1.12, sat: 1.06, lift: [.008, .005, .010], gain: [1.05, .99, .90], mist: .7, vig: .42 },
  { id: 'notte', name: 'Night', sub: 'Headlamps and wet tarmac', el: 35, az: -60, sun: ['#9db7e6', .20], zen: ['#2b3a55', .16], hor: ['#33435c', .16], gnd: ['#1a2020', .10], fog: ['#1d2836', .16], fd: .0036, cloud: .8, wet: 1, rain: .35, night: 1, ex: 1.7, sat: .95, lift: [.003, .006, .014], gain: [1.02, 1.0, 1.0], mist: .6, vig: .46 },
  { id: 'sereno', name: 'Clear morning', sub: 'Dry road, hard shadows', el: 48, az: 60, sun: ['#fff0d6', 8.5], zen: ['#6f9fdc', .95], hor: ['#cfe2f2', 1.15], gnd: ['#6a6844', .32], fog: ['#b3cbdd', .60], fd: .0012, cloud: .38, wet: 0, rain: 0, night: 0, ex: .86, sat: 1.06, lift: [.002, .004, .006], gain: [1.02, 1.0, .97], mist: .15, vig: .34 },
];
const set = (u: { value: THREE.Color }, [c, k]: [string, number]) => u.value.set(c).multiplyScalar(k);
export function applyLook(l: Look, p: Pipeline, fx: Fx, shadows: boolean) {
  const e = l.el * Math.PI / 180, a = l.az * Math.PI / 180; U.uSunD.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize(); set(U.uSunC, l.sun); set(U.uSkyZ, l.zen); set(U.uSkyH, l.hor); set(U.uGnd, l.gnd); set(U.uFogC, l.fog); U.uFog.value.set(l.fd, .010, 0, 0); U.uCloudK.value.set(l.cloud, 1, 0, 0); U.uWet.value = l.wet; U.uRain.value = l.rain; U.uNight.value = l.night; U.uShOn.value = shadows && l.sun[1] > .6 ? 1 : 0; p.exposure = l.ex; p.grade.sat = l.sat; p.grade.lift.set(...l.lift); p.grade.gain.set(...l.gain); p.grade.vig = l.vig; fx.u.uMist.value = l.mist; fx.mist.visible = l.mist > .02;
}
