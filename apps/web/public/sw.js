// Service worker do Prancheta: deixa o jogo abrir sem internet depois da primeira visita.
// - página (navegação): rede primeiro, cache se estiver offline — nunca prende uma versão velha;
// - /assets/* (arquivos com hash do Vite): cache primeiro, são imutáveis;
// - demais arquivos do próprio site: cache e atualização em segundo plano.
// Pedidos para outros domínios (Supabase, Wikimedia, fontes) não passam por aqui.
const CACHE = 'prancheta-v2';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      (async () => {
        try {
          const r = await fetch(req);
          const c = await caches.open(CACHE);
          void c.put('/', r.clone());
          return r;
        } catch {
          return (await caches.match('/')) ?? Response.error();
        }
      })(),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      (async () => {
        const hit = await caches.match(req);
        if (hit) return hit;
        const r = await fetch(req);
        if (r.ok) void (await caches.open(CACHE)).put(req, r.clone());
        return r;
      })(),
    );
    return;
  }

  e.respondWith(
    (async () => {
      const hit = await caches.match(req);
      const rede = fetch(req)
        .then(async (r) => {
          if (r.ok) await (await caches.open(CACHE)).put(req, r.clone());
          return r;
        })
        .catch(() => hit ?? Response.error());
      return hit ?? rede;
    })(),
  );
});
