/** Work for people's loading on two other cores (aside.worker.ts); they go home when nothing has come for a while */
let team: Worker[] = [], next = 0, home = 0; const wait = new Map<number, { ok: (o: any) => void; no: (e: Error) => void }>();
export function aside(job: 'part' | 'frames' | 'detail' | 'patterns', m: object = {}, move: ArrayBuffer[] = []): Promise<any> {
  clearTimeout(home); const id = next++; let w = team[id % 2]; if (!w) { w = team[id % 2] = new Worker(new URL('./aside.worker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e) => { const q = wait.get(e.data.id); wait.delete(e.data.id); if (e.data.bad) q?.no(new Error(e.data.bad)); else q?.ok(e.data.out); if (!wait.size) { clearTimeout(home); home = window.setTimeout(() => { for (const x of team) x?.terminate(); team = []; }, 15000); } }; }
  return new Promise((ok, no) => { wait.set(id, { ok, no }); w.postMessage({ id, job, m }, move); });
}
