// Muddy Sunday: the small pieces every screen is made from.
import type { Club, Kit, Player } from './data.ts';
import { club } from './data.ts';
import { helmet, portrait, badge, inks } from './sprites.ts';

export const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const on = (r: ParentNode, sel: string, f: (e: HTMLElement) => void) => r.querySelectorAll<HTMLElement>(sel).forEach((e) => e.addEventListener('click', () => f(e)));
export const seg = (name: string, now: string | number, opts: [string | number, string][]) => `<div class="seg" data-seg="${name}">${opts.map(([v, t]) => `<button data-v="${v}" class="${v === now ? 'on' : ''}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;
export const segs = (r: HTMLElement, f: (name: string, v: string) => void) => on(r, '[data-seg] button', (b) => { const g = b.parentElement!; g.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); f(g.dataset.seg!, b.dataset.v!); });
export const ord = (n: number) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');

// pictures go in as empty <i data-art="…"> marks and are painted once the page has them
const urls = new Map<string, string>();
const url = (key: string, make: () => HTMLCanvasElement) => { let u = urls.get(key); if (!u) { u = make().toDataURL(); if (urls.size > 900) urls.clear(); urls.set(key, u); } return u; };
const img = (src: string, w: number, h: number, cls = '') => `<img class="px ${cls}" src="${src}" width="${w}" height="${h}" alt="">`;
export const face = (p: Player, kit: Kit, k = 1) => img(url(`f${p.id}|${p.tone}|${p.age > 33}|${kit.jersey}|${kit.stripe}`, () => portrait(p, kit, 1)), 32 * k, 32 * k, 'face');
export const hel = (c: Club, k = 2, flip = false) => img(url(`h${c.id}`, () => helmet(c.home, 1)), 28 * k, 24 * k, flip ? 'flip' : '');
export const crest = (c: Club | string, k = 2) => { const q = typeof c === 'string' ? club(c) : c; return `<span class="crest" style="background:${q.main};padding:${k * 1.5}px">${img(url(`b${q.id}`, () => badge(q.id, ...inks(q.main, q.alt), 1)), 13 * k, 13 * k)}</span>`; };
export const tier = (n: number) => (n >= 80 ? 'a' : n >= 70 ? 'b' : n >= 60 ? 'c' : 'd');
export const ov = (n: number) => `<b class="ov ${tier(n)}">${n}</b>`;
export const bar = (n: number, cls = '') => `<i class="meterbar ${cls}"><i style="width:${Math.max(3, Math.min(100, n))}%"></i></i>`;
