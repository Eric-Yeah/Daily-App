// Loaded into the service worker (workbox importScripts). Shows Daily's push messages and
// opens the app when one is tapped. Messages never contain numbers (lock screen is public).
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Daily', {
      body: data.body || '',
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      tag: data.tag || 'daily',
      data: { url: data.url || './' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only pages of this app are opened, whatever the message says (other apps live on the same origin).
  const scope = self.registration.scope;
  let url = scope;
  try {
    const wanted = new URL((event.notification.data && event.notification.data.url) || './', scope).href;
    if (wanted.startsWith(scope)) url = wanted;
  } catch {
    // not a link: open the start page
  }
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const w of windows) {
        if (w.url.startsWith(scope) && 'focus' in w) {
          if ('navigate' in w) await w.navigate(url).catch(() => {});
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
