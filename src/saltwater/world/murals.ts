import * as THREE from 'three';
import { LITE } from '../lite/lite';

/** Painted things, drawn once on a canvas: the murals on the side walls, beach towels, the banner behind the plane. */

export const MURALS = LITE ? 4 : 9;
const INK = '#14213d';
const PAL = [
  ['#ff5d8f', '#ffb703', '#219ebc', '#8ecae6', '#fb8500'], ['#06d6a0', '#118ab2', '#ffd166', '#ef476f', '#f8f1e5'], ['#f72585', '#7209b7', '#3a0ca3', '#4cc9f0', '#ffd6e0'], ['#ff9f1c', '#2ec4b6', '#cbf3f0', '#e71d36', '#fdfffc'],
  ['#ffafcc', '#bde0fe', '#a2d2ff', '#ff7096', '#fff1e6'], ['#f4a261', '#e76f51', '#2a9d8f', '#264653', '#e9c46a'], ['#00bbf9', '#fee440', '#f15bb5', '#9b5de5', '#00f5d4'], ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#fff8e7'], ['#ffcdb2', '#e5989b', '#6d6875', '#b5838d', '#fff3ea'],
];
type C = CanvasRenderingContext2D;
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const canvas = (w: number, h: number): [HTMLCanvasElement, C] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; };

function palm(x: C, px: number, py: number, h: number, col: string, lean = 0.2) {
  x.strokeStyle = col;
  x.fillStyle = col;
  x.lineCap = 'round';
  x.lineWidth = h * 0.06;
  x.beginPath();
  x.moveTo(px, py);
  x.quadraticCurveTo(px + h * lean * 0.2, py - h * 0.6, px + h * lean, py - h);
  x.stroke();
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 0.98 + (i / 8) * Math.PI * 0.96 + (i === 4 ? 0.12 : 0), L = h * (0.5 + (i % 2) * 0.1), tx = px + h * lean, ty = py - h;
    x.beginPath();
    x.moveTo(tx, ty);
    x.quadraticCurveTo(tx + Math.cos(a) * L * 0.6, ty + Math.sin(a) * L * 0.75, tx + Math.cos(a) * L, ty + Math.sin(a) * L * 0.35 + h * 0.2);
    x.quadraticCurveTo(tx + Math.cos(a) * L * 0.5, ty + Math.sin(a) * L * 0.4 + h * 0.02, tx, ty);
    x.fill();
  }
}
function flamingo(x: C, px: number, py: number, s: number, col: string, dark: string) {
  x.save();
  x.translate(px, py);
  x.scale(s, s);
  x.strokeStyle = dark;
  x.lineWidth = 5;
  x.lineCap = 'round';
  x.beginPath();
  x.moveTo(0, 0);
  x.lineTo(2, 150);
  x.moveTo(14, 0);
  x.lineTo(40, 66);
  x.lineTo(8, 88);
  x.stroke();
  x.fillStyle = col;
  x.beginPath();
  x.ellipse(0, -18, 62, 36, -0.22, 0, 7);
  x.fill();
  x.beginPath();
  x.moveTo(-40, -26);
  x.quadraticCurveTo(-96, -14, -104, 22);
  x.quadraticCurveTo(-60, 12, -30, 6);
  x.fill();
  x.strokeStyle = col;
  x.lineWidth = 17;
  x.beginPath();
  x.moveTo(46, -34);
  x.bezierCurveTo(110, -70, 10, -116, 60, -160);
  x.stroke();
  x.beginPath();
  x.ellipse(66, -166, 19, 14, 0.3, 0, 7);
  x.fill();
  x.fillStyle = INK;
  x.beginPath();
  x.moveTo(80, -172);
  x.quadraticCurveTo(112, -160, 98, -130);
  x.quadraticCurveTo(92, -150, 78, -156);
  x.fill();
  x.beginPath();
  x.arc(66, -169, 3, 0, 7);
  x.fill();
  x.restore();
}
const words = (x: C, t: string, px: number, py: number, size: number, fill: string, edge: string, max = 900) => {
  x.font = `900 ${size}px 'Bungee', 'Barlow Condensed', Impact, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  x.strokeStyle = edge;
  x.lineWidth = size * 0.2;
  x.strokeText(t, px, py, max);
  x.fillStyle = fill;
  x.fillText(t, px, py, max);
};

const made = new Map<number, THREE.Texture>();
export function mural(k: number): THREE.Texture {
  let t = made.get(k);
  if (t) return t;
  const W = 1024, H = 512, [c, x] = canvas(W, H), p = PAL[k % PAL.length];
  x.fillStyle = p[4];
  x.fillRect(0, 0, W, H);
  if (k === 0) {
    // a striped sun going down behind palms
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#3a0ca3'); g.addColorStop(0.55, '#ff5d8f'); g.addColorStop(1, '#ffb703');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    x.fillStyle = '#ffe66d';
    x.beginPath(); x.arc(W / 2, 290, 178, 0, 7); x.fill();
    x.fillStyle = '#ff5d8f';
    for (let i = 0; i < 6; i++) x.fillRect(W / 2 - 190, 300 + i * 28, 380, 6 + i * 2.6);
    for (const [a, h, l] of [[90, 330, 0.16], [230, 250, -0.18], [820, 300, 0.2], [950, 380, -0.16]]) palm(x, a, H, h, '#10002b', l);
  } else if (k === 1) {
    for (let i = 0; i < 9; i++) { x.fillStyle = p[i % 4]; x.beginPath(); x.moveTo(0, 120 + i * 46); for (let q = 0; q <= W; q += 16) x.lineTo(q, 120 + i * 46 + Math.sin(q * 0.011 + i * 0.9) * 34); x.lineTo(W, H); x.lineTo(0, H); x.fill(); }
    words(x, 'CORAL BAY', W / 2, 96, 120, '#fff', INK);
  } else if (k === 2) {
    x.fillStyle = p[3]; x.fillRect(0, 0, W, H);
    x.fillStyle = p[2]; x.beginPath(); x.arc(720, 260, 210, 0, 7); x.fill();
    flamingo(x, 250, 330, 1.3, '#ff5d8f', INK); flamingo(x, 520, 356, 1.02, '#ff8fab', INK); flamingo(x, 800, 320, 1.35, '#ff5d8f', INK);
    x.fillStyle = p[1]; x.fillRect(0, 490, W, 22);
  } else if (k === 3) {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) { x.fillStyle = p[(i * 3 + j * 5 + ((i * j) % 3)) % 5]; x.fillRect(i * 64, j * 64, 64, 64); x.fillStyle = p[(i + j * 2 + 1) % 5]; x.beginPath(); const q = (i * 7 + j * 3) % 4; x.moveTo(i * 64 + (q & 1 ? 64 : 0), j * 64 + (q & 2 ? 64 : 0)); x.arc(i * 64 + (q & 1 ? 64 : 0), j * 64 + (q & 2 ? 64 : 0), 64, 0, 7); x.save(); x.beginPath(); x.rect(i * 64, j * 64, 64, 64); x.clip(); x.beginPath(); x.arc(i * 64 + (q & 1 ? 64 : 0), j * 64 + (q & 2 ? 64 : 0), 62, 0, 7); x.fill(); x.restore(); }
  } else if (k === 4) {
    x.fillStyle = '#ff7096'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 24; i++) { x.fillStyle = i % 2 ? '#ffb3c6' : '#ff7096'; x.beginPath(); x.moveTo(W / 2, H); const a = Math.PI + (i / 24) * Math.PI, b = Math.PI + ((i + 1) / 24) * Math.PI; x.lineTo(W / 2 + Math.cos(a) * 1200, H + Math.sin(a) * 1200); x.lineTo(W / 2 + Math.cos(b) * 1200, H + Math.sin(b) * 1200); x.fill(); }
    words(x, 'STAY SALTY', W / 2, H / 2 + 10, 150, '#fff', INK);
  } else if (k === 5) {
    // oranges and leaves
    x.fillStyle = '#264653'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { const a = (i * 197) % W, b = (i * 131) % H, r = 34 + ((i * 37) % 34); x.fillStyle = '#2a9d8f'; for (const s of [-0.9, 0.5]) { x.beginPath(); x.ellipse(a + Math.cos(s) * r * 1.3, b + Math.sin(s) * r * 1.3, r * 0.95, r * 0.36, s, 0, 7); x.fill(); } x.fillStyle = i % 3 ? '#f4a261' : '#e9c46a'; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.arc(a - r * 0.3, b - r * 0.35, r * 0.26, 0, 7); x.fill(); }
  } else if (k === 6) {
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#f15bb5'); g.addColorStop(0.5, '#9b5de5'); g.addColorStop(1, '#00bbf9'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    words(x, 'MAMBO', W / 2, 170, 190, '#fee440', INK); words(x, 'MANGO · MAR', W / 2, 370, 120, '#fff', INK);
  } else if (k === 7) {
    // fish, all going the same way but one
    x.fillStyle = '#1982c4'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 34; i++) { const a = ((i * 151) % (W + 80)) - 40, b = 40 + ((i * 89) % (H - 70)), s = 24 + (i % 5) * 7, f = i === 17 ? -1 : 1; x.fillStyle = i === 17 ? '#ffca3a' : ['#ff595e', '#8ac926', '#fff8e7'][i % 3]; x.beginPath(); x.ellipse(a, b, s * 1.5, s * 0.8, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(a - f * s * 1.2, b); x.lineTo(a - f * s * 2.3, b - s * 0.8); x.lineTo(a - f * s * 2.3, b + s * 0.8); x.fill(); x.fillStyle = INK; x.beginPath(); x.arc(a + f * s * 0.85, b - s * 0.15, s * 0.13, 0, 7); x.fill(); }
  } else {
    // a pelican with opinions
    x.fillStyle = '#ffcdb2'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#e5989b'; x.beginPath(); x.arc(300, 270, 230, 0, 7); x.fill();
    x.fillStyle = '#fff3ea'; x.beginPath(); x.ellipse(250, 450, 190, 150, 0, 0, 7); x.fill(); x.lineWidth = 92; x.strokeStyle = '#fff3ea'; x.lineCap = 'round'; x.beginPath(); x.moveTo(270, 380); x.bezierCurveTo(380, 280, 210, 220, 300, 130); x.stroke();
    x.fillStyle = '#ff9f1c'; x.beginPath(); x.moveTo(320, 96); x.lineTo(620, 250); x.quadraticCurveTo(450, 330, 318, 170); x.fill();
    x.fillStyle = INK; x.beginPath(); x.arc(312, 108, 12, 0, 7); x.fill();
    words(x, 'NO', 800, 160, 170, '#6d6875', '#fff3ea', 380); words(x, 'PASA NADA', 800, 330, 90, '#6d6875', '#fff3ea', 400);
  }
  // a few summers of sun and rain
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${i % 2 ? '255,250,240' : '30,24,20'},${0.02 + (i % 7) * 0.006})`; x.fillRect((i * 733) % W, (i * 419) % H, 3 + (i % 23), 1 + (i % 5) * 3); }
  t = tex(c);
  made.set(k, t);
  return t;
}

export function towel(k: number): THREE.Texture {
  const [c, x] = canvas(64, 128);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 64, 128);
  x.fillStyle = 'rgba(40,40,60,.55)';
  if (k === 0) for (let i = 0; i < 8; i++) x.fillRect(0, i * 16, 64, 7);
  else if (k === 1) for (let i = 0; i < 5; i++) x.fillRect(i * 13 + 2, 0, 5, 128);
  else if (k === 2) { x.fillRect(6, 8, 52, 112); x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 64, 18, 0, 7); x.fill(); } else { x.fillRect(0, 0, 64, 14); x.fillRect(0, 114, 64, 14); }
  return tex(c);
}

export function banner(): THREE.Texture {
  const [c, x] = canvas(1024, 134);
  x.fillStyle = '#fffaf0';
  x.fillRect(0, 0, 1024, 134);
  x.fillStyle = '#d8262f';
  x.fillRect(0, 0, 22, 134);
  x.font = `900 92px 'Barlow Condensed', Impact, sans-serif`;
  x.textBaseline = 'middle';
  x.textAlign = 'center';
  x.fillText('SANDBAR SESSIONS · TONIGHT', 522, 72, 960);
  return tex(c);
}
