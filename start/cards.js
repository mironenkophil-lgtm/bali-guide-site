'use strict';
const cards = [...document.querySelectorAll('.postcards button')];
const clearButton = document.querySelector('.selection button');
function choose(index) {
  const selected = scenes[index];
  cards.forEach((card, i) => card.setAttribute('aria-pressed', String(i === index)));
  clearButton.hidden = !selected;
  document.querySelector('.selection strong').textContent = selected
    ? (en ? ['Beaches', 'Waterfalls', 'Nature and views'][index] : selected.category.split(' ').slice(1).join(' '))
    : (en ? 'All places' : 'Все места');
  showScene(selected ? index : 2);
  destinations({type: selected?.category});
}
cards.forEach((card, i) => {
  card.onclick = () => choose(card.getAttribute('aria-pressed') === 'true' ? null : i);
});
clearButton.onclick = () => {
  cards.find(card => card.getAttribute('aria-pressed') === 'true')?.focus();
  choose(null);
};
choose(null);
