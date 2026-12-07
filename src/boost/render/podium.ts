import * as THREE from 'three';

/**
 * The showroom turntable the menus stand your car on: a low bevelled disc of dark brushed metal on
 * the centre spot, a lit ring round its shoulder in the menu's volt green, slow light chasing round
 * it, and a soft pool of light on the turf under it. Sim frame (cm, z up); the car rests on top.
 */
export const PODIUM_H = 12;

export function buildPodium(): { group: THREE.Group; update: (t: number) => void } {
  const g = new THREE.Group();
  const R = 132;
  // the disc: a shallow bevelled cylinder (lathe), its top slightly inset
  const prof = [
    new THREE.Vector2(0, PODIUM_H),
    new THREE.Vector2(R - 12, PODIUM_H),
    new THREE.Vector2(R - 4, PODIUM_H - 2),
    new THREE.Vector2(R, PODIUM_H - 7),
    new THREE.Vector2(R + 4, 0),
  ];
  const lathe = new THREE.LatheGeometry(prof, 96);
  lathe.rotateX(Math.PI / 2);
  const metal = new THREE.MeshPhysicalMaterial({ color: 0x14171e, roughness: 0.32, metalness: 0.85, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  metal.userData.keepCoat = true;
  const disc = new THREE.Mesh(lathe, metal);
  disc.receiveShadow = true;
  g.add(disc);
  // the top: brushed rings and a faint logo-free radial pattern
  const topM = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; varying vec2 vP;
      void main(){
        float r = length(vP);
        float a = atan(vP.y, vP.x);
        float rings = 0.5 + 0.5 * sin(r * 1.6);
        vec3 c = mix(vec3(0.03, 0.035, 0.045), vec3(0.06, 0.068, 0.085), rings * 0.5);
        // an inner circle of light, and spokes of it turning slowly
        float inner = exp(-pow((r - ${(R - 22).toFixed(1)}) / 1.6, 2.0));
        float spokes = pow(max(0.0, cos(a * 6.0 - uT * 0.6)), 40.0) * smoothstep(30.0, ${(R - 30).toFixed(1)}, r) * (1.0 - smoothstep(${(R - 24).toFixed(1)}, ${(R - 20).toFixed(1)}, r));
        c += vec3(0.83, 1.0, 0.23) * (inner * 1.6 + spokes * 0.18);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const top = new THREE.Mesh(new THREE.CircleGeometry(R - 12, 96), topM);
  top.position.z = PODIUM_H + 0.3;
  g.add(top);
  // the lit ring round the shoulder, a light chasing round it
  const ringM = new THREE.ShaderMaterial({
    uniforms: { uT: topM.uniforms.uT },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; varying vec3 vP;
      void main(){
        float a = atan(vP.y, vP.x);
        float chase = pow(0.5 + 0.5 * sin(a * 2.0 - uT * 2.2), 8.0);
        vec3 c = vec3(0.83, 1.0, 0.23) * (1.6 + 2.4 * chase);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R - 1.5, 1.8, 8, 160), ringM);
  ring.position.z = PODIUM_H - 5;
  g.add(ring);
  // the pool of light on the turf round it
  const poolM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: topM.uniforms.uT },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; varying vec2 vU;
      void main(){
        float d = length(vU);
        float a = exp(-pow((d - 0.42) / 0.12, 2.0)) * 0.45 + exp(-d * d * 3.0) * 0.12;
        gl_FragColor = vec4(vec3(0.5, 0.7, 0.16) * a, a);
      }`,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(R * 4.6, R * 4.6), poolM);
  pool.position.z = 1;
  pool.renderOrder = 3;
  g.add(pool);
  return {
    group: g,
    update(t) {
      topM.uniforms.uT.value = t;
    },
  };
}
