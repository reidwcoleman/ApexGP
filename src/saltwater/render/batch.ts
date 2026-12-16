import * as THREE from 'three';
import { isFarShadow } from '../world/sky';

/**
 * Many different models in one draw. Everything that shares a material (all the cars' textures are one array, all the
 * street pieces' another) is kept in one set of buffers, and each frame a list says which models are drawn where. The
 * picture and each shadow map get lists of their own: a car near by is drawn as itself but throws the shadow of its
 * light version from here, and small things are left out of the far shadow map.
 */
export const SEEN = 1, SHADE = 2, FARSHADE = 4;

interface Inner {
  _instanceInfo: unknown[];
  _geometryInfo: { start: number; count: number }[];
  _multiDrawStarts: Int32Array;
  _multiDrawCounts: Int32Array;
  _multiDrawCount: number;
  _multiDrawBytesPerElement: number;
  _indirectTexture: THREE.DataTexture;
  _matricesTexture: THREE.DataTexture;
  _colorsTexture: THREE.DataTexture;
}

export class Batch extends THREE.BatchedMesh {
  /** which model each place holds, and where it is drawn (SEEN | SHADE | FARSHADE; 0: nowhere) */
  readonly geo: Int16Array;
  readonly show: Uint8Array;
  readonly mat4: Float32Array;
  /** tint (linear) and 0..1 lamps lit */
  readonly tint: Float32Array;
  /** places in use */
  n = 0;
  private inner: Inner;

  constructor(readonly most: number, geos: THREE.BufferGeometry[], material: THREE.Material) {
    super(most, geos.reduce((a, g) => a + g.attributes.position.count, 0), geos.reduce((a, g) => a + g.index!.count, 0), material);
    this.inner = this as unknown as Inner;
    for (const g of geos) this.addGeometry(g);
    for (let i = 0; i < most; i++) this.addInstance(0);
    this.setColorAt(0, new THREE.Vector4(1, 1, 1, 0) as unknown as THREE.Color);
    this.geo = new Int16Array(most);
    this.show = new Uint8Array(most);
    this.mat4 = this.inner._matricesTexture.image.data as unknown as Float32Array;
    this.tint = this.inner._colorsTexture.image.data as unknown as Float32Array;
    this.perObjectFrustumCulled = false;
    this.sortObjects = false;
    this.frustumCulled = false;
    this.castShadow = this.receiveShadow = true;
    this.matrixAutoUpdate = false;
  }

  /** placements / tints have changed */
  moved() {
    this.inner._matricesTexture.needsUpdate = true;
  }
  tinted() {
    this.inner._colorsTexture.needsUpdate = true;
  }

  private list(bit: number) {
    const q = this.inner, info = q._geometryInfo, ids = q._indirectTexture.image.data as unknown as Uint32Array, S = q._multiDrawStarts, C = q._multiDrawCounts;
    const bytes = (this.geometry.index!.array as Uint32Array).BYTES_PER_ELEMENT, show = this.show, geo = this.geo;
    let k = 0;
    for (let i = 0; i < this.n; i++) {
      if (!(show[i] & bit)) continue;
      const g = info[geo[i]];
      S[k] = g.start * bytes;
      C[k] = g.count;
      ids[k++] = i;
    }
    q._indirectTexture.needsUpdate = true;
    q._multiDrawCount = k;
    q._multiDrawBytesPerElement = bytes;
  }
  override onBeforeRender() {
    this.list(SEEN);
  }
  override onBeforeShadow(_r: THREE.WebGLRenderer, _o: THREE.Object3D, _c: THREE.Camera, shadowCamera: THREE.Camera) {
    this.list(isFarShadow(shadowCamera) ? FARSHADE : SHADE);
  }
}
