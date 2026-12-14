'use strict';
const en = new URLSearchParams(location.search).get('lang') === 'en';
const lang = document.querySelector('.lang');
if (en) {
  document.documentElement.lang = 'en';
  document.querySelectorAll('[data-en]').forEach(el => {el.textContent = el.dataset.en;});
  document.querySelectorAll('[data-label]').forEach(el => el.setAttribute('aria-label', el.dataset.label));
  lang.href = location.pathname;
  lang.lang = 'ru';
  lang.textContent = 'RU';
  lang.setAttribute('aria-label', 'Переключить на русский');
}
const scenes = [
  {photo: 'coast', name: 'Kelingking Beach', id: '532de38572fc', category: '🌊 Пляжи'},
  {photo: 'falls', name: 'Sekumpul', id: 'e4a46f172a10', category: '💧 Водопады'},
  {photo: 'fields', name: 'Jatiluwih', id: '9060705c3843', category: '🌄 Природа и смотровые'}
];
function guideURL(params) {
  const url = new URL('../', location.href);
  if (en) url.searchParams.set('lang', 'en');
  for (const [key, value] of Object.entries(params)) if (value) url.searchParams.set(key, value);
  return url;
}
function destinations(params = {}) {
  document.querySelector('.map').href = guideURL({...params, view: 'map'});
  document.querySelector('.list').href = guideURL({...params, view: 'list'});
}
destinations();
const scene = document.querySelector('.scene');
const placeLink = document.querySelector('.place');
let currentPhoto = scene.firstElementChild;
function showScene(index) {
  const {photo, name, id} = scenes[index];
  placeLink.querySelector('span').textContent = name;
  placeLink.href = guideURL({place: id});
  if (currentPhoto.dataset.photo === photo) return;
  const image = new Image();
  currentPhoto = image;
  image.alt = '';
  image.dataset.photo = photo;
  image.srcset = photo + '-960.webp 960w, ' + photo + '-1920.webp 1920w';
  image.src = photo + '-1920.webp';
  image.onload = () => {
    if (image !== currentPhoto) return;
    scene.replaceChildren(image, scene.firstElementChild);
    image.className = 'enter';
  };
}
