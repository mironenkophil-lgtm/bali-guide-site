'use strict';
showScene(1);
const search = document.querySelector('input[type=search]');
if (en) search.placeholder = 'Area, place or dish';
function applySearch() {destinations({q: search.value.trim()});}
search.addEventListener('input', applySearch);
addEventListener('pageshow', applySearch);
search.form.onsubmit = event => {
  event.preventDefault();
  applySearch();
  location.assign(document.querySelector('.list').href);
};
const focusButton = document.querySelector('#focus');
function explore(on) {
  document.body.classList.toggle('explore', on);
  document.querySelector('main').inert = document.querySelector('header').inert = on;
  focusButton.setAttribute('aria-pressed', String(on));
  focusButton.querySelector('use').setAttribute('href', 'icons.svg#' + (on ? 'close' : 'expand'));
  focusButton.querySelector('span').textContent = on ? (en ? 'Back to guide' : 'К путеводителю') : (en ? 'Explore photo' : 'Рассмотреть фото');
}
focusButton.onclick = () => explore(!document.body.classList.contains('explore'));
addEventListener('keydown', event => {if (event.key === 'Escape') explore(false);});
const motion = matchMedia('(prefers-reduced-motion:no-preference)');
function point(x, y) {
  if (!motion.matches) return;
  document.body.style.setProperty('--x', x / innerWidth * 100 + '%');
  document.body.style.setProperty('--y', y / innerHeight * 100 + '%');
}
addEventListener('pointermove', event => point(event.clientX, event.clientY));
addEventListener('pointerdown', event => {
  if (!event.target.closest('button,a')) point(event.clientX, event.clientY);
});
