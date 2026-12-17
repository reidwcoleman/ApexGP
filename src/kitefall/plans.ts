/**
 * Floor plans, drawn by hand. Each character is one 4 m cell; the top row is the street front.
 * What every plan keeps to (after the rules good battle royale houses follow):
 *   two ways in from the ground at least, and no room without a door;
 *   stairs begin in a hall or the main room, with a free cell to step on from and one to step off to;
 *   a double-back stair comes out over where it went in, so floors stack round one stairwell;
 *   bedrooms and bathrooms open off a landing, never through one another unless the second is that bedroom's own bathroom.
 * Letters: L living room, K kitchen, D dining room, H hall or landing, B C E F bedrooms, T bathroom, S study, W M shops, V store,
 *   G barn or workshop floor, A loft, P terrace (outside), * open to the floor below.
 */
export type Shape = 'straight' | 'back';
/** cell, shape, which way you face as you step on (0 to the back, 1 right, 2 to the front, 3 left), and which half goes up first */
export type Up = [number, number, Shape, number, number?];
export interface Floor {
  g: string[];
  /** 'L=K' the two are one open space; 'L-B' a door between them */
  link: string;
  /** stairs from this floor to the next */
  up?: Up;
}
/** an outside door: cell and side (N front, S back, W, E) */
export type Way = [number, number, 'N' | 'S' | 'W' | 'E', ('arch')?];
export interface Plan { name: string; floors: Floor[]; ways: Way[]; /** the floors above repeat the last ones drawn */ stack?: boolean; flat?: boolean }

const P = (name: string, ways: Way[], ...floors: Floor[]): Plan => ({ name, ways, floors });
const F = (g: string, link: string, up?: Up): Floor => ({ g: g.split(' '), link, up });

/** homes of one floor, by width x depth */
export const COTTAGES: Record<string, Plan[]> = {
  '2x2': [P('one up one down', [[0, 0, 'N'], [1, 1, 'E']], F('LK BK', 'L=K L-B'))],
  '2x3': [
    P('cottage', [[0, 0, 'N'], [1, 1, 'E']], F('LK LK BC', 'L=K L-B K-C')),
    P('end cottage', [[1, 0, 'N'], [0, 1, 'W']], F('LL KK BT', 'L=K K-B K-T')),
  ],
  '3x2': [P('wide cottage', [[1, 0, 'N'], [2, 1, 'S']], F('LLK BTK', 'L=K L-B L-T'))],
  '2x4': [P('longhouse', [[0, 0, 'N'], [0, 2, 'W'], [1, 1, 'E']], F('LL KK HT BB', 'L=K K-H H-T H-B'))],
  '4x2': [P('row house', [[1, 0, 'N'], [3, 0, 'E'], [2, 1, 'S']], F('LLKK BTKC', 'L=K L-B L-T K-C'))],
  '3x3': [
    P('bungalow', [[1, 0, 'N'], [2, 1, 'E']], F('LLK LLK BTC', 'L=K L-B L-T K-C')),
    P('corner house', [[0, 0, 'N'], [2, 2, 'S']], F('LLB LLB DKK', 'L=D D=K L-B L=K')),
  ],
  '3x4': [P('family house', [[1, 0, 'N'], [0, 2, 'W'], [2, 2, 'E']], F('LLK LLK HHH BTC', 'L=K L=H H-B H-T H-C'))],
  '4x3': [P('hall house', [[2, 0, 'N'], [2, 2, 'S'], [0, 1, 'W']], F('LLHK LLHK BTHC', 'L=H H-K L-B H-T H-C'))],
  '4x4': [P('big bungalow', [[2, 0, 'N'], [2, 3, 'S'], [3, 1, 'E']], F('LLHK LLHK BBHC BTHC', 'L=H H-K H-B B-T H-C'))],
};
/** homes of two floors and more. The last floor drawn repeats if the house is taller (so its stair is the double-back kind) */
export const HOUSES: Record<string, Plan[]> = {
  '2x2': [P('tall cottage', [[1, 0, 'N'], [0, 1, 'W']], F('LH KH', 'L=H L=K', [1, 1, 'back', 0]), F('BH BH', 'B-H', [1, 1, 'back', 0]))],
  '2x3': [P('town cottage', [[0, 0, 'N'], [0, 1, 'W'], [1, 2, 'S']], F('LL HH KK', 'L=H H-K', [1, 1, 'back', 1]), F('BB HH CC', 'B-H H-C', [1, 1, 'back', 1]))],
  '3x2': [P('wide town cottage', [[2, 0, 'N'], [0, 1, 'S'], [0, 0, 'W']], F('LLH KKH', 'L=H L=K', [2, 1, 'back', 0]), F('BHH BCH', 'B-H H-C', [2, 1, 'back', 0]))],
  '2x4': [P('deep house', [[0, 0, 'N'], [0, 1, 'W'], [1, 3, 'S']], F('LL HH KK KV', 'L=H H-K K-V', [1, 1, 'back', 1]), F('BB HH CT CC', 'B-H H-C C-T', [1, 1, 'back', 1]))],
  '4x2': [P('wide house', [[2, 0, 'N'], [0, 0, 'W'], [3, 1, 'S']], F('LLHK LLHK', 'L=H H-K', [2, 1, 'back', 0]), F('BHHC BEHC', 'B-H H-E H-C', [2, 1, 'back', 0]))],
  '3x3': [
    P('gable house', [[2, 0, 'N'], [0, 2, 'S'], [0, 1, 'W']], F('LLH LLH KKK', 'L=H L=K', [2, 1, 'straight', 0]), F('BBB EHH EHH', 'B-H E-H')),
    P('square house', [[2, 0, 'N'], [0, 2, 'S'], [0, 0, 'W']], F('LLH LLH KKV', 'L=H L=K K-V', [2, 1, 'back', 0]), F('BHH BEH BEE', 'B-H H-E', [2, 1, 'back', 0])),
  ],
  '3x4': [
    P('merchant house', [[1, 0, 'N'], [1, 3, 'S'], [0, 1, 'W']], F('LHD LHD LHK TKK', 'L=H H-D D=K L-T', [1, 2, 'back', 0]), F('BBC HHH EHF ETF', 'B-H C-H E-H F-H F-T', [1, 2, 'back', 0])),
    P('terrace house', [[1, 0, 'N'], [1, 3, 'S'], [2, 1, 'E']], F('LHK LHK LHK SDD', 'L=H H-K K=D L-S', [1, 2, 'back', 0]), F('BBC HHH EHF PPP', 'B-H C-H E-H F-H E-P F-P')),
  ],
  '4x3': [P('broad house', [[2, 0, 'N'], [2, 2, 'S'], [0, 0, 'W']], F('LLHK LLHK SSKK', 'L=H H-K L-S', [2, 1, 'back', 0]), F('BHHC BEHC BEEC', 'B-H H-E H-C', [2, 1, 'back', 0]))],
  '4x4': [
    P('manor', [[2, 0, 'N'], [2, 3, 'S'], [0, 1, 'W'], [3, 3, 'E']], F('LLHD LLHD LLHK STKK', 'L=H H-D D=K L-S L-T', [2, 2, 'back', 0]), F('BBCC HHHH EEHF EETF', 'B-H C-H E-H F-H F-T', [2, 2, 'back', 0])),
    P('terrace manor', [[2, 0, 'N'], [2, 3, 'S'], [3, 1, 'E']], F('LLHK LLHK LLHK SSDD', 'L=H H-K K=D L-S', [2, 2, 'back', 0]), F('BBCC HHHH EEHF PPPP', 'B-H C-H E-H F-H E-P F-P')),
  ],
  '4x5': [P('great hall', [[1, 0, 'N'], [1, 4, 'S'], [0, 1, 'W']], F('LLLL LLLL LLLL KKKV KKKV', 'L=K K-V', [3, 2, 'straight', 0]), F('**** **** HHHH HHHH BBCC', 'B-H C-H'))],
  '3x5': [P('long merchant house', [[1, 0, 'N'], [1, 4, 'S'], [2, 1, 'E']], F('LHD LHD LHK KKK VVT', 'L=H H-D D=K K-V K-T', [1, 2, 'back', 0]), F('BBC HHH EHF ETF ETF', 'B-H C-H E-H F-H F-T', [1, 2, 'back', 0]))],
  '5x4': [], '5x5': [],
};
/** shops with homes or offices above. W and M have the big windows */
export const SHOPS: Record<string, Plan[]> = {
  '3x2': [P('corner shop', [[2, 0, 'N'], [0, 1, 'S'], [0, 0, 'W']], F('WWH VVH', 'W=H W-V', [2, 1, 'back', 0]), F('BHH BCH', 'B-H H-C', [2, 1, 'back', 0]))],
  '2x3': [P('narrow shop', [[0, 0, 'N'], [0, 1, 'W'], [1, 2, 'S']], F('WW HH VV', 'W=H H-V', [1, 1, 'back', 1]), F('LL HH BB', 'L-H H-B', [1, 1, 'back', 1]))],
  '2x2': [P('kiosk', [[0, 0, 'N'], [1, 1, 'E']], F('WW VV', 'W-V'), F('BH BH', 'B-H'))],
  '4x2': [P('long shop', [[2, 0, 'N'], [0, 1, 'S'], [3, 1, 'E']], F('WWHM VVHM', 'W=H W-V H-M', [2, 1, 'back', 0]), F('BHHC BEHC', 'B-H H-E H-C', [2, 1, 'back', 0]))],
  '3x3': [P('town shop', [[2, 0, 'N'], [0, 2, 'S'], [0, 1, 'W']], F('WWH WWH VVV', 'W=H W-V', [2, 1, 'back', 0]), F('LHH LKH BBB', 'L=H L=K L-B', [2, 1, 'back', 0]), F('BHH BEH BEE', 'B-H H-E', [2, 1, 'back', 0]))],
  '4x3': [P('broad shop', [[2, 0, 'N'], [2, 2, 'S'], [0, 1, 'W']], F('WWHM WWHM VVVV', 'W=H H-M W-V M-V', [2, 1, 'back', 0]), F('LHHK LDHK LDDK', 'L-H H-D H-K', [2, 1, 'back', 0]), F('BHHC BEHC BEEC', 'B-H H-E H-C', [2, 1, 'back', 0]))],
  '3x4': [P('twin shop', [[1, 0, 'N'], [1, 3, 'S'], [0, 1, 'W']], F('WHM WHM WHM VVV', 'W-H H-M W-V M-V', [1, 2, 'back', 0]), F('LLK HHH BHS BTS', 'L=H H-K H-B H-S B-T', [1, 2, 'back', 0]), F('BBC HHH EHF ETF', 'B-H C-H E-H F-H F-T', [1, 2, 'back', 0]))],
  '4x4': [P('department store', [[2, 0, 'N'], [2, 3, 'S'], [0, 2, 'W']], F('WWHM WWHM WWHM VVVV', 'W=H H-M W-V M-V', [2, 2, 'back', 0]), F('LLKK HHHH BBHS BBTS', 'L=H H-K H-B H-S S-T', [2, 2, 'back', 0]), F('BBCC HHHH EEHF EETF', 'B-H C-H E-H F-H F-T', [2, 2, 'back', 0]))],
  '3x5': [P('deep shop', [[1, 0, 'N'], [1, 4, 'S'], [0, 1, 'W']], F('WHM WHM WHM VVV VVV', 'W-H H-M W-V M-V', [1, 2, 'back', 0]), F('LLK HHH BHS BTS BTS', 'L=H H-K H-B H-S B-T', [1, 2, 'back', 0]), F('BBC HHH EHF ETF ETF', 'B-H C-H E-H F-H F-T', [1, 2, 'back', 0]))],
  '4x5': [P('city block', [[2, 0, 'N'], [2, 4, 'S'], [0, 1, 'W']], F('WWHM WWHM WWHM VVVV VVVV', 'W=H H-M W-V M-V', [2, 2, 'back', 0]), F('SSDD HHHH LLHK LLTK LLTK', 'S-H D-H L-H K-H L-T', [2, 2, 'back', 0]), F('BBCC HHHH EEHF EETF EETF', 'B-H C-H E-H F-H F-T', [2, 2, 'back', 0]))],
  '5x4': [P('wide city block', [[2, 0, 'N'], [2, 3, 'S'], [0, 1, 'W'], [4, 1, 'E']], F('WWHMM WWHMM WWHMM VVVVV', 'W=H H=M W-V M-V', [2, 2, 'back', 0]), F('SSHDD HHHHH LLHKK LLTKK', 'S-H D-H L-H K-H L-T', [2, 2, 'back', 0]), F('BBHCC HHHHH EEHFF EETFF', 'B-H C-H E-H F-H F-T', [2, 2, 'back', 0]))],
  '5x5': [P('big city block', [[2, 0, 'N'], [2, 4, 'S'], [0, 1, 'W'], [4, 1, 'E']], F('WWHMM WWHMM WWHMM VVVVV VVVVV', 'W=H H=M W-V M-V', [2, 2, 'back', 0]), F('SSHDD HHHHH LLHKK LLTKK LLTKK', 'S-H D-H L-H K-H L-T', [2, 2, 'back', 0]), F('BBHCC HHHHH EEHFF EETFF EETFF', 'B-H C-H E-H F-H F-T', [2, 2, 'back', 0]))],
};
/** a barn, workshop or boat shed of any size: big doors at both ends, and a loft along the back with stairs up one side */
export function barn(w: number, d: number, loft: boolean): Plan {
  const mid = w >> 1, ways: Way[] = [[mid, 0, 'N', 'arch'], [mid, d - 1, 'S', 'arch'], [0, 1, 'W']];
  if (w > 3) ways.push([mid - 1, 0, 'N', 'arch']);
  const g = Array(d).fill('G'.repeat(w)).join(' ');
  if (!loft || d < 4) return P('barn', ways, F(g, ''));
  // the loft takes the back two rows, and one cell of it reaches forward for the stairs to come up beside
  const r = Array.from({ length: d }, (_, n) => (n < d - 2 ? '*'.repeat(w) : 'A'.repeat(w)));
  return P('barn with a loft', ways, F(g, '', [w - 1, d - 3, 'straight', 0]), F(r.join(' '), ''));
}
/** which bed, stove and shelf goes in each room: what it must have first, then what it may */
export const ROOMS: Record<string, { must: string[]; may: string[]; mid?: string }> = {
  L: { must: ['hearth', 'settle', 'settle'], may: ['shelf', 'clock', 'pot', 'dresser', 'desk'], mid: 'round' },
  K: { must: ['range', 'counter', 'counter', 'dresser'], may: ['counter', 'sacks', 'shelf'], mid: 'round' },
  D: { must: ['dresser', 'clock'], may: ['shelf', 'pot', 'settle'], mid: 'round' },
  H: { must: [], may: ['pot', 'clock', 'settle'] },
  B: { must: ['bed', 'wardrobe'], may: ['desk', 'shelf', 'pot'], mid: 'rug' }, C: { must: ['bed', 'wardrobe'], may: ['desk', 'pot', 'shelf'], mid: 'rug' },
  E: { must: ['bed', 'bed', 'wardrobe'], may: ['shelf', 'desk'], mid: 'rug' }, F: { must: ['bed', 'desk'], may: ['wardrobe', 'shelf', 'pot'], mid: 'rug' },
  T: { must: ['bath', 'basin'], may: ['pegs'] },
  S: { must: ['desk', 'shelf', 'shelf'], may: ['settle', 'clock', 'pot'], mid: 'rug' },
  W: { must: ['counter', 'shelf', 'shelf'], may: ['casks', 'shelf', 'sacks', 'pot'], mid: 'round' }, M: { must: ['counter', 'shelf'], may: ['shelf', 'sacks', 'casks'], mid: 'round' },
  V: { must: ['shelf', 'casks'], may: ['sacks', 'shelf', 'workbench', 'casks'] },
  G: { must: ['workbench', 'sacks'], may: ['casks', 'sacks', 'shelf', 'workbench'] },
  A: { must: ['sacks'], may: ['casks', 'shelf', 'sacks'] },
};
