const CACHE_NAME = 'zen-deck-v54';
const STATIC_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './zen-mockup-theme.css',
  './modules/core.js',
  './app.js',
  './modules/life.js',
  './modules/finance.js',
  './modules/parleys.js',
  './modules/gaming.js',
  './modules/snippets.js',
  './modules/enterprise-ops.js',
  './modules/ux-assistant.js',
  './modules/mockup-ui.js',
  './zen-enterprise-sync.js',
  './workers/ics-worker.js',
  './manifest.json',
  './logo.png'
];
self.addEventListener('install', (event) => {
  const reqUrl = new URL(event.request.url);
  // 1. Nunca interceptar ni cachear tráfico de Supabase ni métodos distintos de GET
  if (event.request.method !== 'GET' || reqUrl.hostname.includes('supabase.co')) {
    return;
  }
  // 2. Network-First con respaldo offline para JSON dinámicos de parleys
  if (reqUrl.pathname.endsWith('/data/parleys.json') || reqUrl.pathname.endsWith('/data/parleys_history.json')) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const clone = res.clone();
          caches.open('zen-dynamic-data-v1').then((cache) => cache.put(event.request, clone));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Datos en tiempo real y APIs externas van a red con respaldo en caché
  if (
    url.pathname.endsWith('parleys.json') ||
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('microsoft.com') ||
    url.hostname.includes('open-meteo.com') ||
    url.hostname.includes('wttr.in') ||
    url.hostname.includes('espn.com') ||
    url.hostname.includes('er-api.com')
  ) {
    event.respondWith(
      fetch(request)
        .then((resp) => {
          if (resp && resp.status === 200 && url.pathname.endsWith('parleys.json')) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, copy));
          }
          return resp;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Stale-While-Revalidate para respuesta instantánea (< 100ms) en PWA
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((networkResp) => {
            if (networkResp && networkResp.status === 200) {
              const copy = networkResp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return networkResp;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});

// ============================================================================
// NOTIFICACIONES PUSH CON LA APP CERRADA (iOS PWA + ESCRITORIO)
// ============================================================================
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Zen Deck',
    body: 'Tienes una actualización pendiente.',
    module: 'dashboard-module',
    tag: `zen-push-${Date.now()}`
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch (_) {
      const txt = event.data.text();
      if (txt) payload.body = txt;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './logo.png',
      badge: './logo.png',
      tag: payload.tag,
      vibrate: [160, 80, 160],
      data: {
        module: payload.module || 'dashboard-module',
        url: `./?module=${encodeURIComponent(payload.module || 'dashboard-module')}`
      }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetModule = event.notification.data?.module || 'dashboard-module';
  const targetUrl = new URL(
    event.notification.data?.url || `./?module=${encodeURIComponent(targetModule)}`,
    self.location.origin
  ).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({ type: 'ZEN_OPEN_MODULE', module: targetModule });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
