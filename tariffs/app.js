'use strict';
const showcase = document.body.dataset?.access === 'showcase';
const premium = !['showcase', 'standard'].includes(document.body.dataset?.access);
const preview = document.body.dataset?.preview === 'tariffs';
const datasetPath = preview ? document.body.dataset.access + '/' : '';
const $ = id => document.getElementById(id);
const state = {places: [], lockedPlaces: [], visible: [], selected: null, similar: null, focus: 'all', matches: new Map(), map: null, pins: null, markers: new Map(), markerCache: new Map(), here: null, sortedAt: null, watch: null, follow: false, location: null};
let searchTimer;
// «Хочу» и «Был» live only in this browser: {placeId: 'want' | 'been'}.
const MARKS_KEY = preview ? 'bali-preview-marks' : 'bali-marks';
const marks = (() => {try {if (showcase) return {}; return JSON.parse(localStorage.getItem(MARKS_KEY)) || {};} catch {return {};}})();
const escaped = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label = (p, field) => english ? translations.places[p.id][field] : p[field];
const fold = value => String(value).toLocaleLowerCase('ru').replace(/ё/g, 'е');
const DISTRICT_ORDER = ['Чангу','Берава','Переренан','Сесех','Умалас','Керобокан','Семиньяк','Легиан','Кута','Денпасар','Санур','Джимбаран','Бингин','Улувату','Унгасан','Нуса-Дуа','Убуд','Тегаллаланг','Тампаксиринг','Танах-Лот','Балиан','Джатилувих','Бедугул','Кинтамани','Сидемен','Карангасем','Лембонган','Нуса-Пенида','Canggu','Berawa','Pererenan','Seseh','Umalas','Kerobokan','Seminyak','Legian','Kuta','Denpasar','Sanur','Jimbaran','Bingin','Uluwatu','Ungasan','Nusa Dua','Ubud','Tegallalang','Tampaksiring','Tanah Lot','Balian','Jatiluwih','Bedugul','Kintamani','Sidemen','Karangasem','Lembongan','Nusa Penida'];
const districtRank = name => {const idx = DISTRICT_ORDER.indexOf(name); return idx === -1 ? DISTRICT_ORDER.length : idx;};
// Compare facts in each place's category/description/tip, verified price tier and curated atmosphere tags.
const dining = p => /Кофе|Рестораны|Бич-клубы|Пекарни|Бары|Бургеры/.test(p.category);
function priceRange(p) {
  if (p.googlePriceRange) {
    const nums = p.googlePriceRange.match(/\d[\d,]*/g);
    if (nums) {
      const min = Number(nums[0].replace(/,/g, ''));
      const max = p.googlePriceRange.includes('+') ? Infinity : Number((nums[1] || nums[0]).replace(/,/g, ''));
      return {min, max};
    }
  }
  if (p.menuPriceEstimate) return {min: p.menuPriceEstimate.min, max: p.menuPriceEstimate.max};
  return null;
}
function diningFormat(p) {
  // Primary format is an eligibility rule, not another bonus for incidental menu words.
  if (/Бич-клубы/.test(p.category)) return 'beachclub';
  if (/Бары/.test(p.category)) return 'bar';
  if (/Бургеры/.test(p.category)) return 'fastfood';
  if (/Кофе|Пекарни/.test(p.category)) return 'cafe';
  const description = fold(p.description || '');
  const text = fold([p.description || '', p.recommendation || ''].join(' '));
  if (/кафе/.test(description) && /завтрак|бранч/.test(description) && !/ресторан|бистро/.test(description)) return 'cafe';
  const price = priceRange(p);
  if (p.diningTier === 'warung'
    || /(?:^|[^а-яa-z])варунг|придорожн|цены низкие|низкие цены/.test(text)
    || /\bwarung\b/i.test(p.name || '')
    || (price && price.max <= 150000)) return 'warung';
  return 'restaurant';
}
function diningTier(p) {
  if (p.diningTier) return p.diningTier;
  const price = priceRange(p);
  const text = fold([p.description || '', p.recommendation || ''].join(' '));
  if ((price && (price.min >= 250000 || price.max === Infinity))
    || /белыми скатерт|дегустационн.{0,12}(?:ужин|ресторан)|омакас[еэ]|стойк.{0,8}шефа|chef.?s counter|гастрономическ.{0,10}ужин/.test(text)) return 'upscale';
  if ((price && price.max <= 200000) || /раменная|арт-кафе|придорожн|столиками на песке/.test(text)) return 'casual';
  return 'mid';
}
const similarityTraits = {
  cuisine: [
    ['Итальянская кухня', /итальян/],
    ['Японская кухня', /япон[а-я]{0,6}(?:[^.：:]{0,18}(?:кухн|идзака|ресторан|омакас|кафе|латино))|суши|сашими|рамен|гюкацу|омакас[еэ]|тэппанъяки|онигири/],
    ['Индонезийская кухня', /индонезийск.{0,14}(?:кухн|ресторан|вкус|блюд)|балийск.{0,12}(?:кухн|ед|рис|ресторан|стил)|(?:^|[^а-яa-z])наси(?=$|[^а-яa-z])|баби гулинг|(?:^|[^а-яa-z])сате(?=$|[^а-яa-z])|сото аям|ми горенг/],
    ['Греческая кухня', /греческ/],
    ['Французская кухня', /французск.{0,14}(?:кухн|бистро|ресторан|пекарн|кондитер|выпеч|итальян)/],
    ['Средиземноморская кухня', /средиземномор/],
    ['Ближневосточная кухня', /ближневосточ|ближнего востока|мезе|хумус|бабагануш|кебаб|турецк|йеменск/],
    ['Грузинская кухня', /грузинск|хинкали|хачапури/],
    ['Русская кухня', /русск.{0,16}(?:кухн|блюд)|солянк|вареник|сырник|драник|борщ/],
    ['Испанская кухня', /испан[а-я]{0,4}(?:[^.：:]{0,16}(?:кухн|средиземномор))|паэль|тапас/],
    ['Мексиканская кухня', /мексиканск|(?:^|[^а-яa-z])тако(?=$|[^а-яa-z])|буррито/],
    ['Азиатская кухня', /азиатск|юго.восточн.{0,12}ази|китайск|корейск|тайск|индийск|лакса|карри|(?:^|[^а-яa-z])бао(?=$|[^а-яa-z])/],
    ['Европейская кухня', /европейск.{0,14}(?:кухн|бистро)|австралийск/],
    ['Морепродукты', /морепродукт|кревет|устриц|осьминог|тунец|гребешк/],
    ['Пицца и паста', /пицц|(?:^|[^а-яa-z])паст[ауые](?=$|[^а-яa-z])|фокачч|ригатони|аньолотти|феттучини/],
    ['Гриль и стейки', /грил|стейк|барбекю|дровян|на дровах|на (?:живом |открытом )?огне|живом огне|огнев.{0,8}кухн|на углях/],
    ['Бургеры', /бургер/],
    ['Веганское меню', /веган|растительн.{0,14}(?:кухн|меню|кафе|ресторан)/],
    ['Выпечка и десерты', /выпечк|круассан|пекарн|кондитер|десерт|торт|булочк|пончик|джелато|морожен|эклер|синнабон|круффл/]
  ],
  atmosphere: [
    ['Светлый минимализм', /скандинав|норвежск|лаконичн|минимали|светл.{0,10}(?:кафе|зал|интерьер)|бежев|просторн.{0,12}(?:интерьер|посадк)/],
    ['Лофт и индустриальный стиль', /(?:^|[^а-яa-z])лофт|индустриальн/],
    ['Тёплое дерево и уют', /уютн|деревянн.{0,12}(?:интерьер|дом|крыш)|в стиле шале/],
    ['Вечерний приглушённый свет', /приглушенн.{0,10}свет|вечерн.{0,12}атмосфер/],
    ['Европейский интерьер', /европейск.{0,12}(?:интерьер|атмосфер)|белыми скатерт/],
    ['Сад и зелень', /в саду|с садом|(?:^|[^а-яa-z])садом|водным сад|оранжере|теплиц|в зелени|зеленью|вид.{0,12}зелен|зелен.{0,12}(?:террас|долин)|среди растений|джунгл|под деревь|бугенвилли|у пруда|у небольшого озера|водопад/],
    ['Открытая терраса', /на крыше|крыша с|rooftop|террас|патио|открыт.{0,12}(?:пространств|посадк|зал)|на воздухе|под плетен.{0,10}люстр/],
    ['У океана', /на пляже|на берегу|у пляжа|вид на пляж|над океаном|вид.{0,16}(?:океан|мор|пляж)|у океан|у моря|у воды|над водой|у набережн|на побереж|прибрежн|пляжн.{0,12}(?:бар|клуб)|столик.{0,12}на песке|с белым песком|с черным песком|(?:над|на) серф/],
    ['На скале', /на скале|со скалы|на краю скалы|над обрывом|под белыми скалами|на скалах/],
    ['В пещере', /пещер|грот|подземн/],
    ['Вид на поля', /вид.{0,16}(?:поля|террас)|у полей|рисов.{0,12}(?:пол|террас)|посреди рисов/],
    ['Горы и долина', /вулкан|батур|на горы|горное|вид на долин|на долину|на реку|панорамн|на холме|на склоне|на хребте/],
    ['Винтаж и арт', /винтаж|антиквар|ваби.саби|арт-|арт-пространств|арт-галере|предметами искусств|произведениями искусств|вулканическ.{0,10}декор|аквариум|стату|падающей водой|книгами на полк/],
    ['Яркий интерьер', /яркий интерьер|розов|бирюзов|неонов|гирлянд|каменными арками|стеклянной крыш/],
    ['Спокойная и камерная атмосфера', /спокойн|камерн|тих.{0,12}(?:кофейн|ресторан|дворик|зал)|в зале тихо|четыре столика/],
    ['Романтическая атмосфера', /романтич|свидани/],
    ['Живая музыка', /жив.{0,6}музык|джаз.{0,12}винил|с музык/],
    ['Вечеринки и диджеи', /вечеринк|дидже|клуб с музык|ночной клуб|танц/],
    ['Традиционный балийский стиль', /традиционн.{0,12}балийск|бамбуков.{0,12}(?:дом|крыш)|вид на храм|павильон/]
  ],
  format: [
    ['Завтраки и бранчи', /завтрак|бранч/],
    ['Кофе', /кофе|кофейн/],
    ['Вино', /(?:^|[^а-яa-z])вин[аоуы](?=$|[^а-яa-z])|винный|винная|винами/],
    ['Коктейли', /коктейл/],
    ['На компанию', /на компани|с друзьями|на стол|совместн|общим столом|общего стола|длинным общим/],
    ['С детьми', /детск|для семьи|для семей/],
    ['На закат', /закат/],
    ['Дегустационный ужин', /дегустационн.{0,12}(?:ужин|ресторан|меню|сет(?!.{0,10}(?:кофе|завтрак|ча)))|шеф.{0,8}(?:стол|меню)|стойк.{0,8}шефа|chef.?s counter|омакас[еэ]|гастрономическ.{0,10}ужин/],
    ['Бассейн и лежаки', /бассейн|лежак|купел/],
    ['Для работы с ноутбуком', /ноутбук|рабочими местами|удобно работать|wi-fi|розетк/]
  ]
};
const atmosphereAllowed = new Set(similarityTraits.atmosphere.map(([label]) => label));
function traits(p) {
  const text = fold([p.description || '', p.recommendation || ''].join(' '));
  const result = Object.fromEntries(Object.entries(similarityTraits).map(([group, rules]) => [group, rules.filter(([, re]) => re.test(text)).map(([label]) => label)]));
  if (Array.isArray(p.atmosphere)) {
    for (const tag of p.atmosphere) if (atmosphereAllowed.has(tag) && !result.atmosphere.includes(tag)) result.atmosphere.push(tag);
  }
  return result;
}
function similarPlaces(source, candidates, focus = 'all') {
  if (!dining(source)) return [];
  const base = traits(source), format = diningFormat(source), tier = format === 'restaurant' ? diningTier(source) : null;
  return candidates.filter(p => {
    if (p.id === source.id || !dining(p) || diningFormat(p) !== format) return false;
    if (format === 'restaurant') {
      const otherTier = diningTier(p);
      if ((tier === 'upscale' && otherTier === 'casual') || (tier === 'casual' && otherTier === 'upscale')) return false;
    }
    return true;
  }).map(p => {
    const other = traits(p), reasons = [];
    let score = 0;
    for (const group of Object.keys(similarityTraits)) {
      if (focus !== 'all' && focus !== group) continue;
      const shared = base[group].filter(label => other[group].includes(label));
      shared.forEach(label => reasons.push(label));
      // Normalize each dimension so a long description cannot dominate by tag count.
      if (shared.length) score += (group === 'cuisine' ? 3 : 2) * shared.length / new Set([...base[group], ...other[group]]).size;
    }
    return {place: p, reasons, score};
  }).filter(match => match.score > 0).sort((a, b) => b.score - a.score || Number(b.place.area === source.area) - Number(a.place.area === source.area) || a.place.id.localeCompare(b.place.id));
}
const similarButton = p => premium && dining(p) ? `<button class="similar-button" type="button" data-similar="${escaped(p.id)}">${t('Найти похожее')}</button>` : '';
const similarityReason = p => state.similar && state.matches.has(p.id) ? `<p class="similar-reasons">${t('Общее: ')}${state.matches.get(p.id).reasons.map(reason => escaped(t(reason))).join(' · ')}</p>` : '';
function chooseSimilar(id) {
  const source = state.places.find(p => p.id === id);
  if (!premium || !source || !dining(source)) return;
  state.similar = id;
  state.focus = 'all';
  for (const id of ['search', 'mark', 'sort']) $(id).value = '';
  pick('area', []); pick('category', []);
  if ($('open-now')) $('open-now').checked = false;
  $('filter-drawer').open = false;
  render(); view(false);
  document.querySelector('.sidebar').scrollTop = 0;
  document.querySelector('[data-focus="all"]').focus();
}
function clearSimilar() {
  state.similar = null;
  state.focus = 'all';
  render();
  document.querySelector('.sidebar').scrollTop = 0;
}
// «1 место», «3 места», «25 мест».
const places = n => english ? n + (n === 1 ? ' place' : ' places') : n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'место' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'места' : 'мест');
const safeLink = value => {try {const u = new URL(value); return u.protocol === 'https:' ? u.href : null;} catch {return null;}};
// Button text for a source link: the site it opens.
const sourceLabel = url => /youtu\.?be/.test(url) ? 'YouTube' : /goo\.gl|google\./.test(url) ? 'Google Maps' : 'Instagram';
function links(p, popup = false) {
  let html = '';
  if (safeLink(p.mapUrl)) html += `<a href="${escaped(p.mapUrl)}" target="_blank" rel="noopener noreferrer">Google Maps</a>`;
  if (p.lat !== null && p.lng !== null) html += `<a href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}" target="_blank" rel="noopener noreferrer">${t('Маршрут')}</a>`;
  if (menuLink(p)) html += `<a href="${escaped(menuLink(p))}" target="_blank" rel="noopener noreferrer">${t('Меню')}</a>`;
  if (safeLink(p.reserveUrl)) html += `<a href="${escaped(p.reserveUrl)}" target="_blank" rel="noopener noreferrer">${t('Забронировать')}</a>`;
  const sources = !premium ? [] : (popup ? (p.sourceUrls || []).slice(0, 1) : (p.sourceUrls || []));
  const labels = sources.map(sourceLabel);
  sources.forEach((url, i) => {
    const same = labels.filter(l => l === labels[i]).length, n = labels.slice(0, i + 1).filter(l => l === labels[i]).length;
    if (safeLink(url)) html += `<a href="${escaped(url)}" target="_blank" rel="noopener noreferrer">${labels[i]}${same > 1 ? ' ' + n : ''}</a>`;
  });
  return html;
}

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const weekdayLabels = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const baliClock = new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Makassar', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
function baliTime(date = new Date()) {
  const parts = Object.fromEntries(baliClock.formatToParts(date).map(({type, value}) => [type, value]));
  return {day: weekdays.indexOf(parts.weekday), minute: Number(parts.hour) * 60 + Number(parts.minute)};
}

// A closing time after midnight is measured from the day the range starts.
// Missing or unrecognized hours are null. Only an explicit "Closed" is empty.
function parseHours(raw) {
  const text = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (text === 'closed') return [];
  if (text === 'open 24 hours') return [[0, 1440]];
  if (!text) return null;
  const ranges = [];
  for (const range of text.split(',')) {
    const match = range.trim().match(/^(1[0-2]|[1-9])(?::([0-5]\d))?\s*(am|pm)?\s*(?:to|[-‒–—−])\s*(1[0-2]|[1-9])(?::([0-5]\d))?\s*(am|pm)$/);
    if (!match) return null;
    const [, startHour, startMinute, startPeriod, endHour, endMinute, endPeriod] = match;
    const minutes = (hour, minute, period) => (Number(hour) % 12 + (period === 'pm' ? 12 : 0)) * 60 + Number(minute || 0);
    const start = minutes(startHour, startMinute, startPeriod || endPeriod);
    const end = minutes(endHour, endMinute, endPeriod);
    if (start === end) return null;
    ranges.push([start, end < start ? end + 1440 : end]);
  }
  return ranges.sort(([a], [b]) => a - b);
}

function openingStatus(hours, {day, minute}) {
  const today = parseHours(hours[weekdays[day]]);
  if (!today && hours[weekdays[day]]) return {};
  const yesterday = parseHours(hours[weekdays[(day + 6) % 7]]) || [];
  const ranges = [...yesterday.filter(([, end]) => end > 1440).map(([start, end]) => [start - 1440, end - 1440]), ...(today || [])];
  const until = ranges.reduce((end, [start, stop]) => start <= end ? Math.max(end, stop) : end, minute);
  if (until > minute) return {open: true, until, allDay: today?.[0]?.[1] === 1440 && today[0][0] === 0};
  if (!today) return {};
  const next = today.find(([start]) => start > minute);
  const tomorrow = parseHours(hours[weekdays[(day + 1) % 7]]);
  return {open: false, next: next?.[0] ?? tomorrow?.[0]?.[0], tomorrow: !next};
}

const clockTime = minute => `${Math.floor(minute / 60) % 24}:${String(minute % 60).padStart(2, '0')}`;
function hoursLabel(raw) {
  const ranges = parseHours(raw);
  if (!ranges) return raw || t('Нет данных');
  if (!ranges.length) return t('Закрыто');
  if (ranges[0][0] === 0 && ranges[0][1] === 1440) return t('Круглосуточно');
  return ranges.map(([start, end]) => `${clockTime(start)}–${clockTime(end)}`).join(', ');
}
function hoursInfo(p, now = baliTime()) {
  if (!p.hours || !Object.keys(p.hours).length) return '';
  const {open, until, allDay, next, tomorrow} = openingStatus(p.hours, now);
  let status = '';
  if (open) status = allDay ? t('Открыто') : t('Открыто до ') + clockTime(until);
  if (open === false) status = next === undefined ? t('Закрыто') : t(tomorrow ? 'Закрыто, откроется завтра в ' : 'Закрыто, откроется в ') + clockTime(next);
  const today = hoursLabel(p.hours[weekdays[now.day]]);
  const week = weekdays.map((day, index) => `<dt>${t(weekdayLabels[index])}</dt><dd>${escaped(hoursLabel(p.hours[day]))}</dd>`).join('');
  return `<p class="meta">${t('Сегодня')} ${escaped(today)}${status && status !== today ? ' · ' + status : ''}</p><details class="hours-week meta"><summary>${t('Часы на неделю')}</summary><dl>${week}</dl></details>`;
}
// Prices print in thousands like "Rp 75k–200k"; a menu estimate above Rp 250k prints as "250k+", as Google does.
const rpK = n => n % 1000 ? n.toLocaleString('en-US') : n / 1000 + 'k';
const shortRp = text => text.replace(/\d{1,3}(?:,\d{3})+/g, s => rpK(+s.replace(/,/g, '')));
const menuRange = m => m.min >= 250000 ? 'Rp 250k+' : `Rp ${rpK(m.min)}–${m.max > 250000 ? '250k+' : rpK(m.max)}`;
// Premium price line, just the range: Google's reported spend wins over our menu estimate. Sources sit in the links row.
function priceInfo(p) {
  if (!premium) return '';
  const m = p.menuPriceEstimate;
  const range = p.googlePriceRange && safeLink(p.googlePriceSourceUrl) ? shortRp(p.googlePriceRange) : m && safeLink(m.sourceUrl) ? menuRange(m) : '';
  return range ? `<p class="text price">${escaped(range)} ${t('на человека')}</p>` : '';
}
// Premium menu link: the official menu, or the menu the estimate was read from.
const menuLink = p => premium ? [p.menuUrl, p.menuPriceEstimate?.sourceUrl].map(safeLink).find(Boolean) || null : null;
// Shared body text of a card and a map popup.
const details = p => `<p class="text">${escaped(label(p, 'description'))}</p>${priceInfo(p)}${p.recommendation ? `<p class="text tip">${escaped(label(p, 'recommendation'))}</p>` : ''}${p.note ? `<p class="text note">${escaped(label(p, 'note'))}</p>` : ''}`;
// Straight-line distance in km; Google's drive times on Bali run low, so no travel time is shown.
function km([lat1, lng1], [lat2, lng2]) {
  const r = Math.PI / 180, a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lng2 - lng1) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
const distance = d => d < 1 ? Math.round(d * 100) * 10 + (english ? ' m' : ' м') : d.toLocaleString(english ? 'en-GB' : 'ru-RU', {maximumFractionDigits: d < 10 ? 1 : 0}) + (english ? ' km' : ' км');
// Category without its leading emoji, district and, once the location is known, distance: «Рестораны · Убуд · 3,2 км».
const meta = p => `<p class="meta">${escaped(label(p, 'category').replace(/^\S+\s+/, ''))} · ${escaped(p.district)}${state.here && p.lat !== null ? ' · ' + distance(km(state.here, [p.lat, p.lng])) : ''}</p>`;
// One row under the links: «Хочу», «Был» (not in the showcase), «Найти похожее» and «На карте» (on cards with coordinates).
const mapButton = p => p.lat !== null && p.lng !== null ? `<button class="map-jump" type="button" data-jump="${escaped(p.id)}">${t('На карте')}</button>` : '';
const markButtons = (p, inPopup = false) => {
  const row = (showcase ? '' : [['want', 'Хочу'], ['been', 'Был']].map(([mark, label]) => `<button type="button" data-mark="${mark}" data-id="${p.id}" aria-pressed="${marks[p.id] === mark}">${t(label)}</button>`).join('')) + similarButton(p) + (inPopup ? '' : mapButton(p));
  return row ? `<div class="marks">${row}</div>` : '';
};
// One shared Canvas; sprites cache the expensive emoji/font/shadow painting.
// CircleMarker keeps Leaflet hit testing, tooltips and popups; the list provides keyboard access.
function emojiRenderer() {
  // Radius includes the shadow so partial redraws also erase the old shadow.
  const EmojiMarker = L.CircleMarker.extend({
    _updatePath() {this._renderer._updateEmoji(this);},
    _containsPoint(point) {return this._point.distanceTo(point) <= 16;}
  });
  const sprites = new Map(), scale = Math.max(2, window.devicePixelRatio || 1);
  return new (L.Canvas.extend({
    marker(p) {return new EmojiMarker([p.lat, p.lng], {renderer: this, place: p, radius: 20, stroke: false, fill: false, bubblingMouseEvents: false});},
    _updateEmoji(layer) {
      if (!this._drawing || layer._empty()) return;
      const p = layer.options.place, mark = showcase ? '' : marks[p.id] || '';
      const key = p.emoji + ':' + mark;
      if (!sprites.has(key)) {
        const sprite = document.createElement('canvas');
        sprite.width = sprite.height = 40 * scale;
        const ctx = sprite.getContext('2d');
        ctx.scale(scale, scale);
        ctx.shadowColor = '#0003'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(20, 20, 16, 0, Math.PI * 2); ctx.fill();
        ctx.shadowColor = 'transparent';
        if (mark === 'want') {ctx.strokeStyle = '#e8590c'; ctx.lineWidth = 2; ctx.stroke();}
        ctx.font = '18px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#222'; ctx.fillText(p.emoji, 20, 21);
        sprites.set(key, sprite);
      }
      this._ctx.save();
      this._ctx.globalAlpha = mark === 'been' ? 0.45 : 1;
      this._ctx.drawImage(sprites.get(key), layer._point.x - 20, layer._point.y - 20, 40, 40);
      this._ctx.restore();
    }
  }))({padding: 0.2});
}
function photoCredit(p) {
  const source = safeLink(p.imageReferenceUrl), license = safeLink(p.imageLicenseUrl);
  if (!p.image || !p.imageSourceAuthor || !p.imageLicense || !source || !license) return '';
  const title = p.imageSourceTitle ? ` («${escaped(p.imageSourceTitle)}»)` : '';
  return `<details class="photo-credit"><summary aria-label="${t('Фото')}">©</summary><span>${t('Фото')}: <a href="${escaped(source)}" target="_blank" rel="noopener noreferrer">${escaped(p.imageSourceAuthor)}${title}</a>, <a href="${escaped(license)}" target="_blank" rel="noopener noreferrer">${escaped(p.imageLicense)}</a> · ${t('уменьшено и кадрировано при показе')}</span></details>`;
}
function popup(p) {
  return `${p.image ? `<div class="photo-wrap"><img class="popup-img" src="${escaped(p.image)}" alt="${escaped(label(p, 'name'))}">${photoCredit(p)}</div>` : ''}<h2>${escaped(label(p, 'name'))}</h2>${meta(p)}${hoursInfo(p)}${details(p)}${similarityReason(p)}<div class="links">${links(p, true)}</div>${markButtons(p, true)}`;
}
function card(p, now) {
  const photo = p.image ? `<img class="card-photo" src="${escaped(p.image)}" alt="${escaped(label(p, 'name'))}" loading="lazy" decoding="async">` : `<div class="card-photo card-placeholder" aria-hidden="true">${escaped(p.emoji)}</div>`;
  return `<article class="card${p.id === state.selected ? ' selected' : ''}" id="place-${p.id}" data-id="${p.id}"><div class="card-top"><div class="photo-wrap">${photo}${photoCredit(p)}</div><div class="card-heading"><h2 class="place-name"><button class="place-button" data-place="${p.id}" type="button">${escaped(label(p, 'name'))}</button></h2>${meta(p)}${hoursInfo(p, now)}${details(p)}${similarityReason(p)}<div class="links">${links(p)}</div>${markButtons(p)}</div></div></article>`;
}
// One grouping for the map, the list, the downloads and the bot (operator 30.11): build.py sets `area` to the nearest
// district from districts.py and orders the places by district. Below the pin zoom the map shows one bubble per
// district, drawn as a map-style caps label over the place count; labels that would overlap on screen merge.
const pinZoom = 15;
// Shows district bubbles when zoomed out and the place pins from the pin zoom on.
function drawDistricts() {
  const map = state.map, zoom = map.getZoom(), pins = zoom >= pinZoom;
  state.districts.clearLayers();
  if (pins !== map.hasLayer(state.pins)) pins ? state.pins.addTo(map) : state.pins.remove();
  if (pins) return;
  const groups = new Map();
  state.visible.forEach(p => {if (p.lat === null) return; const name = p.district; if (!groups.has(name)) groups.set(name, {names: [name], places: []}); groups.get(name).places.push(p);});
  // A merged bubble is named after its biggest district; the title lists all of them.
  const text = g => g.names[0];
  // Caps label over its count, about 10 px per letter and two lines tall.
  const overlap = (a, b) => Math.abs(a.point.x - b.point.x) < (32 + 10 * (text(a).length + text(b).length)) / 2 && Math.abs(a.point.y - b.point.y) < 34;
  const bubbles = [...groups.values()].sort((a, b) => b.places.length - a.places.length);
  bubbles.forEach(g => {g.at = [g.places.reduce((s, p) => s + p.lat, 0) / g.places.length, g.places.reduce((s, p) => s + p.lng, 0) / g.places.length]; g.point = map.latLngToLayerPoint(g.at);});
  // A merged label grows, so repeat until no two bubbles overlap; the bigger district keeps its spot.
  for (let i = 0; i < bubbles.length; i++) for (let j = i + 1; j < bubbles.length; j++) {
    if (!overlap(bubbles[i], bubbles[j])) continue;
    bubbles[i].names.push(...bubbles[j].names); bubbles[i].places.push(...bubbles[j].places); bubbles.splice(j, 1); i = -1; break;
  }
  bubbles.forEach(b => {
    L.marker(b.at, {icon: L.divIcon({className: 'district-pin', html: `<span>${text(b)}</span><b>${b.places.length}</b>`, iconSize: null}), title: b.names.join(', ')})
      .on('click', () => {
        // All districts open together at the pin zoom (operator 30.11: mixed labels and pins looked broken).
        // A district opens on its place nearest the label, so a spread one (Jatiluwih) never lands on empty fields;
        // merged bubbles zoom in and split into districts.
        if (b.names.length === 1) return map.setView(b.places.map(p => L.latLng(p.lat, p.lng)).sort((x, y) => x.distanceTo(b.at) - y.distanceTo(b.at))[0], pinZoom);
        const bounds = L.latLngBounds(b.places.map(p => [p.lat, p.lng]));
        map.setView(bounds.getCenter(), Math.min(16, Math.max(map.getBoundsZoom(bounds.pad(0.15)), zoom + 2)));
      }).addTo(state.districts);
  });
}
// No animation: a running zoom animation ends after select() and would override a deep-linked place (phone opens on the map).
function fit() {
  const coords = state.visible.filter(p => p.lat !== null).map(p => [p.lat, p.lng]);
  if (state.map && coords.length) state.map.fitBounds(coords, {padding: [55, 55], maxZoom: 14, animate: false});
}
function view(mapMode, fitPlaces = true) {
  document.body.classList.toggle('list-mode', !mapMode);
  $('map-view').classList.toggle('active', mapMode);
  $('list-view').classList.toggle('active', !mapMode);
  $('map-view').setAttribute('aria-pressed', String(mapMode));
  $('list-view').setAttribute('aria-pressed', String(!mapMode));
  if (mapMode && state.map) requestAnimationFrame(() => {state.map.invalidateSize(); if (fitPlaces && !state.follow) fit();});
}
function locationStatus(message) {
  $('location-status').hidden = !message;
  $('location-status').textContent = message;
}
function stopLocation() {
  if (state.watch !== null) navigator.geolocation.clearWatch(state.watch);
  state.watch = null; state.follow = false;
  state.location?.remove(); state.location = null;
  $('locate').classList.remove('is-located');
  $('locate').removeAttribute('aria-busy');
}
// One position watch serves both the blue dot and the «Ближе ко мне» order.
function watchLocation() {
  if (state.watch !== null) return true;
  if (!window.isSecureContext || !navigator.geolocation) {locationStatus(t('Браузер не даёт определить местоположение.')); return false;}
  $('locate').setAttribute('aria-busy', 'true');
  state.watch = navigator.geolocation.watchPosition(found, lost, {enableHighAccuracy: true, maximumAge: 10000, timeout: 15000});
  return true;
}
function found({coords}) {
  state.here = [coords.latitude, coords.longitude];
  if (state.map) {
    if (!state.location) state.location = L.circleMarker(state.here, {radius: 9, color: '#fff', weight: 3, fillColor: '#2475db', fillOpacity: 1, interactive: false, className: 'user-location'}).addTo(state.map);
    else state.location.setLatLng(state.here);
    if (state.follow) {state.follow = false; state.map.setView(state.here, 16, {animate: false});}
  }
  $('locate').classList.add('is-located');
  $('locate').removeAttribute('aria-busy');
  locationStatus('');
  // Re-sort only after a real move, not on every GPS jitter.
  if (!state.sortedAt || km(state.sortedAt, state.here) > 0.2) {state.sortedAt = state.here; renderList();}
}
function lost(error) {
  stopLocation();
  const message = error.code === 1 ? t('Доступ к местоположению выключен в настройках браузера.') : t('Не удалось определить местоположение.');
  locationStatus(message);
  if ($('sort').value === 'near') {$('sort').value = ''; renderList(); $('count').textContent = message;}
}
function locate() {
  locationStatus('');
  if (state.location) {state.map.setView(state.location.getLatLng(), 16, {animate: false}); return;}
  state.follow = true;
  watchLocation();
}
function select(id, fromMap = false) {
  const p = state.visible.find(place => place.id === id);
  if (!p) return;
  state.selected = id;
  document.querySelectorAll('.card.selected').forEach(c => c.classList.remove('selected'));
  const element = $('place-' + id);
  if (element) element.classList.add('selected');
  const url = new URL(location.href); url.searchParams.set('place', id); history.replaceState(null, '', url);
  if (fromMap) {if (matchMedia('(min-width:761px)').matches) element?.scrollIntoView({block: 'nearest'}); return;}
  if (p.lat === null) return;
  // Revealing the map must not start a competing fitBounds animation over this selection.
  if (matchMedia('(max-width:760px)').matches) view(true, false);
  const marker = state.markers.get(id);
  if (state.map && marker) requestAnimationFrame(() => {state.map.setView([p.lat, p.lng], pinZoom, {animate: false}); if (state.map.hasLayer(marker)) marker.openPopup(); else state.pins.zoomToShowLayer(marker, () => marker.openPopup());});
}
function setMark(id, mark) {
  if (showcase) return;
  if (marks[id] === mark) delete marks[id]; else marks[id] = mark;
  try {localStorage.setItem(MARKS_KEY, JSON.stringify(marks));} catch {}
  document.querySelectorAll(`[data-mark][data-id="${id}"]`).forEach(b => b.setAttribute('aria-pressed', String(marks[id] === b.dataset.mark)));
  const p = state.places.find(place => place.id === id);
  if (p) state.markers.get(id)?.redraw();
  if ($('mark').value) render();
}
function renderList(now = baliTime()) {
  const sortBy = !state.similar ? $('sort').value : '';
  const shown = sortBy === 'near' && state.here
    ? [...state.visible].sort((a, b) => (a.lat === null) - (b.lat === null) || (a.lat !== null && km(state.here, [a.lat, a.lng]) - km(state.here, [b.lat, b.lng])))
    : sortBy === 'area'
      ? [...state.visible].sort((a, b) => districtRank(a.district) - districtRank(b.district))
      : state.visible;
  const pins = state.visible.filter(p => p.lat !== null).length;
  $('count').textContent = sortBy === 'near' && !state.here ? t('Определяю местоположение…') : places(state.visible.length) + (pins < state.visible.length ? `, ${pins} ${t('на карте')}` : '');
  if ($('list-count')) $('list-count').textContent = $('count').textContent;
  if ($('mobile-count')) $('mobile-count').textContent = $('count').textContent;
  if ($('filters-done')) $('filters-done').textContent = t('Показать места') + ' (' + state.visible.length + ')';
  $('cards').innerHTML = shown.length ? shown.map(p => card(p, now)).join('') : `<div class="empty"><strong>${t('Ничего не нашлось')}</strong>${state.similar ? t('Совпадений по описаниям нет. Выберите другой признак или сбросьте фильтры.') : $('mark').value ? t('Отметок пока нет: нажмите «Хочу» или «Был» в карточке.') : t('Измените запрос или сбросьте фильтры.')}</div>`;
}
// District and category filters: checkbox lists, one or several values; none checked means all.
const picked = id => [...$(id).querySelectorAll('input:checked')].map(box => box.value);
function pick(id, values) {
  $(id).querySelectorAll('input').forEach(box => {box.checked = values.includes(box.value);});
  const names = [...$(id).querySelectorAll('input:checked')].map(box => box.parentElement.textContent.trim());
  $(id).querySelector('summary').textContent = !names.length ? t(id === 'area' ? 'Все районы' : 'Все категории') : names[0] + (names.length > 1 ? ' +' + (names.length - 1) : '');
}
function render() {
  clearTimeout(searchTimer);
  const words = fold($('search').value).trim().split(/\s+/).filter(Boolean);
  const areas = picked('area'), categories = picked('category'), mark = $('mark').value;
  const openNow = !showcase && $('open-now')?.checked;
  const now = baliTime();
  const source = state.places.find(p => p.id === state.similar);
  $('similar-panel').hidden = !source;
  $('similar-close').hidden = !source;
  $('similar-name').textContent = source ? label(source, 'name') : '';
  document.querySelectorAll('[data-focus]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.focus === state.focus)));
  $('sort-option').hidden = Boolean(source);
  const activeFilters = [areas.length, categories.length, mark, openNow].filter(Boolean).length;
  $('filter-label').textContent = activeFilters ? t('Фильтры') + ' (' + activeFilters + ')' : t('Фильтры');
  $('filter-drawer').classList?.toggle('has-filters', activeFilters > 0);
  $('sort').disabled = Boolean(source);
  const matches = source ? similarPlaces(source, state.places, state.focus) : [];
  state.matches = new Map(matches.map(match => [match.place.id, match]));
  const candidates = source ? matches.map(match => match.place) : state.places;
  state.visible = candidates.filter(p => (!areas.length || areas.includes(p.district)) && (!categories.length || categories.includes(p.category)) && (!mark || marks[p.id] === mark)
    && (!openNow || (p.hours && openingStatus(p.hours, now).open))
    && words.every(word => fold([p.name, p.description, p.recommendation, p.district, p.category, ...['name', 'description', 'recommendation', 'area', 'category'].map(field => label(p, field))].join(' ')).includes(word)));
  renderList(now);
  if (state.map) {
    const wanted = new Set(state.visible.filter(p => p.lat !== null).map(p => p.id));
    const removed = [...state.markers].filter(([id]) => !wanted.has(id));
    state.pins.removeLayers(removed.map(([, marker]) => marker));
    removed.forEach(([id]) => state.markers.delete(id));
    const added = [];
    state.visible.filter(p => p.lat !== null && !state.markers.has(p.id)).forEach(p => {
      let marker = state.markerCache.get(p.id);
      if (!marker) {
        marker = state.emojiCanvas.marker(p).bindTooltip(escaped(label(p, 'name'))).bindPopup(layer => {
          // Build on open to use current marks, distance and map dimensions.
          layer.getPopup().options.maxHeight = Math.max(80, state.map.getSize().y - 100);
          return popup(p);
        }, {maxWidth: 310, offset: [0, -16]});
        marker.on('click', () => select(p.id, true));
        state.markerCache.set(p.id, marker);
      }
      state.markers.set(p.id, marker); added.push(marker);
    });
    state.pins.addLayers(added);
    fit(); drawDistricts();
  }
  const url = new URL(location.href);
  for (const [key, values] of [['area', areas], ['type', categories]]) {url.searchParams.delete(key); values.forEach(value => url.searchParams.append(key, value));}
  for (const [key, value] of [['mark', mark], ['q', $('search').value], ['open', openNow ? '1' : ''], ['similar', state.similar || ''], ['focus', state.similar && state.focus !== 'all' ? state.focus : '']]) {if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);}
  if (!state.visible.some(p => p.id === state.selected)) {state.selected = null; url.searchParams.delete('place');}
  history.replaceState(null, '', url);
}
async function start() {
  const response = await fetch(datasetPath + 'places.json', {cache: 'no-cache'});
  if (!response.ok) throw new Error(t('Не удалось загрузить подборку'));
  const data = await response.json(); state.places = data.places;
  state.lockedPlaces = showcase ? data.lockedPlaces || [] : [];
  if (showcase) {
    $('mark').closest('label').hidden = true;
    $('showcase-status').textContent = t('Открыто ') + places(state.places.length) + t(' · Серые точки — места в платной карте. Поиск и фильтры работают по открытым карточкам.');
  }
  if (english) {const response = await fetch(datasetPath + 'places.en.json', {cache: 'no-cache'}); if (!response.ok) throw new Error('Could not load English translations'); translations = await response.json();}
  // Keep the area filter options in canonical geographic district order.
  state.places.forEach(p => {p.district = label(p, 'area');});
  $('updated').textContent = t('Обновлено ') + new Date(data.updated + 'T12:00:00').toLocaleDateString(english ? 'en-GB' : 'ru-RU');
  const boxes = (id, items) => {$(id).querySelector('.pick-list').innerHTML = items.map(([value, text]) => `<label><input type="checkbox" value="${escaped(value)}"> ${escaped(text)}</label>`).join('');};
  boxes('area', [...new Set(state.places.map(p => p.district).filter(Boolean))].sort((a, b) => districtRank(a) - districtRank(b)).map(name => [name, name]));
  boxes('category', [...new Set(state.places.map(p => p.category))].map(value => [value, label(state.places.find(p => p.category === value), 'category')]));
  const params = new URLSearchParams(location.search); const savedPlace = params.get('place');
  $('search').value = params.get('q') || '';
  const openOption = $('open-now-option'), openFilter = $('open-now');
  if (openOption && openFilter && !showcase) {
    openOption.hidden = !state.places.some(p => p.hours && Object.keys(p.hours).length);
    openFilter.checked = !openOption.hidden && params.get('open') === '1';
  }
  pick('area', params.getAll('area')); pick('category', params.getAll('type'));
  if (!showcase && [...$('mark').options].some(o => o.value === params.get('mark'))) $('mark').value = params.get('mark');
  if (typeof L !== 'undefined') {
    state.map = L.map('map', {zoomControl: false, scrollWheelZoom: true, maxZoom: 19}).setView([-8.52, 115.18], 10);
    // Map credit: no Leaflet flag; the sources stay (OSM/OpenMapTiles require them) but fold into an «i» that opens on tap.
    const credit = state.map.attributionControl.setPrefix(false).getContainer();
    credit.classList.add('folded');
    credit.addEventListener('click', event => {if (!event.target.closest('a')) credit.classList.toggle('folded'); else if (credit.classList.contains('folded')) {event.preventDefault(); credit.classList.remove('folded');}});
    L.control.zoom({position: 'topright', zoomInTitle: t('Приблизить'), zoomOutTitle: t('Отдалить')}).addTo(state.map);
    // Warm base: OpenFreeMap vector tiles (free, commercial use allowed) in the site colors, vendor/map-style.json.
    // Phones without WebGL get the plain OSM raster; crossOrigin lets sw.js save those tiles.
    const osm = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
    const gl = typeof L.maplibreGL === 'function' && !!document.createElement('canvas').getContext('webgl');
    const tiles = (gl ? L.maplibreGL({style: 'vendor/map-style.json', attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> ' + osm})
      : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, crossOrigin: true, attribution: osm})).addTo(state.map);
    state.emojiCanvas = emojiRenderer();
    // Pins appear one by one from pinZoom (only those in view, via markercluster); zoomed out, drawDistricts shows district bubbles instead.
    state.pins = L.markerClusterGroup({animate: false, disableClusteringAtZoom: pinZoom, chunkedLoading: true});
    state.districts = L.layerGroup().addTo(state.map);
    state.map.on('zoomend', drawDistricts);
    // Closed points have no names, IDs, popups or filterable attributes.
    L.layerGroup(state.lockedPlaces.map(p => L.circleMarker([p.lat, p.lng], {radius: 4, color: '#777', weight: 1, fillColor: '#999', fillOpacity: 0.65, interactive: false}))).addTo(state.map);
    let tileErrors = 0;
    const base = gl ? tiles.getMaplibreMap() : tiles;
    base.on(gl ? 'error' : 'tileerror', () => {if (++tileErrors >= 3) {$('map-status').hidden = false; $('map-status').textContent = t('Подложка карты не загрузилась. Места есть в списке.');}});
    base.on(gl ? 'idle' : 'load', () => {if (!tileErrors) $('map-status').hidden = true;});
    new ResizeObserver(() => state.map.invalidateSize()).observe($('map-panel'));
  } else {$('map-status').hidden = false; $('map-status').textContent = t('Карта недоступна. Места есть в списке.');}
  const similar = premium && state.places.find(p => p.id === params.get('similar') && dining(p));
  state.similar = similar?.id || null;
  state.focus = ['all', ...Object.keys(similarityTraits)].includes(params.get('focus')) ? params.get('focus') : 'all';
  render(); if (savedPlace) select(savedPlace);
}
$('search').addEventListener('input', () => {clearTimeout(searchTimer); searchTimer = setTimeout(clearSimilar, 160);});
for (const id of ['area', 'category']) $(id).addEventListener('change', () => {pick(id, picked(id)); render();}); $('mark').addEventListener('change', render);
$('open-now')?.addEventListener('change', render);
$('sort').addEventListener('change', () => {if ($('sort').value === 'near' && !watchLocation()) $('sort').value = ''; renderList(); document.querySelector('.sidebar').scrollTop = 0;});
$('reset').addEventListener('click', () => {$('filter-drawer').open = false;state.similar = null; state.focus = 'all'; $('search').value = ''; pick('area', []); pick('category', []); $('mark').value = ''; $('sort').value = ''; if ($('open-now')) $('open-now').checked = false; render();});
$('cards').addEventListener('click', event => {const button = event.target.closest('[data-place],[data-jump]'); if (button) select(button.dataset.place || button.dataset.jump);});
$('similar-focus').addEventListener('click', event => {
  const button = event.target.closest('[data-focus]');
  if (button) {state.focus = button.dataset.focus; render();}
});
$('filters-done').addEventListener('click', () => {$('filter-drawer').open = false; document.querySelector('.sidebar').scrollTop = 0; $('filter-drawer').querySelector('summary').focus();});
$('filters-close-x')?.addEventListener('click', () => {$('filter-drawer').open = false; $('filter-drawer').querySelector('summary').focus();});
document.addEventListener('keydown', event => {if (event.key === 'Escape' && $('filter-drawer').open) {$('filter-drawer').open = false; $('filter-drawer').querySelector('summary').focus();}});
$('similar-close').addEventListener('click', () => {clearSimilar(); $('search').focus();});
document.addEventListener('click', event => {const button = event.target.closest('[data-similar]'); if (button) chooseSimilar(button.dataset.similar);});
// Mark buttons sit in cards and in map popups.
document.addEventListener('click', event => {const button = event.target.closest('[data-mark]'); if (button) setMark(button.dataset.id, button.dataset.mark);});
$('map-view').addEventListener('click', () => view(true)); $('list-view').addEventListener('click', () => view(false));
$('locate').addEventListener('click', locate);
addEventListener('pagehide', stopLocation);
if ('serviceWorker' in navigator && (!showcase || preview)) navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).catch(() => {});
start().catch(error => {$('count').textContent = t('Ошибка загрузки'); $('cards').innerHTML = `<div class="empty"><strong>${escaped(error.message)}</strong>${t('Обновите страницу.')}</div>`;});
