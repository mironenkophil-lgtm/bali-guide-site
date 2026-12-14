'use strict';

const portrait = matchMedia('(max-aspect-ratio:9/10)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const flight = document.getElementById('flight');
const forced = new URLSearchParams(location.search).get('video') === '1';
const videoChoice = 'bali-guide-welcome-video';
let requested = false, rememberOnPlay = false;
try { requested = localStorage.getItem(videoChoice) === '1'; } catch {}
let shot, formats, startupTimer, stream;

function canPlay() {
  return !document.hidden && (forced || (!navigator.connection?.saveData && (requested || !reduced.matches)));
}

function streamShot(url, codec) {
  const controller = new AbortController();
  const {signal} = controller;
  const source = new MediaSource();
  const objectURL = URL.createObjectURL(source);
  signal.addEventListener('abort', () => URL.revokeObjectURL(objectURL));
  source.addEventListener('sourceopen', async () => {
    try {
      const buffer = source.addSourceBuffer(codec);
      // Append complete takes in presentation order, including their first frame.
      buffer.mode = 'sequence';
      const response = await fetch(url, {signal});
      if (!response.ok) throw new Error('Video unavailable');
      const reader = response.body.getReader();
      const surf = [];
      while (!signal.aborted) {
        const {value, done} = await reader.read();
        if (done) break;
        surf.push(value);
        buffer.appendBuffer(value);
        await new Promise(resolve => buffer.addEventListener('updateend', resolve, {once: true}));
      }
      if (signal.aborted) return;
      const loop = await new Blob(surf).arrayBuffer();
      if (signal.aborted) return;
      if (!loop.byteLength) throw new Error('Missing surf');
      // Extend the timeline while several seconds are still buffered. Discard
      // earlier frames so a tab left open never accumulates the whole visit.
      function extend() {
        if (buffer.updating || source.readyState !== 'open') return;
        try {
          const t = flight.currentTime;
          if (buffer.buffered.length && buffer.buffered.start(0) < t - 10) {
            buffer.remove(0, t - 3);
          } else if (buffer.buffered.end(0) - t < 4) {
            buffer.appendBuffer(loop);
          }
        } catch { useNative(); }
      }
      buffer.addEventListener('updateend', extend, {signal});
      flight.addEventListener('timeupdate', extend, {signal});
      extend();
    } catch { useNative(); }
  }, {once: true, signal});
  function useNative() {
    if (signal.aborted) return;
    controller.abort();
    flight.loop = true;
    flight.src = url;
    syncPlayback();
  }
  flight.src = objectURL;
  return controller;
}

function loadShot() {
  stream?.abort();
  flight.classList.remove('playing');
  const file = formats[0];
  const webm = file.endsWith('.webm');
  const url = 'intro/' + file + '?v=4';
  const codec = webm ? 'video/webm; codecs="vp9"' : 'video/mp4; codecs="avc1.640028"';
  if (window.MediaSource?.isTypeSupported(codec)) {
    flight.loop = false;
    stream = streamShot(url, codec);
  } else {
    flight.loop = true;
    flight.src = url;
  }
}

function syncPlayback() {
  clearTimeout(startupTimer);
  if (!canPlay()) {
    flight.pause();
    return;
  }
  const variant = portrait.matches ? 'mobile' : 'wide';
  if (shot !== variant) {
    shot = variant;
    formats = [shot + '.mp4'];
    if (flight.canPlayType('video/webm; codecs="vp9"')) {
      formats.push(shot + '.webm');
      // A connection estimate can change on reload. Prefer fewer bytes without disabling playback.
      if (['slow-2g', '2g', '3g'].includes(navigator.connection?.effectiveType)) formats.reverse();
    }
    loadShot();
  }
  if (!flight.currentTime && formats.length > 1) {
    // A hanging range request may never raise a media error.
    startupTimer = setTimeout(() => {
      if (!flight.currentTime && !flight.paused && canPlay()) fallback();
    }, 6000);
  }
  // Resource failures fire 'error'. A denied autoplay waits for a user gesture.
  flight.play().catch(() => {});
}

function fallback() {
  if (formats.length < 2) return;
  formats.shift();
  loadShot();
  syncPlayback();
}

flight.muted = true;
flight.onerror = fallback;
flight.onplaying = () => {
  clearTimeout(startupTimer);
  flight.classList.add('playing');
  // Remember a successful manual start only. Automatic playback and preview URLs are temporary.
  if (rememberOnPlay) {
    rememberOnPlay = false;
    try { localStorage.setItem(videoChoice, '1'); } catch {}
  }
};

function resume(event) {
  if (event.target.closest('a') || !flight.paused) return;
  requested = true;
  rememberOnPlay = event.isTrusted;
  if (flight.error) shot = undefined;
  syncPlayback();
}
document.addEventListener('click', resume);
document.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') resume(event);
});
reduced.onchange = () => {
  if (reduced.matches) {
    // Switching on reduced motion supersedes a previous manual choice.
    requested = rememberOnPlay = false;
    try { localStorage.removeItem(videoChoice); } catch {}
  }
  syncPlayback();
};
portrait.onchange = syncPlayback;
document.addEventListener('visibilitychange', syncPlayback);
window.addEventListener('pageshow', syncPlayback);
window.addEventListener('online', () => {
  if (flight.error) {
    shot = undefined;
    syncPlayback();
  }
});
syncPlayback();
