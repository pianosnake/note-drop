// The game on the page: the field the notes fall in, the keyboard under it, the inputs, and the run of a game
// (game.js has the rules).
import { Note, cadence, keyName, noteName } from './Note.js';
import { preload, wake } from './Playable.js';
import {
  ORDER, ROWS, Stack, columnX, isBlack, fallMs, isRight, levelFor, newDegree, pickFrom, pitchClass, pool,
  semitones, WRONG_SPEEDUP, FAST_LEVEL, MIN_FALL, noteValue, spreadFor, rangeFor, SOLFEGE,
} from './game.js';
import Midi from './midi.js';

const KEYS = 'awsedftgyhuj';   // the computer's keys for C .. B: the home row white, the row above black, as on a piano
const NAMES = 'note-drop-names';         // how degrees are shown: 'numbers' (1, ♭3) or 'solfege' (Do, Me)
const PRACTICE = 'note-drop-practice';   // the notes chosen to practise (degrees, as JSON)
const BEST = 'note-drop-top';   // the best score (a point a note; note-drop-best was the old, bigger points)
const TONIC = 60;   // every game in C (C4): the keyboard below runs C to B, so the key and the keys line up
const BLOCK_W = (1 / 14) * 0.9;   // a block's width (share of the field): the columns are half a white key apart
const DROP_W = 3 / 14;            // a falling note's, before it's answered: no column yet
const CHORD_MS = 60;   // a right key with another key this soon after it is a slam on the keyboard, not an answer
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

const store = {
  get: (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set: (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private mode: not kept */ } },
};

export default class App {
  constructor(els) {
    this.els = els;
    this.best = Number(store.get(BEST)) || 0;
    this.state = 'start';   // start, intro (the key being set), play, over
    this.paused = false;
    this.gameId = 0;        // a new game, or the end of one, ends what the last one still had waiting
    this.tonic = null;
    this.level = 1;
    this.score = 0;
    this.missed = 0;
    this.stack = new Stack();
    this.falling = null;    // the note falling: { degree, value, y (0 top .. 1 landed), speed, el, done }
    // The notes chosen to practise (degrees), kept across visits; this.practice: them, in a practice game (else null).
    let saved;
    try { saved = JSON.parse(store.get(PRACTICE)); } catch (e) { saved = null; }
    this.chosen = new Set(Array.isArray(saved) ? saved.filter((d) => ORDER.includes(d)) : []);
    this.practice = null;
    this.solfege = store.get(NAMES) === 'solfege';
    els.solfegeChk.checked = this.solfege;
    els.solfegeChk.addEventListener('change', () => {
      this.solfege = els.solfegeChk.checked;
      store.set(NAMES, this.solfege ? 'solfege' : 'numbers');
      this.showDegrees();
      this.showStack();
      this.showChosen();
    });
    this.buildKeyboard();
    this.midi = new Midi(els, (value, port) => this.midiKey(value, port));
    this.showDegrees();
    this.showScore();

    els.startBtn.addEventListener('click', () => this.start(false));
    els.practiceBtn.addEventListener('click', () => this.choose(true));
    els.backBtn.addEventListener('click', () => this.choose(false));
    els.startPracticeBtn.addEventListener('click', () => { if (this.chosen.size) this.start(true); });
    els.pauseBtn.addEventListener('click', () => this.pause(!this.paused));
    els.resumeBtn.addEventListener('click', () => this.pause(false));
    els.toPracticeBtn.addEventListener('click', () => this.leave(true));
    els.quitBtn.addEventListener('click', () => this.leave(false));
    this.introText = els.overlayText.textContent;   // the start screen's, for after a game is left
    els.field.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      if (this.paused) this.pause(false);
      else this.replay();
    });
    document.addEventListener('keydown', (e) => this.keyDown(e));
    // The sound back after the phone's screen was off (Playable's wake): on any tap or key, first. The events iOS
    // counts as a gesture: a touch's end and a click, not its start.
    ['touchend', 'click', 'keydown'].forEach((type) => document.addEventListener(type, wake, true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(true); });
    preload();
    requestAnimationFrame((t) => this.frame(t));
  }

  // One octave, C to B, in two rows (easy to hit on a phone): the white keys side by side, full height; the black keys
  // across their top half, each as wide as a white key, centred over the gap between two white keys (so C♯ and D♯
  // touch, as do F♯, G♯ and A♯).
  buildKeyboard() {
    this.keyEls = [];
    for (let pc = 0; pc < 12; pc++) {
      const key = document.createElement('div');
      key.className = isBlack(pc) ? 'key black' : 'key white';
      const width = 1 / 7;
      key.style.left = `${(columnX(pc) - width / 2) * 100}%`;
      key.style.width = `${width * 100}%`;
      key.innerHTML = `<span class="key-label">${KEYS[pc].toUpperCase()}</span>`;
      key.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this.state === 'choose') this.toggleChosen(pc);
        else this.press(this.keyValue(pc), true);
      });
      this.els.keyboard.append(key);
      this.keyEls.push(key);
    }
  }

  // A key on the screen or the computer sounds in the octave the notes come in.
  keyValue(pc) {
    const base = this.tonic ?? 60;
    return base + pitchClass(pc - base);
  }

  keyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest('select')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') {
      e.preventDefault();
      if (!e.repeat) this.replay();
    } else if (k === 'p' || k === 'escape') {
      this.pause(!this.paused);
    } else if (k === 'enter' && (this.state === 'start' || this.state === 'over')) {
      this.start(false);
    } else if (k === 'enter' && this.state === 'choose' && this.chosen.size) {
      this.start(true);
    } else if (KEYS.includes(k) && !e.repeat) {
      if (this.state === 'choose') this.toggleChosen(KEYS.indexOf(k));
      else this.press(this.keyValue(KEYS.indexOf(k)), true);
    }
  }

  // A game: the levels (practice false), or the notes chosen to practise.
  async start(practice) {
    const id = ++this.gameId;
    this.practice = practice ? this.chosenInOrder() : null;
    this.choose(false);
    this.removeFalling();
    this.tonic = TONIC;   // its notes: the octave above it
    this.level = 1;
    this.right = 0;
    this.missed = 0;
    this.score = 0;
    this.recent = [];
    this.times = [];   // the reaction times of the right notes (ms)
    this.upNext = null;
    this.stack = new Stack();
    this.paused = false;
    this.els.overlay.hidden = true;
    this.els.pauseBtn.hidden = false;
    this.showStack();
    this.showDegrees();
    this.showScore();
    this.keyEls.forEach((el, pc) => el.classList.toggle('tonic', pc === pitchClass(this.tonic)));
    if (!(await this.setKey(id, ['Ready', 'Set', 'Go!'], 0.7))) return;
    if (!(await this.introduce(id, '1'))) return;
    this.state = 'play';
    this.spawn();
  }

  // The cadence, with words on its first chords. False if the game ended meanwhile.
  async setKey(id, words, gap) {
    this.state = 'intro';
    cadence(this.tonic, gap).play();
    for (const word of words) {
      this.banner(word);
      await wait(gap * 1000);
      if (id !== this.gameId) return false;
    }
    await wait(gap * 1000 + 1200);   // the last chord, ringing
    this.banner('');
    if (id !== this.gameId) return false;
    this.state = 'play';
    return true;
  }

  spawn() {
    // A new level starts with its new degree.
    const degree = this.upNext || pickFrom(this.choices(), this.practice ? null : newDegree(this.level), this.recent);
    this.upNext = null;
    this.recent = [...this.recent.slice(-4), degree];
    const value = noteValue(this.tonic, degree, this.level);   // from level 13, spread wider up and down
    const el = document.createElement('div');
    el.className = 'block drop';
    el.textContent = '♪';
    el.style.left = `${(0.5 - DROP_W / 2) * 100}%`;
    el.style.width = `${DROP_W * 100}%`;
    this.els.field.append(el);
    // ms: how long it's been falling (not counting pauses), for the reaction time
    this.falling = { degree, value, y: 0, ms: 0, speed: 1, el, done: false, wrong: 0 };
    this.place(this.falling);
    new Note(value).play();
  }

  frame(t) {
    const dt = this.lastT == null ? 0 : Math.max(0, Math.min(100, t - this.lastT));   // after a stall, no jump
    this.lastT = t;
    const f = this.falling;
    if (f && !f.done && !f.pending && this.state === 'play' && !this.paused) {
      // Practice has no levels: it speeds up with the right notes, but not past the levels' MIN_FALL.
      f.y += (dt / (this.practice ? Math.max(MIN_FALL, fallMs(this.right)) : fallMs(this.right))) * f.speed;
      f.ms += dt;
      if (f.y >= 1) {
        f.y = 1;
        this.place(f);
        this.miss();
      } else {
        this.place(f);
      }
    }
    requestAnimationFrame((t2) => this.frame(t2));
  }

  // The falling note's height: it falls from the top row to the tallest column (the floor rises as notes pile up).
  place(f) {
    const room = ROWS - 1 - this.stack.height;
    f.el.style.transform = `translateY(${f.y * room * 100}%)`;
  }

  // A key on a MIDI keyboard. Between games (the start and Game Over screens, with the MIDI setup) it sounds, through
  // the sound chosen there, to try the setup; in a game the keyboard's own sound is heard.
  // On the practice screen it chooses notes, as the screen's keys do.
  midiKey(value, port) {
    if (this.state === 'choose') {
      this.toggleChosen(pitchClass(value));
      return;
    }
    const between = ['start', 'over'].includes(this.state);
    if (between) this.midi.status(`${noteName(value)} from ${port}`);
    this.press(value, between);
  }

  // A key played: on the MIDI keyboard, the screen or the computer's keys. sound: play it, which happens only between
  // games (to try the sound); in a game the keys are silent, the screen's as the MIDI keyboard's (heard on its own).
  press(value, sound) {
    const pc = pitchClass(value);
    const f = this.falling;
    if (sound && ['start', 'over'].includes(this.state)) new Note(value).play();
    if (this.state !== 'play' || this.paused || !f || f.done) {
      this.flashKey(pc, 'down');
      return;
    }
    // Only a right key on its own counts. After a wrong key, or with another key right after it (all the keys at
    // once), the note piles up as if missed. A wrong key costs a point.
    const right = isRight(value, this.tonic, f.degree);
    if (!right) this.lose(pc);
    if (right && !f.wrong) {
      if (f.pending) return;
      this.flashKey(pc, 'right');
      f.pending = setTimeout(() => { if (this.falling === f && !f.done) this.hit(); }, CHORD_MS);
    } else if (f.wrong || f.pending) {
      clearTimeout(f.pending);
      f.pending = null;
      this.flashKey(pc, 'wrong');
      this.miss();
    } else {
      this.flashKey(pc, 'wrong');
      f.speed *= WRONG_SPEEDUP;
      f.wrong++;
      this.els.field.classList.remove('shake');
      void this.els.field.offsetWidth;   // restart the animation
      this.els.field.classList.add('shake');
    }
  }

  hit() {
    const f = this.falling;
    f.done = true;
    f.pending = null;
    const pc = pitchClass(f.value);
    this.right++;
    if (!this.practice) this.score++;   // a point a note (practice has no points)
    this.times.push(f.ms);   // its reaction time: the clock stopped at the key (pending)
    const cleared = this.stack.clear(pc);
    // Into its key's column, where it vanishes (taking a missed one with it, if there was one).
    this.settle(f, pc, this.stack.cols[pc], cleared ? 'cleared' : 'right', this.label(f.degree));
    if (!this.practice) this.popup(pc, '+1');
    this.showScore();
    this.next(450);
  }

  // A wrong key: a point off (not below 0). Not in practice: no points.
  lose(pc) {
    if (this.practice || !this.score) return;
    this.score--;
    this.popup(pc, '−1', 'lost');
    this.showScore();
  }

  miss() {
    const f = this.falling;
    f.done = true;
    const pc = pitchClass(f.value);
    this.missed++;
    this.showScore();
    this.stack.add(pc);
    this.flashKey(pc, 'answer');   // where it was (not played again: it played as it fell)
    this.settle(f, pc, this.stack.cols[pc] - 1, 'miss', this.label(f.degree));
    if (this.stack.full) {
      this.over();
      return;
    }
    this.next(1100);
  }

  // The answered note moves to its key's column and down to `row` (0: the floor) there.
  settle(f, pc, row, kind, label) {
    const el = f.el;
    el.classList.add('settle', kind);
    el.textContent = label;
    el.style.left = `${(columnX(pc) - BLOCK_W / 2) * 100}%`;
    el.style.width = `${BLOCK_W * 100}%`;
    el.style.transform = `translateY(${(ROWS - 1 - row) * 100}%)`;
    setTimeout(() => {
      el.remove();
      if (kind === 'miss' || kind === 'cleared') this.showStack();
    }, kind === 'miss' ? 260 : 420);
  }

  async next(delay) {
    const id = this.gameId;
    await wait(delay);
    if (id !== this.gameId) return;
    if (!this.practice && levelFor(this.right) > this.level) {   // practice has no levels
      if (!(await this.levelUp(id))) return;
    }
    while (this.paused) {
      await wait(150);
      if (id !== this.gameId) return;
    }
    this.removeFalling();
    this.spawn();
  }

  // A degree the game brings in (the 1 at the start, then one each level), alone: shown, played, and its key lit with
  // the degree on it. False if the game ended meanwhile.
  async introduce(id, degree) {
    const value = this.tonic + semitones(degree);
    this.banner(this.label(degree), degree === '1' ? 'the root' : 'new note');
    new Note(value).play();
    this.showKey(pitchClass(value), this.label(degree), 2000);
    await wait(2000);
    if (id !== this.gameId) return false;
    this.banner('');
    return true;
  }

  // A new level: the cadence again, then the degree it brings in.
  async levelUp(id) {
    this.level = levelFor(this.right);
    const fresh = this.practice ? null : newDegree(this.level);   // practice: the chosen notes, no new ones
    this.showDegrees();
    this.showScore();
    // The new degree isn't named here: it comes right after the cadence, shown on its key.
    const spread = spreadFor(this.level), wider = spread > spreadFor(this.level - 1);
    const [low, high] = rangeFor(this.tonic, this.level);
    const sub = [wider ? `notes ${noteName(low)} to ${noteName(high)}` : '', this.level >= FAST_LEVEL ? 'faster' : '']
      .filter(Boolean).join(' · ') || (this.practice ? '' : 'all the notes');
    this.banner(`Level ${this.level}`, fresh ? '' : sub);
    await wait(1000);
    if (id !== this.gameId) return false;
    if (!(await this.setKey(id, [`Level ${this.level}`], 0.45))) return false;
    this.upNext = fresh;
    return fresh ? this.introduce(id, fresh) : true;
  }

  over() {
    this.state = 'over';
    this.gameId++;
    const best = !this.practice && this.score > this.best;   // practice games don't count for the best
    if (best) {
      this.best = this.score;
      store.set(BEST, String(this.best));
    }
    this.showScore();
    this.els.pauseBtn.hidden = true;
    this.els.overlayTitle.textContent = this.practice ? 'Practice over' : 'Game over';
    const avg = this.times.length ? this.times.reduce((a, b) => a + b, 0) / this.times.length : null;
    const time = avg == null ? '' : ` Average reaction time: ${(avg / 1000).toFixed(2)} s.`;
    this.els.overlayText.textContent = this.practice
      ? `${this.practice.map((d) => this.label(d)).join(' · ')}: ${this.right} right, ${this.missed} missed, in ${keyName(this.tonic)} major.${time}`
      : `${best ? 'New best! ' : ''}${this.score} point${this.score === 1 ? '' : 's'}, level ${this.level}, in ${keyName(this.tonic)} major.${time}`;
    this.els.startBtn.textContent = this.practice ? 'Play' : 'Play again';   // after practice: a game, or practise more
    setTimeout(() => { if (this.state === 'over') this.els.overlay.hidden = false; }, 900);
  }

  pause(on) {
    if (this.state !== 'play' && this.state !== 'intro') return;
    this.paused = on;
    this.els.field.classList.toggle('paused', on);
    this.els.pauseBtn.textContent = on ? '▶' : '❚❚';
    this.els.pauseMenu.hidden = !on;
    if (!on) this.banner('');   // a word of the cadence, if it was paused then
  }

  // Leave the game from the pause menu: to the practice screen, or the start screen. No Game Over, and the score
  // doesn't count for the best.
  leave(toPractice) {
    this.gameId++;   // ends what the game had waiting
    new Note(this.tonic ?? TONIC).stop();   // and anything still sounding
    this.removeFalling();
    this.paused = false;
    this.els.field.classList.remove('paused');
    this.els.pauseMenu.hidden = true;
    this.els.pauseBtn.hidden = true;
    this.els.pauseBtn.textContent = '❚❚';
    this.banner('');
    this.state = 'start';
    this.practice = null;
    this.tonic = null;
    this.level = 1;
    this.score = 0;
    this.missed = 0;
    this.stack = new Stack();
    this.showStack();
    this.showScore();
    this.showDegrees();
    this.keyEls.forEach((el) => el.classList.remove('tonic'));
    this.els.overlayTitle.textContent = 'Note Drop';
    this.els.overlayText.textContent = this.introText;
    this.els.startBtn.textContent = 'Start';
    this.els.overlay.hidden = false;
    if (toPractice) this.choose(true);
  }

  // The falling note again (Space, or a tap on the field).
  replay() {
    const f = this.falling;
    if (f && !f.done && this.state === 'play' && !this.paused) new Note(f.value).play();
  }

  removeFalling() {
    if (this.falling && this.falling.el.isConnected && !this.falling.done) this.falling.el.remove();
    this.falling = null;
  }

  showStack() {
    const blocks = [];
    this.stack.cols.forEach((n, pc) => {
      const degree = ORDER.find((d) => pitchClass(this.tonic + semitones(d)) === pc);
      for (let row = 0; row < n; row++) {
        const el = document.createElement('div');
        el.className = 'block stacked';
        el.textContent = this.label(degree);
        el.style.left = `${(columnX(pc) - BLOCK_W / 2) * 100}%`;
        el.style.width = `${BLOCK_W * 100}%`;
        el.style.transform = `translateY(${(ROWS - 1 - row) * 100}%)`;
        blocks.push(el);
      }
    });
    this.els.stack.replaceChildren(...blocks);
  }

  // The degrees, in the order they come in: the ones in play lit, the newest marked.
  showDegrees() {
    const choosing = this.state === 'choose';   // the notes being chosen to practise
    const on = choosing ? this.chosenInOrder() : this.choices();
    const fresh = choosing || this.practice ? null : newDegree(this.level);
    this.els.degrees.replaceChildren(...ORDER.map((d) => {
      const el = document.createElement('span');
      el.className = `degree${on.includes(d) ? ' on' : ''}${d === fresh ? ' new' : ''}`;
      el.textContent = this.label(d);
      return el;
    }));
  }

  // A degree as shown: its number (♭3), or its solfège (Me) if chosen on the start screen.
  label(degree) {
    return this.solfege ? SOLFEGE[degree] : degree;
  }

  // The degrees notes come from: the level's, or the ones chosen to practise.
  choices() {
    return this.practice || pool(this.level);
  }

  // The degree of a key (in C, the game's key).
  degreeOf(pc) {
    return ORDER.find((d) => pitchClass(TONIC + semitones(d)) === pc);
  }

  chosenInOrder() {
    return [...this.chosen].sort((a, b) => semitones(a) - semitones(b));
  }

  // The practice screen: the keyboard chooses notes (on: true), or back to the start / Game Over screen.
  choose(on) {
    if (on) {
      this.stateBeforeChoose = this.state;
      this.state = 'choose';
    } else if (this.state === 'choose') {
      this.state = this.stateBeforeChoose;
    }
    this.els.mainView.hidden = on;
    this.els.chooseView.hidden = !on;
    this.showChosen();
  }

  toggleChosen(pc) {
    const degree = this.degreeOf(pc);
    if (this.chosen.has(degree)) this.chosen.delete(degree);
    else this.chosen.add(degree);
    store.set(PRACTICE, JSON.stringify(this.chosenInOrder()));
    new Note(this.keyValue(pc)).play();
    this.showChosen();
  }

  // The chosen notes lit on the keyboard with their degrees, while choosing; and listed.
  showChosen() {
    const choosing = this.state === 'choose';
    this.keyEls.forEach((el, pc) => {
      const on = choosing && this.chosen.has(this.degreeOf(pc));
      el.classList.toggle('chosen', on);
      if (on && el.chosenBadge) el.chosenBadge.textContent = this.label(this.degreeOf(pc));   // names switched
      if (on && !el.chosenBadge) {
        el.chosenBadge = document.createElement('span');
        el.chosenBadge.className = 'key-badge';
        el.chosenBadge.textContent = this.label(this.degreeOf(pc));
        el.append(el.chosenBadge);
      } else if (!on && el.chosenBadge) {
        el.chosenBadge.remove();
        el.chosenBadge = null;
      }
    });
    const list = this.chosenInOrder();
    this.els.chosenList.textContent = list.length ? list.map((d) => this.label(d)).join(' · ') : 'No notes chosen yet';
    this.els.chosenList.classList.toggle('empty', !list.length);
    this.els.startPracticeBtn.disabled = !list.length;
    this.showDegrees();
  }

  // The header: score and level in a game; in practice (no points, no levels) the right and missed notes instead.
  showScore() {
    const practice = !!this.practice;
    this.els.scoreName.textContent = practice ? 'Right' : 'Score';
    this.els.levelName.textContent = practice ? 'Missed' : 'Level';
    this.els.bestStat.hidden = practice;
    this.els.score.textContent = practice ? this.right : this.score;
    this.els.level.textContent = practice ? this.missed : this.level;
    this.els.best.textContent = this.best;
    this.els.key.textContent = this.tonic == null ? '–' : keyName(this.tonic);
  }

  banner(text, sub = '') {
    this.els.banner.hidden = !text;
    this.els.bannerText.textContent = text;
    this.els.bannerSub.textContent = sub;
  }

  flashKey(pc, kind) {
    const el = this.keyEls[pc];
    el.classList.remove('down', 'wrong', 'right', 'answer');
    void el.offsetWidth;
    el.classList.add(kind);
    clearTimeout(el.flash);
    el.flash = setTimeout(() => el.classList.remove(kind), kind === 'answer' ? 900 : 250);
  }

  // A key lit for ms, with a degree on it: where a new level's note is.
  showKey(pc, label, ms) {
    const el = this.keyEls[pc];
    const badge = document.createElement('span');
    badge.className = 'key-badge';
    badge.textContent = label;
    el.append(badge);
    el.classList.add('shown');
    setTimeout(() => { badge.remove(); el.classList.remove('shown'); }, ms);
  }

  popup(pc, text, kind = '') {
    const el = document.createElement('div');
    el.className = `popup ${kind}`;
    el.textContent = text;
    el.style.left = `${columnX(pc) * 100}%`;
    this.els.field.append(el);
    setTimeout(() => el.remove(), 800);
  }
}
