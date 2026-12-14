'use strict';

const portrait = matchMedia('(max-aspect-ratio:9/10)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const flight = document.getElementById('flight');
let requested = new URLSearchParams(location.search).get('video') === '1';
let shot, formats, startupTimer, stream;

function canPlay() {
  return !document.hidden && (requested || (!reduced.matches && !navigator.connection?.saveData));
}

// Byte offsets of the keyframe-aligned MP4 moof or WebM Cluster that starts the surf.
const surfOffset = {
  'wide.mp4': 19844302, 'mobile.mp4': 22922215,
  'wide.webm': 6527514, 'mobile.webm': 8491928
};

function streamShot(url, codec, offset) {
  const controller = new AbortController();
  const {signal} = controller;
  const source = new MediaSource();
  const objectURL = URL.createObjectURL(source);
  signal.addEventListener('abort', () => URL.revokeObjectURL(objectURL));
  source.addEventListener('sourceopen', async () => {
    try {
      const buffer = source.addSourceBuffer(codec);
      const response = await fetch(url, {signal});
      if (!response.ok) throw new Error('Video unavailable');
      const reader = response.body.getReader();
      const surf = [];
      let position = 0;
      while (!signal.aborted) {
        const {value, done} = await reader.read();
        if (done) break;
        if (position + value.length > offset) surf.push(value.subarray(Math.max(0, offset - position)));
        position += value.length;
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
            buffer.timestampOffset += 8;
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
  const url = 'intro/' + file + (shot === 'wide' ? '?v=3' : webm ? '' : '?v=2');
  const codec = webm ? 'video/webm; codecs="vp9"' : 'video/mp4; codecs="avc1.640028"';
  if (surfOffset[file] && window.MediaSource?.isTypeSupported(codec)) {
    stream = streamShot(url, codec, surfOffset[file]);
  } else {
    flight.src = url;
  }
  flight.defaultPlaybackRate = flight.playbackRate = shot === 'mobile' ? 1.12 : 1;
}

// Ease out over the last two seconds of the approach. At 0.8x the 30 fps
// surf runs at 24 fps and each repeat takes ten seconds, including after a seek.
flight.addEventListener('timeupdate', () => {
  const remaining = (shot === 'mobile' ? 20 : 11) - flight.currentTime;
  if (remaining > 2 || !flight.currentTime) return;
  const rate = .8 + (flight.defaultPlaybackRate - .8) * Math.max(0, remaining / 2);
  if (flight.playbackRate !== rate) flight.playbackRate = rate;
});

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
};
// Every rendition has a keyframe at the start of its final eight seconds.
// Keep the same decoder and repeat only the surf, never the approach.
flight.onended = () => {
  flight.currentTime = flight.duration - 8;
  syncPlayback();
};

function resume(event) {
  if (event.target.closest('a') || !flight.paused) return;
  requested = true;
  if (flight.error) shot = undefined;
  syncPlayback();
}
document.addEventListener('click', resume);
document.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') resume(event);
});
reduced.onchange = () => {
  requested = false;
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
