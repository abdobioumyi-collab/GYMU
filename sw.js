/* سيرفس ووركر GYM U — v2 (برنامج الإدارة + بوابة المشترك)
   الفكرة: أول فتحة والنت شغال، بنحفظ الصفحتين + الأيقونات + الخطوط + مكتبات CDN.
   بعد كده الصفحتين بيفتحوا من الكاش (بدون نت)، والتحديث بييجي من الشبكة أول ما ترجع.
   ارفعه في نفس فولدر index.html و member.html بالظبط (اسمه sw.js). */
var VER = 'v2', PAGE = 'gm-page-' + VER, FONTS = 'gm-fonts-' + VER, LIBS = 'gm-libs-' + VER;
var SHELL = ['./index.html', './member.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './push-handlers.js'];
var CDN = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'
];
var GFONTS = [
  'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&family=Montserrat:wght@500;700;800&display=swap',   // برنامج الإدارة
  'https://fonts.googleapis.com/css2?family=Cairo:wght@500;600;700;800;900&family=Montserrat:wght@500;700;800&display=swap' // بوابة المشترك
];

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    // 1) الصفحتين والأيقونات — كل ملف لوحده عشان ملف ناقص ميفشّلش التثبيت كله
    var c = await caches.open(PAGE);
    await Promise.all(SHELL.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
    }));
    // 2) مكتبات CDN (سوبابيز + قارئ الكيو ار)
    var l = await caches.open(LIBS);
    await Promise.all(CDN.map(function (u) {
      return l.add(new Request(u, { mode: 'cors', cache: 'reload' })).catch(function () {});
    }));
    // 3) الخطوط: ملف الستايل + ملفات الخط نفسها
    try {
      var f = await caches.open(FONTS);
      await Promise.all(GFONTS.map(async function (gf) {
        try {
          var r = await fetch(gf, { mode: 'cors', cache: 'reload' });
          if (!r || !r.ok) return;
          await f.put(gf, r.clone());
          var css = await r.text();
          var urls = css.match(/https:\/\/fonts\.gstatic\.com[^)'"\s]+/g) || [];
          await Promise.all(urls.map(function (u) { return f.add(new Request(u, { mode: 'cors' })).catch(function () {}); }));
        } catch (err) {}
      }));
    } catch (err) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) {
      return k.indexOf('gm-') === 0 && k !== PAGE && k !== FONTS && k !== LIBS;
    }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* نفس الصفحة بأي ?g= أو #k=، والجذر (/) بيتعامل كـ index.html */
function pageKey(u) {
  var p = u.pathname;
  if (p.charAt(p.length - 1) === '/') p += 'index.html';
  return new Request(u.origin + p);
}
function cacheFirst(name, req) {
  return caches.open(name).then(function (c) {
    return c.match(req).then(function (m) {
      var net = fetch(req).then(function (n) {
        if (n && (n.ok || n.type === 'opaque')) c.put(req, n.clone()).catch(function () {});
        return n;
      }).catch(function () { return null; });
      return m || net.then(function (n) { return n || new Response('', { status: 504 }); });
    });
  });
}
function offlinePage() {
  return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:Tahoma,sans-serif;padding:24px;line-height:1.9;color:#1b2240"><h2>مفيش إنترنت</h2><p>الصفحة دي لسه متحفظتش على الجهاز. افتحها مرة واحدة والنت شغال، وبعدها هتفتح بدون إنترنت.</p></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
/* فتح صفحة: الشبكة الأول (عشان أي تعديل جديد يظهر فورًا) وبعد 3 ثواني نرجع للكاش */
function nav(req, u) {
  return new Promise(function (resolve) {
    var done = false, key = pageKey(u);
    function fromCache() {
      return caches.open(PAGE).then(function (c) { return c.match(key); });
    }
    var t = setTimeout(function () {
      if (done) return; done = true;
      fromCache().then(function (m) { resolve(m || offlinePage()); });
    }, 3000);
    fetch(req).then(function (n) {
      clearTimeout(t);
      if (n && n.ok) { var cp = n.clone(); caches.open(PAGE).then(function (c) { return c.put(key, cp); }).catch(function () {}); }
      if (!done) { done = true; resolve(n); }
    }).catch(function () {
      clearTimeout(t); if (done) return; done = true;
      fromCache().then(function (m) { resolve(m || offlinePage()); });
    });
  });
}

self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  var u = new URL(r.url);

  if (r.mode === 'navigate') { e.respondWith(nav(r, u)); return; }
  if (u.origin === self.location.origin) { e.respondWith(cacheFirst(PAGE, r)); return; }
  if (u.hostname === 'cdn.jsdelivr.net') { e.respondWith(cacheFirst(LIBS, r)); return; }
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') { e.respondWith(cacheFirst(FONTS, r)); return; }
});
