'use strict';

const portrait = matchMedia('(max-aspect-ratio:9/10)');
const largeScreen = matchMedia(document.getElementById('large-screen').media);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const flight = document.getElementById('flight');
let requested = new URLSearchParams(location.search).get('video') === '1';
let shot, formats, startupTimer;

function canPlay() {
  return !document.hidden && (requested || (!reduced.matches && !navigator.connection?.saveData));
}

function loadShot() {
  flight.classList.remove('playing');
  flight.src = 'intro/' + formats[0];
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
