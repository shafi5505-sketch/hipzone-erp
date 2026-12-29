/* Hipzone ERP: receives push notifications while the app is closed. */
self.window = self;
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
importScripts('firebase-config.js');
firebase.initializeApp(self.FIREBASE_CONFIG);
const messaging = firebase.messaging();
// Notifications are sent with a "notification" payload, so the browser shows them itself.
// Data-only messages (none today) would land here.
messaging.onBackgroundMessage(p => {
  if (p.notification) return;
  const d = p.data || {};
  if (d.title) self.registration.showNotification(d.title, { body: d.body || '', icon: 'icon-192.png', data: { link: d.link || './' } });
});
self.addEventListener('notificationclick', e => {
  // Notifications shown by Firebase itself are handled by the Firebase SDK (it opens fcmOptions.link).
  const d = e.notification.data || {};
  if (d.FCM_MSG || !d.link) return;
  e.notification.close();
  e.waitUntil(clients.openWindow(d.link));
});
