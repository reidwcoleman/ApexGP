// What the cars' paint and glass reflect: the street round the player, not just the sky photo. A small
// cube capture (128 px faces, HDR) taken from just above the player with the player's own car hidden.
// Each face still draws most of the city (a million triangles - the merged chunks don't cull by
// distance), so it's spread thin: one face every third frame while the player moves (a fresh set about
// every 0.3 s), and while they stand still only a refresh every 3 s. Close by, a car's flanks now
// mirror the buildings, palms, kerbs and other cars actually beside it, the horizon line and the lit
// shop windows at night, which is most of what makes paint read as glossy.
import * as THREE from 'three';

// Every built-in material's last step, guarded: in the street capture some pixels came out NaN (only with
// the whole scene drawn - no single mesh does it on its own), and the light map blurred from it spread
// them over every texel, so the shaded side of every car in the open went pitch black. A NaN pixel
// becomes black here instead, and the capture (and the screen) stay finite.
if (!THREE.ShaderChunk.opaque_fragment.includes('palmera-nan')) {
  THREE.ShaderChunk.opaque_fragment = THREE.ShaderChunk.opaque_fragment.replace(
    'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
    '// palmera-nan\nif ( any( isnan( outgoingLight ) ) || any( isinf( outgoingLight ) ) ) outgoingLight = vec3( 0.0 );\ngl_FragColor = vec4( outgoingLight, diffuseColor.a );',
  );
}

export class LocalReflection {
  readonly rt: THREE.WebGLCubeRenderTarget;
  private cam: THREE.CubeCamera;
  private face = 0;
  private tick = 0;
  private setAt = new THREE.Vector3(1e9, 0, 0);
  private idle = 0;
  ready = false;

  constructor(size = 128) {
    this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cam = new THREE.CubeCamera(0.4, 140, this.rt);
  }

  /**
   * render the next face of the capture; `hide` are objects to leave out of it: the player's car, and
   * the player on foot (the capture is taken from just above their head, so the downward face was
   * mostly the top of their own head and shirt, mirrored in the lower half of every car close by)
   */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, hide: (THREE.Object3D | null)[], dt = 1 / 60) {
    if (this.face === 0) {
      // between sets: wait while nothing has moved (a refresh every 3 s for the light and traffic)
      const still = this.ready && at.distanceToSquared(this.setAt) < 0.25;
      this.idle = still ? this.idle + dt : 0;
      if (still && this.idle < 3) return;
      this.idle = 0;
    }
    if (++this.tick % 3) return;
    const cam = this.cam;
    if (cam.coordinateSystem !== renderer.coordinateSystem) {
      cam.coordinateSystem = renderer.coordinateSystem;
      cam.updateCoordinateSystem();
    }
    // a new set starts where the player is now
    if (this.face === 0) {
      cam.position.copy(at);
      cam.updateMatrixWorld(true);
      this.setAt.copy(at);
    }
    const faces = cam.children as THREE.PerspectiveCamera[];
    const prev = renderer.getRenderTarget();
    const autoShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    const objs = hide.filter((o): o is THREE.Object3D => !!o);
    const was = objs.map((o) => o.visible);
    for (const o of objs) o.visible = false;
    renderer.setRenderTarget(this.rt, this.face);
    // cleared by hand: the post chain's composer turns the renderer's autoClear off, so each face kept
    // whatever was in it - uninitialised memory at first, NaN in places, and its stale depth stopped the
    // sky (drawn at the far plane) from covering it. Blurred into the light map, a few NaN texels made
    // the shaded side of every car pitch black out in the open, and it never went away
    renderer.clear(true, true, true);
    renderer.render(scene, faces[this.face]);
    renderer.setRenderTarget(prev);
    objs.forEach((o, i) => (o.visible = was[i]));
    renderer.shadowMap.autoUpdate = autoShadow;
    this.face = (this.face + 1) % 6;
    if (this.face === 0) {
      this.rt.texture.needsPMREMUpdate = true;
      this.ready = true;
    }
  }
}
