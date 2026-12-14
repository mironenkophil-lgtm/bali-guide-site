'use strict';
// Offline copy of the map. The first visit saves the page, the data and every photo;
// map tiles are saved as they are viewed (no bulk download, per the tile servers' rules).
const PAGE = 'tariff-page-v11', PHOTOS = 'tariff-photos-v2', TILES = 'tariff-tiles-v1', MAX_TILES = 2000;
const FILES = ['./', 'style.css?v=52', 'theme.css?v=48', 'vendor/inter-tight-cyrillic.woff2', 'vendor/inter-tight-latin.woff2', 'app.js', 'i18n.js', 'tariff-preview.js', 'showcase/places.json', 'showcase/places.en.json', 'standard/places.json', 'standard/places.en.json', 'premium/places.json', 'premium/places.en.json', 'vendor/leaflet.css', 'vendor/leaflet.js', 'vendor/MarkerCluster.css', 'vendor/leaflet.markercluster.js', 'vendor/maplibre-gl.css', 'vendor/maplibre-gl.js', 'vendor/leaflet-maplibre-gl.js', 'vendor/map-style.json'];

addEventListener('install', event => event.waitUntil((async () => {
  await (await caches.open(PAGE)).addAll(FILES.map(file => new Request(file, {cache: 'no-cache'})));
  // The public home screen remains usable offline with just the still frames.
  if (PAGE.startsWith('page-')) {
    const cache = await caches.open(PAGE);
    await Promise.allSettled([
      'intro/welcome.css', 'intro/welcome.js?v=4', 'intro/wide.webp?v=2', 'intro/wide-uhd.webp?v=2', 'intro/mobile.webp?v=2',
      'start/prata-cyrillic.woff2', 'start/prata-latin.woff2'
    ].map(file => cache.add(file)));
  }
  const data = await (await caches.match('premium/places.json')).json();
  const photos = await caches.open(PHOTOS);
  const allPhotos = [...new Set(data.places.flatMap(p => Array.isArray(p.images) && p.images.length ? p.images : (p.image ? [p.image] : [])))];
  await Promise.allSettled(allPhotos.map(src => photos.add(src)));
  await skipWaiting();
})()));

addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (/^tariff-(page|photos|tiles)-v/.test(key) && ![PAGE, PHOTOS, TILES].includes(key)) await caches.delete(key);
  await clients.claim();
})()));

// Page files and data: the network copy when it answers within 3 s, otherwise the saved one.
// no-cache asks the server every time, so a new version shows up without the browser's 10-minute wait.
async function fresh(request, key) {
  const cache = await caches.open(PAGE);
  const network = fetch(request, {cache: 'no-cache'}).then(response => {if (response.ok) cache.put(key, response.clone()); return response;});
  const fast = await Promise.race([network.catch(() => null), new Promise(resolve => setTimeout(resolve, 3000))]);
  return fast || await cache.match(key, {ignoreSearch: true}) || network;
}

// Photos and tiles never change under the same address, so the saved copy goes first.
async function saved(request, name) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(name);
    await cache.put(request, response.clone());
    if (name === TILES && Math.random() < 0.05) {
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, keys.length - MAX_TILES).map(key => cache.delete(key)));
    }
  }
  return response;
}

// The network copy when online, the saved one offline.
async function latest(request) {
  const cache = await caches.open(TILES);
  try {const response = await fetch(request); if (response.ok) await cache.put(request, response.clone()); return response;}
  catch (error) {return await cache.match(request) || Promise.reject(error);}
}

addEventListener('fetch', event => {
  const {request} = event, url = new URL(request.url);
  if (request.method !== 'GET' || request.destination === 'video' || /\.(mp4|webm)$/.test(url.pathname)) return;
  // OpenFreeMap: tiles, fonts and icons sit under versioned addresses; its tile index (/planet) points to the latest version.
  if (url.hostname === 'tiles.openfreemap.org' && url.pathname === '/planet') event.respondWith(latest(request));
  else if (url.hostname === 'tile.openstreetmap.org' || url.hostname === 'tiles.openfreemap.org') event.respondWith(saved(request, TILES));
  else if (url.origin !== location.origin) return;
  else if (url.pathname.includes('/photos/')) event.respondWith(saved(request, PHOTOS));
  else event.respondWith(fresh(request, request.mode === 'navigate' ? url.origin + url.pathname : request));
});
