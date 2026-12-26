import type { Ctx } from './ctx';
/** The light and the picture. Two engines behind one door: gfx/real.ts (WebGPU: the game as it is meant to look) and gfx/simple.ts (no WebGPU: a plain, correct picture).
 *  ?q=low|medium|high|ultra quality   ?eng=1 the plain one   ?webgl force WebGL   ?gpu measure each pass (BB.eng.timings())   ?dyn=0 no dynamic resolution. How materials, lamps and layers work: docs/biscayne/ENGINE.md */

/** what the renderer must be started with: depth with 1 near and 0 far (no flicker of thin things miles away), and as many textures per material as the chip allows */
export async function rendererOptions(q: URLSearchParams): Promise<any> {
  if (q.has('webgl')) return { forceWebGL: true }; if (q.get('eng') === '1') return {}; const a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null); if (!a) return {};
  const l = a.limits as any, want: Record<string, number> = {}; for (const [k, n] of [['maxSampledTexturesPerShaderStage', 48], ['maxColorAttachmentBytesPerSample', 64], ['maxBufferSize', 1 << 30], ['maxStorageBufferBindingSize', 1 << 30], ['maxInterStageShaderVariables', 28]] as const) if (l[k]) want[k] = Math.min(l[k], n);
  return { reversedDepthBuffer: true, requiredLimits: want };
}
export async function makeEngine(c: Ctx): Promise<any> {
  if (c.q.get('eng') !== '1' && (c.renderer.backend as any).isWebGPUBackend) return (await import('./gfx/real')).makeReal(c);
  return (await import('./gfx/simple')).makeSimple(c);
}
