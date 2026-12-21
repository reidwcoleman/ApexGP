// Muddy Sunday: three dares for every game. Small things worth trying, paid in money and fans.
export interface Tally { catches: number; sacks: number; ints: number; ret: number; fg: number; tds: number; runTd: number; broke: number; firsts: number; tackles: number; big: number; turnovers: number; allowed: number; deep: number; fire: number; mudYds: number; lead: number; over: boolean }
export const blank = (): Tally => ({ catches: 0, sacks: 0, ints: 0, ret: 0, fg: 0, tds: 0, runTd: 0, broke: 0, firsts: 0, tackles: 0, big: 0, turnovers: 0, allowed: 0, deep: 0, fire: 0, mudYds: 0, lead: 0, over: false });
export interface Dare { text: string; goal: number; pay: number; of: (t: Tally) => number; /** only known at the final whistle */ late?: boolean }
export const DARES: Dare[] = [
  { text: 'Complete 8 passes', goal: 8, pay: 12, of: (t) => t.catches }, { text: 'Sack their quarterback', goal: 1, pay: 14, of: (t) => t.sacks }, { text: 'Intercept a pass', goal: 1, pay: 18, of: (t) => t.ints },
  { text: 'Return a kick 30 yards', goal: 30, pay: 14, of: (t) => t.ret }, { text: 'Kick a field goal', goal: 1, pay: 10, of: (t) => t.fg }, { text: 'Score 3 touchdowns', goal: 3, pay: 15, of: (t) => t.tds },
  { text: 'Run one in yourself', goal: 1, pay: 12, of: (t) => t.runTd }, { text: 'Break 5 tackles', goal: 5, pay: 12, of: (t) => t.broke }, { text: 'Make 8 first downs', goal: 8, pay: 12, of: (t) => t.firsts },
  { text: 'Make 6 tackles yourself', goal: 6, pay: 14, of: (t) => t.tackles }, { text: 'Gain 20 yards in one play', goal: 1, pay: 10, of: (t) => t.big }, { text: 'Never lose the ball', goal: 1, pay: 16, of: (t) => (t.over && !t.turnovers ? 1 : 0), late: true },
  { text: 'Hold them under 14 points', goal: 1, pay: 16, of: (t) => (t.over && t.allowed < 14 ? 1 : 0), late: true }, { text: 'Catch one 25 yards downfield', goal: 1, pay: 13, of: (t) => t.deep }, { text: 'Set the crowd alight', goal: 1, pay: 12, of: (t) => t.fire }, { text: 'Win by 10', goal: 1, pay: 15, of: (t) => (t.over && t.lead >= 10 ? 1 : 0), late: true },
];
export const three = (r: () => number = Math.random): number[] => { const a = DARES.map((_, i) => i), out: number[] = []; while (out.length < 3) out.push(a.splice(Math.floor(r() * a.length), 1)[0]); return out; };
export const met = (i: number, t: Tally) => DARES[i].of(t) >= DARES[i].goal;
