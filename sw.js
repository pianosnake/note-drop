// Note Drop's service worker: keeps the game's files and its sound on the device, so it opens and plays with no
// internet (and installs as an app, with manifest.json). Registered by js/index.js on https sites only, not on
// localhost (unless ?sw is in the address): during development the files always come fresh.
//
// FILES is every file the game needs (tests/game-spec.js checks that each one exists, and that every module in js/ is
// listed). They're kept at install. Then each request is answered from the cache at once, and checked in the
// background: a changed file is kept for the next visit. Not in the cache: the network, and the answer is kept.
'use strict';

const CACHE = 'note-drop-1';   // a new name empties the device's copy: change it only when this file's way of working does
const FILES = [
  './',
  'index.html',
  'css/styles.css',
  'js/index.js',
  'js/App.js',
  'js/game.js',
  'js/midi.js',
  'js/Note.js',
  'js/Playable.js',
  'sounds/epiano.mp3',
  'manifest.json',
  'images/icon-192.png',
  'images/icon-512.png',
  'images/apple-touch-icon.png',
];
const SCOPE = self.registration.scope;

const keepable = (res) => res && res.ok && res.type === 'basic';

// Fetch a file and keep it. 'no-cache': always asked of the server (a cheap 304 when nothing changed), not the
// browser's own short-term copy, which would hold an update back.
async function refresh(cache, url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (keepable(res)) await cache.put(url, res.clone());
  return res;
}

self.addEventListener('install', (ev) => {
  ev.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map((f) => refresh(cache, new URL(f, SCOPE).href)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('note-drop-') && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE) || req.headers.has('range')) return;
  // The page itself, however it was opened (/note-drop/, index.html, ?sw): one copy.
  const url = req.mode === 'navigate' ? SCOPE : req.url.split('#')[0];
  ev.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(url, { ignoreSearch: true });
    if (hit) {
      ev.waitUntil(refresh(cache, url).catch(() => {}));
      return hit;
    }
    return refresh(cache, url);
  })());
});
