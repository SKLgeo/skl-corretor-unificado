// Service worker do link web do Corretor Unificado.
// ATENÇÃO: o GitHub Pages serve todos os repositórios da conta na MESMA origem
// (yurirodan.github.io). Por isso o nome do cache tem prefixo próprio
// ("skl-unificado-") e a limpeza só apaga caches com esse prefixo — nunca mexe
// nos caches de outros sites da mesma conta (que usam outros nomes).
const CACHE_PREFIX = "skl-unificado-";
const CACHE_NAME = CACHE_PREFIX + "v85";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./web.js",
  "./logo.png",
  "./manifest.webmanifest",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/apple-touch-icon.png",
  "./vendor/supabase/supabase.js",
  // Vendas guardado já na instalação: o corretor abre o mapa sem internet no empreendimento.
  "./www-vendas-corretor/index.html",
  "./www-vendas-corretor/styles.css",
  "./www-vendas-corretor/app.js",
  "./www-vendas-corretor/online.js",
  "./www-vendas-corretor/vertical.js",
  "./www-vendas-corretor/simulador.js",
  "./www-vendas-corretor/data/lotes.js",
  "./www-vendas-corretor/data/status-config.js",
  "./www-vendas-corretor/vendor/leaflet/leaflet.css",
  "./www-vendas-corretor/vendor/leaflet/leaflet.js",
  "./www-vendas-corretor/vendor/supabase/supabase.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key))),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET") return;
  // só cuida do que é deste site (Supabase, mapas e satélite passam direto)
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL("./", self.location.href).pathname)) return;

  // "cache: no-store": o GitHub Pages manda Cache-Control: max-age=600; sem isso o
  // navegador pode responder do cache HTTP mesmo pedindo a rede "primeiro" e o corretor
  // ficaria vendo uma versão antiga do app depois de uma atualização.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request.url, { cache: "no-store" }).catch(() => caches.match(request).then((r) => r || caches.match("./index.html"))),
    );
    return;
  }

  event.respondWith(
    fetch(request.url, { cache: "no-store" })
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request)),
  );
});

// Avisos do app (Web Push, enviados pela Edge Function notificar-push): mostra a notificação mesmo com o app fechado
// e, ao tocar, abre (ou traz para frente) o app.
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { titulo: "Aviso", corpo: event.data ? event.data.text() : "" }; }
  const icone = new URL("./assets/icons/icon-192.png", self.registration.scope).href;
  event.waitUntil(self.registration.showNotification(d.titulo || "Aviso", {
    body: d.corpo || "", tag: d.id || undefined, renotify: !!d.id, icon: icone, badge: icone, data: { aviso: d },
    // compromisso, lembrete, contato novo e teste: ficam na tela até a pessoa tocar e vibram mais forte
    requireInteraction: [ "agenda", "lembrete", "lead", "combina", "teste" ].includes(d.tipo), vibrate: [ 300, 120, 300, 120, 500 ], silent: false
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const aviso = (event.notification.data || {}).aviso || null;
  const alvo = new URL("./" + (aviso && aviso.id ? "?aviso=" + encodeURIComponent(aviso.id) : ""), self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
    for (const j of janelas) {
      if ("focus" in j) { j.postMessage({ tipo: "aviso-aberto", aviso }); return j.focus(); }
    }
    return self.clients.openWindow(alvo);
  }));
});
