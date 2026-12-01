/* Phone alerts for the grown-ups (30 Nov 2026). The push carries no text; this fixed message is all that shows. No caching, no fetch handling. */
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function(e){
  e.waitUntil(self.registration.showNotification('Forge Academy: please look', {
    body: 'A helper chat needs a grown-up. Open Leader, then Helper chats.', tag: 'forge-alert', renotify: true, icon: 'icon-192.png', requireInteraction: true
  }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window'}).then(function(list){
    return list.length ? list[0].focus() : self.clients.openWindow('./');
  }));
});
