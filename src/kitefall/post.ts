import * as THREE from 'three';
import { BlendFunction, BloomEffect, Effect, EffectComposer, EffectPass, RenderPass, SMAAEffect, SMAAPreset } from 'postprocessing';
// @ts-ignore no types
import { N8AOPostPass } from 'n8ao';

/** the picture's last coat: soft contact shade, bloom off the brights, a warm-light / cool-shadow grade */
class Grade extends Effect {
  constructor() {
    super('KFGrade', /* glsl */ `
      uniform float uHurt; uniform float uStorm; uniform float uLow;
      vec3 curve( vec3 x ) { x = max( x, 0.0 ); return clamp( ( x * ( 2.35 * x + 0.06 ) ) / ( x * ( 2.15 * x + 0.62 ) + 0.16 ), 0.0, 1.0 ); }
      void mainImage( const in vec4 c, const in vec2 uv, out vec4 o ) {
        vec3 x = c.rgb * 0.7;
        // hold the hue of bright colours instead of clipping them to primaries
        float m = max( x.r, max( x.g, x.b ) ); vec3 a = curve( x ), b = x / max( m, 1e-4 ) * curve( vec3( m ) ).r;
        x = mix( a, b, 0.45 * ( 1.0 - smoothstep( 0.9, 2.6, m ) ) );
        float l = dot( x, vec3( 0.2126, 0.7152, 0.0722 ) );
        x = mix( vec3( l ), x, 1.16 );
        x += vec3( -0.012, 0.0, 0.03 ) * ( 1.0 - smoothstep( 0.0, 0.45, l ) ) + vec3( 0.022, 0.01, -0.02 ) * smoothstep( 0.45, 1.0, l );
        vec2 q = uv - 0.5; float v = dot( q, q );
        x *= 1.0 - v * 0.42;
        x = mix( x, vec3( l * 0.55 + 0.02, l * 0.5, l * 0.75 + 0.05 ), uStorm * ( 0.3 + v * 1.2 ) );
        x = mix( x, vec3( 0.62, 0.05, 0.03 ) * ( l + 0.25 ), clamp( uHurt * v * 2.6, 0.0, 0.85 ) );
        x = mix( x, vec3( l ), uLow * 0.55 );
        o = vec4( max( x, 0.0 ), 1.0 );
      }`, { blendFunction: BlendFunction.SRC, uniforms: new Map([['uHurt', new THREE.Uniform(0)], ['uStorm', new THREE.Uniform(0)], ['uLow', new THREE.Uniform(0)]]) });
  }
}
export class Post {
  readonly comp: EffectComposer;
  readonly grade = new Grade();
  ao: any = null;
  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, lean: boolean) {
    this.comp = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    this.comp.addPass(new RenderPass(scene, cam));
    if (!lean) {
      this.ao = new N8AOPostPass(scene, cam, 1, 1);
      Object.assign(this.ao.configuration, { aoRadius: 1.6, distanceFalloff: 0.6, intensity: 2.6, halfRes: true, gammaCorrection: false, screenSpaceRadius: false });
      this.ao.configuration.color = new THREE.Color(0.05, 0.03, 0.09);
      this.ao.setQualityMode('Low');
      this.comp.addPass(this.ao);
      this.comp.addPass(new EffectPass(cam, new BloomEffect({ luminanceThreshold: 1.05, luminanceSmoothing: 0.5, intensity: 0.75, mipmapBlur: true, radius: 0.72 }), this.grade));
      this.comp.addPass(new EffectPass(cam, new SMAAEffect({ preset: SMAAPreset.MEDIUM })));
    } else this.comp.addPass(new EffectPass(cam, this.grade));
  }
  set(hurt: number, storm: number, low: number) {
    this.grade.uniforms.get('uHurt')!.value = hurt;
    this.grade.uniforms.get('uStorm')!.value = storm;
    this.grade.uniforms.get('uLow')!.value = low;
  }
  size(w: number, h: number) {
    this.comp.setSize(w, h);
  }
  render(dt: number) {
    this.comp.render(dt);
  }
}
