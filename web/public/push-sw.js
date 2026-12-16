// Loaded by the generated service worker. The push carries nothing: ask the API what to show.
self.addEventListener('push', (event) => {
  event.waitUntil(
    fetch('/api/push/latest', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((n) => self.registration.showNotification(n ? n.title : 'Falcore', { body: n ? n.body : 'Hay un aviso para mañana.', data: { url: n ? n.url : '/' }, icon: '/icon-192.png' })),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => 'focus' in w);
      return open ? open.navigate(url).then((w) => (w || open).focus()) : self.clients.openWindow(url);
    }),
  );
});
