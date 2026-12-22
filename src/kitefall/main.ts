import '../core/perf';
import * as THREE from 'three';
import { chromebook, chromebookBadge } from '../core/chromebook';
import { Game, prefs } from './game.ts';
import { fetchIsle } from './isle.ts';
import { loadKit } from './kit.ts';

const BASE = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'kitefall/';
async function boot() {
  const q = new URLSearchParams(location.search), $ = (i: string) => document.getElementById(i)!;
  // (the models set off at the same time as the island, not after it)
  void loadKit(BASE).catch(() => {});
  const g = new Game($('gl') as HTMLCanvasElement, chromebook() || q.has('lean'), await fetchIsle(BASE));
  Object.assign(window, { kf: g, THREE });
  (g as unknown as { test: unknown }).test = { prefs };
  g.snd.vol.sfx = prefs.sfx;
  g.snd.vol.music = prefs.music;
  await g.load(BASE, (f, s) => {
    $('lbar').style.transform = `scaleX(${f})`;
    $('lstep').textContent = s;
  });
  $('loading').classList.add('done');
  chromebookBadge('Kitefall');
  if (q.has('play')) g.solo();
  const crew = q.get('join') ?? q.get('crew');
  if (crew && /^[A-Z0-9]{4}$/i.test(crew)) g.join(crew.toUpperCase());
}
boot().catch((e) => {
  console.error(e);
  document.getElementById('loading')?.classList.remove('done');
  const s = document.getElementById('lstep');
  if (s) s.textContent = 'Could not start: ' + (e?.message ?? e);
});
