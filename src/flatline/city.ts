import * as THREE from 'three';
import { SKYF, SUN, U } from './look.ts';

/** What is round the roof: the sky, and the city a long way down. Three draws. */
const STREET = -215, BLOCK = 62;
const rng = (s: number) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
/** the far off goes into the colour of the sky behind it */
const HAZE = /* glsl */ `vec3 haze( vec3 c, vec3 p ) { vec3 d = p - cameraPosition; float l = length( d ); d /= l; vec3 h = skyAt( normalize( vec3( d.x, 0.035, d.z ) ), 5.0 );
  h = min( h, vec3( 3.2, 2.0, 1.6 ) ) * vec3( 0.5, 0.36, 0.34 ); float low = exp( - max( p.y + 215.0, 0.0 ) * 0.011 ); float f = 1.0 - exp( - l * ( 0.00032 + 0.0011 * low ) ); return mix( c, h * mix( 1.0, 0.55, low ), f ); }`;

export function city(low: boolean): THREE.Group {
  const g = new THREE.Group(), r = rng(41), list: { x: number; z: number; w: number; d: number; h: number }[] = [], R = low ? 15 : 21, az = Math.atan2(SUN.z, SUN.x);
  for (let i = -R; i <= R; i++) for (let k = -R; k <= R; k++) {
    const l = Math.hypot(i, k);
    if (l > R || (Math.abs(i) < 1 && Math.abs(k) < 1)) continue;
    const cx = i * BLOCK, cz = k * BLOCK, toSun = Math.abs(Math.atan2(Math.sin(Math.atan2(cz, cx) - az), Math.cos(Math.atan2(cz, cx) - az))), n = l < 9 && r() < 0.55 ? 2 : 1;
    for (let q = 0; q < n; q++) {
      const w = (BLOCK - 16) * (n > 1 ? 0.5 + r() * 0.3 : 0.6 + r() * 0.38), d = (BLOCK - 16) * (0.55 + r() * 0.42), core = Math.exp(-l / 11);
      let h = 45 + r() ** 2.1 * 210 * (0.45 + core);
      if (r() < 0.13 * (0.4 + core) && l > 1.6) h = 200 + r() * 120;
      if (l < 2.6) h = Math.min(h, 176);
      if (toSun < 0.3) h = Math.min(h, 186 + r() * 14);
      list.push({ x: cx + (n > 1 ? (q ? 11 : -11) : 0) + (r() - 0.5) * 6, z: cz + (r() - 0.5) * 8, w, d, h });
      // most tall ones step in towards the top
      if (h > 130 && r() < 0.6) list.push({ x: cx + (n > 1 ? (q ? 11 : -11) : 0), z: cz, w: w * 0.62, d: d * 0.62, h: h + 14 + r() * 32 });
    }
  }
  // the one underneath
  list.push({ x: 0, z: 0, w: 60.4, d: 46.4, h: -STREET - 1.52 });
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), m = new THREE.InstancedMesh(box, new THREE.ShaderMaterial({
    uniforms: { sky: U.sky, skyK: U.skyK, bolt: U.bolt, under: U.under, night: U.night, time: U.time, sun: { value: SUN }, sunC: U.sunC },
    vertexShader: /* glsl */ `varying vec3 p, n; varying float id; void main() { vec4 w = instanceMatrix * vec4( position, 1.0 ); p = w.xyz; n = normal; id = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.71; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec3 p, n; varying float id; uniform vec3 sun, sunC; uniform float time, night; ${SKYF} ${HAZE}
      float h1( vec3 q ) { return fract( sin( dot( q, vec3( 12.98, 78.23, 37.7 ) ) ) * 43758.55 ); }
      void main() {
        vec3 c; vec3 v = normalize( p - cameraPosition ); float f0 = h1( vec3( floor( id * 3.0 ) ) );
        float lit = max( dot( n, sun ), 0.0 );
        if ( n.y > 0.5 ) c = vec3( 0.03 ) + sunC * lit * 0.12;
        else {
          vec2 u = vec2( abs( n.x ) > 0.5 ? p.z : p.x, p.y ) / vec2( 1.7 + f0 * 1.1, 3.2 ), i = floor( u ), f = fract( u ), w = fwidth( u );
          float far = clamp( max( w.x, w.y ) * 1.6 - 0.4, 0.0, 1.0 ), pane = smoothstep( 0.1, 0.1 + w.x, f.x ) * smoothstep( 0.9, 0.9 - w.x, f.x ) * smoothstep( 0.18, 0.18 + w.y, f.y ) * smoothstep( 0.86, 0.86 - w.y, f.y );
          pane = mix( pane, 0.55, far );
          float on = step( 0.74 - night * 0.16 + 0.2 * h1( vec3( i.y, id, 2.0 ) ), h1( vec3( i, id ) ) ); on = mix( on, 0.17 + night * 0.12, far );
          vec3 warm = mix( vec3( 1.0, 0.5, 0.2 ), vec3( 0.75, 0.8, 1.0 ), step( 0.82, h1( vec3( i.yx, id + 3.0 ) ) ) );
          vec3 wall = mix( vec3( 0.05, 0.045, 0.05 ), vec3( 0.11, 0.085, 0.07 ), f0 ) * ( 0.35 + lit * 5.0 * sunC );
          vec3 r = reflect( v, n ); float fr = 0.12 + 0.88 * pow( 1.0 - max( dot( - v, n ), 0.0 ), 4.0 );
          c = mix( wall, skyAt( r, 2.5 ) * fr * 0.8 + warm * on * 1.15, pane );
        }
        gl_FragColor = vec4( haze( c, p ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), list.length);
  const M = new THREE.Matrix4();
  list.forEach((b, i) => m.setMatrixAt(i, M.makeScale(b.w, b.h, b.d).setPosition(b.x, STREET, b.z)));
  m.frustumCulled = false;
  g.add(m);
  // the streets, and what is moving in them
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200).rotateX(-Math.PI / 2).translate(0, STREET, 0), new THREE.ShaderMaterial({
    uniforms: { sky: U.sky, skyK: U.skyK, bolt: U.bolt, under: U.under, night: U.night, time: U.time },
    vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */ `varying vec3 p; uniform float time; ${SKYF} ${HAZE}
      float h( float x ) { return fract( sin( x * 91.7 ) * 4375.5 ); }
      vec3 lane( float a, float s ) { float k = floor( a / ${BLOCK}.0 ), o = a - ( k + 0.5 ) * ${BLOCK}.0, l = step( abs( o ), 7.0 ), d = o > 0.0 ? 1.0 : - 1.0, q = s * 0.09 * 1.0 + d * time * ( 1.0 + h( k ) * 0.6 ), c = smoothstep( 0.32, 0.12, abs( fract( q ) - 0.5 ) ) * step( 0.35, h( floor( q ) + k * 7.0 ) ), w = smoothstep( 1.7, 0.4, abs( abs( o ) - 3.4 ) );
        return l * ( vec3( 0.16, 0.075, 0.03 ) + c * w * ( d > 0.0 ? vec3( 5.0, 0.35, 0.12 ) : vec3( 5.0, 4.0, 2.6 ) ) ); }
      void main() { vec3 c = vec3( 0.02, 0.014, 0.012 ) + lane( p.x, p.z ) + lane( p.z, p.x ); gl_FragColor = vec4( haze( c, p ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  g.add(ground);
  // red lamps on the tall ones
  const tall = list.filter((b) => b.h > 175 && b.x), pos = new Float32Array(tall.length * 3);
  tall.forEach((b, i) => pos.set([b.x, STREET + b.h + 2, b.z], i * 3));
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: U.time }, vertexShader: 'uniform float time; varying float k; void main() { k = pow( 0.5 + 0.5 * sin( time * 2.4 + position.x ), 6.0 ); vec4 v = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * v; gl_PointSize = clamp( 2600.0 / - v.z, 2.0, 16.0 ); }', fragmentShader: 'varying float k; void main() { float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vec3( 4.0, 0.25, 0.15 ) * k, 1.0 ) * smoothstep( 1.0, 0.0, r ); }' }));
  pts.frustumCulled = false; g.add(pts);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { sky: U.sky, skyK: U.skyK, bolt: U.bolt, under: U.under, night: U.night, sun: { value: SUN } },
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `varying vec3 d; uniform vec3 sun; uniform float night; ${SKYF}
      void main() { vec3 v = normalize( d ), c = skyAt( vec3( v.x, max( v.y, 0.0 ), v.z ), 0.0 ); c = mix( c, min( c, vec3( 2.6, 1.5, 1.2 ) ) * 0.5, smoothstep( 0.02, -0.06, v.y ) ); float s = max( dot( v, sun ), 0.0 );
        // by night a moon, small, behind thin cloud
        if ( night > 0.5 ) c += vec3( 0.75, 0.85, 1.0 ) * ( smoothstep( 0.99965, 0.9998, s ) * 2.2 + pow( s, 500.0 ) * 0.35 + pow( s, 40.0 ) * 0.05 );
        else c += vec3( 1.0, 0.5, 0.2 ) * ( smoothstep( 0.99935, 0.9996, s ) * 60.0 + pow( s, 900.0 ) * 5.0 + pow( s, 60.0 ) * 0.55 + pow( s, 9.0 ) * 0.1 );
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -1;
  g.add(dome);
  g.traverse((o) => { o.matrixAutoUpdate = false; });
  return g;
}
