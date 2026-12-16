/**
 * Story or Free Play. Two separate lives, each with its own money, homes, cars and guns. Free Play keeps the saves the
 * game has always had and everything in it; Story starts small: one pistol, and what you can pay for.
 */
export type Mode = 'story' | 'free';
export const mode: { now: Mode } = { now: 'free' };
export const inStory = () => mode.now === 'story';

/** where this mode keeps a thing (names account.ts sends up to the cloud) */
export const saveKey = (what: 'save' | 'life' | 'garage' | 'guns', m: Mode = mode.now) => `saltwater.${m === 'story' ? 'story' : ''}${what}.v1`;

export function readSave<T>(what: Parameters<typeof saveKey>[0], m: Mode = mode.now): T | null {
  try {
    const s = JSON.parse(localStorage.getItem(saveKey(what, m)) ?? 'null');
    return s && typeof s === 'object' ? (s as T) : null;
  } catch {
    return null;
  }
}
export function writeSave(what: Parameters<typeof saveKey>[0], v: unknown) {
  try {
    localStorage.setItem(saveKey(what), JSON.stringify(v));
  } catch {
    /* private mode */
  }
}
