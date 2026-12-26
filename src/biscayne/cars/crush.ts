/** How far metal gives way. No three.js in here: the car's physics reads it too, also without a browser */
/** metres of nose or flank that give way at v m/s against something that does not: 2 m/s a scratch, 6 a dent, 18 half a metre, 28 nearly all there is */
export const crush = (v: number, side = false) => side ? Math.min(.36, Math.max(0, v - 2.4) * .0165) : Math.min(1.0, Math.max(0, v - 2.3) * .0345);
/** what each of two cars takes of a blow between them, against a wall at the same speed */ export const shareOf = (mine: number, other: number) => Math.min(1, 1.6 * other / (mine + other));
