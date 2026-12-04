/**
 * Photographic surfaces for the printed trackside (Higgsfield GPT Image 2.6, cut by
 * tools/build_wear.py into public/textures/wear_*.webp, each tiling left to right):
 *
 *  - belt      white-painted tyre-wall belt: a multiply map (white = untouched paint; rub marks,
 *              chips and grime darker) laid over every belt colour and the printed partner logos
 *  - concrete  the barrier wall face, multiply map the same way
 *  - tyretop   tyre stacks seen from above (TV and helicopter views), drawn as is
 *  - tyreside  the stacks' ends, drawn as is
 *  - tecpro    white polyethylene barrier block (scuffs, rubber, grime), multiplied by each block's colour
 *
 * Fetched with the ground textures (loadAsphaltScan) so they are in before the atlas is drawn;
 * a missing one leaves that cell's canvas drawing as it was.
 */
export type TrackPhoto = 'belt' | 'concrete' | 'tyretop' | 'tyreside' | 'tecpro';

const got = new Map<TrackPhoto, ImageBitmap>();
let loadP: Promise<void> | null = null;

export function loadTrackPhotos(): Promise<void> {
  return (loadP ??= Promise.all(
    (['belt', 'concrete', 'tyretop', 'tyreside', 'tecpro'] as const).map(async (n) => {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}textures/wear_${n}.webp`);
        if (!r.ok) throw new Error(`${r.status}`);
        got.set(n, await createImageBitmap(await r.blob()));
      } catch (e) {
        console.warn(`trackside photo ${n} unavailable, drawing it`, e);
      }
    }),
  ).then(() => undefined));
}

export function trackPhoto(n: TrackPhoto): ImageBitmap | undefined {
  return got.get(n);
}

/** Multiply a cell by a wear map (scaled to the cell; `shift` 0..1 slides it so neighbours differ). */
export function multiplyPhoto(ctx: CanvasRenderingContext2D, bmp: ImageBitmap, x: number, y: number, W: number, H: number, shift = 0, alpha = 1): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, W, H);
  ctx.clip();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = alpha;
  const dx = x - Math.round(shift * W);
  ctx.drawImage(bmp, dx, y, W, H);
  if (shift) ctx.drawImage(bmp, dx + W, y, W, H);
  ctx.restore();
}

/** Draw a photo over a whole cell. */
export function drawPhoto(ctx: CanvasRenderingContext2D, bmp: ImageBitmap, x: number, y: number, W: number, H: number): void {
  ctx.drawImage(bmp, x, y, W, H);
}
