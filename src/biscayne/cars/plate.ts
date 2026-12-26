import * as THREE from 'three/webgpu';
/** A plate in the Florida manner: green letters pressed out of pale metal, the bay along the lower edge, bolts. Without the state's own artwork */
const plates = new Map<string, THREE.Texture>();
export function drawPlate(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, text: string) {
  g.save(); g.translate(x, y); g.scale(w / 512, h / 256); const s = g.createLinearGradient(0, 0, 0, 256); s.addColorStop(0, '#f1f4ef'); s.addColorStop(.62, '#e6ece4'); s.addColorStop(1, '#d3e2dd'); g.fillStyle = s; g.fillRect(0, 0, 512, 256);
  // the picture keeps to the lower edge, clear of the letters
  g.fillStyle = '#b9d8d6'; g.beginPath(); g.moveTo(0, 214); for (let i = 0; i <= 64; i++) g.lineTo(i * 8, 212 + Math.sin(i * .62) * 2.2); g.lineTo(512, 256); g.lineTo(0, 256); g.fill();
  /* pressed letters: lit on the upper left edge, shaded on the lower right */ const press = (t: string, X: number, Y: number, k: number, max?: number) => { g.fillStyle = 'rgba(40,60,50,.38)'; g.fillText(t, X + k, Y + k, max); g.fillStyle = 'rgba(255,255,255,.95)'; g.fillText(t, X - k, Y - k, max); g.fillStyle = '#17593a'; g.fillText(t, X, Y, max); };
  g.textAlign = 'center'; g.font = '800 33px Arial'; press('BISCAYNE BAY', 256, 43, 1); g.font = '700 21px Arial'; press('SUNSHINE COAST', 256, 243, .6); g.font = '700 128px "Arial Narrow", "Helvetica Neue", Arial'; press(text, 256, 184, 2.2, 448);
  g.fillStyle = '#e4a21c'; g.fillRect(438, 13, 42, 27); g.fillStyle = '#3b2c08'; g.font = '800 19px Arial'; g.fillText('27', 459, 33); // the year's sticker
  for (const [a, b] of [[60, 22], [408, 22], [60, 236], [452, 236]]) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(a + 1.5, b + 2, 8, 0, 7); g.fill(); g.fillStyle = '#9a9c9c'; g.beginPath(); g.arc(a, b, 7, 0, 7); g.fill(); g.fillStyle = '#5d6060'; g.fillRect(a - 5, b - 1, 10, 2); }
  g.strokeStyle = 'rgba(40,60,50,.3)'; g.lineWidth = 2; g.strokeRect(9, 9, 495, 239); g.strokeStyle = '#17593a'; g.lineWidth = 3; g.strokeRect(7, 7, 498, 242); g.restore();
}
/** 1024 x 512: a screw head is still round from a metre away */
export function plateTexture(text: string): THREE.Texture { let t = plates.get(text); if (!t) { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; drawPlate(c.getContext('2d')!, 0, 0, 1024, 512, text); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; plates.set(text, t); } return t; }
