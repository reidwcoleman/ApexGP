/**
 * Floor plans, drawn by hand. Each character is one 4 m cell; the top row is the street front.
 * What every plan keeps to (after the rules good battle royale houses follow):
 *   two ways in from the ground at least, and no room without a door;
 *   stairs begin in a hall or the main room, with a free cell to step on from and one to step off to;
 *   a double-back stair comes out over where it went in, so floors stack round one stairwell;
 *   bedrooms and bathrooms open off a landing, never through one another unless the second is that bedroom's own bathroom.
 * Letters: Z the one room of a hut, L living room, K kitchen, D dining room, H hall or landing, B C E F bedrooms, T bathroom, S study, W M shops, V store,
 *   N children's room, Q games or music room, J studio, O office, I tavern, U larder, Y boot room and washing,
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
  // (one room in the middle of nowhere: a hut, a hut with a deck, or two rooms and a covered porch)
  '1x1': [P('hut', [[0, 0, 'N']], F('Z', ''))],
  '1x2': [P('hut with a deck', [[0, 0, 'N']], F('Z P', 'Z-P'))],
  '2x1': [P('hut with a side deck', [[0, 0, 'N']], F('ZP', 'Z-P'))],
  '2x2': [P('one up one down', [[0, 0, 'N'], [1, 1, 'E']], F('LK BK', 'L=K L-B'))],
  '2x3': [
    P('reading cottage', [[1, 0, 'N'], [1, 2, 'S']], F('LL LQ BK', 'L=Q L-B Q-K')),
    P('cottage', [[0, 0, 'N'], [1, 1, 'E']], F('LK LK BC', 'L=K L-B K-C')),
    P('end cottage', [[1, 0, 'N'], [0, 1, 'W']], F('LL KK BT', 'L=K K-B K-T')),
  ],
  '3x2': [
    P('boot-room cottage', [[0, 0, 'N'], [0, 1, 'S'], [2, 1, 'E']], F('LLB YKK', 'L-B L=K Y-K')),
    P('wide cottage', [[1, 0, 'N'], [2, 1, 'S']], F('LLK BTK', 'L=K L-B L-T'))],
  '2x4': [
    P('waterman\'s cottage', [[0, 0, 'N'], [1, 2, 'E'], [0, 1, 'W']], F('LL LK QK BT', 'L=K L-Q Q-K Q-B K-T')),
    P('longhouse', [[0, 0, 'N'], [0, 2, 'W'], [1, 1, 'E']], F('LL KK HT BB', 'L=K K-H H-T H-B'))],
  '4x2': [
    P('terrace cottage', [[0, 0, 'N'], [3, 1, 'E'], [2, 1, 'S']], F('LLKU BTKY', 'L=K L-B L-T K-U K-Y')),
    P('row house', [[1, 0, 'N'], [3, 0, 'E'], [2, 1, 'S']], F('LLKK BTKC', 'L=K L-B L-T K-C'))],
  '3x3': [
    P('cross cottage', [[1, 0, 'N'], [0, 2, 'S'], [2, 1, 'E']], F('BLL THK YHK', 'L-B L=H H-T H-K H-Y')), P('painter\'s house', [[0, 0, 'N'], [2, 2, 'S'], [0, 2, 'W']], F('LLB LLT JJK', 'L-B L-T L=J J-K')),
    P('bungalow', [[1, 0, 'N'], [2, 1, 'E']], F('LLK LLK BTC', 'L=K L-B L-T K-C')),
    P('corner house', [[0, 0, 'N'], [2, 2, 'S']], F('LLB LLB DKK', 'L=D D=K L-B L=K')),
  ],
  '3x4': [
    P('long family house', [[0, 0, 'N'], [2, 3, 'S'], [0, 2, 'W']], F('LLB LLT DKU QKY', 'L-B L-T L=D D=K K-U K-Y D-Q')),
    P('family house', [[1, 0, 'N'], [0, 2, 'W'], [2, 2, 'E']], F('LLK LLK HHH BTC', 'L=K L=H H-B H-T H-C'))],
  '4x3': [
    P('villa', [[1, 0, 'N'], [2, 2, 'S'], [0, 1, 'W']], F('QLLB QLLT JKKC', 'Q-L L-B L-T L=K J-K K-C')),
    P('hall house', [[2, 0, 'N'], [2, 2, 'S'], [0, 1, 'W']], F('LLHK LLHK BTHC', 'L=H H-K L-B H-T H-C'))],
  '4x4': [
    P('country house', [[1, 0, 'N'], [0, 3, 'S'], [3, 3, 'E']], F('QLLB QLLT DKKC DKUY', 'Q-L L-B L-T L=K D=K K-C K-U U-Y')),
    P('big bungalow', [[2, 0, 'N'], [2, 3, 'S'], [3, 1, 'E']], F('LLHK LLHK BBHC BTHC', 'L=H H-K H-B B-T H-C'))],
};
/** homes of two floors and more. The last floor drawn repeats if the house is taller (so its stair is the double-back kind) */
export const HOUSES: Record<string, Plan[]> = {
  '2x2': [P('tall cottage', [[1, 0, 'N'], [0, 1, 'W']], F('LH KH', 'L=H L=K', [1, 1, 'back', 0]), F('BH BH', 'B-H', [1, 1, 'back', 0]))],
  '2x3': [P('town cottage', [[0, 0, 'N'], [0, 1, 'W'], [1, 2, 'S']], F('LL HH KK', 'L=H H-K', [1, 1, 'back', 1]), F('BB HH CC', 'B-H H-C', [1, 1, 'back', 1]))],
  '3x2': [P('wide town cottage', [[2, 0, 'N'], [0, 1, 'S'], [0, 0, 'W']], F('LLH KKH', 'L=H L=K', [2, 1, 'back', 0]), F('BHH BCH', 'B-H H-C', [2, 1, 'back', 0]))],
  '2x4': [
    P('narrow family house', [[0, 0, 'N'], [0, 3, 'S'], [0, 1, 'W']], F('LL HH DK YK', 'L=H H=D D=K D-Y', [1, 1, 'back', 1]), F('BB HH NT NN', 'B-H N-H N-T', [1, 1, 'back', 1])),
    P('deep house', [[0, 0, 'N'], [0, 1, 'W'], [1, 3, 'S']], F('LL HH KK KV', 'L=H H-K K-V', [1, 1, 'back', 1]), F('BB HH CT CC', 'B-H H-C C-T', [1, 1, 'back', 1]))],
  '4x2': [
    P('music house', [[2, 0, 'N'], [0, 1, 'S'], [3, 1, 'E']], F('LLHK QJHK', 'L=H H-K L-Q L-J', [2, 1, 'back', 0]), F('BHHC NTHC', 'B-H H-T H-C B-N', [2, 1, 'back', 0])),
    P('wide house', [[2, 0, 'N'], [0, 0, 'W'], [3, 1, 'S']], F('LLHK LLHK', 'L=H H-K', [2, 1, 'back', 0]), F('BHHC BEHC', 'B-H H-E H-C', [2, 1, 'back', 0]))],
  '3x3': [
    P('five-room house', [[1, 0, 'N'], [0, 2, 'W'], [2, 2, 'E']], F('LHK LHK QHY', 'L=H H-K L-Q K-Y', [1, 2, 'back', 0]), F('BHC EHC EHT', 'B-H E-H C-H C-T', [1, 2, 'back', 0])),
    P('gable house', [[2, 0, 'N'], [0, 2, 'S'], [0, 1, 'W']], F('LLH LLH KKK', 'L=H L=K', [2, 1, 'straight', 0]), F('BBB EHH EHH', 'B-H E-H')),
    P('square house', [[2, 0, 'N'], [0, 2, 'S'], [0, 0, 'W']], F('LLH LLH KKV', 'L=H L=K K-V', [2, 1, 'back', 0]), F('BHH BEH BEE', 'B-H H-E', [2, 1, 'back', 0])),
  ],
  '3x4': [
    P('scholar\'s house', [[1, 0, 'N'], [0, 3, 'S'], [2, 3, 'E']], F('LHD LHD QHK YUK', 'L=H H-D D=K L-Q K-U U-Y', [1, 2, 'back', 0]), F('BBC EHH EHN ETN', 'B-H C-H E-H N-H E-T', [1, 2, 'back', 0])),
    P('merchant house', [[1, 0, 'N'], [1, 3, 'S'], [0, 1, 'W']], F('LHD LHD LHK TKK', 'L=H H-D D=K L-T', [1, 2, 'back', 0]), F('BBC HHH EHF ETF', 'B-H C-H E-H F-H F-T', [1, 2, 'back', 0])),
    P('terrace house', [[1, 0, 'N'], [1, 3, 'S'], [2, 1, 'E']], F('LHK LHK LHK SDD', 'L=H H-K K=D L-S', [1, 2, 'back', 0]), F('BBC HHH EHF PPP', 'B-H C-H E-H F-H E-P F-P')),
  ],
  '4x3': [
    P('doctor\'s house', [[2, 0, 'N'], [3, 2, 'S'], [0, 2, 'W']], F('LLHD QLHK QYKK', 'L=H H-D D=K L-Q Y-K', [2, 1, 'back', 0]), F('BHHC BNHC BNTC', 'B-H N-H C-H C-T', [2, 1, 'back', 0])),
    P('broad house', [[2, 0, 'N'], [2, 2, 'S'], [0, 0, 'W']], F('LLHK LLHK SSKK', 'L=H H-K L-S', [2, 1, 'back', 0]), F('BHHC BEHC BEEC', 'B-H H-E H-C', [2, 1, 'back', 0]))],
  '4x4': [
    P('captain\'s house', [[2, 0, 'N'], [2, 3, 'S'], [0, 3, 'W']], F('LLHD LLHD QJHK QYKK', 'L=H H-D D=K L-Q L-J Y-K', [2, 2, 'back', 0]), F('BBCC HHHH ENHF ETTF', 'B-H C-H E-H N-H F-H N-T F-T', [2, 2, 'back', 0])),
    P('manor', [[2, 0, 'N'], [2, 3, 'S'], [0, 1, 'W'], [3, 3, 'E']], F('LLHD LLHD LLHK STKK', 'L=H H-D D=K L-S L-T', [2, 2, 'back', 0]), F('BBCC HHHH EEHF EETF', 'B-H C-H E-H F-H F-T', [2, 2, 'back', 0])),
    P('terrace manor', [[2, 0, 'N'], [2, 3, 'S'], [3, 1, 'E']], F('LLHK LLHK LLHK SSDD', 'L=H H-K K=D L-S', [2, 2, 'back', 0]), F('BBCC HHHH EEHF PPPP', 'B-H C-H E-H F-H E-P F-P')),
  ],
  '4x5': [P('great hall', [[1, 0, 'N'], [1, 4, 'S'], [0, 1, 'W']], F('LLLL LLLL LLLL KKKV KKKV', 'L=K K-V', [3, 2, 'straight', 0]), F('**** **** HHHH HHHH BBCC', 'B-H C-H'))],
  '3x5': [
    P('long captain\'s house', [[1, 0, 'N'], [1, 4, 'S'], [2, 3, 'E']], F('LHD LHD QHK QUK YYK', 'L=H H-D D=K L-Q K-U Q-Y', [1, 2, 'back', 0]), F('BBC HHH EHN ETN JJN', 'B-H C-H E-H N-H E-T E-J', [1, 2, 'back', 0])),
    P('long merchant house', [[1, 0, 'N'], [1, 4, 'S'], [2, 1, 'E']], F('LHD LHD LHK KKK VVT', 'L=H H-D D=K K-V K-T', [1, 2, 'back', 0]), F('BBC HHH EHF ETF ETF', 'B-H C-H E-H F-H F-T', [1, 2, 'back', 0]))],
  '5x4': [], '5x5': [],
};
/** shops with homes or offices above. W and M have the big windows */
export const SHOPS: Record<string, Plan[]> = {
  '3x2': [P('corner shop', [[2, 0, 'N'], [0, 1, 'S'], [0, 0, 'W']], F('WWH VVH', 'W=H W-V', [2, 1, 'back', 0]), F('BHH BCH', 'B-H H-C', [2, 1, 'back', 0]))],
  '2x3': [P('narrow shop', [[0, 0, 'N'], [0, 1, 'W'], [1, 2, 'S']], F('WW HH VV', 'W=H H-V', [1, 1, 'back', 1]), F('LL HH BB', 'L-H H-B', [1, 1, 'back', 1]))],
  '2x2': [P('kiosk', [[0, 0, 'N'], [1, 1, 'E']], F('WW VV', 'W-V'), F('BH BH', 'B-H'))],
  '4x2': [P('long shop', [[2, 0, 'N'], [0, 1, 'S'], [3, 1, 'E']], F('WWHM VVHM', 'W=H W-V H-M', [2, 1, 'back', 0]), F('BHHC BEHC', 'B-H H-E H-C', [2, 1, 'back', 0]))],
  '3x3': [
    P('tavern', [[2, 0, 'N'], [2, 2, 'S'], [0, 1, 'W']], F('IIH IIH UKK', 'I=H I-U I-K', [2, 1, 'back', 0]), F('BHH BNH ETT', 'B-H N-H B-E N-T', [2, 1, 'back', 0])),
    P('town shop', [[2, 0, 'N'], [0, 2, 'S'], [0, 1, 'W']], F('WWH WWH VVV', 'W=H W-V', [2, 1, 'back', 0]), F('LHH LKH BBB', 'L=H L=K L-B', [2, 1, 'back', 0]), F('BHH BEH BEE', 'B-H H-E', [2, 1, 'back', 0]))],
  '4x3': [
    P('long tavern', [[2, 0, 'N'], [2, 2, 'S'], [0, 0, 'W']], F('IIHQ IIHQ UKKY', 'I=H H-Q I-U I-K K-Y', [2, 1, 'back', 0]), F('BHHC BNHC BNTC', 'B-H N-H H-C C-T', [2, 1, 'back', 0])),
    P('broad shop', [[2, 0, 'N'], [2, 2, 'S'], [0, 1, 'W']], F('WWHM WWHM VVVV', 'W=H H-M W-V M-V', [2, 1, 'back', 0]), F('LHHK LDHK LDDK', 'L-H H-D H-K', [2, 1, 'back', 0]), F('BHHC BEHC BEEC', 'B-H H-E H-C', [2, 1, 'back', 0]))],
  '3x4': [P('twin shop', [[1, 0, 'N'], [1, 3, 'S'], [0, 1, 'W']], F('WHM WHM WHM VVV', 'W-H H-M W-V M-V', [1, 2, 'back', 0]), F('LLK HHH BHS BTS', 'L=H H-K H-B H-S B-T', [1, 2, 'back', 0]), F('BBC HHH EHF ETF', 'B-H C-H E-H F-H F-T', [1, 2, 'back', 0]))],
  '4x4': [
    P('offices', [[2, 0, 'N'], [2, 3, 'S'], [0, 2, 'W']], F('WWHM WWHM WWHM VVVV', 'W=H H-M W-V M-V', [2, 2, 'back', 0]), F('OOOO HHHH QQHS QQTS', 'O-H Q-H S-H S-T', [2, 2, 'back', 0]), F('OOJJ HHHH EEHF EETF', 'O-H J-H E-H F-H F-T', [2, 2, 'back', 0])),
    P('department store', [[2, 0, 'N'], [2, 3, 'S'], [0, 2, 'W']], F('WWHM WWHM WWHM VVVV', 'W=H H-M W-V M-V', [2, 2, 'back', 0]), F('LLKK HHHH BBHS BBTS', 'L=H H-K H-B H-S S-T', [2, 2, 'back', 0]), F('BBCC HHHH EEHF EETF', 'B-H C-H E-H F-H F-T', [2, 2, 'back', 0]))],
  '3x5': [P('deep shop', [[1, 0, 'N'], [1, 4, 'S'], [0, 1, 'W']], F('WHM WHM WHM VVV VVV', 'W-H H-M W-V M-V', [1, 2, 'back', 0]), F('LLK HHH BHS BTS BTS', 'L=H H-K H-B H-S B-T', [1, 2, 'back', 0]), F('BBC HHH EHF ETF ETF', 'B-H C-H E-H F-H F-T', [1, 2, 'back', 0]))],
  '4x5': [
    P('offices', [[2, 0, 'N'], [2, 4, 'S'], [0, 1, 'W']], F('IIHM IIHM IIHM UKKV UKKV', 'I=H H-M I-U I-K M-V', [2, 2, 'back', 0]), F('OOOO HHHH QQHS QQTS QQTS', 'O-H Q-H S-H S-T', [2, 2, 'back', 0]), F('OOJJ HHHH EEHF EETF EETF', 'O-H J-H E-H F-H F-T', [2, 2, 'back', 0])),
    P('city block', [[2, 0, 'N'], [2, 4, 'S'], [0, 1, 'W']], F('WWHM WWHM WWHM VVVV VVVV', 'W=H H-M W-V M-V', [2, 2, 'back', 0]), F('SSDD HHHH LLHK LLTK LLTK', 'S-H D-H L-H K-H L-T', [2, 2, 'back', 0]), F('BBCC HHHH EEHF EETF EETF', 'B-H C-H E-H F-H F-T', [2, 2, 'back', 0]))],
  '5x4': [
    P('offices', [[2, 0, 'N'], [2, 3, 'S'], [0, 1, 'W'], [4, 1, 'E']], F('WWHII WWHII WWHII VVVKK', 'W=H H=I W-V I-K', [2, 2, 'back', 0]), F('OOOOO HHHHH QQHSS QQTSS', 'O-H Q-H S-H S-T', [2, 2, 'back', 0]), F('OOHJJ HHHHH EEHFF EETFF', 'O-H J-H E-H F-H F-T', [2, 2, 'back', 0])),
    P('wide city block', [[2, 0, 'N'], [2, 3, 'S'], [0, 1, 'W'], [4, 1, 'E']], F('WWHMM WWHMM WWHMM VVVVV', 'W=H H=M W-V M-V', [2, 2, 'back', 0]), F('SSHDD HHHHH LLHKK LLTKK', 'S-H D-H L-H K-H L-T', [2, 2, 'back', 0]), F('BBHCC HHHHH EEHFF EETFF', 'B-H C-H E-H F-H F-T', [2, 2, 'back', 0]))],
  '5x5': [
    P('offices', [[2, 0, 'N'], [2, 4, 'S'], [0, 1, 'W'], [4, 1, 'E']], F('IIHMM IIHMM IIHMM UKKVV UKKVV', 'I=H H=M I-U I-K M-V', [2, 2, 'back', 0]), F('OOOOO HHHHH QQHSS QQTSS QQTSS', 'O-H Q-H S-H S-T', [2, 2, 'back', 0]), F('OOHJJ HHHHH EEHFF EETFF EETFF', 'O-H J-H E-H F-H F-T', [2, 2, 'back', 0])),
    P('big city block', [[2, 0, 'N'], [2, 4, 'S'], [0, 1, 'W'], [4, 1, 'E']], F('WWHMM WWHMM WWHMM VVVVV VVVVV', 'W=H H=M W-V M-V', [2, 2, 'back', 0]), F('SSHDD HHHHH LLHKK LLTKK LLTKK', 'S-H D-H L-H K-H L-T', [2, 2, 'back', 0]), F('BBHCC HHHHH EEHFF EETFF EETFF', 'B-H C-H E-H F-H F-T', [2, 2, 'back', 0]))],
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
/**
 * How a room is furnished. `must` goes in first, then `may`, both along the walls; `mid` stands clear in the middle; `wall` and `ceil` hang.
 * `lin` is how the walls are lined (A paper over panels, B boards, C tiles, D sprigs) and `fl` what's laid on the floor.
 */
export interface RoomKit { must: string[]; may: string[]; mid?: string[]; wall?: string[]; ceil?: string[]; lin?: string; fl?: string; in?: string[]; not?: string[] }
const CITY = ['city', 'star', 'depot'], HOT = ['souk'], WILD = ['frost', 'post', 'lodge', 'pit', 'yard'], OLD = ['keep', 'ruin'], PICS = ['pics', 'mirr', 'picture', 'shelfb', 'clockw', 'mapw', 'helm', 'trophy'];
export const ROOMS: Record<string, RoomKit[]> = {
  Z: [
    { must: ['bed', 'stoveb'], may: ['trunk', 'boots', 'crates', 'pot'], wall: ['pics', 'helm', 'pegs', 'shelfb'], ceil: ['pendant'], lin: 'BD' },
    { must: ['workbench', 'shelv2'], may: ['crates', 'casks', 'sacks', 'tyres'], wall: ['toolw', 'ledge'], ceil: ['pendant'] },
    { must: ['desk', 'bookc'], may: ['globe', 'scope', 'armch', 'pile'], wall: ['mapw', 'board', 'pics'], ceil: ['pendant'], lin: 'B', fl: 'flP' },
    { must: ['armch', 'stoveb', 'casks'], may: ['catb', 'pile', 'plantb', 'trunk'], wall: ['trophy', 'picture', 'ledge'], ceil: ['pendant'], lin: 'AB', fl: 'flC' },
  ],
  L: [
    { must: ['hearth2', 'sofa', 'armch', 'lampf'], may: ['bookc', 'sideb', 'plantb', 'catb', 'gramo', 'clock', 'armch', 'pile'], wall: PICS, ceil: ['chand', 'pendant'], lin: 'AD', fl: 'flP', not: [...HOT, ...OLD] },
    { must: ['bookc', 'sofa', 'hearth', 'globe'], may: ['armch', 'lampf', 'desk', 'plantb', 'pile', 'scope', 'bookc'], wall: ['mapw', 'pics', 'clockw'], ceil: ['pendant', 'chand'], lin: 'B', fl: 'flP', not: [...HOT, ...OLD] },
    { must: ['telly', 'sofa', 'armch', 'aqua'], may: ['lampf', 'plantb', 'sideb', 'arcad', 'catb', 'shelf'], wall: PICS, ceil: ['fan', 'pendant'], lin: 'AD', fl: 'flC', in: [...CITY, 'fair', 'hamlet', 'harbour', 'town'] },
    { must: ['stoveb', 'sofa', 'trunk', 'armch'], may: ['bookc', 'lampf', 'boots', 'sideb', 'catb', 'crates'], wall: ['trophy', 'helm', 'pics', 'mapw'], ceil: ['pendant'], lin: 'B', in: [...WILD, 'cove', 'marsh', 'farm'] },
    { must: ['divan', 'divan', 'trunk', 'plantb'], may: ['sideb', 'plantb', 'screenf', 'gramo', 'lampf'], wall: ['tapes', 'mirr', 'tapes'], ceil: ['fan', 'lantc'], fl: 'flT', in: HOT },
    { must: ['hearth', 'bench', 'armour', 'trunk'], may: ['wrack', 'bench', 'armour', 'bookc', 'casks'], wall: ['tapes', 'tapes', 'trophy'], ceil: ['chand'], in: OLD },
    { must: ['screenf', 'divan', 'plantb', 'trunk'], may: ['sideb', 'plantb', 'lampf', 'bookc'], wall: ['tapes', 'pics'], ceil: ['lantc'], fl: 'flP', in: ['court'] },
  ],
  K: [
    { must: ['range', 'sinku', 'fridge', 'counter'], may: ['larder', 'dresser', 'counter', 'catb'], mid: ['isle', 'round'], wall: ['cupw', 'cupw', 'ledge', 'clockw'], ceil: ['rackp', 'pendant'], lin: 'C', fl: 'flT', not: [...HOT, ...OLD, ...WILD] },
    { must: ['range', 'sinku', 'dresser', 'larder'], may: ['counter', 'sacks', 'pot', 'casks'], mid: ['round', 'isle'], wall: ['ledge', 'cupw', 'shelfb'], ceil: ['rackp', 'pendant'], lin: 'CB', fl: 'flT' },
  ],
  D: [
    { must: ['sideb', 'dresser'], may: ['clock', 'plantb', 'gramo', 'lampf', 'winer', 'sideb'], mid: ['table6', 'round'], wall: PICS, ceil: ['chand'], lin: 'AB', fl: 'flP' },
    { must: ['hearth', 'sideb'], may: ['winer', 'plantb', 'armour', 'clock'], mid: ['table6', 'round'], wall: ['trophy', 'pics', 'tapes'], ceil: ['chand'], lin: 'B', fl: 'flP' },
  ],
  H: [{ must: [], may: ['umbr', 'bench', 'plantb', 'boots', 'clock', 'sideb', 'lampf', 'globe'], wall: ['mirr', 'pics', 'pegs', 'mapw', 'clockw', 'picture'], ceil: ['pendant', 'chand'], lin: 'AB', fl: 'flP' }],
  B: [
    { must: ['bed4', 'bedsd', 'wardrobe', 'vanity'], may: ['trunk', 'armch', 'lampf', 'plantb', 'screenf', 'pile'], mid: ['rug'], wall: ['mirr', 'pics', 'picture'], ceil: ['pendant'], lin: 'DA', fl: 'flC' },
    { must: ['bed', 'bedsd', 'wardrobe', 'hearth'], may: ['armch', 'trunk', 'bookc', 'plantb', 'catb'], mid: ['rug'], wall: ['pics', 'shelfb', 'mapw'], ceil: ['pendant'], lin: 'AD', fl: 'flP' },
  ],
  C: [
    { must: ['bed', 'bedsd', 'wardrobe', 'desk'], may: ['vanity', 'pile', 'plantb', 'trunk', 'lampf', 'gramo'], mid: ['rug'], wall: ['pics', 'shelfb', 'mirr', 'tapes'], ceil: ['pendant'], lin: 'DB', fl: 'flC' },
    { must: ['bed4', 'bedsd', 'trunk'], may: ['wardrobe', 'armch', 'scope', 'globe', 'screenf'], mid: ['rug'], wall: ['mapw', 'helm', 'mirr'], ceil: ['pendant'], lin: 'AD', fl: 'flP' },
  ],
  E: [{ must: ['bed', 'bedsd', 'bed', 'wardrobe'], may: ['trunk', 'desk', 'lampf', 'pile', 'plantb', 'boots'], mid: ['rug'], wall: ['pics', 'shelfb', 'picture', 'pegs'], ceil: ['pendant'], lin: 'DB', fl: 'flC' }],
  F: [{ must: ['bed', 'bedsd', 'desk2'], may: ['wardrobe', 'bookc', 'plantb', 'lampf', 'pile'], mid: ['rug'], wall: ['board', 'mapw', 'shelfb'], ceil: ['pendant'], lin: 'AB', fl: 'flP' }],
  N: [{ must: ['bunk', 'toyb', 'dollh'], may: ['rockh', 'desk', 'shelf', 'wardrobe', 'scope', 'pile', 'globe'], mid: ['rug'], wall: ['garl', 'pics', 'garl', 'shelfb', 'mapw'], ceil: ['pendant'], lin: 'D', fl: 'flC' }],
  T: [{ must: ['bath', 'loo', 'basin'], may: ['shower', 'plantb', 'washt'], wall: ['towel', 'mirr', 'towel'], ceil: ['pendant'], lin: 'C', fl: 'flT' }, { must: ['shower', 'loo', 'basin', 'washt'], may: ['plantb', 'screenf', 'bench'], wall: ['towel', 'mirr'], ceil: ['pendant'], lin: 'C', fl: 'flT' }],
  S: [{ must: ['desk2', 'bookc', 'bookc', 'globe'], may: ['armch', 'lampf', 'fcab', 'scope', 'clock', 'pile', 'plantb'], mid: ['rug'], wall: ['mapw', 'board', 'clockw', 'pics'], ceil: ['pendant', 'chand'], lin: 'B', fl: 'flP' }],
  Q: [
    { must: ['piano', 'sofa', 'gramo', 'bookc'], may: ['armch', 'lampf', 'plantb', 'clock', 'sideb'], mid: ['rug'], wall: ['pics', 'tapes', 'mirr'], ceil: ['chand'], lin: 'AB', fl: 'flP' },
    { must: ['barb', 'sofa', 'arcad'], may: ['arcad', 'gramo', 'telly', 'winer', 'stoolb', 'plantb'], mid: ['billi'], wall: ['dartb', 'trophy', 'pics'], ceil: ['pendant', 'fan'], lin: 'B', fl: 'flC' },
  ],
  J: [
    { must: ['easel', 'easel', 'shelv2', 'desk'], may: ['plantb', 'screenf', 'mannq', 'pile', 'crates'], wall: ['pics', 'shelfb', 'board'], ceil: ['pendant'], lin: 'D', fl: 'flP' },
    { must: ['sewin', 'mannq', 'rail', 'mannq'], may: ['shelf', 'trunk', 'screenf', 'wardrobe', 'pile'], wall: ['shelfb', 'mirr', 'tapes'], ceil: ['pendant'], lin: 'AD', fl: 'flP' },
  ],
  O: [{ must: ['desk2', 'fcab', 'desk2', 'plantb'], may: ['fcab', 'desk2', 'bookc', 'globe', 'aqua', 'sofa', 'lampf', 'desk2'], wall: ['board', 'mapw', 'clockw', 'board'], ceil: ['fan', 'pendant'], lin: 'AB', fl: 'flC' }],
  I: [{ must: ['barb', 'barb', 'casks'], may: ['arcad', 'winer', 'hearth', 'gramo', 'bench', 'piano', 'casks', 'plantb'], mid: ['barc', 'round', 'round'], wall: ['dartb', 'trophy', 'pics', 'helm', 'mirr'], ceil: ['pendant', 'chand'], lin: 'B', fl: 'flP' }],
  U: [{ must: ['larder', 'winer', 'larder'], may: ['crates', 'sacks', 'casks', 'shelv2'], wall: ['ledge'], ceil: ['pendant'], lin: 'C', fl: 'flT' }],
  Y: [{ must: ['washt', 'bench', 'boots'], may: ['umbr', 'wardrobe', 'basin', 'crates', 'shelf', 'boots', 'catb'], wall: ['pegs', 'pegs', 'ledge', 'toolw'], ceil: ['pendant'], lin: 'CB', fl: 'flT' }],
  W: [
    { must: ['till', 'dispc', 'shelv2', 'fruit'], may: ['larder', 'casks', 'dispc', 'sacks', 'plantb', 'shelv2'], mid: ['fruit', 'dispc', 'isle'], wall: ['clockw', 'ledge', 'board'], ceil: ['pendant', 'fern'], lin: 'CA', fl: 'flT' },
    { must: ['till', 'rail', 'mannq', 'shelf'], may: ['rail', 'mannq', 'screenf', 'shelv2', 'plantb', 'sofa'], mid: ['table6', 'rail', 'isle'], wall: ['mirr', 'pics', 'mirr'], ceil: ['chand', 'pendant'], lin: 'AD', fl: 'flP' },
    { must: ['till', 'bookc', 'bookc', 'globe'], may: ['bookc', 'armch', 'scope', 'gramo', 'lampf', 'pile'], mid: ['table6', 'round'], wall: ['mapw', 'clockw', 'pics'], ceil: ['pendant'], lin: 'B', fl: 'flP' },
  ],
  M: [{ must: ['till', 'shelv2', 'dispc'], may: ['shelv2', 'crates', 'casks', 'plantb', 'arcad'], mid: ['dispc', 'round', 'fruit'], wall: ['clockw', 'board', 'trophy'], ceil: ['fan', 'pendant'], lin: 'AB', fl: 'flT' }],
  V: [{ must: ['shelv2', 'crates', 'casks'], may: ['shelv2', 'sacks', 'workbench', 'crates', 'casks', 'tyres'], wall: ['toolw', 'ledge'], ceil: ['pendant'] }],
  G: [{ must: ['workbench', 'motor', 'shelv2', 'tyres'], may: ['casks', 'sacks', 'crates', 'workbench', 'tyres', 'shelv2', 'crates'], wall: ['toolw', 'toolw', 'board'], ceil: ['pendant'] }, { must: ['sacks', 'casks', 'workbench', 'crates'], may: ['sacks', 'tyres', 'crates', 'shelf', 'boots', 'casks'], wall: ['toolw', 'pegs'], ceil: ['pendant'] }],
  A: [{ must: ['trunk', 'crates'], may: ['sacks', 'rockh', 'mannq', 'dollh', 'crates', 'pile', 'scope'], wall: ['pics'] }],
};
