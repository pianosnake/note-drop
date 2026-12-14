import App from './App.js';

// The MIDI setup saved under the game's first name (Degree Drop) moves to the new key once; best scores in the old,
// bigger points go.
try {
  const old = localStorage.getItem('degree-drop-midi');
  if (old != null && localStorage.getItem('note-drop-midi') == null) localStorage.setItem('note-drop-midi', old);
  ['degree-drop-midi', 'degree-drop-best', 'note-drop-best'].forEach((k) => localStorage.removeItem(k));
} catch (e) { /* private mode: nothing saved */ }

const ids = ['score', 'scoreName', 'level', 'levelName', 'bestStat', 'key', 'best', 'pauseBtn', 'degrees', 'field', 'stack', 'banner', 'bannerText',
  'bannerSub', 'overlay', 'overlayTitle', 'overlayText', 'startBtn', 'practiceBtn', 'solfegeChk', 'pauseMenu', 'resumeBtn', 'toPracticeBtn', 'quitBtn', 'mainView', 'chooseView', 'chosenList', 'startPracticeBtn', 'backBtn', 'midiIn', 'midiOut', 'midiChannel', 'midiStatus', 'keyboard'];
const els = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));
window.app = new App(els);

// Offline: the service worker (sw.js) keeps the game on the device. On https sites only; not on localhost, where the
// files should always come fresh, unless ?sw is in the address (to test it).
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && window.isSecureContext && (!local || new URLSearchParams(location.search).has('sw'))) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* plays as before, online */ });
}
