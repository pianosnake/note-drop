// MIDI setup on the start screen: which input's keys play the game (all of them, by default), and where the notes
// sound (the built-in electric piano, or a MIDI output port on a channel). Kept across visits; ports that aren't
// connected stay chosen and listed as such, until they come back.
import { setMidiOutput } from './Playable.js';

const SAVED = 'note-drop-midi';
const ALL = '*';   // the input choice for every input

export default class Midi {
  // els: { midiIn, midiOut, midiChannel, midiStatus } (selects and a line of text); onNote(value, port): a key pressed
  // on the input named port.
  constructor(els, onNote) {
    this.els = els;
    this.onNote = onNote;
    this.access = null;
    try { this.saved = JSON.parse(localStorage.getItem(SAVED)); } catch (e) { this.saved = null; }
    this.saved = Object.assign({ input: ALL, output: '', channel: 0 }, this.saved);

    for (let c = 0; c < 16; c++) els.midiChannel.add(new Option(`Ch ${c + 1}`, String(c)));
    els.midiChannel.value = String(this.saved.channel);
    els.midiIn.addEventListener('change', () => { this.saved.input = els.midiIn.value; this.save(); this.connect(); });
    els.midiOut.addEventListener('change', () => { this.saved.output = els.midiOut.value; this.save(); this.connect(); });
    els.midiChannel.addEventListener('change', () => { this.saved.channel = Number(els.midiChannel.value); this.save(); this.connect(); });
    this.fill([], []);

    if (!navigator.requestMIDIAccess) {
      els.midiIn.disabled = true;
      els.midiOut.disabled = true;
      this.status('No MIDI in this browser. Use on-screen keyboard, or A W S E D F T G Y H U J.');
      return;
    }
    navigator.requestMIDIAccess().then((access) => {
      this.access = access;
      access.onstatechange = () => this.connect();
      this.connect();
    }, () => this.status('MIDI was not allowed: allow it in the browser’s site settings.'));
  }

  save() {
    try { localStorage.setItem(SAVED, JSON.stringify(this.saved)); } catch (e) { /* private mode: not kept */ }
  }

  status(text) {
    this.els.midiStatus.textContent = text;
  }

  // The selects: the ports there are, plus a chosen one that isn't connected.
  fill(inputs, outputs) {
    const { midiIn, midiOut, midiChannel } = this.els;
    const missing = (name, list) => (name && name !== ALL && !list.includes(name) ? [new Option(`${name} (not connected)`, name)] : []);
    midiIn.replaceChildren(new Option('All inputs', ALL), ...inputs.map((n) => new Option(n, n)),
      ...missing(this.saved.input, inputs));
    midiIn.value = this.saved.input;
    midiOut.replaceChildren(new Option('Built-in electric piano', ''), ...outputs.map((n) => new Option(n, n)),
      ...missing(this.saved.output, outputs));
    midiOut.value = this.saved.output;
    midiChannel.hidden = !this.saved.output;
  }

  // Listen to the chosen inputs and send to the chosen output: at start, on a change, and when a port comes or goes.
  connect() {
    const ports = (map) => [...map.values()];
    const inputs = ports(this.access.inputs), outputs = ports(this.access.outputs);
    this.fill(inputs.map((p) => p.name), outputs.map((p) => p.name));

    let listening = 0;
    inputs.forEach((input) => {
      const on = this.saved.input === ALL || input.name === this.saved.input;
      input.onmidimessage = on ? (e) => this.message(e.data, input.name) : null;
      if (on) listening++;
    });
    const output = outputs.find((p) => p.name === this.saved.output) || null;
    setMidiOutput(output, this.saved.channel);

    if (!inputs.length) this.status('No MIDI keyboard connected: tap the keys, or use A W S E D F T G Y H U J.');
    else if (!listening) this.status('The chosen MIDI input isn’t connected.');
    else if (this.saved.output && !output) this.status('The chosen MIDI output isn’t connected: notes play built-in.');
    else this.status('Play your keyboard to try the sound.');
  }

  message([status, note, velocity], port) {
    if ((status & 0xf0) === 0x90 && velocity > 0) this.onNote(note, port);
  }
}
