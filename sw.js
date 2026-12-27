/* 작심4일 수학공부방 · 서비스 워커 (학생 앱 웹 푸시 · PWA) — sw v20261227d
   - push: 새 복습 자료·숙제·공지·수업 30분 전 알림을 폰에 띄웁니다.
   - notificationclick: 알림을 누르면 학생 앱(student.html?tab=…)을 엽니다. 이미 열려 있으면 그 탭으로 이동합니다.
   - fetch: 설치 가능(PWA) 조건을 갖추기 위한 같은 출처 GET 통과용(캐시 없음 — 항상 네트워크에서 최신 화면). */
var SW_VERSION = '20261227d';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

/* 같은 출처 GET 요청만 네트워크로 그대로 넘긴다 — CacheStorage 를 쓰지 않으므로 화면은 늘 최신 */
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (!req || req.method !== 'GET') return;
  var u;
  try { u = new URL(req.url); } catch (x) { return; }
  if (u.origin !== self.location.origin) return;
  e.respondWith(fetch(req));
});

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
  var tab = '';
  try { var m = /[?&]tab=([^&#]+)/.exec(url); if (m) tab = decodeURIComponent(m[1]); } catch (x) { tab = ''; }
  e.waitUntil((async function () {
    var all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (c.url.indexOf('student.html') >= 0) {
        try { await c.focus(); } catch (x) { }
        /* 이미 열린 학생 앱이 있으면 알림이 가리키는 탭으로 옮겨 준다(열려 있으면 student.html 쪽이 받는다) */
        try { if (tab) c.postMessage({ type: 'sr-tab', tab: tab }); } catch (x) { }
        return;
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(new URL(url, self.registration.scope).href);
  })());
});
