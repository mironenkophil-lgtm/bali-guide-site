'use strict';

const portrait = matchMedia('(max-aspect-ratio:9/10)');
const largeScreen = matchMedia(document.getElementById('large-screen').media);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const flight = document.getElementById('flight');
const surf = document.getElementById('surf');
let requested = new URLSearchParams(location.search).get('video') === '1';
let shot, formats, startupTimer;

function canPlay() {
  return !document.hidden && (requested || (!reduced.matches && !navigator.connection?.saveData));
}

function activeVideo() {
  return flight.ended ? surf : flight;
}

function loadShot(video) {
  const [size, type] = formats[0];
  video.src = 'intro/' + size + '-' + video.id + '.' + type;
}

function syncPlayback() {
  clearTimeout(startupTimer);
  if (!canPlay()) {
    flight.pause();
    surf.pause();
    return;
  }
  const variant = portrait.matches ? 'mobile' : 'wide';
  if (shot !== variant) {
    shot = variant;
    formats = [[shot, 'mp4']];
    if (shot === 'wide' && largeScreen.matches && !navigator.connection?.saveData) {
      formats.unshift(['wide-hd', 'mp4']);
    }
    if (flight.canPlayType('video/webm; codecs="vp9"')) formats.push([shot, 'webm']);
    for (const video of [flight, surf]) {
      video.pause();
      video.classList.remove('playing');
      video.removeAttribute('src');
      video.load();
    }
  }
  const video = activeVideo();
  if (!video.hasAttribute('src')) loadShot(video);
  if (!video.currentTime && formats.length > 1) {
    // A hanging range request may never raise a media error.
    startupTimer = setTimeout(() => {
      if (!video.currentTime && !video.paused && canPlay()) fallback(video);
    }, 6000);
  }
  // Resource failures fire 'error'. A denied autoplay waits for a user gesture.
  video.play().catch(() => {});
}

function fallback(video) {
  if (formats.length < 2) return;
  formats.shift();
  loadShot(video);
  if (video === activeVideo()) syncPlayback();
}

// Most visits end during the flight. Fetch the repeating waves only near the handoff.
flight.ontimeupdate = () => {
  if (canPlay() && flight.duration - flight.currentTime < 4 && !surf.hasAttribute('src')) loadShot(surf);
};
flight.onended = syncPlayback;
for (const video of [flight, surf]) {
  video.muted = true;
  video.onerror = () => fallback(video);
  video.onplaying = () => {
    clearTimeout(startupTimer);
    video.classList.add('playing');
  };
}

function resume(event) {
  if (event.target.closest('a') || !activeVideo().paused) return;
  requested = true;
  if (activeVideo().error) shot = undefined;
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
  if (activeVideo().error) {
    shot = undefined;
    syncPlayback();
  }
});
syncPlayback();
