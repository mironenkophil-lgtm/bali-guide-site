'use strict';

const portrait = matchMedia('(max-aspect-ratio:9/10)');
const largeScreen = matchMedia(document.getElementById('large-screen').media);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const flight = document.getElementById('flight');
let requested = new URLSearchParams(location.search).get('video') === '1';
let shot, formats, startupTimer, stream;

function canPlay() {
  return !document.hidden && (requested || (!reduced.matches && !navigator.connection?.saveData));
}

// Each fragmented MP4 has a keyframe and a movie fragment (moof) at the
// beginning of the last eight seconds. Save just those bytes for the loop.
const surfOffset = {'wide-uhd.mp4': 51962475, 'wide.mp4': 18562067, 'mobile.mp4': 22922215};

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
  const url = 'intro/' + file + (surfOffset[file] ? '?v=2' : '');
  const codec = 'video/mp4; codecs="avc1.' + (file === 'wide-uhd.mp4' ? '640033' : '640028') + '"';
  if (surfOffset[file] && window.MediaSource?.isTypeSupported(codec)) {
    stream = streamShot(url, codec, surfOffset[file]);
  } else {
    flight.src = url;
  }
  flight.defaultPlaybackRate = flight.playbackRate = shot === 'mobile' ? 1.12 : 1;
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
    if (shot === 'wide' && largeScreen.matches && !navigator.connection?.saveData) {
      formats.unshift('wide-uhd.mp4');
    }
    if (flight.canPlayType('video/webm; codecs="vp9"')) formats.push(shot + '.webm');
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
