/* ============================================
   Service Worker — Tempo Demain
   - Cache du shell (offline-friendly)
   - Periodic sync : vérifie la couleur de demain et notifie
   ============================================ */

const CACHE = 'tempo-v1';
const SHELL = [
    './',
    './index.html',
    './manifest.webmanifest',
    './css/style.css',
    './js/api.js',
    './js/notify.js',
    './js/app.js',
];

const API_BASE = 'https://www.api-couleur-tempo.fr';
const LAST_NOTIFIED_KEY = 'tempo.lastNotifiedDate';

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keys) => Promise.all(
            keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
        ))
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    if (url.origin === API_BASE) {
        event.respondWith(fetch(event.request).catch(() => new Response('{}', {
            headers: { 'Content-Type': 'application/json' },
        })));
        return;
    }
    if (event.request.method !== 'GET') return;
    event.respondWith(
        caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
});

function bodyFor(codeJour) {
    return {
        1: 'Demain : BLEU. Tarif au plus bas.',
        2: 'Demain : BLANC. Tarif intermédiaire.',
        3: 'Demain : ROUGE. Tarif très élevé de 06h à 22h.',
    }[codeJour];
}

async function readLastNotified() {
    try {
        const cache = await caches.open(CACHE);
        const res = await cache.match('tempo-state');
        if (!res) return null;
        const j = await res.json();
        return j[LAST_NOTIFIED_KEY] || null;
    } catch (e) { return null; }
}

async function writeLastNotified(dateJour) {
    try {
        const cache = await caches.open(CACHE);
        const body = JSON.stringify({ [LAST_NOTIFIED_KEY]: dateJour });
        await cache.put('tempo-state', new Response(body, {
            headers: { 'Content-Type': 'application/json' },
        }));
    } catch (e) { /* ignore */ }
}

async function checkAndNotify() {
    try {
        const r = await fetch(`${API_BASE}/api/jourTempo/tomorrow`);
        if (!r.ok) return;
        const data = await r.json();
        if (!data || !data.codeJour || data.codeJour === 0) return;

        const last = await readLastNotified();
        if (last === data.dateJour) return;

        const body = bodyFor(data.codeJour);
        if (!body) return;

        await self.registration.showNotification('Tempo Demain', {
            body,
            tag: 'tempo-tomorrow',
            icon: 'icon-192.png',
            badge: 'icon-192.png',
        });
        await writeLastNotified(data.dateJour);
    } catch (e) { /* swallow */ }
}

self.addEventListener('periodicsync', (event) => {
    if (event.tag === 'tempo-check') {
        event.waitUntil(checkAndNotify());
    }
});
