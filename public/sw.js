// Service worker do GL Finanças: recebe as notificações (mesmo com o app fechado) e abre a tela certa no toque.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { corpo: e.data && e.data.text() }; }
  e.waitUntil(
    self.registration.showNotification(d.titulo || "GL Finanças", {
      body: d.corpo || "",
      icon: "/icone/192",
      tag: d.tag || "gl",
      renotify: true,
      requireInteraction: true,
      data: { url: d.url || "/vencimentos" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/vencimentos", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((abertas) => {
      for (const c of abertas) if ("focus" in c) return c.navigate(url).then((w) => (w || c).focus());
      return self.clients.openWindow(url);
    }),
  );
});

// Sem cache próprio: o app sempre busca a versão nova na rede.
self.addEventListener("fetch", () => {});
