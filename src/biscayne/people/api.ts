/** PEOPLE: what the rest of the game may use.  const P = ctx.sys.people as PeopleSystem;  const v = P.spawn({ place: 'beach' });
 *  Everybody is drawn, animated and simplified with distance by the people system: a caller only says where they are and what they do. */

export type Place = /** the Keys: fishermen, deckhands, pensioners in flowered shirts */ 'keys' | 'beach' | 'street' | 'party' | 'business' | 'sport' | 'worker' | 'police';
/** what a clip is played on: the whole body, or only from the ribs up (a phone in the hand while the legs walk) */
export type Layer = 'full' | 'upper';
export type Held = 'phone' | 'cup' | 'bag' | /** a fishing rod, with clip 'fish' */ 'rod' | /** (the arm only: life/folk.ts draws the umbrella itself, in the hand: PersonView.grip) */ 'umbrella';

export interface SpawnOpts {
  /** a body by name (P.bodies); 'player' = the hero himself; left out: one that suits the place */ body?: string;
  /** any number: clothes colours, hair, skin, height, hat, sunglasses, pace all follow from it */ seed?: number;
  place?: Place; /** what the hero wears (0..5, play/home.ts OUTFITS) */ outfit?: number;
  sex?: 'f' | 'm';
  /** force or forbid extras; left out: from the seed and the hour */ hat?: boolean; glasses?: boolean; bag?: boolean;
  x?: number; y?: number; z?: number; yaw?: number;
}

/** loops, unless said otherwise. Speeds in m/s are the natural ones (P.clips[name].speed): move(v) picks among them and matches the feet to the ground */
export type ClipName =
  // on the way: chosen by move(), seldom played by hand
  | 'walk' | 'walk2' | 'stroll' | 'walk_fast' | 'walk_cool' | 'jog' | 'run' | 'sprint' | 'walk3' | /** short slow steps */ 'walk_old'
  // standing
  | 'idle' | 'idle2' | 'idle3' | 'idle4' | 'idle5' | 'wait' | 'look_around' | 'stretch' | 'touch_hair' | 'lean' | 'arms_crossed'
  // together
  | 'talk' | 'talk2' | 'talk_excited' | 'listen' | 'listen2' | 'laugh' | 'shrug' | 'point' | 'angry'
  // doing something
  | 'phone_text' | 'phone_call' | 'film' | 'photo' | 'wave' | 'wave2' | 'drink' | 'cheer' | 'cheer2' | 'clap' | 'dance' | 'dance2' | 'dance3' | 'work' | 'carry' | 'hold_cup'
  // sitting (the seat is SEAT m above the feet, see below) and lying
  | 'sit' | 'sit2' | 'sit_talk' | 'sit_wait' | 'sit_table' | 'sit_drive' | 'lounge' | 'lie_back' | 'lie_front' | 'sit_towel'
  // fright
  | 'cower' | 'panic' | /** beside somebody who lies there */ 'kneel' | /** both hands before the mouth */ 'mouth' | /** both hands in the hair */ 'hands_head' | /** sits on the ground and holds what hurts: his left knee, left forearm, left brow */ 'hurt_leg' | 'hurt_arm' | 'hurt_head' | /** the same in a skirt */ 'hurt_low'
  // more ways to stand and sit (the numbers of their places: docs/biscayne/PEOPLE.md)
  | 'hips' | 'pockets' | /** forearms on a railing */ 'rail' | /** legs down over the edge of a dock */ 'sit_edge' | /** a rod in both hands */ 'fish' | /** steps on the spot: chosen by itself when somebody turns */ 'turn_step'
  // work and pastimes of the streets (life/clips.binz, tools/biscayne/life/clips.mjs): push, carry_box and blow are for the arms (layer 'upper') while the legs walk
  | 'cycle' | 'push' | 'carry_box' | 'sweep' | 'blow' | 'drill' | 'guitar' | /** at a table with tiles before him */ 'sit_play' | /** on the ground, a wall behind him */ 'sit_wall' | /** a handshake, once */ 'greet' | 'selfie' | /** a pole beside him */ 'flag' | 'yoga'
  // once: into and out of a car from beside the driver's door, down on a couch, up from a bed (people/moves.ts plays them)
  | 'truck_in' | 'truck_out' | 'car_in' | 'car_out' | 'sit_truck' | 'couch_down' | 'couch' | 'couch_up' | 'bed' | 'bed_down' | 'bed_up';

export interface ClipInfo { name: ClipName; seconds: number; loop: boolean; /** m/s at its own pace, 0 on the spot */ speed: number }

export interface PersonView {
  readonly id: number;
  readonly body: string;
  readonly female: boolean;
  /** metres, soles to crown */ readonly height: number;
  /** where the feet are (while lying after a knock: where the hips are, on the ground). Read, or write through set() */ x: number; y: number; z: number; yaw: number;
  /** 'up' does what you say. 'down' = knocked over, the system moves the body; 'rising' = getting up. Leave them alone until 'up' again, then go on from x, y, z, yaw */
  readonly state: 'up' | 'down' | 'rising';
  /** put them somewhere (every frame for people who walk: the feet follow move()). When seated: the feet's ground, the seat is SEAT above it */ set(x: number, y: number, z: number, yaw: number): void;
  /** they go at this speed (m/s): stand, stroll, walk, jog, run. The stride matches the ground covered, so call it with the true speed */ move(speed: number): void;
  /** play a clip; fade in seconds. layer 'upper' leaves the legs to move(). A clip that does not loop ends by itself and gives way to what was before. play(null, .3, { layer: 'upper' }) stops a layer */
  play(clip: ClipName | null, fade?: number, o?: { loop?: boolean; layer?: Layer }): void;
  /** turn head and eyes (and a little of the back) to a world point; null = straight ahead. Beyond what a neck can do they give up by themselves */ look(x: number | null, y?: number, z?: number): void;
  /** something in the right hand: the arm holds it by itself (a cup upright before the chest, a bag at a straight arm), whatever the rest of the body does; 'phone' alone changes no pose: play('phone_text' | 'film' | 'phone_call', .3, { layer: 'upper' }) */ hold(what: Held | null): void;
  /** where the right fist is that holds the umbrella (world); false = that hand is busy or on the ground, nothing can be held */ grip(out: { x: number; y: number; z: number }): boolean;
  /** mouth moves as in talk, 0..1 */ talk(k: number): void;
  /** hit: thrown with this speed (m/s), falls, lies, gets up again after a while. No gore */ knock(vx: number, vy: number, vz: number): void;
  /** throws himself out of the way: head and arms first, this fast (m/s); lies a moment, gets up by himself (state 'down', 'rising', 'up' as after a knock) */ dive(vx: number, vy: number, vz: number): void;
  /** struck by a car (which goes on pushing by itself) */ struck(vx: number, vy: number, vz: number): void;
  /** dead: stays where he comes to rest (state 'down' for good) */ kill(): void; readonly dead: boolean;
  /** seconds he sits there and holds the place before he limps away */ sore: number; /** 1.. 0: drags a leg */ limp: number;
  /** blood soaks through round this place, k 0..1 */ wound(where: 'head' | 'brow' | 'chest' | 'back' | 'hip' | 'thigh' | 'shin' | 'arm', k: number, side?: number): void;
  /** the lowest of his wounds in the world now; null = none */ source(out: { x: number; y: number; z: number; w: number }): { x: number; y: number; z: number; /** which of them */ w: number } | null;
  remove(): void;
}

export interface PeopleSystem {
  /** ready bodies: name, sex, and the places they suit */ readonly bodies: { name: string; female: boolean; places: Place[] }[];
  readonly clips: Record<ClipName, ClipInfo>;
  spawn(o?: SpawnOpts): PersonView;
  readonly all: Set<PersonView>;
  /** how many can live at once (spawn beyond it throws away nothing: it returns a person who is not drawn) */ readonly max: number;
}

/** height of a chair's seat above the feet for 'sit*' clips, and how far behind the feet's middle the hips are (m): stand the person SEAT_BACK in front of the seat's middle */
export const SEAT = 0.45, SEAT_BACK = 0.0;
