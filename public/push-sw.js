/* Avisos no celular: mostra a mensagem que o servidor mandou e abre a tela certa ao tocar. */
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = {}; }
  event.waitUntil(
    self.registration.showNotification(d.titulo || 'Froc Rota Turismo', {
      body: d.texto || 'Você tem um aviso novo.',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      lang: 'pt-BR',
      tag: d.tag || undefined,
      data: { url: d.url || '/?abrir=avisos' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  let alvo;
  try { alvo = new URL(event.notification.data?.url || '/', self.location.origin); } catch { alvo = new URL('/', self.location.origin); }
  if (alvo.protocol !== 'https:' && alvo.origin !== self.location.origin) alvo = new URL('/', self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (abas) => {
      if (alvo.origin === self.location.origin) {
        for (const aba of abas) {
          try {
            await aba.focus();
            aba.postMessage({ tipo: 'froc-abrir', abrir: alvo.searchParams.get('abrir') });
            return undefined;
          } catch { /* tenta a próxima */ }
        }
      }
      return self.clients.openWindow(alvo.href);
    })
  );
});
