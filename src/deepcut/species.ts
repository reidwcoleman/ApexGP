// Deep Cut's catches. Every rarity has four species; which one an answer hooks is fixed by the prompt and
// the answer, so the same answer always brings up the same fish. One drawing routine paints them on the
// sea canvas and (rendered once to small images) everywhere in the page.
import type { TierId } from './rarity.ts';

export interface Rarity { id: TierId; name: string; color: string; ink: string; emoji: string; line: string }
export const RARITY: Record<TierId, Rarity> = {
  pebble: { id: 'pebble', name: 'Common', color: '#9c8f80', ink: '#3b3129', emoji: '🥾', line: 'Everybody reels that one in.' },
  copper: { id: 'copper', name: 'Uncommon', color: '#4cb963', ink: '#0f3d1a', emoji: '🐟', line: 'A decent little catch.' },
  silver: { id: 'silver', name: 'Rare', color: '#3d8bf2', ink: '#0b2b57', emoji: '🐠', line: 'Nice! Not many say that.' },
  gold: { id: 'gold', name: 'Epic', color: '#a45cf2', ink: '#2c0f52', emoji: '🦈', line: 'Huge catch! That is a deep cut.' },
  emerald: { id: 'emerald', name: 'Legendary', color: '#f5a524', ink: '#4a2c00', emoji: '🐙', line: 'Hardly anyone thinks of that!' },
  diamond: { id: 'diamond', name: 'Mythic', color: '#ff4f9e', ink: '#4d0b2b', emoji: '🐉', line: 'Nobody says that. A legend of the deep!' },
};
export const RARITY_ORDER: TierId[] = ['pebble', 'copper', 'silver', 'gold', 'emerald', 'diamond'];

export interface Species { id: string; name: string; tier: TierId; draw: (g: CanvasRenderingContext2D, s: number, t: number) => void }

// ---- painting helpers ---------------------------------------------------------------------------------
const INK = '#10223b';
function eye(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.lineWidth = Math.max(1, r * 0.25); g.strokeStyle = INK; g.stroke();
  g.fillStyle = INK; g.beginPath(); g.arc(x - r * 0.18, y, r * 0.55, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.25, r * 0.2, 0, Math.PI * 2); g.fill();
}
function outline(g: CanvasRenderingContext2D, s: number) { g.lineWidth = Math.max(1.5, s * 0.09); g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke(); }
/** a classic fish facing left: body ellipse, tail, fins; returns nothing */
function fishBody(g: CanvasRenderingContext2D, s: number, t: number, o: { len: number; hgt: number; body: string; belly: string; fin: string; tail?: 'fork' | 'round' | 'moon'; stripes?: string; spots?: string; dorsal?: number }) {
  const L = s * o.len, H = s * o.hgt, wag = Math.sin(t * 9) * 0.22;
  // tail
  g.save(); g.translate(L * 0.92, 0); g.rotate(wag);
  g.fillStyle = o.fin; g.beginPath();
  if (o.tail === 'round') { g.ellipse(H * 0.45, 0, H * 0.55, H * 0.6, 0, 0, Math.PI * 2); }
  else if (o.tail === 'moon') { g.moveTo(0, 0); g.quadraticCurveTo(H * 0.5, -H * 0.2, H * 0.9, -H * 1.05); g.quadraticCurveTo(H * 0.55, 0, H * 0.9, H * 1.05); g.quadraticCurveTo(H * 0.5, H * 0.2, 0, 0); }
  else { g.moveTo(0, 0); g.lineTo(H * 0.85, -H * 0.75); g.lineTo(H * 0.55, 0); g.lineTo(H * 0.85, H * 0.75); g.closePath(); }
  g.fill(); outline(g, s); g.restore();
  // dorsal fin
  g.fillStyle = o.fin; g.beginPath(); g.moveTo(-L * 0.25, -H * 0.85); g.quadraticCurveTo(L * 0.1, -H * (1.3 + (o.dorsal ?? 0)), L * 0.45, -H * 0.75); g.closePath(); g.fill(); outline(g, s);
  // body
  g.beginPath(); g.ellipse(0, 0, L, H, 0, 0, Math.PI * 2);
  const gr = g.createLinearGradient(0, -H, 0, H); gr.addColorStop(0, o.body); gr.addColorStop(0.62, o.body); gr.addColorStop(1, o.belly);
  g.fillStyle = gr; g.fill();
  g.save(); g.clip();
  if (o.stripes) { g.fillStyle = o.stripes; for (const x of [-0.45, 0.1, 0.6]) { g.beginPath(); g.ellipse(L * x, 0, L * 0.12, H * 1.2, 0, 0, Math.PI * 2); g.fill(); } }
  if (o.spots) { g.fillStyle = o.spots; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(L * (-0.5 + (i % 4) * 0.35), H * (-0.35 + (i % 2) * 0.45), H * 0.13, 0, Math.PI * 2); g.fill(); } }
  g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.ellipse(-L * 0.15, -H * 0.45, L * 0.55, H * 0.2, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  g.beginPath(); g.ellipse(0, 0, L, H, 0, 0, Math.PI * 2); outline(g, s);
  // side fin
  g.save(); g.translate(-L * 0.15, H * 0.25); g.rotate(0.5 + Math.sin(t * 7) * 0.25);
  g.fillStyle = o.fin; g.beginPath(); g.ellipse(H * 0.3, 0, H * 0.38, H * 0.18, 0, 0, Math.PI * 2); g.fill(); outline(g, s * 0.7); g.restore();
  eye(g, -L * 0.62, -H * 0.15, Math.max(2, H * 0.24));
  // smile
  g.strokeStyle = INK; g.lineWidth = Math.max(1.2, s * 0.06); g.lineCap = 'round';
  g.beginPath(); g.arc(-L * 0.86, H * 0.15, H * 0.16, 0.2, 1.6); g.stroke();
}
function glow(g: CanvasRenderingContext2D, r: number, col: string) {
  const gl = g.createRadialGradient(0, 0, 0, 0, 0, r);
  gl.addColorStop(0, col + 'aa'); gl.addColorStop(1, col + '00');
  g.fillStyle = gl; g.fillRect(-r, -r, r * 2, r * 2);
}

export const SPECIES: Species[] = [
  // ---- Common: junk off the bottom
  { id: 'boot', name: 'Old Boot', tier: 'pebble', draw: (g, s) => {
    g.beginPath(); g.moveTo(-s * 0.55, -s * 0.95); g.lineTo(s * 0.15, -s * 0.95); g.lineTo(s * 0.2, s * 0.05); g.lineTo(s * 1.0, s * 0.25); g.quadraticCurveTo(s * 1.25, s * 0.75, s * 0.85, s * 0.75); g.lineTo(-s * 0.65, s * 0.75); g.closePath();
    g.fillStyle = '#8a6243'; g.fill(); outline(g, s);
    g.fillStyle = '#5a3f2a'; g.fillRect(-s * 0.68, s * 0.55, s * 1.75, s * 0.22);
    g.strokeStyle = '#f2dfb8'; g.lineWidth = s * 0.07; g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(-s * 0.35, -s * 0.6 + i * s * 0.28); g.lineTo(-s * 0.02, -s * 0.5 + i * s * 0.28); } g.stroke();
    g.fillStyle = '#4fae5a'; g.beginPath(); g.ellipse(-s * 0.25, -s * 1.02, s * 0.38, s * 0.12, -0.4, 0, Math.PI * 2); g.fill();
  } },
  { id: 'can', name: 'Tin Can', tier: 'pebble', draw: (g, s) => {
    g.fillStyle = '#c9ced8'; g.beginPath(); g.roundRect(-s * 0.55, -s * 0.8, s * 1.1, s * 1.6, s * 0.12); g.fill(); outline(g, s);
    g.fillStyle = '#e8553e'; g.fillRect(-s * 0.55, -s * 0.35, s * 1.1, s * 0.7); g.strokeStyle = INK; g.lineWidth = s * 0.06; g.strokeRect(-s * 0.55, -s * 0.35, s * 1.1, s * 0.7);
    g.fillStyle = '#fff'; g.font = `700 ${s * 0.36}px Fredoka, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BEANS', 0, 0);
    g.fillStyle = '#9aa1ad'; g.beginPath(); g.ellipse(0, -s * 0.8, s * 0.55, s * 0.14, 0, 0, Math.PI * 2); g.fill(); outline(g, s * 0.6);
  } },
  { id: 'duck', name: 'Rubber Duck', tier: 'pebble', draw: (g, s, t) => {
    g.rotate(Math.sin(t * 2) * 0.08);
    g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(s * 0.1, s * 0.25, s * 0.85, s * 0.55, 0, 0, Math.PI * 2); g.fill(); outline(g, s);
    g.beginPath(); g.arc(-s * 0.4, -s * 0.4, s * 0.45, 0, Math.PI * 2); g.fill(); outline(g, s);
    g.fillStyle = '#ff8a2a'; g.beginPath(); g.ellipse(-s * 0.92, -s * 0.3, s * 0.25, s * 0.12, 0.2, 0, Math.PI * 2); g.fill(); outline(g, s * 0.6);
    eye(g, -s * 0.55, -s * 0.5, s * 0.1);
  } },
  { id: 'tire', name: 'Old Tire', tier: 'pebble', draw: (g, s) => {
    g.fillStyle = '#3a3f4a'; g.beginPath(); g.arc(0, 0, s * 0.95, 0, Math.PI * 2); g.fill(); outline(g, s);
    g.fillStyle = '#10223b'; g.beginPath(); g.arc(0, 0, s * 0.45, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5b6170'; g.lineWidth = s * 0.08; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6); g.lineTo(Math.cos(a) * s * 0.85, Math.sin(a) * s * 0.85); g.stroke(); }
    g.fillStyle = '#4fae5a'; g.beginPath(); g.ellipse(s * 0.5, -s * 0.7, s * 0.3, s * 0.1, 0.6, 0, Math.PI * 2); g.fill();
  } },
  // ---- Uncommon
  { id: 'sardine', name: 'Sardine', tier: 'copper', draw: (g, s, t) => fishBody(g, s, t, { len: 1.15, hgt: 0.38, body: '#6f95b8', belly: '#e6eef5', fin: '#88a9c6' }) },
  { id: 'perch', name: 'Perch', tier: 'copper', draw: (g, s, t) => fishBody(g, s, t, { len: 1.0, hgt: 0.5, body: '#9dbb4a', belly: '#f2f0c9', fin: '#ff8a3d', stripes: 'rgba(30,60,20,0.35)', dorsal: 0.2 }) },
  { id: 'minnow', name: 'Minnow', tier: 'copper', draw: (g, s, t) => fishBody(g, s * 0.85, t, { len: 1.1, hgt: 0.36, body: '#b5a27a', belly: '#f4ecd8', fin: '#c9b48a' }) },
  { id: 'goldfish', name: 'Goldfish', tier: 'copper', draw: (g, s, t) => fishBody(g, s, t, { len: 0.85, hgt: 0.6, body: '#ff9a2e', belly: '#ffe0a8', fin: '#ffb766', tail: 'round', dorsal: 0.3 }) },
  // ---- Rare
  { id: 'clownfish', name: 'Clownfish', tier: 'silver', draw: (g, s, t) => fishBody(g, s, t, { len: 0.95, hgt: 0.58, body: '#ff7a1a', belly: '#ff9d4d', fin: '#ff7a1a', stripes: '#ffffff', tail: 'round' }) },
  { id: 'puffer', name: 'Pufferfish', tier: 'silver', draw: (g, s, t) => {
    const p = 1 + Math.sin(t * 3) * 0.06;
    g.save(); g.translate(s * 0.85, 0); g.rotate(Math.sin(t * 9) * 0.2); g.fillStyle = '#e8c35a'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.5, -s * 0.4); g.lineTo(s * 0.5, s * 0.4); g.fill(); outline(g, s); g.restore();
    g.fillStyle = '#e8c35a'; g.beginPath(); g.arc(0, 0, s * 0.85 * p, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(0, s * 0.25, s * 0.6 * p, 0, Math.PI); g.fill();
    g.beginPath(); g.arc(0, 0, s * 0.85 * p, 0, Math.PI * 2); outline(g, s);
    g.strokeStyle = INK; g.lineWidth = s * 0.06; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.85 * p, Math.sin(a) * s * 0.85 * p); g.lineTo(Math.cos(a) * s * 1.05 * p, Math.sin(a) * s * 1.05 * p); g.stroke(); }
    g.fillStyle = '#8a6a2a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(s * (-0.1 + (i % 3) * 0.25), s * (-0.45 + (i % 2) * 0.2), s * 0.07, 0, Math.PI * 2); g.fill(); }
    eye(g, -s * 0.45, -s * 0.2, s * 0.2);
    g.fillStyle = '#ff7a8a'; g.beginPath(); g.ellipse(-s * 0.8, s * 0.12, s * 0.1, s * 0.08, 0, 0, Math.PI * 2); g.fill();
  } },
  { id: 'angelfish', name: 'Angelfish', tier: 'silver', draw: (g, s, t) => {
    g.fillStyle = '#ffd24a';
    g.beginPath(); g.moveTo(-s * 0.2, -s * 0.5); g.quadraticCurveTo(s * 0.3, -s * 1.5, s * 0.6, -s * 1.3); g.lineTo(s * 0.3, -s * 0.3); g.closePath(); g.fill(); outline(g, s);
    g.beginPath(); g.moveTo(-s * 0.2, s * 0.5); g.quadraticCurveTo(s * 0.3, s * 1.5, s * 0.6, s * 1.3); g.lineTo(s * 0.3, s * 0.3); g.closePath(); g.fill(); outline(g, s);
    fishBody(g, s, t, { len: 0.8, hgt: 0.7, body: '#3db4e8', belly: '#a9e6ff', fin: '#ffd24a', stripes: 'rgba(16,34,59,0.55)', tail: 'round' });
  } },
  { id: 'parrotfish', name: 'Parrotfish', tier: 'silver', draw: (g, s, t) => fishBody(g, s, t, { len: 1.1, hgt: 0.55, body: '#26c4a3', belly: '#ffb0d6', fin: '#ff6fae', spots: 'rgba(255,240,120,0.7)', tail: 'moon' }) },
  // ---- Epic
  { id: 'swordfish', name: 'Swordfish', tier: 'gold', draw: (g, s, t) => {
    g.strokeStyle = INK; g.lineWidth = s * 0.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 1.3, -s * 0.05); g.lineTo(-s * 2.3, -s * 0.1); g.stroke();
    g.strokeStyle = '#8fb0e0'; g.lineWidth = s * 0.09; g.stroke();
    fishBody(g, s, t, { len: 1.35, hgt: 0.42, body: '#3f6fd6', belly: '#d6e4ff', fin: '#2a4fa8', tail: 'moon', dorsal: 0.8 });
  } },
  { id: 'tuna', name: 'Bluefin Tuna', tier: 'gold', draw: (g, s, t) => fishBody(g, s, t, { len: 1.3, hgt: 0.6, body: '#284a8a', belly: '#e9edf5', fin: '#ffd23f', tail: 'moon', dorsal: 0.2 }) },
  { id: 'hammerhead', name: 'Hammerhead', tier: 'gold', draw: (g, s, t) => {
    const wag = Math.sin(t * 7) * 0.2;
    g.save(); g.translate(s * 1.2, 0); g.rotate(wag); g.fillStyle = '#7f93a6'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.7, -s * 0.8); g.lineTo(s * 0.45, 0); g.lineTo(s * 0.6, s * 0.4); g.closePath(); g.fill(); outline(g, s); g.restore();
    g.fillStyle = '#7f93a6'; g.beginPath(); g.moveTo(-s * 0.2, -s * 0.35); g.lineTo(s * 0.1, -s * 1.1); g.lineTo(s * 0.4, -s * 0.3); g.fill(); outline(g, s);
    g.beginPath(); g.ellipse(0, 0, s * 1.3, s * 0.42, 0, 0, Math.PI * 2); g.fillStyle = '#8ea2b5'; g.fill(); outline(g, s);
    g.fillStyle = '#e6edf2'; g.beginPath(); g.ellipse(-s * 0.1, s * 0.18, s * 1.0, s * 0.18, 0, 0, Math.PI); g.fill();
    g.fillStyle = '#8ea2b5'; g.beginPath(); g.roundRect(-s * 1.65, -s * 0.6, s * 0.4, s * 1.2, s * 0.18); g.fill(); outline(g, s);
    eye(g, -s * 1.45, -s * 0.5, s * 0.13); eye(g, -s * 1.45, s * 0.5, s * 0.13);
  } },
  { id: 'marlin', name: 'Blue Marlin', tier: 'gold', draw: (g, s, t) => {
    g.strokeStyle = INK; g.lineWidth = s * 0.16; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 1.2, s * 0.05); g.lineTo(-s * 2.1, s * 0.1); g.stroke();
    fishBody(g, s, t, { len: 1.3, hgt: 0.48, body: '#1f4fa8', belly: '#cfe0ff', fin: '#1c3a7a', tail: 'moon', dorsal: 1.2, stripes: 'rgba(120,200,255,0.35)' });
  } },
  // ---- Legendary
  { id: 'angler', name: 'Anglerfish', tier: 'emerald', draw: (g, s, t) => {
    g.save(); g.translate(-s * 1.35, -s * 1.25); glow(g, s * 1.1, '#9fffe0'); g.restore();
    g.save(); g.translate(s * 0.85, 0); g.rotate(Math.sin(t * 8) * 0.2); g.fillStyle = '#3a5560'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.6, -s * 0.55); g.lineTo(s * 0.6, s * 0.55); g.fill(); outline(g, s); g.restore();
    g.fillStyle = '#3a5560'; g.beginPath(); g.arc(0, 0, s * 0.95, 0, Math.PI * 2); g.fill(); outline(g, s);
    g.fillStyle = '#0d1a1f'; g.beginPath(); g.moveTo(-s * 0.95, -s * 0.05); g.quadraticCurveTo(-s * 0.2, s * 0.15, -s * 0.15, s * 0.3); g.quadraticCurveTo(-s * 0.5, s * 0.8, -s * 0.85, s * 0.45); g.fill();
    g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const x = -s * 0.9 + i * s * 0.16, y = s * (0.0 + i * 0.07); g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 0.06, y + s * 0.2); g.lineTo(x + s * 0.12, y + s * 0.02); g.fill(); }
    g.strokeStyle = '#3a5560'; g.lineWidth = s * 0.1; g.beginPath(); g.moveTo(-s * 0.3, -s * 0.85); g.quadraticCurveTo(-s * 1.1, -s * 1.9, -s * 1.35, -s * 1.25); g.stroke();
    g.fillStyle = '#d8fff4'; g.beginPath(); g.arc(-s * 1.35, -s * 1.25, s * (0.2 + Math.sin(t * 6) * 0.04), 0, Math.PI * 2); g.fill();
    eye(g, -s * 0.35, -s * 0.4, s * 0.22);
  } },
  { id: 'squid', name: 'Giant Squid', tier: 'emerald', draw: (g, s, t) => {
    g.rotate(-Math.PI / 2);
    g.strokeStyle = '#c9465a'; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) { g.lineWidth = s * (i < 2 ? 0.14 : 0.2); g.beginPath(); g.moveTo(-s * 0.1, (i - 3.5) * s * 0.09); for (let k = 1; k <= 8; k++) g.lineTo(-s * 0.1 - k * s * (i < 2 ? 0.27 : 0.2), (i - 3.5) * s * 0.12 + Math.sin(t * 4 + k * 0.7 + i) * s * 0.12 * k * 0.3); g.stroke(); }
    g.fillStyle = '#e05a6e'; g.beginPath(); g.moveTo(-s * 0.1, -s * 0.5); g.quadraticCurveTo(s * 1.3, -s * 0.5, s * 1.6, 0); g.quadraticCurveTo(s * 1.3, s * 0.5, -s * 0.1, s * 0.5); g.closePath(); g.fill(); outline(g, s);
    g.fillStyle = '#c9465a'; g.beginPath(); g.moveTo(s * 1.2, -s * 0.35); g.lineTo(s * 1.75, -s * 0.75); g.lineTo(s * 1.55, 0); g.lineTo(s * 1.75, s * 0.75); g.lineTo(s * 1.2, s * 0.35); g.fill(); outline(g, s * 0.8);
    eye(g, s * 0.15, -s * 0.25, s * 0.18); eye(g, s * 0.15, s * 0.25, s * 0.18);
  } },
  { id: 'oarfish', name: 'Oarfish', tier: 'emerald', draw: (g, s, t) => {
    g.lineCap = 'round';
    const pts: [number, number][] = [];
    for (let i = 0; i <= 16; i++) pts.push([-s * 1.4 + i * s * 0.2, Math.sin(t * 3 + i * 0.6) * s * 0.25 * (i / 16)]);
    g.strokeStyle = '#ff3d3d'; g.lineWidth = s * 0.5; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y - s * 0.2) : g.moveTo(x, y - s * 0.2))); g.stroke();
    g.strokeStyle = INK; g.lineWidth = s * 0.5; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    g.strokeStyle = '#d8e2ec'; g.lineWidth = s * 0.36; g.stroke();
    g.fillStyle = '#ff3d3d'; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(-s * 1.45, -s * 0.35 - i * s * 0.18, s * 0.12, s * 0.28, -0.5 - i * 0.2, 0, Math.PI * 2); g.fill(); }
    eye(g, -s * 1.38, -s * 0.02, s * 0.12);
  } },
  { id: 'coelacanth', name: 'Coelacanth', tier: 'emerald', draw: (g, s, t) => fishBody(g, s, t, { len: 1.25, hgt: 0.62, body: '#3d4f7a', belly: '#8a9cc4', fin: '#2d3b5e', spots: 'rgba(240,245,255,0.6)', tail: 'round', dorsal: 0.3 }) },
  // ---- Mythic
  { id: 'leviathan', name: 'Leviathan', tier: 'diamond', draw: (g, s, t) => {
    glow(g, s * 2.6, '#8fe6ff'); g.lineCap = 'round';
    const pts: [number, number][] = []; for (let i = 0; i <= 18; i++) pts.push([-s * 1.2 + i * s * 0.2, Math.sin(t * 3 + i * 0.5) * s * 0.55 * (i / 18)]);
    g.strokeStyle = INK; g.lineWidth = s * 0.75; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    g.strokeStyle = '#2a7fb4'; g.lineWidth = s * 0.58; g.stroke();
    g.strokeStyle = '#a8f0ff'; g.lineWidth = s * 0.16; g.stroke();
    g.fillStyle = '#2a7fb4'; g.beginPath(); g.ellipse(-s * 1.3, 0, s * 0.72, s * 0.5, 0, 0, Math.PI * 2); g.fill(); outline(g, s);
    g.fillStyle = '#ff8fd0'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-s * 1.45 + i * s * 0.26, -s * 0.42); g.lineTo(-s * 1.3 + i * s * 0.26, -s * 0.95); g.lineTo(-s * 1.15 + i * s * 0.26, -s * 0.38); g.fill(); outline(g, s * 0.5); }
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-s * 1.9, s * 0.15); g.lineTo(-s * 1.75, s * 0.4); g.lineTo(-s * 1.6, s * 0.15); g.fill();
    eye(g, -s * 1.5, -s * 0.1, s * 0.17);
  } },
  { id: 'kraken', name: 'Kraken', tier: 'diamond', draw: (g, s, t) => {
    glow(g, s * 2.4, '#ff8fd0'); g.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const a = Math.PI * (0.15 + i * 0.1); g.strokeStyle = INK; g.lineWidth = s * 0.32; g.beginPath(); g.moveTo(0, s * 0.3); for (let k = 1; k <= 7; k++) g.lineTo(Math.cos(a) * k * s * 0.22 * (i % 2 ? 1 : -1) + Math.sin(t * 3 + k + i) * s * 0.1, s * 0.3 + k * s * 0.2); g.stroke(); g.strokeStyle = '#8a3fd1'; g.lineWidth = s * 0.2; g.stroke(); }
    g.fillStyle = '#9a4fe0'; g.beginPath(); g.ellipse(0, -s * 0.25, s * 0.85, s * 0.8, 0, 0, Math.PI * 2); g.fill(); outline(g, s);
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.ellipse(-s * 0.25, -s * 0.6, s * 0.3, s * 0.15, -0.4, 0, Math.PI * 2); g.fill();
    eye(g, -s * 0.3, -s * 0.15, s * 0.22); eye(g, s * 0.3, -s * 0.15, s * 0.22);
  } },
  { id: 'goldwhale', name: 'Golden Whale', tier: 'diamond', draw: (g, s, t) => {
    glow(g, s * 2.6, '#ffe27a');
    g.save(); g.translate(s * 1.25, -s * 0.1); g.rotate(-0.4 + Math.sin(t * 3) * 0.15); g.fillStyle = '#f0b81f'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.4, -s * 0.2, s * 0.75, -s * 0.6); g.quadraticCurveTo(s * 0.5, 0, s * 0.85, s * 0.35); g.quadraticCurveTo(s * 0.4, s * 0.15, 0, 0); g.fill(); outline(g, s); g.restore();
    g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(0, 0, s * 1.4, s * 0.72, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff2b8'; g.beginPath(); g.ellipse(-s * 0.2, s * 0.35, s * 1.05, s * 0.3, 0, 0, Math.PI); g.fill();
    g.beginPath(); g.ellipse(0, 0, s * 1.4, s * 0.72, 0, 0, Math.PI * 2); outline(g, s);
    for (let i = 0; i < 4; i++) { const a = t * 2 + i * 1.6; g.fillStyle = '#fff'; g.beginPath(); g.arc(Math.cos(a) * s * 1.2, -s * 0.9 + Math.sin(a) * s * 0.3, s * 0.06, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#bfefff'; g.lineWidth = s * 0.08; g.beginPath(); g.moveTo(-s * 0.4, -s * 0.72); g.quadraticCurveTo(-s * 0.55, -s * 1.15, -s * 0.8, -s * 1.1); g.moveTo(-s * 0.4, -s * 0.72); g.quadraticCurveTo(-s * 0.25, -s * 1.15, 0, -s * 1.1); g.stroke();
    eye(g, -s * 0.9, -s * 0.1, s * 0.13);
  } },
  { id: 'moonfish', name: 'Moonfish', tier: 'diamond', draw: (g, s, t) => {
    glow(g, s * 2.4, '#d9c2ff');
    fishBody(g, s, t, { len: 0.95, hgt: 0.8, body: '#c7b2ff', belly: '#f6f0ff', fin: '#ff8fd0', tail: 'moon', dorsal: 0.5, spots: 'rgba(255,255,255,0.8)' });
    g.fillStyle = '#fff6c9'; g.beginPath(); g.arc(s * 0.1, -s * 1.25, s * 0.22, 0, Math.PI * 2); g.fill(); outline(g, s * 0.5);
    g.fillStyle = '#c7b2ff'; g.beginPath(); g.arc(s * 0.18, -s * 1.3, s * 0.18, 0, Math.PI * 2); g.fill();
  } },
];
export const BY_SPECIES = new Map(SPECIES.map((s) => [s.id, s]));
const hash = (str: string) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/** the species an answer hooks: fixed by the prompt and the answer */
export function speciesFor(tier: TierId, promptId: string, answer: string): Species {
  const list = SPECIES.filter((s) => s.tier === tier);
  return list[hash(promptId + '|' + answer) % list.length];
}

/** draw a species on a canvas at (x, y), size s (about half its width), facing left (dir 1) or right (-1) */
export function drawSpecies(g: CanvasRenderingContext2D, sp: Species, x: number, y: number, s: number, t: number, dir = 1) {
  g.save(); g.translate(x, y); g.scale(dir, 1);
  sp.draw(g, s, t);
  g.restore();
}
const cache = new Map<string, string>();
/** a small picture of a species, for the page (rendered once) */
export function speciesImg(sp: Species | null, size = 40, cls = ''): string {
  if (!sp) return `<span class="fishi none ${cls}" style="width:${size}px;height:${size}px" aria-hidden="true"></span>`;
  let url = cache.get(sp.id);
  if (!url) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const wide = ['swordfish', 'marlin', 'leviathan', 'oarfish', 'hammerhead', 'tuna', 'goldwhale'].includes(sp.id);
    const s = wide ? 22 : sp.id === 'squid' ? 24 : 34;
    drawSpecies(g, sp, wide ? 70 : 64, 64, s, 0.3);
    url = c.toDataURL();
    cache.set(sp.id, url);
  }
  return `<img class="fishi ${cls}" src="${url}" width="${size}" height="${size}" alt="${sp.name}">`;
}
