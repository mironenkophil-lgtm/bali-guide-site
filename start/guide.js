'use strict';
const rawParams = new URLSearchParams(location.search);
const en = rawParams.get('lang') === 'en';
const lang = document.querySelector('.lang');
function sanitizeStart(value) {
  return String(value || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
}
const rawSrc = rawParams.get('src');
const srcTag = sanitizeStart(rawSrc || rawParams.get('utm_source'));
const campaignTag = sanitizeStart(rawParams.get('utm_campaign'));
const mapSrc = srcTag || campaignTag;
if (lang) {
  const langUrl = new URL(location.href);
  if (en) {
    document.documentElement.lang = 'en';
    document.querySelectorAll('[data-en]').forEach(el => {el.textContent = el.dataset.en;});
    document.querySelectorAll('[data-label]').forEach(el => el.setAttribute('aria-label', el.dataset.label));
    langUrl.searchParams.delete('lang');
    lang.lang = 'ru';
    lang.textContent = 'RU';
    lang.setAttribute('aria-label', 'Переключить на русский');
  } else {
    langUrl.searchParams.set('lang', 'en');
  }
  lang.href = langUrl.pathname + langUrl.search;
}
const scenes = [
  {photo: 'coast', name: 'Kelingking Beach', id: '532de38572fc', category: '🌊 Пляжи'},
  {photo: 'falls', name: 'Sekumpul', id: 'e4a46f172a10', category: '💧 Водопады'},
  {photo: 'fields', name: 'Jatiluwih', id: '9060705c3843', category: '🌄 Природа и смотровые'}
];
function guideURL(params) {
  const url = new URL('../', location.href);
  if (en) url.searchParams.set('lang', 'en');
  if (mapSrc) url.searchParams.set('src', mapSrc);
  if (campaignTag && rawParams.has('utm_campaign')) url.searchParams.set('utm_campaign', campaignTag);
  for (const [key, value] of Object.entries(params)) if (value) url.searchParams.set(key, value);
  return url;
}
function destinations(params = {}) {
  document.querySelector('.map').href = guideURL({...params, view: 'map'});
  document.querySelector('.list').href = guideURL({...params, view: 'list'});
}
destinations();
const botLink = document.querySelector('.bot');
if (botLink) {
  const botUrl = new URL(botLink.href);
  const baseStart = sanitizeStart(botLink.dataset.start || botUrl.searchParams.get('start')) || 'start';
  const suffix = sanitizeStart(rawSrc) || (srcTag && campaignTag ? sanitizeStart(`${srcTag}_${campaignTag}`) : srcTag || campaignTag);
  const payload = (suffix ? `${baseStart}_${suffix}` : baseStart).slice(0, 64);
  botUrl.searchParams.set('start', payload);
  botLink.href = botUrl.href;
}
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
