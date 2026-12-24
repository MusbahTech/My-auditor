/* Service Worker — المدقق المالي الذكي
   - الصفحات (index.html): Network First ثم الكاش عند انقطاع الاتصال.
   - الملفات الثابتة والـ CDN (Tesseract.js, Transformers.js, onnxruntime-web, نماذج Whisper, tessdata): Cache First.
   مهم: غيّر CACHE_VERSION في كل تحديث. */

const CACHE_VERSION = 'my-auditor-v76';
const CACHE_NAME = CACHE_VERSION;

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// نطاقات مسموح لها بالمرور عبر الكاش:
// - cdn.jsdelivr.net: مكتبات Transformers.js, onnxruntime-web, Tesseract.js
// - huggingface.co + cdn-lfs: نماذج Whisper
// - storage.googleapis.com + tessdata.projectnaptha.com: ملفات tessdata (OCR)
// - fonts.*: الخطوط
const CDN_HOSTS = [
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'huggingface.co',
  'cdn-lfs.huggingface.co',
  'cdn-lfs-us-1.hf.co',
  'storage.googleapis.com',
  'tessdata.projectnaptha.com'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isCdn = CDN_HOSTS.includes(url.hostname);

  // Supabase و Google Auth و غيرها: لا تُخزَّن أبدًا
  if (!sameOrigin && !isCdn) return;

  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req));
  } else {
    event.respondWith(cacheFirst(req));
  }
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put('./index.html', res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match('./index.html') || await cache.match('./');
    if (cached) return cached;
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
    return res;
  } catch (err) {
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}
