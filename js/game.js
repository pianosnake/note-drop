// Note Drop's rules, with no DOM: tested in Node.
//
// A key is set (I - IV - V - I), then notes of that key fall one at a time. Play the note on a MIDI keyboard (any
// octave), the screen's keyboard or the computer's keys before it lands. Each level brings in one more scale degree, in
// ORDER; the notes fall faster with every right answer, and a wrong key speeds up the falling note. A missed note lands
// in its key's column and stays there; a right answer in a column clears one. A column reaching the top ends the game.

// The scale degrees, in the order they come in: level 1 is the root alone, level 2 adds the 5th, and so on.
export const ORDER = ['1', '5', '3', '2', '4', '7', '6', '♭3', '♯4', '♭2', '♭7', '♭6'];
const SEMITONES = { '1': 0, '♭2': 1, '2': 2, '♭3': 3, '3': 4, '4': 5, '♯4': 6, '5': 7, '♭6': 8, '6': 9, '♭7': 10, '7': 11 };
export const semitones = (degree) => SEMITONES[degree];

export const FIRST_LEVEL = 3;      // right answers to leave level 1 (the root alone)
export const PER_LEVEL = 8;        // and each level after it
export const ROWS = 9;             // the field's height in blocks: the top row is where notes appear
export const START_FALL = 7000;    // ms for a note to fall all the way, at the start
export const MIN_FALL = 1600;      // and at the fastest, until FAST_LEVEL (reached around level 7)
export const FAST_LEVEL = 15;      // from here each right answer speeds the fall up again (SPEEDUP),
export const FASTEST_FALL = 1000;  // down to this (about 16 right answers past level 15)
export const SPEEDUP = 0.97;       // each right answer: the fall takes 3% less time
export const WRONG_SPEEDUP = 1.6;  // each wrong key: the falling note goes this much faster

export const pitchClass = (value) => ((value % 12) + 12) % 12;
export const levelFor = (right) => (right < FIRST_LEVEL ? 1 : 2 + Math.floor((right - FIRST_LEVEL) / PER_LEVEL));
// The degrees that can come at a level; after the last one comes in, all of them.
export const pool = (level) => ORDER.slice(0, Math.min(level, ORDER.length));
// The degree a level brings in, or null (level 1, and past the last one).
export const newDegree = (level) => (level > 1 && level <= ORDER.length ? ORDER[level - 1] : null);
// The right answers it takes to reach a level: 0, 3, 11, 19 ...
export const firstRight = (level) => (level <= 1 ? 0 : FIRST_LEVEL + (level - 2) * PER_LEVEL);
export function fallMs(right) {
  const past = right - firstRight(FAST_LEVEL);
  if (past < 0) return Math.max(MIN_FALL, START_FALL * SPEEDUP ** right);
  return Math.max(FASTEST_FALL, MIN_FALL * SPEEDUP ** past);
}
// A key played (MIDI value), right for the degree in this key: in any octave.
export const isRight = (value, tonic, degree) => pitchClass(value - tonic - SEMITONES[degree]) === 0;

// Movable-do solfège for each degree (the chromatic ones as sung raised or lowered), shown instead of the numbers
// when chosen on the start screen.
export const SOLFEGE = {
  '1': 'Do', '♭2': 'Ra', '2': 'Re', '♭3': 'Me', '3': 'Mi', '4': 'Fa', '♯4': 'Fi', '5': 'Sol', '♭6': 'Le', '6': 'La',
  '♭7': 'Te', '7': 'Ti',
};

// How many octaves the notes come from: one (the tonic's) until level 14, then 2, 3 and from level 16 on 4.
export const octavesFor = (level) => (level >= 16 ? 4 : level === 15 ? 3 : level === 14 ? 2 : 1);
// The octaves' offsets from the tonic's (semitones), lowest first: 2 adds the one below, 3 the one above too, 4 two
// below. With the tonic C4: C3-B4, C3-B5, C2-B5.
const OCTAVES = { 1: [0], 2: [-12, 0], 3: [-12, 0, 12], 4: [-24, -12, 0, 12] };
export const octaveOffsets = (level) => OCTAVES[octavesFor(level)];
// The note to play for a degree at a level: in one of its octaves, at random.
export function noteValue(tonic, degree, level, rand = Math.random) {
  const offsets = octaveOffsets(level);
  return tonic + SEMITONES[degree] + offsets[Math.floor(rand() * offsets.length)];
}

// The notes outside the major scale (levels 8 on).
const CHROMATIC = new Set(['♭2', '♭3', '♯4', '♭6', '♭7']);
export const isChromatic = (degree) => CHROMATIC.has(degree);

// The next note's degree at a level: any of the level's, the new one twice as likely (pickFrom).
export const pickDegree = (level, recent = [], rand = Math.random) => pickFrom(pool(level), newDegree(level), recent, rand);

// The next note's degree from choices (a level's, or the notes chosen to practise): fresh (or null) twice as likely;
// never the same three times in a row, and never two chromatic notes in a row (after one, a note of the scale puts
// the key back), as far as the choices allow.
export function pickFrom(choices, fresh = null, recent = [], rand = Math.random) {
  if (choices.length === 1) return choices[0];
  const last2 = recent.slice(-2);
  const afterChromatic = isChromatic(recent[recent.length - 1]);
  let weights = choices.map((d) => {
    if (last2.length === 2 && last2.every((r) => r === d)) return 0;
    if (afterChromatic && isChromatic(d)) return 0;
    return d === fresh ? 2 : 1;
  });
  if (!weights.some((w) => w > 0)) {   // only chromatic notes chosen: they can follow each other (not three the same)
    weights = choices.map((d) => (last2.length === 2 && last2.every((r) => r === d) ? 0 : 1));
  }
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < choices.length; i++) {
    r -= weights[i];
    if (r < 0 && weights[i] > 0) return choices[i];
  }
  return choices.filter((d, i) => weights[i] > 0).pop();
}

// Where a key's column is, as a share of the width (0..1): the middle of a white key, or a black key's (between two
// white ones). The keyboard is one octave, C to B, 7 white keys.
const WHITE = [0, 2, 4, 5, 7, 9, 11];
export const isBlack = (pc) => !WHITE.includes(pc);
export function columnX(pc) {
  const w = WHITE.indexOf(pc);
  return w >= 0 ? (w + 0.5) / 7 : (WHITE.indexOf(pc - 1) + 1) / 7;
}

// The missed notes, per key (pitch class): how many blocks are piled in each column.
export class Stack {
  constructor() {
    this.cols = new Array(12).fill(0);
  }

  add(pc) {
    this.cols[pc]++;
  }

  // A right answer clears a block from its column, if there is one.
  clear(pc) {
    if (!this.cols[pc]) return false;
    this.cols[pc]--;
    return true;
  }

  get height() {
    return Math.max(...this.cols);
  }

  // No room for a note to fall: the tallest column is just under the top row.
  get full() {
    return this.height >= ROWS - 1;
  }
}
