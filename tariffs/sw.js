'use strict';
// Offline copy of the map. Install caches only the lightweight app shell;
// photos and map tiles are cached lazily on demand with bounded storage.
const PAGE = 'tariff-page-v11', PHOTOS = 'tariff-photos-v2', TILES = 'tariff-tiles-v1', MAX_PHOTOS = 120, MAX_TILES = 2000;
const FILES = ['./', 'index.html', 'style.css?v=52', 'theme.css?v=48', 'vendor/inter-tight-cyrillic.woff2', 'vendor/inter-tight-latin.woff2', 'app.js', 'i18n.js', 'tariff-preview.js', 'showcase/places.json', 'showcase/places.en.json', 'standard/places.json', 'standard/places.en.json', 'premium/places.json', 'premium/places.en.json', 'vendor/leaflet.css', 'vendor/leaflet.js', 'vendor/MarkerCluster.css', 'vendor/leaflet.markercluster.js', 'vendor/maplibre-gl.css', 'vendor/maplibre-gl.js', 'vendor/leaflet-maplibre-gl.js', 'vendor/map-style.json'];
const OPTIONAL_FILES = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

addEventListener('install', event => event.waitUntil((async () => {
  const page = await caches.open(PAGE);
  await page.addAll(FILES.map(file => new Request(file, {cache: 'no-cache'})));
  await Promise.allSettled(OPTIONAL_FILES.map(async file => {
    const response = await fetch(new Request(file, {cache: 'no-cache'}));
    if (response.ok) await page.put(file, response);
  }));
  // The public home screen remains usable offline with just the still frames.
  if (PAGE.startsWith('page-')) {
    const cache = await caches.open(PAGE);
    await Promise.allSettled([
      'intro/welcome.css?v=3', 'intro/welcome.js?v=5', 'intro/wide.webp?v=2', 'intro/wide-uhd.webp?v=2', 'intro/mobile.webp?v=2',
      'start/prata-cyrillic.woff2', 'start/prata-latin.woff2'
    ].map(file => cache.add(file)));
  }
  await skipWaiting();
})()));

addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (/^tariff-(page|photos|tiles)-v/.test(key) && ![PAGE, PHOTOS, TILES].includes(key)) await caches.delete(key);
  await clients.claim();
})()));

// Page files and data: the network copy when it answers within 3 s, otherwise the saved one.
// no-cache asks the server every time, so a new version shows up without the browser's 10-minute wait.
async function fresh(request, key) {
  let cache = null;
  try {cache = await caches.open(PAGE);} catch {}
  const network = fetch(request, {cache: 'no-cache'}).then(response => {
    if (response.ok && cache) cache.put(key, response.clone()).catch(() => {});
    return response;
  });
  const fast = await Promise.race([network.catch(() => null), new Promise(resolve => setTimeout(resolve, 3000))]);
  return fast || (cache && await cache.match(key, {ignoreSearch: true}).catch(() => null)) || network;
}

async function trimCache(cache, max) {
  try {
    const keys = await cache.keys();
    if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map(key => cache.delete(key).catch(() => {})));
  } catch {}
}

// Photos and tiles never change under the same address, so the saved copy goes first.
async function saved(request, name, max) {
  try {
    const hit = await (await caches.open(name)).match(request);
    if (hit) return hit;
  } catch {}
  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    try {
      const cache = await caches.open(name);
      await cache.put(request, copy);
      if (name === PHOTOS || Math.random() < 0.05) await trimCache(cache, max);
    } catch {}
  }
  return response;
}

// The network copy when online, the saved one offline.
async function latest(request) {
  let cache = null;
  try {cache = await caches.open(TILES);} catch {}
  try {
    const response = await fetch(request);
    if (response.ok && cache) await cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    return (cache && await cache.match(request).catch(() => null)) || Promise.reject(error);
  }
}

addEventListener('fetch', event => {
  const {request} = event, url = new URL(request.url);
  if (request.method !== 'GET' || request.destination === 'video' || /\.(mp4|webm)$/.test(url.pathname)) return;
  // OpenFreeMap: tiles, fonts and icons sit under versioned addresses; its tile index (/planet) points to the latest version.
  if (url.hostname === 'tiles.openfreemap.org' && url.pathname === '/planet') event.respondWith(latest(request));
  else if (url.hostname === 'tile.openstreetmap.org' || url.hostname === 'tiles.openfreemap.org') event.respondWith(saved(request, TILES, MAX_TILES));
  else if (url.origin !== location.origin) return;
  else if (url.pathname.includes('/photos/')) event.respondWith(saved(request, PHOTOS, MAX_PHOTOS));
  else event.respondWith(fresh(request, request.mode === 'navigate' ? url.origin + url.pathname : request));
});
