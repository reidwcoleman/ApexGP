/** how light goes through skin (the real people: entities/wounds.ts, the crowd: world/crowd.ts); SKIN_AMOUNT is 0..1 */
export const SKIN_LIGHT = (amount: string) => /* glsl */ `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  // skin is not cloth: light goes in and comes out a little further on, redder, so the edge of the shade is warm and soft
  float skNl = dot(normal, directionalLights[0].direction);
  float skW = clamp((skNl + 0.4) / 1.4, 0.0, 1.0) - clamp(skNl, 0.0, 1.0);
  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * RECIPROCAL_PI * skW * vec3(0.5, 0.17, 0.09) * 0.55 * (${amount});
}
#endif
`;
