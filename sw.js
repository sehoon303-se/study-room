/* 작심4일 수학공부방 · 서비스 워커 (학생 앱 웹 푸시)
   - push: 새 복습 자료·숙제·공지·수업 30분 전 알림을 폰에 띄웁니다.
   - notificationclick: 알림을 누르면 학생 앱(student.html)을 엽니다.
   - 캐시/오프라인 기능은 없습니다(항상 네트워크에서 최신 화면). */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var data = {};
  try { data = e.data ? e.data.json() : {}; } catch (x) { data = { body: e.data ? e.data.text() : '' }; }
  var title = data.title || '작심4일 수학공부방';
  var opts = {
    body: data.body || '새 소식이 있어요.',
    icon: 'assets/icon-192.png',
    badge: 'assets/icon-192.png',
    lang: 'ko',
    data: { url: data.url || 'student.html' }
  };
  if (data.tag) opts.tag = data.tag;
  e.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || 'student.html';
  e.waitUntil((async function () {
    var all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (c.url.indexOf('student.html') >= 0) { try { await c.focus(); return; } catch (x) { } }
    }
    if (self.clients.openWindow) return self.clients.openWindow(new URL(url, self.registration.scope).href);
  })());
});
