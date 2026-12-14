# Note Drop

An ear training game, in C for now. A key is set (I – IV – V – I: *Ready, Set, Go!*), then notes of that key fall one at a time.
Play each one before it lands: on a MIDI keyboard (any octave), the keyboard on the screen, or the computer's keys
**A W S E D F T G Y H U J** (C to B). The tonic has a dot on its key.

- A right answer sends the note to its key and scores a point. The fall gets 3% faster with each one, from 7 s
  down to 1.6 s (by about level 7). Level 12 brings in the last note; then each level spreads the notes further up and
  down from the tonic's octave, 4 semitones each way (G♯3-D♯5 at level 13), until 2 octaves each way at level 18
  (C2-B6). Any octave of the right key counts. Only from level 19 does the fall speed up again, down to 1 s.
- A wrong key costs a point (not below 0) and makes the falling note fall faster, and it can't be won any more: the
  right key after it piles the note up, as if missed. So does slamming many keys at once (a right key counts only
  with no other key within 60 ms after it).
- At the end: the score, the level, and the average reaction time for the right notes (from the note appearing to the
  key, not counting pauses).
- A missed note lands in its key's column and stays there, labelled with its scale degree; the floor rises with the
  tallest column. A right answer in a column clears one of its blocks. A column reaching the top ends the game.
- Each level brings in one more scale degree: after the cadence it plays alone, and its key lights up with the degree
  on it. It's the level's first note. Level 1 (the
  root alone) is 3 right answers, the others 8:
  1 · 5 · 3 · 2 · 4 · 7 · 6 · ♭3 · ♯4 · ♭2 · ♭7 · ♭6. Two chromatic notes never come one after the other.

The **Numbers / Solfège** switch on the start screen shows the degrees as numbers (1, ♭3, 5) or as movable-do
syllables (Do, Me, Sol): Do Ra Re Me Mi Fa Fi Sol Le La Te Ti. It's kept for next time.

**Practice** works on the notes you find hard: tap their keys on the keyboard to choose them (tap again to leave
one out), then **Start practice**. Only those notes fall; the speed and the cadence between levels are as in a game,
and no new notes come in. The choice is kept for next time. Practice games don't count for the best score.

**Space** (or a tap on the field) plays the falling note again; **P**, **Esc** or ❚❚ pauses. Paused: **Go on**, or
leave the game for **Practice** or the start screen (**Quit**); a game left so doesn't count for the best score.

The sound and the player come from [Ear Training Buddy](https://github.com/pianosnake/ear-training-buddy):
`js/Playable.js` and `sounds/epiano.mp3`, the Tine Electric Piano of the MuseScore_General SoundFont.

## Development

Plain HTML, CSS and JavaScript modules, no build. `js/game.js` has the rules (no DOM: tested in Node), `js/App.js`
the page.

```sh
npm start    # http://localhost:8002 (and the Mac's address, for a phone): every file fresh, never a stale module
npm test     # the tests in tests/, in Node 24
```
