// A note and the cadence that sets the key, played with the sprite (Playable.js, from Ear Training Buddy).
import Playable, { SPRITE, spriteSlot } from './Playable.js';

// Key names: the usual spelling of each major key.
const KEY_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const keyName = (value) => KEY_NAMES[((value % 12) + 12) % 12];
// A key's name with its octave (C4 = 60), sharps for the black keys: 61 => C♯4.
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (value) => `${NOTE_NAMES[((value % 12) + 12) % 12]}${Math.floor(value / 12) - 1}`;

export class Note extends Playable {
  constructor(value) {
    super();
    this.value = value;
    this.sample = spriteSlot(value);   // where in the sprite, and how far to re-pitch it
    this.notes = [this];
  }
}

class Chord extends Playable {
  constructor(root, def) {
    super();
    this.notes = def.map((d) => new Note(root + d));
  }
}

// Chords one after another, `gap` seconds apart, legato: each held a little into the next; the last one rings out.
// Played softly (velocity 70): it's there to set the key.
class Progression extends Playable {
  constructor(chords, gap) {
    super();
    this.chords = chords;
    this.gap = gap;
    this.notes = chords.flatMap((chord) => chord.notes);
  }

  timing() {
    const last = this.chords.length - 1;
    return this.chords.flatMap((chord, k) => chord.notes.map((note) => (
      { note, at: k * this.gap, length: k === last ? SPRITE.length : this.gap * 1.15, velocity: 70 })));
  }
}

// I - IV - V - I around the tonic, each chord over its root in the bass (IV in second inversion, V in first).
const CADENCE = [[-12, 0, 4, 7], [-7, 0, 5, 9], [-5, -1, 2, 7], [-12, 0, 4, 7]];
export const cadence = (tonic, gap) => new Progression(CADENCE.map((def) => new Chord(tonic, def)), gap);
