/* Keeps the Agpeya on the phone so it opens without internet.
   Change VERSION whenever any file is updated, so phones pick up the new copy. */
const VERSION = 'agpeya-am-v1';
const FONTS = 'agpeya-am-fonts';
const CORE = ['./', 'index.html', 'book.json', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Crimson+Pro:ital,wght@0,400;0,700;1,400&family=Noto+Serif+Ethiopic:wght@400;700&display=swap';

// save the Amharic and English fonts during the first visit; if this fails the phone's own fonts are used
async function saveFonts() {
  try {
    const c = await caches.open(FONTS);
    const res = await fetch(FONT_CSS, {mode: 'cors'});
    if (!res.ok) return;
    await c.put(FONT_CSS, res.clone());
    const css = await res.text();
    const urls = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/g)].map(m => m[1]);
    await Promise.all(urls.map(u => fetch(u, {mode: 'cors'}).then(r => r.ok ? c.put(u, r) : null).catch(() => null)));
  } catch (err) { /* no fonts saved: nothing else depends on them */ }
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(saveFonts).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // the app's own files: from the phone first, the internet only if missing
    e.respondWith(
      caches.match(req, {ignoreSearch: true}).then(hit => hit || fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => req.mode === 'navigate' ? caches.match('index.html') : Response.error()))
    );
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    // the Amharic and English fonts: saved the first time they load
    e.respondWith(caches.open(FONTS).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      c.put(req, res.clone()); return res;
    }).catch(() => Response.error()))));
  }
});
