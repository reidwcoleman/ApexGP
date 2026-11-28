// Where a hull sits in calm water the water round it goes dark: the hull's shadow, its own dark
// reflection, the shade under its flare. Without it the boats looked pasted onto bright water. A soft
// hull-shaped patch laid on the water that darkens what is there (water x (1 - a)), under the moored
// boats and under each boat you can drive.
import * as THREE from 'three';

let geo: THREE.BufferGeometry | null = null;
let mat: THREE.MeshBasicMaterial | null = null;

/** a unit patch on the water (x across the hull, z along it), centred on the boat */
export function hullShadeGeo(): THREE.BufferGeometry {
  if (!geo) geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  return geo;
}

export function hullShadeMat(): THREE.MeshBasicMaterial {
  if (mat) return mat;
  const W = 64, H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const img = x.createImageData(W, H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const u = ((i + 0.5) / W) * 2 - 1, v = ((j + 0.5) / H) * 2 - 1;
      // a hull's plan: full amidships, narrowing to the bow (+v) more than the stern
      const half = v > 0 ? Math.sqrt(Math.max(0, 1 - Math.pow(v, 2.2))) : Math.sqrt(Math.max(0, 1 - Math.pow(-v, 6)));
      const r = Math.hypot(u / Math.max(0.05, half), v * 0.35);
      const a = (1 - smooth(0.45, 1.0, Math.abs(u) / Math.max(0.05, half))) * (1 - smooth(0.8, 1.0, Math.abs(v))) * 0.72 * (1 - 0.25 * Math.min(1, r));
      const k = (j * W + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 0;
      img.data[k + 3] = Math.round(Math.max(0, a) * 255);
    }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  mat = new THREE.MeshBasicMaterial({
    map: t,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return mat;
}

function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
