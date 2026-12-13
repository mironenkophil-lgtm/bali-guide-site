'use strict';
const clock = new Intl.DateTimeFormat('ru', {timeZone: 'Asia/Makassar', hour: '2-digit', minute: '2-digit'});
function updateClock() {document.querySelector('time').textContent = clock.format(new Date());}
updateClock();
setInterval(updateClock, 15000);
let slide = 0;
function move(delta) {
  slide = (slide + delta + scenes.length) % scenes.length;
  showScene(slide);
  document.querySelector('.counter b').textContent = String(slide + 1).padStart(2, '0');
  document.querySelector('.counter').style.setProperty('--progress', (slide + 1) / scenes.length * 100 + '%');
}
move(0);
document.querySelector('#prev').onclick = () => move(-1);
document.querySelector('#next').onclick = () => move(1);
addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowRight') move(1);
  if (event.key === 'ArrowLeft') move(-1);
});
let start;
addEventListener('touchstart', event => {
  start = event.touches.length === 1 && !event.target.closest('button,a') ? event.touches[0] : null;
}, {passive: true});
addEventListener('touchend', event => {
  if (!start) return;
  const end = event.changedTouches[0], dx = end.clientX - start.clientX;
  if (Math.abs(dx) > Math.max(50, Math.abs(end.clientY - start.clientY))) move(dx < 0 ? 1 : -1);
  start = null;
});
const motion = matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)');
addEventListener('pointermove', event => {
  if (!motion.matches) return;
  scene.style.setProperty('--x', (0.5 - event.clientX / innerWidth) * 2.8 + '%');
  scene.style.setProperty('--y', (0.5 - event.clientY / innerHeight) * 2.8 + '%');
});
