import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ORDER, ROWS, Stack, columnX, spreadFor, rangeFor, noteValue, SOLFEGE, fallMs, isRight, levelFor, newDegree, pickDegree, pickFrom, pool, semitones,
  START_FALL, MIN_FALL, FAST_LEVEL, FASTEST_FALL, firstRight,
} from '../js/game.js';
import { spriteSlot, SPRITE } from '../js/Playable.js';
import fs from 'node:fs';

test('levels bring in one degree each, in order: root, 5th, 3rd, 2nd, 4th, 7th, 6th, then the chromatic ones', () => {
  assert.deepEqual(pool(1), ['1']);
  assert.deepEqual(pool(2), ['1', '5']);
  assert.deepEqual(pool(3), ['1', '5', '3']);
  assert.deepEqual(pool(7), ['1', '5', '3', '2', '4', '7', '6']);
  assert.deepEqual(pool(12).slice(7), ['♭3', '♯4', '♭2', '♭7', '♭6']);
  assert.deepEqual(pool(20), ORDER, 'past the last level: all of them');
  assert.equal(new Set(ORDER.map(semitones)).size, 12, 'every semitone once');
  assert.deepEqual([newDegree(1), newDegree(2), newDegree(12), newDegree(13)], [null, '5', '♭6', null]);
  // Level 1 (the root alone) is 3 right answers, the others 8.
  assert.deepEqual([levelFor(0), levelFor(2), levelFor(3), levelFor(10), levelFor(11), levelFor(19)], [1, 1, 2, 2, 3, 4]);
});

test('a degree is right in any octave, in the key', () => {
  const G = 55;
  assert.ok(isRight(62, G, '5'));    // D4
  assert.ok(isRight(50, G, '5'));    // D3
  assert.ok(isRight(86, G, '5'));    // D6
  assert.ok(!isRight(61, G, '5'));
  assert.ok(isRight(65, G, '♭7'));   // F
  assert.ok(isRight(67, G, '1'));
});

test('faster with every right answer, down to the fastest', () => {
  assert.equal(fallMs(0), START_FALL);
  assert.ok(fallMs(10) < fallMs(9));
  const fast = firstRight(FAST_LEVEL);
  assert.equal(fast, 139, 'level 19 at 139 right answers: after the widest range');
  assert.equal(levelFor(fast), FAST_LEVEL);
  assert.equal(levelFor(fast - 1), FAST_LEVEL - 1);
  assert.equal(fallMs(60), MIN_FALL, 'at the floor by the chromatic levels');
  assert.equal(fallMs(fast - 1), MIN_FALL, 'and there through the widening levels');
  assert.equal(fallMs(fast), MIN_FALL);
  assert.ok(fallMs(fast + 1) < MIN_FALL, 'then faster again');
  assert.ok(fallMs(fast + 10) < fallMs(fast + 9));
  assert.ok(fallMs(fast + 15) > FASTEST_FALL && fallMs(fast + 16) === FASTEST_FALL, 'fastest about 16 answers in');
  assert.equal(fallMs(1000), FASTEST_FALL);
});

test('the next degree: from the level, the new one more often, never three in a row', () => {
  assert.equal(pickDegree(1, ['1', '1']), '1', 'level 1: the root only, again and again');
  const counts = {};
  for (let i = 0; i < 1000; i++) {
    const d = pickDegree(3, [], () => (i * 0.6180339887) % 1);   // numbers spread evenly over 0..1
    counts[d] = (counts[d] || 0) + 1;
  }
  assert.deepEqual(Object.keys(counts).sort(), ['1', '3', '5']);
  assert.ok(counts['3'] > counts['1'] * 1.5, `the new degree about twice as often: ${JSON.stringify(counts)}`);
  for (let r = 0; r < 1; r += 0.05) assert.notEqual(pickDegree(2, ['5', '5'], () => r), '5');
  // Levels 8 on: never two chromatic notes in a row.
  for (let level = 8; level <= 14; level++) {
    for (const last of ['♭3', '♯4', '♭2', '♭7', '♭6']) {
      for (let r = 0; r < 1; r += 0.01) {
        const d = pickDegree(level, ['5', last], () => r);
        assert.ok(!['♭3', '♯4', '♭2', '♭7', '♭6'].includes(d), `level ${level}: ${d} after ${last}`);
      }
    }
  }
  assert.equal(pickDegree(8, ['5'], () => 0.999), '♭3', 'after a scale note, a chromatic one can come');
});

test('practice: the next note from the chosen ones only', () => {
  const chosen = ['1', '♭3', '6', '♭6'];
  const seen = new Set();
  for (let r = 0; r < 1; r += 0.01) seen.add(pickFrom(chosen, null, ['5'], () => r));
  assert.deepEqual([...seen].sort(), [...chosen].sort());
  for (let r = 0; r < 1; r += 0.01) assert.ok(!['♭3', '♭6'].includes(pickFrom(chosen, null, ['♭3'], () => r)), 'no two chromatic in a row');
  // Only chromatic notes chosen: they follow each other, never the same three times.
  for (let r = 0; r < 1; r += 0.01) {
    const d = pickFrom(['♭3', '♭6'], null, ['♭3', '♭3'], () => r);
    assert.equal(d, '♭6');
  }
  assert.equal(pickFrom(['♯4'], null, ['♯4', '♯4']), '♯4', 'one note chosen: that one');
});

test('after all the notes (level 12): 4 semitones wider each way each level, up to 2 octaves each way at 18', () => {
  assert.deepEqual([1, 12, 13, 14, 15, 16, 17, 18, 19, 30].map(spreadFor), [0, 0, 4, 8, 12, 16, 20, 24, 24, 24]);
  const range = (level) => {
    const values = [];
    for (let r = 0; r < 1; r += 0.01) ORDER.forEach((d) => values.push(noteValue(60, d, level, () => r)));
    return [Math.min(...values), Math.max(...values)];
  };
  assert.deepEqual(range(12), [60, 71], 'C4-B4');
  assert.deepEqual(range(13), [56, 75], 'G♯3-D♯5');
  assert.deepEqual(range(15), [48, 83], 'C3-B5');
  assert.deepEqual(range(18), [36, 95], 'C2-B6');
  assert.deepEqual(range(25), [36, 95], 'and no wider');
  for (let level = 13; level <= 18; level++) {
    const [low, high] = rangeFor(60, level);
    for (const d of ORDER) {
      const seen = new Set();
      for (let r = 0; r < 1; r += 0.001) {
        const v = noteValue(60, d, level, () => r);
        assert.ok(isRight(v, 60, d) && v >= low && v <= high, `level ${level}: ${v} for ${d}`);
        assert.ok(v >= SPRITE.lowest && v <= SPRITE.highest && Math.abs(spriteSlot(v).semitones) <= 1, `${v} in the sprite`);
        seen.add(v);
      }
      assert.equal(seen.size, [...Array(high - low + 1).keys()].filter((i) => isRight(low + i, 60, d)).length, 'every octave of it');
    }
  }
});

test('the columns line up with the keys, half a white key apart at least', () => {
  const xs = [...Array(12).keys()].map(columnX);
  assert.equal(xs[0], 0.5 / 7);
  assert.equal(xs[1], 1 / 7);
  assert.equal(xs[11], 6.5 / 7);
  const sorted = [...xs].sort((a, b) => a - b);
  assert.deepEqual(sorted, xs, 'left to right in pitch order');
  sorted.slice(1).forEach((x, i) => assert.ok(x - sorted[i] >= 0.5 / 7 - 1e-9));
});

test('the stack: misses pile up, right answers clear, full just under the top row', () => {
  const s = new Stack();
  s.add(7);
  s.add(7);
  s.add(2);
  assert.equal(s.height, 2);
  assert.ok(s.clear(7));
  assert.ok(!s.clear(4), 'nothing to clear');
  assert.equal(s.height, 1);
  for (let i = 0; i < ROWS - 2; i++) s.add(2);
  assert.ok(s.full);
});

test('every note a game plays is in the sprite, and the sprite is there', () => {
  // The widest levels reach C2 and B6; the cadence's bass, an octave below the tonic, is inside that.
  for (let v = 36; v <= 95; v++) {
    assert.ok(v >= SPRITE.lowest && v <= SPRITE.highest, `${v}`);
    assert.ok(Math.abs(spriteSlot(v).semitones) <= 1);
  }
  assert.ok(fs.statSync(new URL('../sounds/epiano.mp3', import.meta.url)).size > 400000);
  assert.match(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
    /<link id="epianoSprite" rel="prefetch" href="sounds\/epiano.mp3">/);
});

test('offline: the service worker keeps every file the game needs', () => {
  const root = new URL('../', import.meta.url);
  const sw = fs.readFileSync(new URL('sw.js', root), 'utf8');
  const files = JSON.parse(sw.match(/const FILES = (\[[^\]]*\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
  files.filter((f) => f !== './').forEach((f) => assert.ok(fs.existsSync(new URL(f, root)), `${f} is missing`));
  fs.readdirSync(new URL('js/', root)).filter((f) => f.endsWith('.js'))
    .forEach((f) => assert.ok(files.includes(`js/${f}`), `js/${f} isn't in sw.js's FILES: it wouldn't work offline`));
  const html = fs.readFileSync(new URL('index.html', root), 'utf8');
  [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map((m) => m[1])
    .forEach((f) => assert.ok(files.includes(f), `${f} (named in index.html) isn't in sw.js's FILES`));
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', root), 'utf8'));
  manifest.icons.forEach((i) => assert.ok(files.includes(i.src), i.src));
});

test('solfège: a syllable for every degree, all different', () => {
  assert.deepEqual(Object.keys(SOLFEGE).sort(), [...ORDER].sort());
  assert.equal(new Set(Object.values(SOLFEGE)).size, 12);
  assert.deepEqual(['1', '2', '3', '4', '5', '6', '7'].map((d) => SOLFEGE[d]), ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti']);
});
