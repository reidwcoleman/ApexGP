import type { Venue } from './worldmap.ts';
import { bleedAlpha } from '../../core/alphaBleed.ts';
import * as THREE from 'three';
import { MeshBuilder, srgb } from './geom.ts';
import type { GrandstandSpec, Layout, ScreenSpec, SpectatorBank } from './layout.ts';
import { sponsorTexture, sponsorUV } from './signage.ts';
import { TEAMS } from '../../race/Teams.ts';
import { canvas2d, canvasTexture } from './textures.ts';
import { bigScreenMaterial, screenSites, screenSizeAttribute, type ScreenSite } from './bigScreens.ts';
import { rng } from './noise.ts';
import { weatherUniforms } from '../weatherUniforms.ts';
import { renderFanAtlas, ATLAS_COLS } from '../../people/Crowd.ts';
import { peopleKit } from '../../people/Humans.ts';
import { crowdUniforms, crowdReactions, REACT_GLSL } from '../../people/reactions.ts';
import type { Track } from '../Track.ts';
import type { WorldMap } from './worldmap.ts';
import { buildLandmarks } from './landmarks.ts';
import { ARCH, appendInto, archMaterial, tagAxis, tagClass } from './archMaterial.ts';
import { buildStandShell, type Flag, type Person, type StandCtx } from './standShell.ts';
import { GlassGeo } from '../pitlane/building.ts';
import { glassMaterial } from '../pitlane/materials.ts';
import { AUSTIN_FANS, drawAustinFlags } from './venues/austinScenery.ts';
import { SPIELBERG_FAN_COLOURS, drawSpielbergFlags } from './venues/spielberg.ts';
import { HUNGARORING_FAN_COLOURS, drawHungaroringFlags } from './venues/hungaroring.ts';
import { MONTREAL_FAN_COLOURS, drawMontrealFlags } from './venues/montreal.ts';
import { MELBOURNE_FAN_COLOURS, drawMelbourneFlags } from './venues/melbourne.ts';
import { YAS_FAN_COLOURS, drawYasmarinaFlags } from './venues/yasmarina.ts';
import { BRAZIL_FANS, drawInterlagosFlags } from './venues/interlagosFlags.ts';
import { ZANDVOORT_FANS, drawZandvoortFlags } from './venues/zandvoort.ts';
import { MEXICO_FANS, drawMexicoFlags } from './venues/mexico.ts';
import { SAKHIR_FANS, drawSakhirFlags } from './venues/sakhirScenery.ts';
import { VENUE_SEATS } from './venues/dress.ts';

/**
 * Grandstands and the tifosi.
 *
 *   Tribuna Centrale   two tiers with a glazed hospitality level between them and a
 *                      deep cantilevered truss roof, opposite the pits
 *   covered stands     raked concrete, seat rows, aisles, a profiled-sheet roof on trusses
 *   open stands        uncovered terraces on a scaffold frame behind a scrim
 * (the structure itself: standShell.ts; its surfaces — weathered concrete, ribbed sheet,
 * individual seats — archMaterial.ts)
 * Crowds are instanced person cards (canvas atlas, shirt tinted per instance,
 * idle bob, the odd arms-up wave) — overwhelmingly red: this is Monza. Waving
 * flags (tifosi red, tricolore, team colours) are held up in the stands and fly
 * from tall poles behind them; big screens face the main stands; fans stand on
 * the grass banks (prato) along the fences.
 */

export interface GrandstandBuild {
  group: THREE.Group;
  update(t: number): void;
  people: number;
  /** walkways behind the stands (polylines on the ground) */
  concourse?: THREE.Vector3[][];
  flags: number;
}

const STEEL = srgb(0xe8e9eb);
const STEEL_DARK = srgb(0x5b5f66);
const SEAT_SCHEMES: number[][] = [
  [0xc8102e, 0xb20d27, 0xc8102e, 0xe8e8e8],
  [0x1f5fbf, 0x1b2552, 0x1f5fbf, 0xd9d9d9],
  [0x2e7d32, 0xd9d9d9, 0xc8102e, 0x2e7d32],
  [0xc8102e, 0xd9d9d9, 0x1b2552, 0xc8102e],
  [0xf2b705, 0xc8102e, 0xf2b705, 0x333333],
];
// Zandvoort: orange seats (and the odd block of Dutch blue) under the orange crowd
const ZANDVOORT_SEATS: number[][] = [
  [0xff7b00, 0xe8690c, 0xff7b00, 0x21468b],
  [0xf26b00, 0xff8c1a, 0x21468b, 0xff7b00],
  [0xff8c1a, 0xff9933, 0xff7b00, 0x21468b],
];

// ---------------------------------------------------------------- crowd atlas + material

/** the grandstand crowd: the ten 3D fan types rendered to sprites (falls back to the drawn set) */
function crowdAtlas(): { tex: THREE.Texture; variants: number } {
  const kit = peopleKit();
  const cv = kit ? renderFanAtlas(kit) : null;
  if (kit && cv && cv.width > 0 && hasInk(cv)) {
    // (the empty texels round each fan filled from the fan: no dark outline once the atlas is mipped)
    const tex = bleedAlpha(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    // (drawn with stand-ins while the fans' own avatars are still loading: redrawn when they're in)
    if (!kit.complete)
      kit.whenAll.then(() => {
        const full = renderFanAtlas(kit);
        if (full.width > 0 && hasInk(full)) {
          tex.image = bleedAlpha(full).image;
          tex.needsUpdate = true;
        }
      });
    return { tex, variants: ATLAS_COLS };
  }
  return { tex: drawnCrowdAtlas(), variants: 8 };
}
function hasInk(cv: HTMLCanvasElement): boolean {
  // (a 128-px-wide copy, read back once: a second full readback of the atlas — bleedAlpha reads it
  // next — was the boot's one "multiple readbacks" canvas, read from the GPU both times)
  const w = 128, h = Math.max(1, Math.round((128 * cv.height) / Math.max(1, cv.width)));
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const g = small.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(cv, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true;
  return false;
}

function drawnCrowdAtlas(): THREE.CanvasTexture {
  // 8 fans × 2 poses (sitting / on their feet); the shirt is drawn near-white and tinted per instance
  const CW = 96, CH = 192, COLS = 8, ROWS = 2;
  const { canvas, ctx } = canvas2d(CW * COLS, CH * ROWS);
  const r = rng(99);
  const skins = ['#f1c9a5', '#d9a47a', '#b07a52', '#7a4e32', '#e8b890', '#c68d63', '#f5d2b8', '#8d5a3b'];
  const hairs = ['#2a1d14', '#5a3a22', '#b08850', '#141414', '#7d6a55', '#8a2a1a', '#d8c08a', '#3b2a20'];
  const caps = ['#c8102e', '#ff7b00', '#ffffff', '#ffd400', '#111111', '#1b2552', '#ff7b00'];
  const k = CW / 64;
  const shade = (y0: number, y1: number, cx: number, w: number) => {
    // soft side shading and fold shadows, kept light so the tint mask survives
    const g = ctx.createLinearGradient(cx - w, 0, cx + w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.12)');
    g.addColorStop(0.3, 'rgba(0,0,0,0)');
    g.addColorStop(0.75, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - w, y0, 2 * w, y1 - y0);
  };
  for (let col = 0; col < COLS; col++) {
    const skin = skins[Math.floor(r() * skins.length)];
    const hair = hairs[Math.floor(r() * hairs.length)];
    const cap = r() < 0.45 ? caps[Math.floor(r() * caps.length)] : null;
    const shades = r() < 0.4;
    const beard = r() < 0.25;
    const longHair = !cap && r() < 0.35;
    const phone = col === 3 || col === 6;
    const broad = 0.85 + r() * 0.3;
    for (let row = 0; row < ROWS; row++) {
      const ox = col * CW, oy = row * CH;
      const cx = ox + CW / 2;
      ctx.save();
      ctx.translate(0, oy);
      ctx.scale(1, CH / 128);
      ctx.translate(0, -oy);
      const Y = (v: number) => oy + v;
      // legs / lap
      ctx.fillStyle = r() < 0.5 ? '#2b3140' : r() < 0.5 ? '#4a4038' : '#3a4a5c';
      ctx.fillRect(cx - 17 * broad * k * 0.66, Y(100), 34 * broad * k * 0.66, 28);
      // torso: rounded shoulders, narrowing to the waist
      ctx.fillStyle = '#ffffff';
      const sw = 16 * broad * k * 0.66, ww = 13 * broad * k * 0.66;
      ctx.beginPath();
      ctx.moveTo(cx - sw * 0.7, Y(38));
      ctx.quadraticCurveTo(cx - sw * 1.1, Y(40), cx - sw, Y(52));
      ctx.lineTo(cx - ww, Y(104));
      ctx.lineTo(cx + ww, Y(104));
      ctx.lineTo(cx + sw, Y(52));
      ctx.quadraticCurveTo(cx + sw * 1.1, Y(40), cx + sw * 0.7, Y(38));
      ctx.closePath();
      ctx.fill();
      shade(Y(38), Y(104), cx, sw * 1.1);
      // collar
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.beginPath();
      ctx.ellipse(cx, Y(39), 6, 3, 0, 0, Math.PI);
      ctx.fill();
      // arms (sleeves near-white so they take the shirt colour, forearms skin)
      const arm = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) => {
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.strokeStyle = skin;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(x2, y2, 3.5, 0, Math.PI * 2);
        ctx.fill();
      };
      if (row === 0) {
        // sitting: hands in the lap, or holding a phone up to film
        arm(cx - sw * 0.95, Y(46), cx - sw * 1.2, Y(76), cx - 10, Y(96));
        if (phone) {
          arm(cx + sw * 0.95, Y(46), cx + sw * 1.25, Y(70), cx + 8, Y(48));
          ctx.fillStyle = '#111';
          ctx.fillRect(cx + 3, Y(38), 10, 16);
        } else arm(cx + sw * 0.95, Y(46), cx + sw * 1.2, Y(76), cx + 10, Y(96));
      } else {
        // on their feet: both arms up, or one arm punching the air
        const both = col % 2 === 0;
        arm(cx + sw * 0.9, Y(46), cx + sw * 1.4, Y(26), cx + sw * 1.5, Y(6));
        if (both) arm(cx - sw * 0.9, Y(46), cx - sw * 1.4, Y(26), cx - sw * 1.5, Y(6));
        else arm(cx - sw * 0.95, Y(46), cx - sw * 1.2, Y(76), cx - 10, Y(92));
      }
      // neck + head
      ctx.fillStyle = skin;
      ctx.fillRect(cx - 4, Y(31), 8, 9);
      ctx.beginPath();
      ctx.ellipse(cx, Y(24), 10, 12.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // cheek shading
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.ellipse(cx + 4, Y(27), 5, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      // hair / cap
      ctx.fillStyle = cap ?? hair;
      ctx.beginPath();
      ctx.ellipse(cx, Y(18), 11, cap ? 8 : 9, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      if (longHair) {
        ctx.fillRect(cx - 11, Y(18), 5, 20);
        ctx.fillRect(cx + 6, Y(18), 5, 20);
      }
      if (cap) {
        ctx.fillRect(cx - 12, Y(16), 24, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(cx - 12, Y(19), 24, 2);
      }
      if (beard) {
        ctx.fillStyle = hair;
        ctx.beginPath();
        ctx.ellipse(cx, Y(31), 8, 5, 0, 0, Math.PI);
        ctx.fill();
      }
      if (shades) {
        ctx.fillStyle = '#111';
        ctx.fillRect(cx - 9, Y(22), 8, 4);
        ctx.fillRect(cx + 1, Y(22), 8, 4);
      } else {
        ctx.fillStyle = '#2a1d14';
        ctx.fillRect(cx - 6, Y(23), 3, 2);
        ctx.fillRect(cx + 3, Y(23), 3, 2);
      }
      ctx.restore();
    }
  }
  return canvasTexture(canvas, true, 4);
}

function crowdMaterial(atlas: THREE.Texture, uniforms: { uTime: THREE.IUniform }, variants = 8): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCrowd = { value: atlas };
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uRain = weatherUniforms.uRain;
    Object.assign(sh.uniforms, crowdUniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
// each fan turns about the vertical to face the camera (a cylindrical billboard): laid out facing the
// track, a flat card seen from up the bank or along the fence was a sliver, or nothing at all
float cRc = 1.0, cRs = 0.0;
#ifdef USE_INSTANCING
{
  mat4 cM = modelMatrix * instanceMatrix;
  vec3 lc = transpose( mat3( cM ) ) * ( cameraPosition - cM[3].xyz );
  float r = length( lc.xz );
  if ( r > 1e-4 ) { cRs = -lc.x / r; cRc = -lc.z / r; }
  objectNormal.xz = vec2( cRc * objectNormal.x + cRs * objectNormal.z, -cRs * objectNormal.x + cRc * objectNormal.z );
}
#endif`,
      )
      .replace(
        '#include <common>',
        `#include <common>
attribute float aShade;
attribute float aS;
uniform float uTime;
varying vec2 vCrowdUv;
varying float vShade;
float h11( float n ) { return fract( sin( n * 12.9898 ) * 43758.5453 ); }
${REACT_GLSL}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  float id = float( gl_InstanceID );
  float variant = floor( h11( id ) * ${variants.toFixed(1)} );
  float temper = h11( id + 17.0 );
  // the race: fans get up and cheer as the cars come by (the leader, a battle, an overtake,
  // a crash, the odd Mexican wave), each at their own threshold, so the stand ripples
  float e = crowdExcite( aS ) * ( 0.6 + temper * 0.9 );
  float thr = 0.35 + h11( id + 5.0 ) * 0.9;
  // and on their own, the odd fan waving now and then
  float lone = step( 0.93, sin( uTime * ( 0.35 + temper * 0.4 ) + id * 1.37 ) ) * step( 0.35, temper );
  float up = max( lone, smoothstep( thr, thr + 0.25, e ) );
  float wave = step( 0.5, up );
  float hop = abs( sin( uTime * ( 5.0 + temper * 3.0 ) + id ) );
  transformed.y += up * ( 0.12 + 0.09 * hop * min( e, 1.5 ) );
  float bob = sin( uTime * ( 3.0 + temper * 4.0 ) + id ) * 0.025 * step( 0.55, temper );
  transformed.y += bob * ( position.y + 0.1 );
  transformed.x += ( sin( uTime * 0.8 + id * 3.1 ) * 0.02 + sin( uTime * 3.6 + id * 3.1 ) * 0.03 * up ) * position.y;
  vCrowdUv = vec2( ( variant + uv.x ) / ${variants.toFixed(1)}, ( ( 1.0 - wave ) + uv.y ) / 2.0 );
  vShade = aShade;
  transformed.xz = vec2( cRc * transformed.x + cRs * transformed.z, -cRs * transformed.x + cRc * transformed.z );
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uCrowd;
varying vec2 vCrowdUv;
varying float vShade;`,
      )
      .replace(
        '#include <map_fragment>',
        `{
  vec4 t = texture2D( uCrowd, vCrowdUv );
  // near-white = shirt (the palest skin tone stays below 0.76); keep the drawn folds under the tint
  float shirt = smoothstep( 0.76, 0.84, min( min( t.r, t.g ), t.b ) );
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR )
    vec3 tint = vColor.rgb;
  #else
    vec3 tint = vec3( 1.0 );
  #endif
  diffuseColor.rgb = mix( t.rgb, tint * ( dot( t.rgb, vec3( 0.3333 ) ) / 0.97 ), shirt ) * vShade;
  // (each mip averages the figure's edge with the clear round it, so past a few levels the alpha
  // test kept only the torso: a distant bank of fans became a field of glowing ovals. Lifting the
  // alpha by the mip level keeps the figure's coverage — Golus, "Anti-aliased alpha test", 2017.)
  vec2 cTs = vec2( textureSize( uCrowd, 0 ) );
  vec2 cDx = dFdx( vCrowdUv * cTs ), cDy = dFdy( vCrowdUv * cTs );
  float cLod = max( 0.0, 0.5 * log2( max( dot( cDx, cDx ), dot( cDy, cDy ) ) ) );
  diffuseColor.a = t.a * ( 1.0 + cLod * 0.25 );
}`,
      )
      .replace('#include <color_fragment>', '');
  };
  mat.customProgramCacheKey = () => 'apex-crowd-v7-' + variants;
  return mat;
}

// ---------------------------------------------------------------- flags

const FLAG_DESIGNS = 16;
/** flags 0–3 are the venue's own, 4 … 14 one per team, 15 the chequered flag */
const TEAM_FLAG0 = 4;

function flagAtlas(venue: Venue): THREE.CanvasTexture {
  const S = 256;
  const { canvas, ctx } = canvas2d(S * 4, S * 4);
  const at = (k: number) => [(k % 4) * S, Math.floor(k / 4) * S] as const;
  const txt = (x: number, y: number, s: string, size: number, col: string) => {
    ctx.fillStyle = col;
    ctx.font = `900 ${size}px "Titillium Web", "Arial Narrow", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  };
  if (venue === 'airfield') {
    // 0: Union flag, 1: St George's cross, 2: SILVERSTONE banner, 3: papaya banner
    {
      const [x, y] = at(0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, S, S);
      ctx.clip();
      ctx.fillStyle = '#012169';
      ctx.fillRect(x, y, S, S);
      const diag = (w: number, col: string) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(x, y + S * 0.2);
        ctx.lineTo(x + S, y + S * 0.8);
        ctx.moveTo(x + S, y + S * 0.2);
        ctx.lineTo(x, y + S * 0.8);
        ctx.stroke();
      };
      diag(S * 0.12, '#ffffff');
      diag(S * 0.04, '#c8102e');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + S * 0.42, y + S * 0.2, S * 0.16, S * 0.6);
      ctx.fillRect(x, y + S * 0.43, S, S * 0.14);
      ctx.fillStyle = '#c8102e';
      ctx.fillRect(x + S * 0.455, y + S * 0.2, S * 0.09, S * 0.6);
      ctx.fillRect(x, y + S * 0.46, S, S * 0.08);
      ctx.restore();
    }
    {
      const [x, y] = at(1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, S, S);
      ctx.fillStyle = '#ce1124';
      ctx.fillRect(x + S * 0.42, y, S * 0.16, S);
      ctx.fillRect(x, y + S * 0.42, S, S * 0.16);
    }
    {
      const [x, y] = at(2);
      ctx.fillStyle = '#0b1f3a';
      ctx.fillRect(x, y, S, S);
      ctx.fillStyle = '#c8102e';
      ctx.fillRect(x, y + S * 0.7, S, S * 0.08);
      txt(x + S / 2, y + S * 0.42, 'SILVER', 66, '#ffffff');
      txt(x + S / 2, y + S * 0.6, 'STONE', 66, '#ffffff');
    }
    {
      const [x, y] = at(3);
      ctx.fillStyle = '#ff8000';
      ctx.fillRect(x, y, S, S);
      txt(x + S / 2, y + S * 0.48, 'PAPAYA', 56, '#101216');
    }
  } else if (venue === 'austin') {
    drawAustinFlags(ctx, at, S, txt);
  } else if (venue === 'zandvoort') {
    drawZandvoortFlags(ctx, at, S, txt);
  } else if (venue === 'suzuka') {
    // 0: the Hinomaru, 1: SUZUKA banner, 2: 鈴鹿 banner, 3: red-and-white JAPAN banner
    {
      const [x, y] = at(0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, S, S);
      ctx.fillStyle = '#bc002d';
      ctx.beginPath();
      ctx.arc(x + S / 2, y + S / 2, S * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    {
      const [x, y] = at(1);
      ctx.fillStyle = '#12151c';
      ctx.fillRect(x, y, S, S);
      ctx.fillStyle = '#e60012';
      ctx.fillRect(x, y + S * 0.68, S, S * 0.1);
      txt(x + S / 2, y + S * 0.46, 'SUZUKA', 62, '#ffffff');
    }
    {
      const [x, y] = at(2);
      ctx.fillStyle = '#f4f1ea';
      ctx.fillRect(x, y, S, S);
      ctx.fillStyle = '#bc002d';
      ctx.fillRect(x, y, S, S * 0.12);
      ctx.fillRect(x, y + S * 0.88, S, S * 0.12);
      ctx.fillStyle = '#16181d';
      ctx.font = `900 104px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Meiryo", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('鈴鹿', x + S / 2, y + S * 0.52);
    }
    {
      const [x, y] = at(3);
      ctx.fillStyle = '#bc002d';
      ctx.fillRect(x, y, S, S);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y + S * 0.3, S, S * 0.4);
      txt(x + S / 2, y + S * 0.5, 'JAPAN', 70, '#bc002d');
    }
  } else if (venue === 'interlagos') {
    drawInterlagosFlags(ctx, at, S, txt);
  } else if (venue === 'ardennes') {
    // 0: Dutch tricolour, 1: Belgian, 2: ORANJE, 3: black-yellow-red banner
    const bars = (k: number, cols: string[], vertical: boolean) => {
      const [x, y] = at(k);
      cols.forEach((c, i) => {
        ctx.fillStyle = c;
        if (vertical) ctx.fillRect(x + (i * S) / cols.length, y, S / cols.length + 1, S);
        else ctx.fillRect(x, y + (i * S) / cols.length, S, S / cols.length + 1);
      });
    };
    bars(0, ['#ae1c28', '#f4f4f4', '#21468b'], false);
    bars(1, ['#1a1a1a', '#fdda24', '#ef3340'], true);
    {
      const [x, y] = at(2);
      ctx.fillStyle = '#ff7b00';
      ctx.fillRect(x, y, S, S);
      txt(x + S / 2, y + S * 0.48, 'ORANJE', 58, '#ffffff');
    }
    {
      const [x, y] = at(3);
      ctx.fillStyle = '#fdda24';
      ctx.fillRect(x, y, S, S);
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(x, y, S, S * 0.2);
      ctx.fillStyle = '#ef3340';
      ctx.fillRect(x, y + S * 0.8, S, S * 0.2);
      txt(x + S / 2, y + S * 0.5, 'SPA', 90, '#1a1a1a');
    }
  } else if (venue === 'spielberg') {
    drawSpielbergFlags(ctx, at, S, txt);
  } else if (venue === 'hungaroring') {
    drawHungaroringFlags(ctx, at, S, txt);
  } else if (venue === 'montreal') {
    drawMontrealFlags(ctx, at, S);
  } else if (venue === 'sakhir') {
    drawSakhirFlags(ctx, at, S, txt);
  } else if (venue === 'melbourne') {
    drawMelbourneFlags(ctx, at, S);
  } else if (venue === 'yasmarina') {
    drawYasmarinaFlags(ctx, at, S);
  } else if (venue === 'mexico') {
    drawMexicoFlags(ctx, at, S, txt);
  }
  // 0: tifosi red, yellow disc with a black "R"
  else {
    const [x, y] = at(0);
    ctx.fillStyle = '#c8102e';
    ctx.fillRect(x, y, S, S);
    ctx.fillStyle = '#ffd400';
    ctx.beginPath();
    ctx.arc(x + S / 2, y + S / 2, S * 0.26, 0, Math.PI * 2);
    ctx.fill();
    txt(x + S / 2, y + S / 2 + 6, 'R', 110, '#141414');
  }
  // 1: tricolore
  if (venue === 'park') {
    const [x, y] = at(1);
    for (const [k, c] of ['#009246', '#f1f2f1', '#ce2b37'].entries()) {
      ctx.fillStyle = c;
      ctx.fillRect(x + (k * S) / 3, y, S / 3 + 1, S);
    }
  }
  // 2: FORZA ROSSA banner flag
  if (venue === 'park') {
    const [x, y] = at(2);
    ctx.fillStyle = '#b50f25';
    ctx.fillRect(x, y, S, S);
    ctx.fillStyle = '#ffd400';
    ctx.fillRect(x, y + S * 0.72, S, S * 0.1);
    txt(x + S / 2, y + S * 0.34, 'FORZA', 64, '#ffffff');
    txt(x + S / 2, y + S * 0.56, 'ROSSA', 64, '#ffffff');
  }
  // 3: yellow with red band
  if (venue === 'park') {
    const [x, y] = at(3);
    ctx.fillStyle = '#ffd400';
    ctx.fillRect(x, y, S, S);
    ctx.fillStyle = '#c8102e';
    ctx.fillRect(x, y + S * 0.38, S, S * 0.24);
  }
  // 4–7: team flags
  // a flag for every team: primary field, secondary + accent bands, the name
  const teamFlag = (k: number, team: number) => {
    const [x, y] = at(k);
    const t = TEAMS[team % TEAMS.length];
    ctx.fillStyle = t.primary;
    ctx.fillRect(x, y, S, S);
    ctx.fillStyle = t.secondary;
    ctx.fillRect(x, y + S * 0.66, S, S * 0.18);
    ctx.fillStyle = t.accent;
    ctx.fillRect(x, y + S * 0.62, S, S * 0.04);
    ctx.save();
    ctx.font = `900 58px "Titillium Web", "Arial Narrow", Arial, sans-serif`;
    const w = ctx.measureText(t.short).width;
    const k2 = Math.min(1, (S * 0.88) / w);
    ctx.translate(x + S / 2, y + S * 0.38);
    ctx.scale(k2, 1);
    txt(0, 0, t.short, 58, t.ink);
    ctx.restore();
  };
  for (let k = 0; k < Math.min(11, TEAMS.length); k++) teamFlag(TEAM_FLAG0 + k, k);
  // chequered
  {
    const [x, y] = at(15);
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4';
        ctx.fillRect(x + (i * S) / 8, y + (j * S) / 8, S / 8 + 1, S / 8 + 1);
      }
  }
  return canvasTexture(canvas, true, 4);
}

function flagMaterial(tex: THREE.Texture, uniforms: { uTime: THREE.IUniform }): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide, map: tex });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uWind = weatherUniforms.uWind;
    Object.assign(sh.uniforms, crowdUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform vec2 uWind;\nattribute float aDesign;\nattribute float aBig;\nattribute float aS;\n${REACT_GLSL}`)
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#ifdef USE_MAP
  vMapUv = vec2( ( mod( aDesign, 4.0 ) + uv.x ) / 4.0, ( 3.0 - floor( aDesign / 4.0 ) + uv.y ) / 4.0 );
#endif`,
      )
      // a flag on a pole flies downwind (every pole on the circuit the same way), and how it flies is
      // the wind's strength at a glance: limp down the pole in a calm, drooping and rolling in a breeze,
      // straight out and snapping in a gale (Beaufort: a flag 'extended' from ~6 m/s). Turned about
      // the pole (local y) and drooped about its top hoist corner — the lighting normal with it.
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
float flagWl = length( uWind );
float flagYaw = 0.0;
float flagDroop = 0.0;
if ( aBig > 0.5 ) {
  vec3 fx = ( modelMatrix * instanceMatrix * vec4( 1.0, 0.0, 0.0, 0.0 ) ).xyz;
  float yaw0 = atan( -fx.z, fx.x );
  vec2 wdir = flagWl > 0.05 ? uWind / flagWl : vec2( 1.0, 0.0 );
  float dy = atan( -wdir.y, wdir.x ) - yaw0;
  flagYaw = atan( sin( dy ), cos( dy ) ) * smoothstep( 0.4, 2.5, flagWl );
  flagDroop = mix( 1.2, 0.06, smoothstep( 0.5, 7.0, flagWl ) );
  float cyw = cos( flagYaw ), syw = sin( flagYaw );
  float cdr = cos( flagDroop ), sdr = sin( flagDroop );
  objectNormal.xy = vec2( objectNormal.x * cdr + objectNormal.y * sdr, -objectNormal.x * sdr + objectNormal.y * cdr );
  objectNormal.xz = vec2( objectNormal.x * cyw + objectNormal.z * syw, -objectNormal.x * syw + objectNormal.z * cyw );
}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  float id = float( gl_InstanceID );
  float k = uv.x;
  float ws = 1.0 + flagWl * 0.15;
  float sp = mix( 6.0, 3.2, aBig ) * ws;
  float ph = uTime * sp + id * 2.1 - k * mix( 5.0, 3.0, aBig );
  // (a pole flag: small rolls in a calm, big waves in a breeze, short quick ripples once it is flying
  // straight out)
  float amp = mix( 0.16, 0.45 * mix( 0.35, 1.0, smoothstep( 0.5, 4.0, flagWl ) ) * mix( 1.0, 0.55, smoothstep( 7.0, 14.0, flagWl ) ), aBig );
  transformed.z += sin( ph ) * amp * k;
  transformed.y += sin( ph * 0.7 ) * amp * 0.3 * k;
  if ( aBig > 0.5 ) {
    // droop about the top of the hoist, then turn about the pole
    float cdr = cos( flagDroop ), sdr = sin( flagDroop );
    vec2 q = vec2( transformed.x, transformed.y - 0.46 );
    transformed.xy = vec2( q.x * cdr + q.y * sdr, -q.x * sdr + q.y * cdr ) + vec2( 0.0, 0.46 );
    float cyw = cos( flagYaw ), syw = sin( flagYaw );
    transformed.xz = vec2( transformed.x * cyw + transformed.z * syw, -transformed.x * syw + transformed.z * cyw );
  }
  // hand-held flags are waved from side to side, hard when the cars come by
  float fe = ( 1.0 - aBig ) * min( crowdExcite( aS ), 2.0 );
  float sway = sin( uTime * 1.7 + id ) * 0.35 * ( 1.0 - min( fe, 1.0 ) * 0.6 ) + sin( uTime * 4.3 + id ) * 0.45 * min( fe, 1.4 );
  transformed.x += ( 1.0 - aBig ) * sway * ( position.y + 1.4 ) * 0.3;
  transformed.y += fe * 0.15;
}`,
      );
  };
  mat.customProgramCacheKey = () => 'apex-flag-v5';
  return mat;
}

// ---------------------------------------------------------------- build


export function buildGrandstands(layout: Layout, track: Track, map: WorldMap): GrandstandBuild {
  const group = new THREE.Group();
  group.name = 'Grandstands';
  // every stand's structure, the flagpoles and the screen frames: one mesh, classed for archMaterial
  const arch = new MeshBuilder();
  // (their slender parts — seats, rails, truss webs, bracing, stairs — drawn but casting no shadow)
  const archFine = new MeshBuilder();
  const boards = new MeshBuilder();
  const r = rng(2024);
  const people: Person[] = [];
  const flags: Flag[] = [];
  const standRanges: [number, number][] = [];
  // the concourses behind the stands (people walking them: src/people/strollers.ts)
  const concourse: THREE.Vector3[][] = [];

  const reds = ['#c8102e', '#d4202c', '#a50d22', '#e53935', '#8e0c1c', '#c8102e', '#b3101f'].map((h) => new THREE.Color(h));
  const others = [
    ...TEAMS.map((t) => t.primary), '#ffd400', '#ffd400', '#ffffff', '#f2f2f2', '#1a1a1a', '#2b2b2b', '#7a7a7a', '#1b2552', '#6fa8dc', '#d9c7a0', '#2e7d32',
  ].map((h) => new THREE.Color(h));
  // Monza: a sea of red. Spa: the orange army from over the border, Belgian colours, every team's shirts
  const oranges = ['#ff7b00', '#ff8c1a', '#f26b00', '#ff9933', '#e86a10'].map((h) => new THREE.Color(h));
  const belgian = ['#1a1a1a', '#fdda24', '#ef3340'].map((h) => new THREE.Color(h));
  const brits = ['#012169', '#c8102e', '#f2f2f2', '#ff8000', '#1a3e8c'].map((h) => new THREE.Color(h));
  // Suzuka: white and Hinomaru red, the home team's blue, and team kit everywhere (Japanese fans love merch)
  const japan = ['#f4f4f4', '#ffffff', '#bc002d', '#e60012', '#1f3c88', '#0a0a0a', '#f2f2f2'].map((h) => new THREE.Color(h));
  const usa = AUSTIN_FANS.map((h) => new THREE.Color(h));
  // Spielberg: red-white-red, the Dutch orange army, Red Bull navy
  const aut = SPIELBERG_FAN_COLOURS.austria.map((h) => new THREE.Color(h));
  const rbull = SPIELBERG_FAN_COLOURS.redbull.map((h) => new THREE.Color(h));
  // Hungaroring: red-white-green, the Dutch orange army, the Finns' blue and white
  const magyar = HUNGARORING_FAN_COLOURS.hungary.map((h) => new THREE.Color(h));
  const finns = HUNGARORING_FAN_COLOURS.finland.map((h) => new THREE.Color(h));
  // Montréal: the Maple Leaf's red and white, Québec blue, Ferrari red for Gilles
  const canada = MONTREAL_FAN_COLOURS.map((h) => new THREE.Color(h));
  // Sakhir: Bahrain red and white, white thobes, a big international crowd in team kit
  const bahrain = SAKHIR_FANS.map((h) => new THREE.Color(h));
  // Melbourne: green and gold, papaya orange for the local hero
  const aussie = MELBOURNE_FAN_COLOURS.map((h) => new THREE.Color(h));
  // Yas Marina: white kanduras, black abayas, the UAE's green and red, and an international crowd in team kit
  const emirati = YAS_FAN_COLOURS.map((h) => new THREE.Color(h));
  // Zandvoort: a sea of orange, a little red-white-blue
  const oranje = ZANDVOORT_FANS.oranje.map((h) => new THREE.Color(h));
  const holland = ZANDVOORT_FANS.holland.map((h) => new THREE.Color(h));
  // Mexico City: el Tricolor everywhere, Checo's Red Bull navy
  const tricolor = MEXICO_FANS.tricolor.map((h) => new THREE.Color(h));
  const checo = MEXICO_FANS.checo.map((h) => new THREE.Color(h));
  const fanColor = () => {
    const q = r();
    const c =
      map.venue === 'zandvoort'
        ? q < 0.84 ? oranje[Math.floor(r() * oranje.length)] : q < 0.9 ? holland[Math.floor(r() * holland.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'interlagos'
        ? q < 0.46 ? BRAZIL_FANS[Math.floor(r() * BRAZIL_FANS.length)] : q < 0.52 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'mexico'
        ? q < 0.46 ? tricolor[Math.floor(r() * tricolor.length)] : q < 0.6 ? checo[Math.floor(r() * checo.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'yasmarina'
        ? q < 0.3 ? emirati[Math.floor(r() * emirati.length)] : q < 0.38 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'melbourne'
        ? q < 0.34 ? aussie[Math.floor(r() * aussie.length)] : q < 0.44 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'sakhir'
        ? q < 0.32 ? bahrain[Math.floor(r() * bahrain.length)] : q < 0.42 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'montreal'
        ? q < 0.34 ? canada[Math.floor(r() * canada.length)] : q < 0.46 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'hungaroring'
        ? q < 0.28 ? magyar[Math.floor(r() * magyar.length)] : q < 0.44 ? oranges[Math.floor(r() * oranges.length)] : q < 0.5 ? finns[Math.floor(r() * finns.length)] : q < 0.56 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'spielberg'
        ? q < 0.3 ? aut[Math.floor(r() * aut.length)] : q < 0.44 ? oranges[Math.floor(r() * oranges.length)] : q < 0.5 ? rbull[Math.floor(r() * rbull.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'austin'
        ? q < 0.4 ? usa[Math.floor(r() * usa.length)] : q < 0.46 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'suzuka'
        ? q < 0.34 ? japan[Math.floor(r() * japan.length)] : q < 0.4 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'airfield'
        ? q < 0.3 ? brits[Math.floor(r() * brits.length)] : q < 0.42 ? oranges[Math.floor(r() * oranges.length)] : q < 0.5 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)]
        : map.venue === 'ardennes'
        ? q < 0.34 ? oranges[Math.floor(r() * oranges.length)] : q < 0.44 ? belgian[Math.floor(r() * belgian.length)] : q < 0.52 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)]
        : q < 0.45 ? reds[Math.floor(r() * reds.length)] : others[Math.floor(r() * others.length)];
    // a good share of every crowd wears team kit
    if (q > (map.venue === 'zandvoort' ? 0.93 : 0.7)) {
      const sh = teamShirts[pickTeam()];
      return sh[Math.floor(r() * sh.length)].clone().multiplyScalar(0.85 + r() * 0.2);
    }
    return c.clone().multiplyScalar(0.82 + r() * 0.25);
  };
  // every team has its following, bigger for the big names
  const FOLLOWING = [3.2, 1.8, 1.8, 2.2, 1.1, 0.8, 0.9, 0.7, 0.7, 0.8, 0.7];
  const totalF = FOLLOWING.slice(0, TEAMS.length).reduce((a, b) => a + b, 0);
  const pickTeam = () => {
    let x = r() * totalF;
    for (let k = 0; k < TEAMS.length; k++) {
      x -= FOLLOWING[k] ?? 0.7;
      if (x <= 0) return k;
    }
    return 0;
  };
  const teamShirts = TEAMS.map((t) => [t.primary, t.primary, t.secondary].map((h) => new THREE.Color(h)));
  const flagDesign = () => {
    const q = r();
    if (map.venue === 'mexico' && q < 0.66) return q < 0.36 ? 0 : q < 0.46 ? 1 : q < 0.56 ? 2 : 3;
    if (q < (map.venue === 'zandvoort' ? 0.72 : 0.4)) return q < 0.18 ? 0 : q < 0.28 ? 1 : q < 0.35 ? 2 : 3;
    if (q < 0.43) return 15;
    return TEAM_FLAG0 + pickTeam();
  };

  let sponsorK = 0;
  const shellCtx: StandCtx = {
    venue: map.venue,
    r,
    fanColor,
    flagDesign,
    sponsor: () => sponsorUV(sponsorK++),
    seats: map.venue === 'zandvoort' ? ZANDVOORT_SEATS : VENUE_SEATS[map.venue] ?? SEAT_SCHEMES,
  };
  const glassGeo = new GlassGeo();
  const stands = layout.grandstands;
  stands.forEach((g: GrandstandSpec) => {
    const L = g.length;
    const shell = buildStandShell(g, shellCtx);
    const depth = shell.depth;
    // place: local −z faces the track
    const front = g.center.clone().addScaledVector(g.facing, g.depth / 2);
    const zAxis = g.facing.clone().negate();
    const yAxis = new THREE.Vector3(0, 1, 0);
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
    const M = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis).setPosition(front.x, g.y0, front.z);
    shell.arch.transform(M);
    shell.fine.transform(M);
    shell.boards.transform(M);
    // (the long axis, for the ribs, seats and panel joints in archMaterial)
    tagAxis(shell.arch, 0, Math.atan2(xAxis.z, xAxis.x));
    tagAxis(shell.fine, 0, Math.atan2(xAxis.z, xAxis.x));
    appendInto(arch, shell.arch);
    appendInto(archFine, shell.fine);
    appendInto(boards, shell.boards);
    const out = zAxis.clone().negate();
    for (const q of shell.glass) {
      const A = q.a.applyMatrix4(M), B = q.b.applyMatrix4(M), C = q.c.applyMatrix4(M), D = q.d.applyMatrix4(M);
      glassGeo.quad(A, B, C, D, out, q.x0, q.x1, g.y0 + q.floor, g.y0 + q.ceil, q.depth);
    }
    const standPeople = shell.people;
    const standFlags = shell.flags;
    if (L > 24) {
      const path: THREE.Vector3[] = [];
      const n = Math.max(2, Math.round((L - 8) / 10) + 1);
      for (let k = 0; k < n; k++) {
        const v = new THREE.Vector3(-L / 2 + 4 + ((L - 8) * k) / (n - 1), 0, depth + 5.5).applyMatrix4(M);
        v.y = Math.max(map.height(v.x, v.z), g.y0 - 3);
        path.push(v);
      }
      concourse.push(path);
    }
    let sLo = Infinity, sHi = -Infinity, hint = -1;
    for (const p of standPeople) {
      p.m.premultiply(M);
      const pr = track.project(p.m.elements[12], p.m.elements[14], hint);
      hint = pr.index;
      p.s = pr.s;
      sLo = Math.min(sLo, pr.s);
      sHi = Math.max(sHi, pr.s);
      people.push(p);
    }
    // (a stand across the start line would span the whole lap: no Mexican waves there)
    if (standPeople.length && sHi - sLo < Math.min(600, track.length / 3)) standRanges.push([sLo, sHi]);
    for (const f of standFlags) {
      f.m.premultiply(M);
      flags.push(f);
    }
  });

  // ---------------------------------------------------------------- flagpoles behind the stands
  for (const fp of layout.flagpoles) {
    const y = map.height(fp.x, fp.z);
    const H = 11 + r() * 3;
    const m = new THREE.Matrix4().makeTranslation(fp.x, y, fp.z);
    const v0 = arch.vertexCount;
    arch.box(new THREE.Matrix4().makeScale(0.16, H, 0.16).setPosition(fp.x, y + H / 2, fp.z), STEEL);
    tagClass(arch, v0, ARCH.STEEL);
    const fm = new THREE.Matrix4().makeRotationY(r() * Math.PI * 2).setPosition(fp.x, y + H - 1.6, fp.z);
    fm.multiply(new THREE.Matrix4().makeScale(2.6, 2.6, 2.6));
    flags.push({ m: fm, design: flagDesign(), big: 1 });
    void m;
  }

  // ---------------------------------------------------------------- big screens
  // (the LED face: the live world feed, bigScreens.ts / game/ScreenFeed.ts)
  const screenMB = new MeshBuilder();
  const screenSizes: { w: number; h: number }[] = [];
  const sites: ScreenSite[] = [];
  for (const sc of layout.screens as ScreenSpec[]) {
    const lsteel = new MeshBuilder();
    const lscr = new MeshBuilder();
    const bottom = 5.5;
    lsteel.aabb(-sc.w / 2 - 0.4, bottom - 0.4, -0.5, sc.w / 2 + 0.4, bottom + sc.h + 0.4, 0.1, STEEL_DARK);
    for (const sx of [-1, 1]) lsteel.aabb(sx * sc.w * 0.3 - 0.3, -1, -0.8, sx * sc.w * 0.3 + 0.3, bottom, -0.2, STEEL_DARK);
    // the back: a truss frame, a walkway and the electronics cabinets (not a blank slab)
    for (let k = 0; k <= 4; k++) {
      const y = bottom - 0.2 + (k / 4) * (sc.h + 0.2);
      lsteel.aabb(-sc.w / 2 - 0.3, y - 0.09, -0.95, sc.w / 2 + 0.3, y + 0.09, -0.75, STEEL);
    }
    const nV = Math.max(3, Math.round(sc.w / 2.2));
    for (let k = 0; k <= nV; k++) {
      const x = -sc.w / 2 + (k / nV) * sc.w;
      lsteel.aabb(x - 0.08, bottom - 0.3, -0.95, x + 0.08, bottom + sc.h + 0.2, -0.75, STEEL);
    }
    lsteel.aabb(-sc.w / 2, bottom - 0.5, -1.9, sc.w / 2, bottom - 0.38, -0.5, STEEL_DARK);
    for (const sx of [-0.25, 0.25]) lsteel.aabb(sx * sc.w - 0.6, bottom - 0.38, -1.7, sx * sc.w + 0.6, bottom + 1.6, -1.0, srgb(0x9aa0a8));
    lscr.quad4(new THREE.Vector3(-sc.w / 2, bottom, 0.12), new THREE.Vector3(sc.w / 2, bottom, 0.12), new THREE.Vector3(sc.w / 2, bottom + sc.h, 0.12), new THREE.Vector3(-sc.w / 2, bottom + sc.h, 0.12), new THREE.Color(1, 1, 1));
    const M = new THREE.Matrix4().makeRotationY(sc.rot).setPosition(sc.x, map.height(sc.x, sc.z), sc.z);
    lsteel.transform(M);
    lscr.transform(M);
    tagClass(lsteel, 0, ARCH.STEEL);
    appendInto(arch, lsteel);
    screenMB.append(lscr);
    screenSizes.push({ w: sc.w, h: sc.h });
    sites.push({
      center: new THREE.Vector3(0, bottom + sc.h / 2, 0.12).applyMatrix4(M),
      normal: new THREE.Vector3(Math.sin(sc.rot), 0, Math.cos(sc.rot)),
      w: sc.w,
      h: sc.h,
    });
  }

  // ---------------------------------------------------------------- fans on the grass banks
  for (const b of layout.banks as SpectatorBank[]) {
    if (b.sB - b.sA > 80) standRanges.push([b.sA, b.sB]);
    const f = track.frame(b.sA);
    const p = new THREE.Vector3();
    for (let s = b.sA; s <= b.sB; s += 0.7) {
      track.frame(s, f);
      const lo = Math.min(Math.abs(b.latA), Math.abs(b.latB)), hi = Math.max(Math.abs(b.latA), Math.abs(b.latB));
      // denser near the fence, thinning up the bank
      for (let q = 0; q < 3; q++) {
        const u = Math.pow(r(), 1.7);
        if (r() > b.density * (1 - u * 0.6)) continue;
        const lat = b.side * (lo + 0.8 + u * (hi - lo - 1.6));
        track.point(s + (r() - 0.5) * 0.6, lat, 0, p);
        const y = map.height(p.x, p.z);
        const face = Math.atan2(-f.right.x * b.side, -f.right.z * b.side) + (r() - 0.5) * 0.7;
        const sc = 1.25 + r() * 0.12;
        const m = new THREE.Matrix4().makeRotationY(face + Math.PI).setPosition(p.x, y, p.z);
        m.multiply(new THREE.Matrix4().makeScale(sc, sc, sc));
        people.push({ m, c: fanColor(), shade: 1, s });
        if (r() < 0.03) {
          const fm = new THREE.Matrix4().makeRotationY(face + Math.PI).setPosition(p.x, y + 2.3, p.z);
          flags.push({ m: fm, design: flagDesign(), big: 0, s });
        }
      }
    }
  }

  // ---------------------------------------------------------------- nobody on the track
  // A stand or a bank laid out along one stretch can reach toward another (a stadium section, a
  // hairpin, a parallel straight): any fan that ends up on a road or inside its barriers goes,
  // and so does any concourse walk that would cross one.
  const onCircuit = (x: number, z: number, hint = -1) => {
    // (perf) nowhere near the centreline (the far rows of most stands): off it, without project()'s whole-lap scan
    if (!track.nearCentre(x, z)) return false;
    const pr = track.project(x, z, hint);
    const lat = Math.abs(pr.lateral);
    if (lat < track.halfWidthAt(pr.s) + 3) return true;
    return lat < track.barrierAt(pr.s, pr.lateral < 0 ? -1 : 1) + 0.8 && !track.inPit(pr.s);
  };
  {
    let k = 0;
    for (const p of people) if (!onCircuit(p.m.elements[12], p.m.elements[14])) people[k++] = p;
    people.length = k;
    k = 0;
    for (const f of flags) if (!onCircuit(f.m.elements[12], f.m.elements[14])) flags[k++] = f;
    flags.length = k;
    k = 0;
    for (const path of concourse) if (!path.some((q) => onCircuit(q.x, q.z))) concourse[k++] = path;
    concourse.length = k;
  }

  // ---------------------------------------------------------------- meshes
  const boardTex = sponsorTexture();
  // (boards sit a few cm proud of the stands: pulled forward in depth so they don't z-fight far out)
  const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.55, metalness: 0, emissiveMap: boardTex, emissive: 0xffffff, emissiveIntensity: 0.14, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });
  const add = (mb: MeshBuilder, mat: THREE.Material, name: string, cast: boolean, custom = false) => {
    if (mb.vertexCount === 0) return;
    const g = mb.geometry(custom);
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
  };
  const archMat = archMaterial();
  add(arch, archMat, 'stands_structure', true, true);
  add(archFine, archMaterial(true), 'stands_detail', false, true);
  add(boards, boardMat, 'stands_boards', false);
  if (glassGeo.pos.length) {
    // the hospitality levels: the pit building's interior-mapped glass (lit rooms with depth)
    const gm = new THREE.Mesh(glassGeo.geometry(), glassMaterial());
    gm.name = 'stands_glass';
    gm.receiveShadow = true;
    gm.matrixAutoUpdate = false;
    group.add(gm);
  }
  if (screenMB.vertexCount > 0) {
    const g = screenMB.geometry(false);
    g.setAttribute('aScr', screenSizeAttribute(screenSizes));
    const m = new THREE.Mesh(g, bigScreenMaterial());
    m.name = 'big_screens';
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
    screenSites.list = sites;
    screenSites.root = m;
  }

  // crowd
  const uniforms = { uTime: { value: 0 } };
  const personGeo = new THREE.PlaneGeometry(0.62, 1.24);
  personGeo.translate(0, 0.62, 0);
  personGeo.rotateY(Math.PI);
  const nrm = personGeo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 0.55, -0.83);
  const shade = new Float32Array(people.length);
  people.forEach((p, i) => (shade[i] = p.shade));
  personGeo.setAttribute('aShade', new THREE.InstancedBufferAttribute(shade, 1));
  // where along the track each fan watches from (what the crowd reacts to is in track distance)
  // (perf) one projection per 8 m cell: a fan far from the track sends project() round the whole lap,
  // and the crowd's reactions need no finer a place than that
  const cellS = new Map<number, number>();
  const trackS = (list: { m: THREE.Matrix4; s?: number }[]) => {
    const out = new Float32Array(Math.max(1, list.length));
    let hint = -1;
    list.forEach((p, i) => {
      if (p.s === undefined) {
        const x = p.m.elements[12], z = p.m.elements[14];
        const key = (Math.floor(x / 8) + 4096) * 8192 + Math.floor(z / 8) + 4096;
        let s = cellS.get(key);
        if (s === undefined) {
          const pr = track.project(x, z, hint);
          hint = pr.index;
          cellS.set(key, (s = pr.s));
        }
        p.s = s;
      }
      out[i] = p.s;
    });
    return out;
  };
  personGeo.setAttribute('aS', new THREE.InstancedBufferAttribute(trackS(people), 1));
  crowdReactions.setTrack(track.length, standRanges);
  const atlas = crowdAtlas();
  const crowd = new THREE.InstancedMesh(personGeo, crowdMaterial(atlas.tex, uniforms, atlas.variants), Math.max(1, people.length));
  people.forEach((p, i) => {
    crowd.setMatrixAt(i, p.m);
    crowd.setColorAt(i, p.c);
  });
  crowd.count = people.length;
  crowd.instanceMatrix.needsUpdate = true;
  if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
  crowd.computeBoundingSphere();
  crowd.name = 'crowd';
  crowd.receiveShadow = true;
  group.add(crowd);

  // flags
  const flagGeo = new THREE.PlaneGeometry(1.4, 0.92, 8, 2);
  flagGeo.translate(0.7, 0, 0);
  const design = new Float32Array(Math.max(1, flags.length));
  const big = new Float32Array(Math.max(1, flags.length));
  flags.forEach((f, i) => {
    design[i] = f.design;
    big[i] = f.big;
  });
  flagGeo.setAttribute('aDesign', new THREE.InstancedBufferAttribute(design, 1));
  flagGeo.setAttribute('aBig', new THREE.InstancedBufferAttribute(big, 1));
  flagGeo.setAttribute('aS', new THREE.InstancedBufferAttribute(trackS(flags), 1));
  const flagMesh = new THREE.InstancedMesh(flagGeo, flagMaterial(flagAtlas(map.venue), uniforms), Math.max(1, flags.length));
  flags.forEach((f, i) => flagMesh.setMatrixAt(i, f.m));
  flagMesh.count = flags.length;
  flagMesh.instanceMatrix.needsUpdate = true;
  flagMesh.computeBoundingSphere();
  flagMesh.name = 'flags';
  group.add(flagMesh);

  // venue landmarks (Ferris wheel, crossover bridge, hospitality, camera towers…)
  group.add(buildLandmarks(layout, track, map).group);

  return {
    group,
    people: people.length,
    flags: flags.length,
    concourse,
    update(t: number) {
      uniforms.uTime.value = t;
    },
  };
}
