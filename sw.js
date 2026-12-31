// Service worker da Central de Guerras (PWA + notificações).
// - Permite instalar o site como aplicativo (manifest.webmanifest).
// - Mostra a notificação de 15 min quando a página pede.
// - Já trata Web Push ("push") e o clique na notificação: quando o
//   servidor de envio existir (VAPID, ver NOTIFICACOES.md), o aviso
//   chega mesmo com o site fechado, sem mudar este arquivo.
// Sem cache de páginas: o site sempre busca a versão nova, pra não
// prender ninguém numa versão antiga do mural/mapa.

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || "⚔️ Central de Guerras — Vendetta";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "Faltam 15 min. Toca pra abrir a Central de Guerras.",
      tag: payload.tag || "slaroy-lembrete",
      icon: "./assets/icone-poring-pin-512.png",
      badge: "./assets/icone-poring-pin-512.png",
      data: { url: payload.url || "./" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "./";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) return client.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
