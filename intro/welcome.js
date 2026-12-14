'use strict';

const portrait = matchMedia('(max-aspect-ratio:9/10)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const flight = document.getElementById('flight');
const surf = document.getElementById('surf');
let shot;

function syncPlayback() {
  if (document.hidden || reduced.matches || navigator.connection?.saveData) {
    flight.pause();
    surf.pause();
    return;
  }
  const variant = portrait.matches ? 'mobile' : 'wide';
  if (shot !== variant) {
    shot = variant;
    for (const video of [flight, surf]) {
      video.pause();
      video.classList.remove('playing');
      video.removeAttribute('src');
      video.load();
    }
    flight.src = 'intro/' + shot + '-flight.mp4';
  }
  const video = flight.ended ? surf : flight;
  // Autoplay may be blocked. Leave the matching poster or the last flight frame visible.
  video.play().catch(() => {});
}

// Most visits end during the flight. Fetch the repeating waves only near the handoff.
function prepareSurf() {
  if (!surf.hasAttribute('src')) surf.src = 'intro/' + shot + '-surf.mp4';
}
flight.ontimeupdate = () => {
  if (flight.duration - flight.currentTime < 4) prepareSurf();
};
flight.onended = () => {
  prepareSurf();
  syncPlayback();
};
for (const video of [flight, surf]) {
  video.muted = true;
  video.onplaying = () => video.classList.add('playing');
}
portrait.onchange = reduced.onchange = syncPlayback;
document.addEventListener('visibilitychange', syncPlayback);
window.addEventListener('pageshow', syncPlayback);
syncPlayback();
