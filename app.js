'use strict';
const showcase = document.body.dataset?.access === 'showcase';
// Guide pages (/breakfast/, /sunset/ …) open straight on the map with only their own cards.
const collection = showcase ? document.body.dataset.collection || '' : '';
const breakfast = collection === 'breakfast';
const standardTier = document.body.dataset?.access === 'standard';
const premium = !['showcase', 'standard'].includes(document.body.dataset?.access);
const preview = document.body.dataset?.preview === 'tariffs';
const datasetPath = preview ? document.body.dataset.access + '/' : '';
// The welcome screen needs neither dialog. Mount both before localizing the guide.
document.body.insertAdjacentHTML('beforeend', `
  <dialog id="trip-dialog" class="trip-dialog" aria-labelledby="trip-dialog-title">
    <div class="trip-dialog-head">
      <div>
        <h2 id="trip-dialog-title">Маршрут дня</h2>
        <p id="trip-dialog-summary" class="trip-dialog-summary"></p>
      </div>
      <button id="trip-dialog-close" type="button" aria-label="Закрыть">×</button>
    </div>
    <div id="trip-import-banner" class="trip-import-banner" role="region" hidden></div>
    <div id="trip-stops" class="trip-stops"></div>
    <p id="trip-status" class="trip-status" role="status" hidden></p>
    <div class="trip-dialog-actions">
      <button id="trip-browse" type="button" class="trip-gmaps-btn" hidden>Выбрать места</button>
      <a id="trip-gmaps" class="trip-gmaps-btn" href="#" target="_blank" rel="noopener noreferrer">Открыть маршрут в Google Maps</a>
      <div id="trip-gmaps-legs" class="trip-gmaps-legs" hidden></div>
      <div class="trip-secondary-actions">
        <button id="trip-from-want" type="button">Собрать из «Хочу»</button>
        <button id="trip-share" type="button">Поделиться маршрутом</button>
        <button id="trip-clear" type="button">Очистить</button>
      </div>
    </div>
  </dialog>
  <dialog id="marks-dialog" class="marks-dialog" aria-labelledby="marks-dialog-title">
    <div class="marks-dialog-head">
      <h2 id="marks-dialog-title">Экспорт и импорт отметок</h2>
      <button id="marks-dialog-close" type="button" aria-label="Закрыть">×</button>
    </div>
    <p id="marks-dialog-summary" class="marks-dialog-summary"></p>
    <div class="marks-dialog-actions">
      <button id="marks-copy-link" type="button">Скопировать ссылку</button>
      <button id="marks-copy-json" type="button">Скопировать JSON</button>
    </div>
    <label class="marks-dialog-label" for="marks-import-input">Импорт из ссылки, кода или JSON</label>
    <textarea id="marks-import-input" rows="3" placeholder="Вставьте ссылку, код или JSON"></textarea>
    <div class="marks-dialog-actions">
      <button id="marks-import-merge" type="button">Добавить к моим</button>
      <button id="marks-import-replace" type="button">Заменить мои</button>
    </div>
    <p id="marks-import-status" class="marks-import-status" role="status" hidden></p>
  </dialog>
`);
if (english) translateGuide();
const $ = id => document.getElementById(id);
const state = {places: [], lockedPlaces: [], youtubeChannels: {}, instagramAuthors: {}, visible: [], selected: null, similar: null, focus: 'all', matches: new Map(), map: null, pins: null, markers: new Map(), markerCache: new Map(), here: null, sortedAt: null, watch: null, follow: false, location: null, bounds: null, userViewport: false, programmaticDepth: 0, programmaticMoves: 0, autoPanning: false, lastAreas: '', pendingMarks: null, pendingTrip: null};
let searchTimer;
// «Хочу» и «Был» live only in this browser: {placeId: 'want' | 'been'}.
const MARKS_KEY = preview ? 'bali-preview-marks' : 'bali-marks';
const marks = (() => {try {return JSON.parse(localStorage.getItem(MARKS_KEY)) || {};} catch {return {};}})();
const sessionTripMatch = (typeof location !== 'undefined' ? (location.pathname || '') : '').match(/^\/map\/([^/]+)(?:\/|$)/);
const TRIP_KEY = preview ? 'bali-preview-trip' : sessionTripMatch ? `bali-trip-${sessionTripMatch[1]}` : 'bali-trip';
const MAX_TRIP_STOPS = 8;
let tripIds = (() => {try {if (showcase || typeof localStorage === 'undefined') return []; const raw = JSON.parse(localStorage.getItem(TRIP_KEY)); return Array.isArray(raw) ? raw.filter(id => typeof id === 'string').slice(0, MAX_TRIP_STOPS) : [];} catch {return [];}})();
const escaped = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label = (p, field) => english ? translations.places[p.id][field] : p[field];
const fold = value => String(value).toLocaleLowerCase('ru').replace(/ё/g, 'е');
const DISTRICT_ORDER = ['Чангу','Берава','Переренан','Сесех','Умалас','Керобокан','Семиньяк','Легиан','Кута','Денпасар','Санур','Джимбаран','Бингин','Улувату','Унгасан','Нуса-Дуа','Убуд','Тегаллаланг','Тампаксиринг','Танах-Лот','Балиан','Джатилувих','Бедугул','Ловина','Кинтамани','Сидемен','Карангасем','Лембонган','Нуса-Пенида','Canggu','Berawa','Pererenan','Seseh','Umalas','Kerobokan','Seminyak','Legian','Kuta','Denpasar','Sanur','Jimbaran','Bingin','Uluwatu','Ungasan','Nusa Dua','Ubud','Tegallalang','Tampaksiring','Tanah Lot','Balian','Jatiluwih','Bedugul','Lovina','Kintamani','Sidemen','Karangasem','Lembongan','Nusa Penida'];
const districtRank = name => {const idx = DISTRICT_ORDER.indexOf(name); return idx === -1 ? DISTRICT_ORDER.length : idx;};
function canonicalArea(name) {
  const half = DISTRICT_ORDER.length / 2;
  const idx = DISTRICT_ORDER.indexOf(name);
  if (idx >= half) return DISTRICT_ORDER[idx - half];
  if (idx >= 0) return name;
  const match = state.places.find(p => p.district === name || p.area === name);
  return match ? match.area : name;
}
function displayArea(name) {
  const canonical = canonicalArea(name);
  if (!english) return canonical;
  const half = DISTRICT_ORDER.length / 2;
  const idx = DISTRICT_ORDER.indexOf(canonical);
  if (idx >= 0 && idx < half) return DISTRICT_ORDER[idx + half];
  const match = state.places.find(p => p.area === canonical || p.district === name);
  return match ? match.district : name;
}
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
const PRICE_TIERS = [
  ['low', '$ (до 150k)'],
  ['mid', '$$ (150k–250k)'],
  ['high', '$$$ (250k+)']
];
const PRICE_LABELS = Object.fromEntries(PRICE_TIERS);
function priceBucket(p) {
  const r = priceRange(p);
  if (!r) return null;
  if (r.max <= 150000) return 'low';
  if (r.min >= 250000 || r.max === Infinity) return 'high';
  return 'mid';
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
  clearFilters();
  $('sort').value = '';
  navigate('list'); render();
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
// Platform and author of a source link: ['youtube', '@канал'], ['instagram', '@автор'] or ['link', 'Google Maps'].
function sourceKind(url) {
  const host = new URL(url).hostname;
  if (/(^|\.)instagram\.com$/.test(host)) {
    const author = state.instagramAuthors[instagramCode(url)];
    return ['instagram', author ? '@' + author : 'Instagram'];
  }
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) {
    const channel = state.youtubeChannels[youtubeId(url)];
    return ['youtube', channel ? channel.match(/\((@[^)]+)\)$/)?.[1] || channel : 'YouTube'];
  }
  if (host === 'www.corner.inc') return ['link', 'Corner'];
  if (/(^|\.)(google\.com|goo\.gl)$/.test(host)) return ['link', 'Google Maps'];
  return ['link', host];
}
// Quick text checks first: start() runs these on every source link, and each parsed URL costs time on a slow phone.
const youtubeId = url => {
  if (!/youtu/i.test(url)) return null;
  try {
    const u = new URL(url);
    if (u.hostname === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    if (!/(^|\.)youtube\.com$/.test(u.hostname)) return null;
    return u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/)?.[1] ?? null);
  } catch {return null;}
};
const instagramCode = url => {
  if (!/instagram/i.test(url)) return null;
  try {
    const u = new URL(url);
    return /(^|\.)instagram\.com$/.test(u.hostname) ? u.pathname.match(/\/(?:p|reels?)\/([^/]+)/)?.[1] ?? null : null;
  } catch {return null;}
};
// Distinct bloggers behind a card: YouTube channel names and «@author (Instagram)».
// A post from the venue's own Instagram is not a blogger's recommendation.
const placeBloggers = (p, channels = state.youtubeChannels, authors = state.instagramAuthors) => {
  if (!premium || !Array.isArray(p.sourceUrls)) return [];
  const own = String(p.instagramUrl || '').match(/instagram\.com\/([^/?#]+)/i)?.[1]?.toLowerCase();
  const names = new Set();
  for (const url of p.sourceUrls) {
    const id = youtubeId(url), name = id && channels[id];
    if (name) names.add(name);
    const author = authors[instagramCode(url)];
    if (author && author.toLowerCase() !== own) names.add('@' + author + ' (Instagram)');
  }
  return [...names];
};
// Filter label of a blogger id: «Name (@handle)» shows «Name», «@author (Instagram)» shows «@author».
// The id itself stays in links (?blogger=) and in p.bloggers.
const bloggerLabel = name => name.replace(/ \((?:@[^()]+|Instagram)\)$/, '');
const ruWord = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;
// Premium source line under the name, on every card: one source is a direct button with the platform icon,
// several fold into «Советуют 4 блогера · 8 публикаций» with buttons and opinions grouped by author.
function placeSources(p) {
  if (!premium) return '';
  const urls = [...new Set((p.sourceUrls || []).map(safeLink).filter(Boolean))];
  if (!urls.length) return '';
  const opinions = new Map((p.bloggerNotes || []).map(note => [safeLink(note.url), english ? note.en : note.ru]));
  const groups = new Map();
  for (const url of urls) {
    const [kind, name] = sourceKind(url);
    if (!groups.has(name)) groups.set(name, {name, links: [], notes: []});
    const group = groups.get(name);
    group.links.push([url, kind]);
    if (opinions.get(url)) group.notes.push(opinions.get(url));
  }
  const button = (url, kind, text) => `<a class="source-link" data-kind="${kind}" href="${escaped(url)}" target="_blank" rel="noopener noreferrer">${actionIcons[kind] || actionIcons.website}<span>${escaped(text)}</span></a>`;
  const notes = group => group.notes.map(note => `<p>${escaped(note)}</p>`).join('');
  const all = [...groups.values()];
  if (urls.length === 1) {
    const only = button(urls[0], all[0].links[0][1], all[0].name);
    return all[0].notes.length
      ? `<details class="place-sources"><summary>${only}</summary>${notes(all[0])}</details>`
      : `<p class="place-sources">${only}</p>`;
  }
  const posts = english ? `${urls.length} posts` : `${urls.length} ${ruWord(urls.length, 'публикация', 'публикации', 'публикаций')}`;
  // The count matches the blogger filter: sites like Corner and the venue's own posts are not bloggers.
  const n = p.bloggers?.length || 0;
  const summary = all.length === 1 ? `${posts} ${english ? 'by ' : ''}${escaped(all[0].name)}` : !n ? posts
    : english ? `Recommended by ${n} blogger${n > 1 ? 's' : ''} · ${posts}` : `Советуют ${n} ${ruWord(n, 'блогер', 'блогера', 'блогеров')} · ${posts}`;
  // In the list each author's posts are bare icons beside the name; the platform word goes to the screen reader.
  const icon = (url, kind, text) => `<a class="source-link source-icon" data-kind="${kind}" href="${escaped(url)}" target="_blank" rel="noopener noreferrer" aria-label="${escaped(text)}" title="${escaped(text)}">${actionIcons[kind] || actionIcons.website}</a>`;
  const items = all.map(group => `<li>${all.length > 1 ? `<strong>${escaped(group.name)}</strong>` : ''}${group.links.map(([url, kind], i) =>
    icon(url, kind, ({youtube: t('Влог'), instagram: t('Пост')}[kind] || group.name) + (group.links.length > 1 ? ' ' + (i + 1) : ''))).join('')}${notes(group)}</li>`).join('');
  return `<details class="place-sources"><summary>${summary}</summary><ul>${items}</ul></details>`;
}

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const weekdayLabels = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
// Bali is UTC+8 all year (no daylight saving). Plain arithmetic: a time-zone formatter costs ~100 ms
// on a slow phone while the map loads. Day 0 is Monday, as in `weekdays`.
function baliTime(date = new Date()) {
  const bali = new Date(date.getTime() + 8 * 3600000);
  return {day: (bali.getUTCDay() + 6) % 7, minute: bali.getUTCHours() * 60 + bali.getUTCMinutes()};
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
    // Google writes minutes with a colon or a dot: «7:30 am», «7.30 am».
    const match = range.trim().match(/^(1[0-2]|[1-9])(?:[:.]([0-5]\d))?\s*(am|pm)?\s*(?:to|[-‒–—−])\s*(1[0-2]|[1-9])(?:[:.]([0-5]\d))?\s*(am|pm)$/);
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
// Places without a schedule in nature say so instead of showing nothing.
const hoursNotes = {no_reception: 'Ресепшена нет', unpublished: 'График не публикуется'};
function hoursWeekHtml(p) {
  if (!p?.hours || !Object.keys(p.hours).length) return '';
  return `<dl>${weekdays.map((day, index) => `<dt>${t(weekdayLabels[index])}</dt><dd>${escaped(hoursLabel(p.hours[day]))}</dd>`).join('')}</dl>`;
}
function hoursInfo(p, now = baliTime()) {
  if (!p.hours || !Object.keys(p.hours).length) return hoursNotes[p.hoursNote] ? `<p class="meta">${t(hoursNotes[p.hoursNote])}</p>` : '';
  const {open, until, allDay, next, tomorrow} = openingStatus(p.hours, now);
  let status = '';
  if (open) status = allDay ? t('Открыто') : t('Открыто до ') + clockTime(until);
  if (open === false) status = next === undefined ? t('Закрыто') : t(tomorrow ? 'Закрыто, откроется завтра в ' : 'Закрыто, откроется в ') + clockTime(next);
  const today = hoursLabel(p.hours[weekdays[now.day]]);
  const idAttr = p.id ? ` data-hours-place="${escaped(p.id)}"` : '';
  const week = p.id ? '' : hoursWeekHtml(p);
  return `<details class="hours-week meta"${idAttr}><summary>${status || `${t('Сегодня')} ${escaped(today)}`}</summary>${week}</details>`;
}
function populateHoursWeek(details) {
  if (!details || details.querySelector('dl')) return;
  const p = state.places.find(place => place.id === details.dataset.hoursPlace);
  const html = hoursWeekHtml(p);
  if (html) details.insertAdjacentHTML('beforeend', html);
}
// Prices print in thousands like "Rp 75k–200k"; a menu estimate above Rp 250k prints as "250k+", as Google does.
const rpK = n => n % 1000 ? n.toLocaleString('en-US') : n / 1000 + 'k';
const shortRp = text => text.replace(/\d{1,3}(?:,\d{3})+/g, s => rpK(+s.replace(/,/g, '')));
const menuRange = m => m.min >= 250000 ? 'Rp 250k+' : `Rp ${rpK(m.min)}–${m.max > 250000 ? '250k+' : rpK(m.max)}`;
// The alcohol qualifier belongs to a menu estimate, never to Google's reported spend.
function priceInfo(p) {
  if (!premium) return '';
  const m = p.menuPriceEstimate;
  const google = p.googlePriceRange && safeLink(p.googlePriceSourceUrl);
  const range = google ? shortRp(p.googlePriceRange) : m && safeLink(m.sourceUrl) ? menuRange(m) : '';
  if (!range) return p.priceNote === 'unpublished' ? `<p class="text price">${t('Цены не публикуются')}</p>` : '';
  const note = !google && m.basket === 'restaurant_no_alcohol' ? ' · ' + t('без алкоголя') : '';
  return `<p class="text price">${escaped(range)} ${t('на человека')}${note}</p>`;
}
// Premium menu link: the official menu, the estimate source, or for dining places with none, a Google menu search.
const menuLink = p => {
  if (!premium) return null;
  const estimate = p.menuPriceEstimate?.basket === 'per_person' ? '' : p.menuPriceEstimate?.sourceUrl;
  const raw = [p.menuUrl, estimate].filter(v => v !== undefined && v !== null && v !== '');
  if (raw.length) return raw.map(safeLink).find(Boolean) || null;
  if (!dining(p)) return null;
  const rawDistrict = p.district || '';
  const half = DISTRICT_ORDER.length / 2;
  const idx = DISTRICT_ORDER.indexOf(rawDistrict);
  const area = idx >= 0 && idx < half ? DISTRICT_ORDER[idx + half] : rawDistrict;
  const name = english ? label(p, 'name') : p.name;
  const parts = [name, area && !fold(name).includes(fold(area)) ? area : '', 'Bali menu'].filter(Boolean);
  return `https://www.google.com/search?q=${encodeURIComponent(parts.join(' '))}`;
};
// Shared body text of a card and a map popup.
const details = p => `<p class="text">${escaped(label(p, 'description'))}</p>${p.recommendation ? `<p class="text tip">${escaped(label(p, 'recommendation'))}</p>` : ''}${p.note ? `<p class="text note">${escaped(label(p, 'note'))}</p>` : ''}`;
// Straight-line distance in km; Google's drive times on Bali run low, so no travel time is shown.
function km([lat1, lng1], [lat2, lng2]) {
  const r = Math.PI / 180, a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lng2 - lng1) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
const distance = d => d < 1 ? Math.round(d * 100) * 10 + (english ? ' m' : ' м') : d.toLocaleString(english ? 'en-GB' : 'ru-RU', {maximumFractionDigits: d < 10 ? 1 : 0}) + (english ? ' km' : ' км');
// Category without its leading emoji, district and, once the location is known, distance: «Рестораны · Убуд · 3,2 км».
const meta = p => `<p class="meta">${escaped(label(p, 'category').replace(/^\S+\s+/, ''))} · ${escaped(p.district)}${state.here && p.lat !== null ? ' · ' + distance(km(state.here, [p.lat, p.lng])) : ''}</p>`;
const mapButton = p => p.lat !== null && p.lng !== null ? `<button class="map-jump" type="button" data-jump="${escaped(p.id)}">${t('На карте')}</button>` : '';
const copyButton = p => `<button class="copy-link-button" type="button" data-copy-link="${escaped(p.id)}">${t('Скопировать ссылку')}</button>`;
const inTrip = id => tripIds.includes(id);
const tripButton = p => !showcase && p.lat !== null && p.lng !== null ? `<button class="trip-toggle" type="button" data-trip="${escaped(p.id)}" aria-pressed="${inTrip(p.id)}">${t(inTrip(p.id) ? '✓ В маршруте' : '+ В маршрут')}</button>` : '';
const botPlaceLink = p => premium ? `<a class="bot-link" data-bot-place="${escaped(p.id)}" href="https://t.me/bali_reels_map_bot?start=place_${escaped(p.id)}" target="_blank" rel="noopener noreferrer">${t('В боте')}</a>` : '';
function markButton(p, mark, bookmark = false) {
  const text = t(mark === 'want' ? 'Хочу' : 'Был');
  const attrs = bookmark ? ` class="bookmark" title="${text}" aria-label="${text}"` : '';
  return `<button type="button"${attrs} data-mark="${mark}" data-id="${escaped(p.id)}" aria-pressed="${marks[p.id] === mark}">${bookmark ? actionIcons.bookmark : text}</button>`;
}
const actionIcon = paths => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const actionIcons = {
  bookmark: actionIcon('<path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5-7 5Z"/>'),
  maps: actionIcon('<path d="M12 21s-6-5.7-6-11a6 6 0 1 1 12 0c0 5.3-6 11-6 11Z"/><circle cx="12" cy="10" r="2.2"/>'),
  instagram: actionIcon('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".55" fill="currentColor"/>'),
  youtube: actionIcon('<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9.2 5 2.8-5 2.8Z" fill="currentColor"/>'),
  website: actionIcon('<path d="M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5M11 13 21 3m-7 0h7v7"/>'),
  more: actionIcon('<path d="M4 12h.01M12 12h.01M20 12h.01" stroke-width="4"/>')
};
function placeTitle(p, heading) {
  return `<div class="place-title">${heading}${markButton(p, 'want', true)}</div>`;
}
// «•••» holds the secondary actions (К2); sources sit under the name.
function placeOptionsHtml(p, onMap = false) {
  const directions = p.lat != null && p.lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}` : null;
  const link = (url, text) => url ? `<a href="${escaped(url)}" target="_blank" rel="noopener noreferrer">${escaped(text)}</a>` : '';
  const actions = (onMap ? '' : mapButton(p)) + tripButton(p) + markButton(p, 'been') + similarButton(p);
  const links = link(directions, t('Маршрут')) + link(menuLink(p), t('Меню'))
    + link(safeLink(p.reserveUrl), t('Забронировать'));
  const name = escaped(label(p, 'name'));
  return `<div class="options-head"><strong>${name}</strong><button type="button" aria-label="${t('Закрыть')}">×</button></div>
    ${actions}${links ? `<div class="options-links">${links}</div>` : ''}
    ${botPlaceLink(p)}${copyButton(p)}`;
}
// Action row: Google Maps card, the venue's own Instagram (premium) and site when it has them, «•••» with the rest.
function placeActions(p, onMap = false) {
  const link = (url, text, icon) => url ? `<a href="${escaped(url)}" target="_blank" rel="noopener noreferrer">${icon}<span>${escaped(text)}</span></a>` : '';
  const primary = link(safeLink(p.mapUrl), 'Google Maps', actionIcons.maps)
    + link(premium && safeLink(p.instagramUrl), 'Instagram', actionIcons.instagram) + link(safeLink(p.websiteUrl), t('Сайт'), actionIcons.website);
  const name = escaped(label(p, 'name'));
  return `<div class="place-actions">${primary}
    <button class="place-more" type="button" data-place-options="${escaped(p.id)}"${onMap ? ' data-on-map="1"' : ''} aria-haspopup="dialog" aria-label="${t('Ещё')} · ${name}">${actionIcons.more}</button></div>`;
}
let placeOptionsDialog = null, placeOptionsTrigger = null, placeOptionsRestoreFocus = true;
function getPlaceOptionsDialog() {
  if (placeOptionsDialog?.isConnected) return placeOptionsDialog;
  placeOptionsDialog = document.createElement('dialog');
  placeOptionsDialog.className = 'place-options';
  placeOptionsDialog.addEventListener('close', () => {
    if (placeOptionsDialog.open) return;
    const trigger = placeOptionsTrigger;
    const shouldRestore = placeOptionsRestoreFocus;
    placeOptionsTrigger = null;
    placeOptionsRestoreFocus = true;
    delete placeOptionsDialog.dataset.placeId;
    delete placeOptionsDialog.dataset.onMap;
    if (shouldRestore && trigger?.isConnected && !trigger.closest('[hidden],[inert]')) {
      const active = document.activeElement;
      const movedElsewhere = active && active !== document.body && active !== trigger
        && active !== placeOptionsDialog && !placeOptionsDialog.contains(active)
        && active !== $('place-sheet');
      if (!movedElsewhere) {
        const style = typeof getComputedStyle === 'function' ? getComputedStyle(trigger) : null;
        if (!style || (style.display !== 'none' && style.visibility !== 'hidden')) {
          trigger.focus?.({preventScroll: true});
        }
      }
    }
  });
  document.body.appendChild(placeOptionsDialog);
  return placeOptionsDialog;
}
function openPlaceOptions(trigger) {
  const id = trigger?.dataset?.placeOptions;
  const p = state.places.find(place => place.id === id);
  if (!p) return;
  const onMap = trigger.dataset.onMap === '1' || Boolean(trigger.closest('.leaflet-popup, #place-sheet'));
  const menu = getPlaceOptionsDialog();
  if (menu.open) menu.close();
  placeOptionsTrigger = trigger;
  placeOptionsRestoreFocus = true;
  menu.dataset.placeId = p.id;
  if (onMap) menu.dataset.onMap = '1';
  else delete menu.dataset.onMap;
  menu.setAttribute('aria-label', label(p, 'name'));
  menu.innerHTML = placeOptionsHtml(p, onMap);
  menu.showModal();
  menu.scrollTop = 0;
}
function closePlaceOptions(restoreFocus = true) {
  if (!placeOptionsDialog?.open) return;
  placeOptionsRestoreFocus = restoreFocus;
  placeOptionsDialog.close();
}
function sanitizeStart(value) {
  return String(value || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
}
function telegramUrl(base = 'site') {
  const params = new URLSearchParams(location.search);
  const src = sanitizeStart(params.get('src') || params.get('utm_source'));
  const payload = (src && base === 'site' ? `${base}_${src}` : base).slice(0, 64) || 'site';
  const link = $('telegram');
  let baseHref = 'https://t.me/bali_reels_map_bot';
  try {
    const raw = link?.getAttribute?.('href') || link?.href;
    if (raw) {
      const u = new URL(raw);
      baseHref = u.origin + u.pathname;
    }
  } catch {}
  return `${baseHref}?start=${payload}`;
}
function applyTelegramSource() {
  const link = $('telegram');
  if (link) link.href = telegramUrl('site');
}
function shareBaseUrl() {
  const current = new URL(location.href);
  const origin = location.origin || current.origin;
  const pathname = location.pathname ?? current.pathname;
  return /^\/map\/[^/]+(?:\/|$)/.test(pathname) ? `${origin}/open` : `${origin}${pathname}`;
}
function placeLink(id) {
  const url = new URL(shareBaseUrl());
  if (english) url.searchParams.set('lang', 'en');
  if (preview) url.searchParams.set('tier', document.body.dataset.access);
  url.searchParams.set('place', id);
  return url.href;
}
async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {await navigator.clipboard.writeText(text); return true;}
  } catch {}
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {return false;}
}
async function copyPlaceLink(id, button) {
  const ok = await copyText(placeLink(id));
  if (!ok || !button || !button.isConnected) return;
  if (button._copyTimer) clearTimeout(button._copyTimer);
  button.textContent = t('Скопировано');
  button.dataset.copied = 'true';
  button._copyTimer = setTimeout(() => {
    if (!button.isConnected) return;
    button.textContent = t('Скопировать ссылку');
    delete button.dataset.copied;
  }, 1800);
}
function lockedDistrict(raw) {
  if (!raw) return '';
  if (!english) return raw;
  const half = DISTRICT_ORDER.length / 2;
  const idx = DISTRICT_ORDER.indexOf(raw);
  return idx >= 0 && idx < half ? DISTRICT_ORDER[idx + half] : raw;
}
function lockedTarget(base, p) {
  if (!base) return '';
  if (!Number.isFinite(Number(p?.lat)) || !Number.isFinite(Number(p?.lng))) return base;
  // Full precision: the server finds the paid place by exact coordinates.
  const at = `${Number(p.lat)},${Number(p.lng)}`;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}at=${at}`;
}
function lockedPopup(p) {
  if (collection) {
    const target = lockedTarget($('plans')?.getAttribute?.('href'), p);
    return `<div class="locked-popup"><h2>${t('Место в полной карте')}</h2><a class="locked-cta" href="${escaped(target)}">${$('plans').textContent}</a></div>`;
  }
  const cat = p?.category ? t(p.category).replace(/^\S+\s+/, '') : '';
  const area = lockedDistrict(p?.district || p?.area || '');
  const metaLine = [cat, area].filter(Boolean).join(' · ');
  const target = lockedTarget($('plans')?.getAttribute?.('href'), p);
  const action = target ? t('Сравнить тарифы') : t('Открыть в боте');
  const detail = t('Название, фото и маршрут в Google Maps есть в обоих тарифах. Цены есть у части мест в Премиуме.');
  return `<div class="locked-popup"><h2>${escaped(metaLine || t('Место в полной карте'))}</h2><p class="text">${escaped(detail)}</p><div class="links"><a class="locked-cta" href="${escaped(target || telegramUrl('showcase'))}" target="_blank" rel="noopener noreferrer">${escaped(action)}</a></div></div>`;
}
function encodeMarks(obj = marks) {
  const want = [], been = [];
  for (const [id, v] of Object.entries(obj)) {
    if (v === 'want') want.push(id);
    else if (v === 'been') been.push(id);
  }
  const parts = [];
  if (want.length) parts.push('w.' + want.join('.'));
  if (been.length) parts.push('b.' + been.join('.'));
  return parts.join('~');
}
function exportMarksJson(obj = marks) {
  const want = [], been = [];
  for (const [id, v] of Object.entries(obj)) {
    if (v === 'want') want.push(id);
    else if (v === 'been') been.push(id);
  }
  return JSON.stringify({want, been});
}
function parseMarksInput(raw) {
  if (typeof raw !== 'string') return null;
  let text = raw.trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text) || text.includes('?marks=') || text.includes('#marks=')) {
    try {
      const u = new URL(text, new URL(location.href).origin);
      text = u.searchParams.get('marks') || new URLSearchParams(u.hash.replace(/^#/, '')).get('marks') || '';
    } catch {}
  }
  if (!text) return null;
  const known = state.places.length ? new Set(state.places.map(p => p.id)) : null;
  const parsed = {};
  let skipped = 0;
  const add = (id, mark) => {
    if (typeof id !== 'string') {skipped++; return;}
    const cleanId = id.trim();
    if (!cleanId || (known && !known.has(cleanId)) || (mark !== 'want' && mark !== 'been')) {skipped++; return;}
    parsed[cleanId] = mark;
  };
  if (text.startsWith('{')) {
    try {
      const obj = JSON.parse(text);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
      if ('want' in obj || 'been' in obj) {
        for (const [key, mark] of [['want', 'want'], ['been', 'been']]) {
          if (obj[key] === undefined) continue;
          if (!Array.isArray(obj[key])) {skipped++; continue;}
          obj[key].forEach(id => add(id, mark));
        }
      } else {
        for (const [id, mark] of Object.entries(obj)) add(id, mark);
      }
    } catch {return null;}
  } else {
    for (const seg of text.split(/[;~]/)) {
      const trimmed = seg.trim();
      if (!trimmed) continue;
      const m = trimmed.match(/^([wb])[.:](.+)$/);
      if (!m) {skipped++; continue;}
      const mark = m[1] === 'w' ? 'want' : 'been';
      for (const id of m[2].split(/[.,\s]+/).filter(Boolean)) add(id, mark);
    }
  }
  const values = Object.values(parsed);
  if (!values.length) return null;
  return {
    map: parsed,
    total: values.length,
    wantCount: values.filter(v => v === 'want').length,
    beenCount: values.filter(v => v === 'been').length,
    skipped
  };
}
function marksShareUrl() {
  const encoded = encodeMarks();
  if (!encoded) return '';
  const url = new URL(shareBaseUrl());
  if (english) url.searchParams.set('lang', 'en');
  if (preview) url.searchParams.set('tier', document.body.dataset.access);
  url.searchParams.set('marks', encoded);
  return url.href;
}
function applyImportedMarks(parsedMap, mode = 'merge') {
  if (showcase || !parsedMap) return 0;
  const entries = Object.entries(parsedMap);
  if (!entries.length) return 0;
  const redrawIds = new Set(Object.keys(marks));
  let changed = 0;
  if (mode === 'replace') {
    for (const key of Object.keys(marks)) delete marks[key];
    for (const [id, val] of entries) {
      marks[id] = val;
      redrawIds.add(id);
      changed++;
    }
  } else {
    for (const [id, val] of entries) {
      if (!marks[id]) {
        marks[id] = val;
        redrawIds.add(id);
        changed++;
      }
    }
  }
  try {localStorage.setItem(MARKS_KEY, JSON.stringify(marks));} catch {}
  document.querySelectorAll('[data-mark]').forEach(b => b.setAttribute('aria-pressed', String(marks[b.dataset.id] === b.dataset.mark)));
  for (const id of redrawIds) state.markers.get(id)?.redraw();
  if (selectedMark()) render();
  if (state.view === 'saved') renderSaved();
  updateMarksDialogSummary();
  return changed;
}
function updateMarksDialogSummary() {
  const summary = $('marks-dialog-summary');
  if (!summary) return;
  const vals = Object.values(marks);
  const want = vals.filter(v => v === 'want').length;
  const been = vals.filter(v => v === 'been').length;
  summary.textContent = `${t('Ваши отметки')}: ${t('Хочу')} — ${want}, ${t('Был')} — ${been}`;
  if ($('marks-copy-link')) $('marks-copy-link').disabled = !vals.length;
  if ($('marks-copy-json')) $('marks-copy-json').disabled = !vals.length;
}
function renderMarksImportBanner() {
  const banner = $('marks-import-banner');
  if (!banner) return;
  const pending = state.pendingMarks;
  if (!pending || showcase) {banner.hidden = true; banner.innerHTML = ''; return;}
  const existing = Object.keys(marks).length;
  const counts = `${t('Хочу')} (${pending.wantCount}), ${t('Был')} (${pending.beenCount})`;
  const actions = existing
    ? `<button type="button" class="primary" data-import-banner="merge">${escaped(t('Добавить к моим'))}</button><button type="button" data-import-banner="replace">${escaped(t('Заменить мои'))}</button><button type="button" data-import-banner="dismiss">${escaped(t('Отмена'))}</button>`
    : `<button type="button" class="primary" data-import-banner="merge">${escaped(t('Сохранить себе'))}</button><button type="button" data-import-banner="dismiss">${escaped(t('Отмена'))}</button>`;
  const skippedNote = pending.skipped ? ` · ${t('Пропущено неизвестных или некорректных записей: ')}${pending.skipped}` : '';
  banner.innerHTML = `<p>${escaped(t('В ссылке найдены отметки: ') + counts + skippedNote)}</p><div class="marks-import-banner-actions">${actions}</div>`;
  banner.hidden = false;
}
function checkIncomingMarks() {
  if (showcase) return;
  const url = new URL(location.href);
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
  const raw = url.searchParams.get('marks') || hashParams.get('marks');
  if (!raw) return;
  const parsed = parseMarksInput(raw);
  url.searchParams.delete('marks');
  if (hashParams.has('marks')) {
    hashParams.delete('marks');
    const rest = hashParams.toString();
    url.hash = rest ? '#' + rest : '';
  }
  history.replaceState(null, '', url);
  if (parsed) {
    state.pendingMarks = parsed;
    renderMarksImportBanner();
  }
}
// The same two layers are used by Canvas pins, filter icons and empty photo cards.
const coffee = ['#884328', '#d97631'], diningColors = ['#a33646', '#e26447'];
const water = ['#126a71', '#009da6'], wellness = ['#754681', '#c26d9a'];
const buildings = ['#405984', '#7795cf'], nature = ['#386744', '#7fa335'];

function twoTone([main, accent], base, detail, angle = 0) {
  return {layers: [[main, base], [accent, detail]], angle};
}
const categoryIcons = {
  '☕': twoTone(coffee,
    'M2 7H17V9H19A4 4 0 0 1 19 17H15Q13 19 10 19Q2 19 2 11Z M17 11.5V12Q17 13 16.5 14.5H19A1.5 1.5 0 0 0 19 11.5Z',
    'M2 20H19Q19 23 16 23H5Q2 23 2 20 M7 5C3 3 9 2 7 0Q12 2 7 5 M12 5C9 3 14 2 12 0Q17 2 12 5'),
  '🍽️': twoTone(diningColors,
    'M2 2H4.4V7.5H5.8V2H8V7.5H9.4V2H11.8V8Q11.8 11 8.5 12V21Q7 24 5.4 21V12Q2 11 2 8Z',
    'M20.5 1Q15 4 15 14Q15 15 18 15V21C18 23 21.5 23 21.5 21V2Z'),
  '🏨': twoTone(buildings,
    'M1 4H4V13H23V21H20V18H4V21H1Z M11 7H19Q23 7 23 11V12H11Z',
    'M10 9A2.5 2.5 0 1 1 5 9A2.5 2.5 0 1 1 10 9Z'),
  '🍸': twoTone([diningColors[0], '#f8aa64'],
    'M1 6H23L13.5 16V20H18V22.5H6V20H10.5V16Z',
    'M13 5A5 5 0 0 1 23 5Z M6 9H17L12 14Z'),
  '💆': twoTone(wellness,
    'M1 8Q10 9 11.5 21Q1 20 1 8 M23 8Q14 9 12.5 21Q23 20 23 8',
    'M12 1Q4 8 12 15Q20 8 12 1'),
  '🛍️': twoTone(buildings,
    'M3 7H21L22 22H2Z',
    'M6.5 10V6A5.5 5.5 0 0 1 17.5 6V10H15V6A3 3 0 0 0 9 6V10Z'),
  '🛕': twoTone(buildings,
    'M12 1Q14 5 20 7H4Q10 5 12 1 M8 8H16Q18 11 22 12H2Q6 11 8 8 M6 13H18L23.5 17H.5Z',
    'M4 18H20V23H14V20H10V23H4Z'),
  '🥐': twoTone(coffee,
    'M3 10Q4 6 7 6L9 14L6.5 16Z M21 10Q20 6 17 6L15 14L17.5 16Z M2 12L6 17L1.5 20Q0 15 2 12 M22 12L18 17L22.5 20Q24 15 22 12',
    'M8 5Q12 2 16 5L14 13Q12 12 10 13Z'),
  '💧': twoTone(water,
    'M.5 2H7Q11 2 11 7V16H7V7Q7 5 4 5H.5Z M10 2H13Q16 2 16 7V14H12.5V7Q12.5 3 10 2 M15 2H17Q21 2 21 7V16H17.5V7Q17.5 3 15 2 M1 7H5V12L1 16Z',
    'M1 19Q3.75 16.5 6.5 19T12 19T17.5 19T23 19V22Q20 20 17.5 22T12 22T6.5 22T1 22Z'),
  '🏖️': twoTone(water,
    'M10.8 11L13.6 12L10.5 20H21V22.5H2V20H7.7Z M1 8Q5 2 13 3Q9 4 7 10Z M17 4Q23 7 23 15L17 13Q19 7 17 4',
    'M8.5 10.5Q12 2 15.5 3.5Q18 5 15.5 12.5Z'),
  '🧘': twoTone(wellness,
    'M1 15Q5 14 7 10C10 6 14 6 17 10Q19 14 23 15L22 17Q17 16 15 13L15.5 16L12 18L8.5 16L9 13Q7 16 2 17Z M5 17L12 19L19 17Q24 22 17 22H7Q0 22 5 17',
    'M15 3.5A3 3 0 1 1 9 3.5A3 3 0 1 1 15 3.5'),
  '🌄': twoTone(nature,
    'M0 21L9 5L18 21Z M6 14L9 12L12 14L9 9Z M14.5 11.5L17 8L24 21H20Z',
    'M22 4A3.5 3.5 0 1 1 15 4A3.5 3.5 0 1 1 22 4'),
  '🎯': twoTone([wellness[0], '#fff8dd'],
    'M2 5H22V9A3 3 0 0 0 22 15V19H2V15A3 3 0 0 0 2 9Z M14 5V8H16V5Z M14 10V14H16V10Z M14 16V19H16V16Z',
    'M9 7L10.4 10.1L13.5 10.6L11 13L11.8 16.3L9 14.5L6 16.3L7 13L4.5 10.6L7.7 10.1Z', -27),
  '🌊': twoTone([water[0], '#ea9636'],
    'M.5 18Q5 17 8 10Q11 3 17 5Q22 6 23 12Q17 8 16 12Q15 16 23 17V19H17Q12 19 12 13Q10 19 4 19H.5Z M1 20.5H23V23H1Z',
    'M8 5A3.5 3.5 0 1 1 1 5A3.5 3.5 0 1 1 8 5'),
  '🎾': twoTone(wellness,
    'M5 5Q5 3 7 3Q9 3 9 5V19Q9 21 7 21Q5 21 5 19Z M15 5Q15 3 17 3Q19 3 19 5V19Q19 21 17 21Q15 21 15 19Z M1 7H4V17H1Z M20 7H23V17H20Z',
    'M9 10H15V14H9Z'),
  '🍔': twoTone(diningColors,
    'M1.5 10Q2 2 12 2T22.5 10Z M2 17H22Q22 22 17 22H7Q2 22 2 17',
    'M1 11.5H23V15H16L13 17L9 15H1Z')
};
const fallbackIcon = {angle: 0, layers: [['#181818', 'M12 1A8 8 0 0 0 4 9C4 15 12 23 12 23S20 15 20 9A8 8 0 0 0 12 1ZM15 9A3 3 0 1 1 9 9A3 3 0 1 1 15 9Z']]};
const categorySymbol = category => category.split(/\s/)[0];
const iconFor = symbol => Object.hasOwn(categoryIcons, symbol) ? categoryIcons[symbol] : fallbackIcon;
function categoryIcon(category) {
  const {layers, angle} = iconFor(categorySymbol(category));
  const paths = layers.map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join('');
  return `<svg class="category-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill-rule="evenodd" transform="rotate(${angle} 12 12)">${paths}</g></svg>`;
}
// One shared Canvas; cache vector sprites instead of painting every visible pin.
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
      const p = layer.options.place, mark = marks[p.id] || '';
      const symbol = categorySymbol(p.category), key = symbol + ':' + mark;
      if (!sprites.has(key)) {
        const sprite = document.createElement('canvas');
        sprite.width = sprite.height = 40 * scale;
        const ctx = sprite.getContext('2d');
        ctx.scale(scale, scale);
        ctx.shadowColor = '#18181826'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1;
        ctx.fillStyle = '#fffdf5'; ctx.beginPath(); ctx.arc(20, 20, 16, 0, Math.PI * 2); ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = mark === 'want' ? '#ed7127' : '#18181833';
        ctx.lineWidth = mark === 'want' ? 2 : 1; ctx.stroke();
        const {layers, angle} = iconFor(symbol);
        ctx.translate(20, 20); ctx.scale(20 / 24, 20 / 24);
        if (angle) ctx.rotate(angle * Math.PI / 180);
        ctx.translate(-12, -12);
        for (const [fill, d] of layers) {
          ctx.fillStyle = fill;
          ctx.fill(new Path2D(d), 'evenodd');
        }
        sprites.set(key, sprite);
      }
      this._ctx.save();
      this._ctx.globalAlpha = mark === 'been' ? 0.45 : 1;
      this._ctx.drawImage(sprites.get(key), layer._point.x - 20, layer._point.y - 20, 40, 40);
      this._ctx.restore();
    }
  }))({padding: 0.2});
}
function placePhotos(p) {
  const list = Array.isArray(p.images) && p.images.length ? p.images : (p.image ? [p.image] : []);
  return list.slice(0, 3);
}
function photoCredit(p, index = 0) {
  const credit = p.imageCredits?.[index];
  const primary = index === 0 && !p.imageCredits && p.imageLicense;
  const author = credit?.author || (primary && p.imageSourceAuthor);
  const source = safeLink(credit?.pageUrl || (primary && p.imageReferenceUrl));
  if (!author || !source) return '';
  const license = safeLink(credit?.licenseUrl || (primary && p.imageLicenseUrl));
  const terms = credit?.license || (primary && p.imageLicense);
  const title = index === 0 && p.imageSourceTitle ? ` («${escaped(p.imageSourceTitle)}»)` : '';
  const link = (url, text) => `<a href="${escaped(url)}" target="_blank" rel="noopener noreferrer">${escaped(text)}</a>`;
  const rights = license && terms ? `, ${link(license, terms)}` : '';
  return `<details class="photo-credit" data-credit-index="${index}"${index ? ' hidden' : ''}><summary aria-label="${t('Фото')}">©</summary><span>${t('Фото')}: ${link(source, author)}${title}${rights} · ${t('уменьшено и кадрировано при показе')}</span></details>`;
}
function photoGallery(p, imgClass, lazy = true, waitForCover = false) {
  const photos = placePhotos(p);
  if (!photos.length) return '';
  const name = label(p, 'name');
  const attrs = lazy ? ' loading="lazy" decoding="async"' : '';
  const source = waitForCover ? 'data-src' : 'src';
  if (photos.length === 1) {
    return `<div class="photo-wrap"><img class="${imgClass}" ${source}="${escaped(photos[0])}" alt="${escaped(name)}"${attrs}>${photoCredit(p)}</div>`;
  }
  // List, popup and phone sheet share the same controls for loading slides 2-3 on demand.
  const slides = photos.map((src, i) => {
    const defer = i > 0;
    const srcAttr = `${defer ? 'data-src' : source}="${escaped(src)}"`;
    const loadAttrs = defer ? ' decoding="async" fetchpriority="low"' : attrs;
    return `<img class="${imgClass} carousel-slide" data-slide-index="${i}" ${srcAttr} alt="${escaped(name)} (${i + 1}/${photos.length})"${loadAttrs} draggable="false">`;
  }).join('');
  const dots = photos.map((_, i) => `<button type="button" class="carousel-dot${i === 0 ? ' is-active' : ''}" data-slide="${i}" aria-label="${t('Фото')} ${i + 1}" aria-pressed="${i === 0}"></button>`).join('');
  const arrows = `<button type="button" class="carousel-arrow carousel-prev" data-slide="0" aria-label="${t('Предыдущее фото')}" hidden></button>
    <button type="button" class="carousel-arrow carousel-next" data-slide="1" aria-label="${t('Следующее фото')}"></button>`;
  return `<div class="photo-wrap"><div class="photo-carousel" role="region" aria-roledescription="carousel" aria-label="${escaped(name)}" tabindex="0"><div class="photo-track">${slides}</div>${arrows}<div class="carousel-dots" role="group" aria-label="${t('Фото')}">${dots}</div></div>${photos.map((_, i) => photoCredit(p, i)).join('')}</div>`;
}
// One card body for the list, the map popup and the phone sheet (К1): meta, name, hours and price, texts, sources, actions.
const placeBody = (p, heading, now, onMap) => `${meta(p)}${placeTitle(p, heading)}<div class="facts">${hoursInfo(p, now)}${priceInfo(p)}</div>${details(p)}${similarityReason(p)}${placeSources(p)}${placeActions(p, onMap)}`;
function popup(p) {
  return `${photoGallery(p, 'popup-img', false)}${placeBody(p, `<h2>${escaped(label(p, 'name'))}</h2>`, baliTime(), true)}`;
}
function placeSheetHtml(p, now = baliTime()) {
  return `${photoGallery(p, 'sheet-img', false)}${placeBody(p, `<h2 id="place-sheet-title">${escaped(label(p, 'name'))}</h2>`, now, true)}`;
}
const isMobileSheet = () => typeof matchMedia === 'function' && matchMedia('(max-width:760px)').matches;
let sheetPrevFocus = null;
function setSheetBackgroundInert(inert) {
  for (const el of document.querySelectorAll('header, main, .view-switch, #trip-fab')) {
    el.inert = inert;
    if (inert) el.setAttribute?.('aria-hidden', 'true');
    else el.removeAttribute?.('aria-hidden');
  }
}
function focusableIn(container) {
  const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return [...container.querySelectorAll(selector)].filter(el => {
    if (el.hidden || el.closest('[hidden],dialog:not([open])')) return false;
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
    return !style || (style.display !== 'none' && style.visibility !== 'hidden');
  });
}
function openPlaceSheet(p) {
  const sheet = $('place-sheet'), backdrop = $('place-sheet-backdrop'), body = $('place-sheet-body');
  if (!sheet || !body || !p) return;
  if (sheet.hidden) {
    sheetPrevFocus = document.activeElement instanceof HTMLElement && !sheet.contains(document.activeElement)
      ? document.activeElement
      : null;
  }
  window.baliCard?.(p.id);
  body.innerHTML = placeSheetHtml(p);
  body.scrollTop = 0;
  if (sheet.dataset) sheet.dataset.placeId = p.id;
  if (sheet.style) {sheet.style.transform = ''; sheet.style.transition = '';}
  if (backdrop) backdrop.hidden = false;
  sheet.hidden = false;
  setSheetBackgroundInert(true);
  requestAnimationFrame(() => sheet.classList?.add?.('is-open'));
  sheet.focus?.({preventScroll: true});
}
function closePlaceSheet(clearSelection = true) {
  const sheet = $('place-sheet'), backdrop = $('place-sheet-backdrop');
  if (!sheet || sheet.hidden) return;
  closePlaceOptions(false);
  window.baliCard?.(null);
  sheet.classList?.remove?.('is-open');
  sheet.hidden = true;
  if (sheet.style) {sheet.style.transform = ''; sheet.style.transition = '';}
  if (sheet.dataset) delete sheet.dataset.placeId;
  if (backdrop) backdrop.hidden = true;
  setSheetBackgroundInert(false);
  if (clearSelection && state.selected) {
    state.selected = null;
    document.querySelectorAll('.card.selected').forEach(c => c.classList.remove('selected'));
    if (typeof location !== 'undefined' && typeof history !== 'undefined') {
      const url = new URL(location.href);
      url.searchParams.delete('place');
      history.replaceState(null, '', url);
    }
  }
  const restore = sheetPrevFocus;
  sheetPrevFocus = null;
  if (restore?.isConnected && !restore.closest('#place-sheet')) {
    restore.focus?.({preventScroll: true});
  }
}
const TRIP_STAY_HOURS = {'🍽️ Рестораны': 1.5, '💆 Спа, массаж, бани': 2, '🏖️ Бич-клубы и бассейны': 3, '💧 Водопады': 1.5};
const tripStayHours = p => TRIP_STAY_HOURS[p.category] ?? 1;
const tripDriveMinutes = (fromPoint, toPlace) => Math.round(km(fromPoint, [toPlace.lat, toPlace.lng]) / 20 * 60 + 10);
function saveTrip() {
  if (showcase) return;
  try {if (typeof localStorage !== 'undefined') localStorage.setItem(TRIP_KEY, JSON.stringify(tripIds));} catch {}
}
function tripPlaces(ids = tripIds) {
  return ids.map(id => state.places.find(p => p.id === id && p.lat !== null && p.lng !== null)).filter(Boolean);
}
function orderTripNearestNeighbor(ids = tripIds) {
  const items = tripPlaces(ids);
  if (items.length <= 1) return items.map(p => p.id);
  const remaining = [...items];
  const ordered = [];
  let currentPoint = state.here;
  if (!currentPoint) {
    const first = remaining.shift();
    ordered.push(first);
    currentPoint = [first.lat, first.lng];
  }
  while (remaining.length) {
    let bestIdx = 0, bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = km(currentPoint, [remaining[i].lat, remaining[i].lng]);
      if (d < bestDist) {bestDist = d; bestIdx = i;}
    }
    const [next] = remaining.splice(bestIdx, 1);
    ordered.push(next);
    currentPoint = [next.lat, next.lng];
  }
  return ordered.map(p => p.id);
}
function tripGoogleMapsUrl(stops = tripPlaces()) {
  if (!stops.length) return '#';
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  if (stops.length === 1) {
    url.searchParams.set('destination', `${stops[0].lat},${stops[0].lng}`);
    return url.href;
  }
  url.searchParams.set('origin', `${stops[0].lat},${stops[0].lng}`);
  url.searchParams.set('destination', `${stops[stops.length - 1].lat},${stops[stops.length - 1].lng}`);
  if (stops.length > 2) url.searchParams.set('waypoints', stops.slice(1, -1).map(p => `${p.lat},${p.lng}`).join('|'));
  return url.href;
}
function tripShareUrl() {
  const stops = tripPlaces();
  if (!stops.length) return '';
  const url = new URL(shareBaseUrl());
  if (english) url.searchParams.set('lang', 'en');
  if (preview) url.searchParams.set('tier', document.body.dataset.access);
  url.searchParams.set('trip', stops.map(p => p.id).join(','));
  return url.href;
}
let tripToastTimer;
function showTripMessage(msg) {
  const filterDlg = $('filter-drawer');
  const filterStatus = $('marks-trip-status');
  if (filterDlg?.open && filterStatus) {
    filterStatus.textContent = msg;
    filterStatus.hidden = false;
    return;
  }
  const status = $('trip-status');
  const dlg = $('trip-dialog');
  if (dlg?.open && status) {
    status.textContent = msg;
    status.hidden = false;
    return;
  }
  const toast = $('trip-toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(tripToastTimer);
  tripToastTimer = setTimeout(() => {toast.hidden = true;}, 2400);
}
const tripStopCount = n => english
  ? `${n} ${n === 1 ? 'stop' : 'stops'}`
  : `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'место' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'места' : 'мест'}`;
function renderTripImportBanner() {
  const banner = $('trip-import-banner');
  if (!banner) return;
  const pending = state.pendingTrip;
  if (!pending?.length || showcase) {
    banner.hidden = true;
    banner.innerHTML = '';
    return;
  }
  const msg = english
    ? `Shared trip received (${tripStopCount(pending.length)})`
    : `Получен маршрут из ссылки (${tripStopCount(pending.length)})`;
  banner.innerHTML = `<p>${escaped(msg)}</p><div class="trip-import-banner-actions"><button type="button" class="primary" data-trip-import="replace">${escaped(t('Заменить мой'))}</button><button type="button" data-trip-import="merge">${escaped(t('Объединить'))}</button><button type="button" data-trip-import="keep">${escaped(t('Оставить мой'))}</button></div>`;
  banner.hidden = false;
}
function checkIncomingTrip() {
  const url = new URL(location.href);
  const rawTrip = url.searchParams.get('trip');
  if (rawTrip === null) return;
  url.searchParams.delete('trip');
  history.replaceState(null, '', url);
  if (showcase) return;
  const validIds = [];
  for (const rawId of rawTrip.split(',')) {
    const id = rawId.trim();
    if (id && !validIds.includes(id) && state.places.some(p => p.id === id && p.lat !== null && p.lng !== null)) {
      validIds.push(id);
      if (validIds.length >= MAX_TRIP_STOPS) break;
    }
  }
  if (!validIds.length) return;
  const existingIds = tripPlaces(tripIds).map(p => p.id);
  const identical = existingIds.length === validIds.length && existingIds.every((id, i) => id === validIds[i]);
  if (!existingIds.length || identical) {
    tripIds = validIds;
    saveTrip();
    return;
  }
  state.pendingTrip = validIds;
}
function renderTripDialog() {
  const stopsEl = $('trip-stops'), summaryEl = $('trip-dialog-summary'), gmaps = $('trip-gmaps'), legsEl = $('trip-gmaps-legs');
  if (!stopsEl || !summaryEl || !gmaps) return;
  renderTripImportBanner();
  const stops = tripPlaces();
  const locale = english ? 'en-GB' : 'ru-RU';
  $('trip-dialog').classList.toggle('empty-trip', !stops.length);
  $('trip-browse').hidden = !!stops.length;
  if (!stops.length) {
    summaryEl.textContent = '';
    stopsEl.innerHTML = `<p class="trip-empty">${escaped(t('Добавьте места кнопкой «+ В маршрут» или соберите из «Хочу».'))}</p>`;
    gmaps.href = '#';
    gmaps.setAttribute('aria-disabled', 'true');
    if (legsEl) {legsEl.hidden = true; legsEl.innerHTML = '';}
    if ($('trip-share')) $('trip-share').disabled = true;
    if ($('trip-clear')) $('trip-clear').disabled = true;
    return;
  }
  let totalDriveMin = 0, totalStay = 0;
  stopsEl.innerHTML = stops.map((stop, i) => {
    const driveMin = i === 0 ? (state.here ? tripDriveMinutes(state.here, stop) : 0) : tripDriveMinutes([stops[i - 1].lat, stops[i - 1].lng], stop);
    const stay = tripStayHours(stop);
    totalDriveMin += driveMin;
    totalStay += stay;
    const stayText = `${stay.toLocaleString(locale, {maximumFractionDigits: 1})} ${t('ч на месте')}`;
    const timing = i === 0
      ? (state.here ? `~${driveMin} ${t('мин от вас')} · ${stayText}` : `${t('Старт')} · ${stayText}`)
      : `~${driveMin} ${t('мин в пути')} · ${stayText}`;
    const cat = label(stop, 'category').replace(/^\S+\s+/, '');
    return `<div class="trip-stop" data-trip-id="${escaped(stop.id)}"><span class="trip-stop-num">${i + 1}</span><div class="trip-stop-info"><div class="trip-stop-name">${escaped(label(stop, 'name'))}</div><div class="trip-stop-meta">${escaped(cat)} · ${escaped(stop.district)}</div><div class="trip-stop-timing">${escaped(timing)}</div></div><div class="trip-stop-controls"><button type="button" data-trip-move="-1" data-index="${i}" aria-label="${escaped(t('Вверх'))}"${i === 0 ? ' disabled' : ''}>↑</button><button type="button" data-trip-move="1" data-index="${i}" aria-label="${escaped(t('Вниз'))}"${i === stops.length - 1 ? ' disabled' : ''}>↓</button><button type="button" data-trip-remove="${escaped(stop.id)}" aria-label="${escaped(t('Убрать'))}">×</button></div></div>`;
  }).join('');
  const totalHours = (totalDriveMin / 60) + totalStay;
  const driveSummary = totalDriveMin ? ` · ~${totalDriveMin} ${t('мин в пути')}` : '';
  summaryEl.textContent = `${places(stops.length)}${driveSummary} · ~${totalHours.toLocaleString(locale, {maximumFractionDigits: 1})} ${t('ч всего')}`;
  gmaps.href = tripGoogleMapsUrl(stops);
  gmaps.removeAttribute('aria-disabled');
  if (legsEl) {
    if (stops.length > 5) {
      const leg1Url = tripGoogleMapsUrl(stops.slice(0, 5));
      const leg2Url = tripGoogleMapsUrl(stops.slice(4));
      const legLabel = t('Часть');
      legsEl.innerHTML = `<p class="trip-gmaps-legs-note">${escaped(t('На телефоне Google Maps открывает до 5 точек за раз (3 промежуточные). Откройте по частям:'))}</p><div class="trip-gmaps-legs-links"><a class="trip-gmaps-leg-btn" href="${escaped(leg1Url)}" target="_blank" rel="noopener noreferrer">${escaped(`${legLabel} 1 (1–5)`)}</a><a class="trip-gmaps-leg-btn" href="${escaped(leg2Url)}" target="_blank" rel="noopener noreferrer">${escaped(`${legLabel} 2 (5–${stops.length})`)}</a></div>`;
      legsEl.hidden = false;
    } else {
      legsEl.hidden = true;
      legsEl.innerHTML = '';
    }
  }
  if ($('trip-share')) $('trip-share').disabled = false;
  if ($('trip-clear')) $('trip-clear').disabled = false;
}
function syncTripUI() {
  const validStops = tripPlaces();
  tripIds = validStops.map(p => p.id);
  document.querySelectorAll('[data-trip]').forEach(btn => {
    const active = inTrip(btn.dataset.trip);
    btn.setAttribute('aria-pressed', String(active));
    btn.textContent = t(active ? '✓ В маршруте' : '+ В маршрут');
  });
  const fab = $('trip-fab'), countEl = $('trip-fab-count');
  if (fab && countEl) {
    fab.hidden = showcase;
    countEl.hidden = !validStops.length;
    countEl.textContent = validStops.length ? String(validStops.length) : '';
    $('trip-fab-label').textContent = t(validStops.length ? 'Маршрут дня' : 'Собрать маршрут');
  }
  if ($('trip-dialog')?.open) renderTripDialog();
}
function openTripDialog() {
  const dlg = $('trip-dialog');
  if (!dlg || showcase) return;
  if ($('trip-status')) $('trip-status').hidden = true;
  renderTripDialog();
  if (typeof dlg.showModal === 'function') dlg.showModal();
}
function toggleTripPlace(id) {
  if (showcase) return;
  const p = state.places.find(place => place.id === id && place.lat !== null && place.lng !== null);
  if (!p) return;
  if (tripIds.includes(id)) {
    tripIds = tripIds.filter(item => item !== id);
  } else {
    if (tripIds.length >= MAX_TRIP_STOPS) {
      showTripMessage(t('Максимум 8 мест в маршруте.'));
      return;
    }
    tripIds = orderTripNearestNeighbor([...tripIds, id]);
  }
  saveTrip();
  window.baliEvent?.('trip_edit');
  syncTripUI();
}
function buildTripFromWant(openAfter = false) {
  if (showcase) return;
  const source = state.view === 'trip' ? state.places : state.visible;
  const candidates = source.filter(p => marks[p.id] === 'want' && p.lat !== null && p.lng !== null);
  if (!candidates.length) {
    showTripMessage(t('Нет мест с отметкой «Хочу» в текущем списке.'));
    return;
  }
  const merged = [...tripIds.filter(id => state.places.some(p => p.id === id && p.lat !== null && p.lng !== null))];
  for (const p of candidates) {
    if (merged.length >= MAX_TRIP_STOPS) break;
    if (!merged.includes(p.id)) merged.push(p.id);
  }
  if (merged.length === tripIds.length && tripIds.length >= MAX_TRIP_STOPS) {
    showTripMessage(t('Максимум 8 мест в маршруте.'));
    return;
  }
  if ($('marks-trip-status')) {
    $('marks-trip-status').hidden = true;
    $('marks-trip-status').textContent = '';
  }
  tripIds = orderTripNearestNeighbor(merged);
  saveTrip();
  syncTripUI();
  if (openAfter) {
    if ($('filter-drawer')?.open) $('filter-drawer').close();
    openTripDialog();
  }
}
function cardBody(p, now, waitForCover) {
  const media = photoGallery(p, 'card-photo', true, waitForCover) || `<div class="photo-wrap"><div class="card-photo card-placeholder" aria-hidden="true">${categoryIcon(p.category)}</div></div>`;
  return `<div class="card-top">${media}<div class="card-heading">${placeBody(p, `<h2 class="place-name"><button class="place-button" data-place="${p.id}" type="button">${escaped(label(p, 'name'))}</button></h2>`, now, false)}</div></div>`;
}
// A pending card is an empty placeholder until it nears the screen (see renderList). Its inline
// height keeps placeholders off-screen even before style.css arrives.
function card(p, now, pending = false, waitForCover = false) {
  return `<article class="card${p.id === state.selected ? ' selected' : ''}" id="place-${p.id}" data-id="${p.id}"${pending ? ' style="min-height:290px"' : ''}>${pending ? '' : cardBody(p, now, waitForCover)}</article>`;
}
function fillCard(row, p) {
  if (row.firstChild) return;
  row.innerHTML = cardBody(p, baliTime());
  row.style.minHeight = '';
}
// One grouping for the map, the list, the downloads and the bot (operator 30.11): build.py sets `area` to the nearest
// district from districts.py and orders the places by district. Below the pin zoom the map shows one bubble per
// district, drawn as a map-style caps label over the place count; labels that would overlap on screen merge.
const pinZoom = 15;
const sparseMinZoom = 11;
const sparseViewLimit = 35;
const denseDistrictCount = 26;
// Allow room around both coasts when panning between Penida and Lembongan.
// Use plain coordinates here so the list still loads if Leaflet is unavailable.
const nusaBounds = [[-8.82, 115.40], [-8.64, 115.65]];
const districtZooms = new Map();
function computeDistrictZooms(list) {
  districtZooms.clear();
  const byDistrict = new Map();
  list.forEach(p => {
    if (p.lat === null || !p.district) return;
    let info = byDistrict.get(p.district);
    if (!info) {info = {count: 0, minLat: p.lat, maxLat: p.lat, minLng: p.lng, maxLng: p.lng}; byDistrict.set(p.district, info);}
    info.count++;
    if (p.lat < info.minLat) info.minLat = p.lat;
    if (p.lat > info.maxLat) info.maxLat = p.lat;
    if (p.lng < info.minLng) info.minLng = p.lng;
    if (p.lng > info.maxLng) info.maxLng = p.lng;
  });
  byDistrict.forEach((info, name) => {
    const spreadKm = km([info.minLat, info.minLng], [info.maxLat, info.maxLng]);
    const openZoom = info.count >= denseDistrictCount ? pinZoom
      : spreadKm >= 12 ? 11
      : spreadKm >= 7 || info.count <= 6 ? 12
      : 13;
    districtZooms.set(name, openZoom);
  });
}
const districtOpenZoom = name => districtZooms.get(name) ?? pinZoom;
function sparseViewportOpen(zoom, bounds) {
  if (zoom >= pinZoom) return true;
  if (zoom < sparseMinZoom || !bounds) return false;
  let inView = state.visible.filter(p => p.lat !== null && bounds.contains([p.lat, p.lng]));
  if (!inView.length) {
    if (zoom < 12 || typeof bounds.pad !== 'function') return false;
    const padded = bounds.pad(0.5);
    inView = state.visible.filter(p => p.lat !== null && padded.contains([p.lat, p.lng]));
    if (!inView.length) return false;
  }
  if (inView.length > sparseViewLimit) return false;
  let dense = 0;
  const sparseCounts = new Map();
  for (const p of inView) {
    if (districtOpenZoom(p.district) >= pinZoom) dense++;
    else sparseCounts.set(p.district, (sparseCounts.get(p.district) || 0) + 1);
  }
  if (dense * 3 >= inView.length) return false;
  const entries = [...sparseCounts.entries()];
  // When one sparse district accounts for most visible places, use its zoom.
  // A few points from neighbouring districts should not hide Bedugul or Sidemen.
  const dominant = entries.find(([, count]) => count > inView.length / 2);
  if (dominant) return zoom >= districtOpenZoom(dominant[0]);
  if (dense > 5) return false;
  const major = entries.filter(([, count]) => count >= 2);
  const relevant = major.length ? major : entries;
  if (!relevant.length) return false;
  const requiredZoom = Math.max(...relevant.map(([name]) => districtOpenZoom(name)));
  return zoom >= requiredZoom;
}
function openDistrict(bubble) {
  const name = bubble.names[0], map = state.map;
  if (districtOpenZoom(name) === pinZoom) {
    // Anchor a dense district on a real place, even if its centre is empty.
    const nearest = bubble.places.map(p => L.latLng(p.lat, p.lng)).sort((x, y) => x.distanceTo(bubble.at) - y.distanceTo(bubble.at))[0];
    state.openDistrict = null;
    return map.setView(nearest, pinZoom);
  }
  // Fit the whole district even when neighbouring districts would normally keep the view grouped.
  const bounds = L.latLngBounds(bubble.places.map(p => [p.lat, p.lng]));
  const zoom = Math.min(pinZoom, map.getBoundsZoom(bounds, false, [48, 48]));
  state.openDistrict = {name, bounds, zoom};
  map.setView(bounds.getCenter(), zoom, {animate: false});
}
function drawDistricts(event) {
  const map = state.map, zoom = map.getZoom();
  const bounds = typeof map.getBounds === 'function' ? map.getBounds() : null;
  // Dense hubs open at pinZoom (15); sparse/spread districts open earlier once they dominate a quiet viewport.
  // Keep island pins open down to the two-island overview until panning away or zooming out further.
  const closeUp = zoom >= pinZoom;
  const sparseOpen = !closeUp && sparseViewportOpen(zoom, bounds);
  const inNusa = typeof L.latLngBounds === 'function' && typeof map.getCenter === 'function' && L.latLngBounds(nusaBounds).contains(map.getCenter());
  const keepOpen = state.nusaPins && zoom >= Math.max(11, map.getBoundsZoom(nusaBounds));
  state.nusaPins = (closeUp || sparseOpen || !!keepOpen) && inNusa;
  const pins = !!collection || state.categoryPins || closeUp || sparseOpen || state.nusaPins;
  const focus = state.openDistrict;
  if (focus && (zoom < focus.zoom || !bounds.intersects(focus.bounds))) state.openDistrict = null;
  const expanded = pins ? null : state.openDistrict?.name;
  if (event?.type === 'moveend' && zoom === state.districtZoom && expanded === state.expandedDistrict && pins === map.hasLayer(state.pins)) return;
  state.districtZoom = zoom;
  state.expandedDistrict = expanded;
  state.districts.clearLayers();
  if (pins !== map.hasLayer(state.pins)) pins ? state.pins.addTo(map) : state.pins.remove();
  if (pins) return;
  const groups = new Map();
  state.visible.forEach(p => {if (p.lat === null) return; const name = p.district; if (!groups.has(name)) groups.set(name, {names: [name], places: []}); groups.get(name).places.push(p);});
  // A busy neighbour stays grouped without forcing a tighter zoom on the chosen district.
  if (groups.has(expanded)) {
    for (const p of groups.get(expanded).places) state.districts.addLayer(state.markers.get(p.id));
    groups.delete(expanded);
  }
  // A merged bubble is named after its biggest district; the title lists all of them.
  const text = g => g.names[0];
  // Caps label over its count. Two lines at 1.2 × (11.5 + 12.5) px plus 3 px of clearance.
  const overlap = (a, b) => Math.abs(a.point.x - b.point.x) < (32 + 10 * (text(a).length + text(b).length)) / 2 && Math.abs(a.point.y - b.point.y) < 32;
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
        if (b.names.length === 1) return openDistrict(b);
        state.openDistrict = null;
        const bounds = L.latLngBounds(b.places.map(p => [p.lat, p.lng]));
        map.setView(bounds.getCenter(), Math.min(16, Math.max(map.getBoundsZoom(bounds.pad(0.15)), zoom + 2)));
      }).addTo(state.districts);
  });
}
// No animation: a running zoom animation ends after select() and would override a deep-linked place (phone opens on the map).
function runProgrammaticMove(fn) {
  state.programmaticDepth++;
  try {fn();} finally {state.programmaticDepth--;}
}
function mapBottomPadding(defaultPadding) {
  return isMobileSheet() ? defaultPadding : 88;
}
function fit() {
  const coords = state.visible.filter(p => p.lat !== null).map(p => [p.lat, p.lng]);
  if (state.map && coords.length) {
    runProgrammaticMove(() => state.map.fitBounds(coords, {paddingTopLeft: [55, 55], paddingBottomRight: [55, mapBottomPadding(55)], maxZoom: collection ? 16 : 14, animate: false}));
  }
}
function renderSaved() {
  const saved = state.places.filter(p => ['want', 'been'].includes(marks[p.id]));
  const filter = state.savedFilter || '';
  for (const button of document.querySelectorAll('[data-saved]')) {
    const key = button.dataset.saved;
    const count = key ? saved.filter(p => marks[p.id] === key).length : saved.length;
    button.setAttribute('aria-pressed', String(key === filter));
    button.textContent = t(key === 'want' ? 'Хочу' : key === 'been' ? 'Был' : 'Все') + ' ' + count;
  }
  // Nothing saved: style.css moves «Собрать маршрут» below the empty hint.
  $('saved-panel').classList.toggle('no-saved', !saved.length);
  const shown = saved.filter(p => !filter || marks[p.id] === filter);
  const empty = saved.length ? t('Здесь появятся места с выбранной отметкой.') : t('Сохраните место закладкой или выберите «Был» в меню «Ещё».');
  $('saved-list').innerHTML = shown.length ? shown.map(p => {
    const photo = placePhotos(p)[0];
    const thumb = photo ? `<div class="photo-wrap"><img src="${escaped(photo)}" alt="" loading="lazy">${photoCredit(p)}</div>` : categoryIcon(p.category);
    return `<article class="saved-row">${thumb}<div><p>${escaped(p.district)} · ${escaped(label(p, 'category').replace(/^\S+\s+/, ''))}</p>
      <h3><button class="place-button" type="button" data-saved-place="${escaped(p.id)}">${escaped(label(p, 'name'))}</button></h3>
      <div class="marks">${markButton(p, 'want')}${markButton(p, 'been')}${tripButton(p)}</div></div></article>`;
  }).join('') : `<div class="empty"><p>${empty}</p><button class="pill" data-browse type="button">${t('Выбрать места')}</button></div>`;
}

function showView(name, fitPlaces = true) {
  closePlaceOptions(false);
  const trip = $('trip-dialog');
  if (state.view === 'trip' && name !== 'trip') trip.close();
  if (state.view && state.view !== name) window.baliEvent?.('view_' + name);
  state.view = name;
  const personal = name === 'saved' || name === 'trip';
  document.body.classList.toggle('personal', personal);
  document.body.classList.toggle('list-mode', name === 'list');
  if (name !== 'map') {
    closePlaceSheet(false);
    state.map?.closePopup();
  }
  $('saved-panel').hidden = name !== 'saved';
  if (name === 'saved') renderSaved();
  if (name === 'trip') {
    $('trip-status').hidden = true;
    renderTripDialog();
    // Inside My places, the planner leaves the navigation available. Imports still use a modal.
    if (!trip.open) trip.show();
  }
  for (const button of document.querySelectorAll('.view-switch button')) {
    const active = (name === 'trip' ? 'saved' : name) === button.dataset.view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  if (name === 'map') startBase(state.map);
  if (name === 'map' && state.map) requestAnimationFrame(() => {
    runProgrammaticMove(() => state.map.invalidateSize());
    if (fitPlaces && !state.follow && !state.userViewport && !state.bounds) fit();
  });
}

function navigate(name, place = null) {
  if (showcase && name === 'trip') return;
  if (name === state.view && !place) return;
  const url = new URL(location.href);
  url.searchParams.set('view', name);
  if (place) url.searchParams.set('place', place);
  else url.searchParams.delete('place');
  const previous = {scroll: document.querySelector('.sidebar').scrollTop, savedScroll: $('saved-panel').scrollTop};
  if (state.view === 'map' && state.map) {
    previous.center = state.map.getCenter();
    previous.zoom = state.map.getZoom();
  }
  history.replaceState(previous, '', location.href);
  history.pushState(null, '', url);
  state.selected = null;
  document.querySelectorAll('.card.selected').forEach(c => c.classList.remove('selected'));
  showView(name, !place);
}

function guideView(params) {
  const name = params.get('view');
  if (name === 'saved' || (name === 'trip' && !showcase)) return name;
  return name === 'list' ? 'list' : 'map';
}
function locationStatus(message) {
  $('location-status').hidden = !message;
  $('location-message').textContent = message;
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
  locationStatus(t('Определяю местоположение…'));
  $('locate').setAttribute('aria-busy', 'true');
  state.watch = navigator.geolocation.watchPosition(found, lost, {enableHighAccuracy: true, maximumAge: 10000, timeout: 15000});
  return true;
}
function found({coords}) {
  state.here = [coords.latitude, coords.longitude];
  if (state.map) {
    if (!state.location) state.location = L.circleMarker(state.here, {radius: 9, color: '#fff', weight: 3, fillColor: '#2475db', fillOpacity: 1, interactive: false, className: 'user-location'}).addTo(state.map);
    else state.location.setLatLng(state.here);
    if (state.follow) {state.follow = false; runProgrammaticMove(() => state.map.setView(state.here, 16, {animate: false}));}
  }
  $('locate').classList.add('is-located');
  $('locate').removeAttribute('aria-busy');
  locationStatus('');
  // Re-sort only after a real move, not on every GPS jitter.
  if (!state.sortedAt || km(state.sortedAt, state.here) > 0.2) {state.sortedAt = state.here; renderList();}
  if ($('trip-dialog')?.open) renderTripDialog();
}
function lost(error) {
  stopLocation();
  const message = error.code === 1 ? t('Доступ к местоположению выключен в настройках браузера.') : t('Не удалось определить местоположение.');
  locationStatus(message);
  if ($('sort').value === 'near') {$('sort').value = ''; renderList();}
}
function locate() {
  locationStatus('');
  if (state.location) {runProgrammaticMove(() => state.map.setView(state.location.getLatLng(), 16, {animate: false})); return;}
  state.follow = true;
  watchLocation();
}
function select(id, fromMap = false) {
  const p = state.visible.find(place => place.id === id);
  if (!p) return;
  window.baliEvent?.(fromMap ? 'pin' : 'place', id);
  if (!fromMap && state.view !== 'map' && p.lat !== null) navigate('map', id);
  state.selected = id;
  document.querySelectorAll('.card.selected').forEach(c => c.classList.remove('selected'));
  const element = $('place-' + id);
  if (element) {
    fillCard(element, p);
    element.classList.add('selected');
  }
  const url = new URL(location.href); url.searchParams.set('place', id); history.replaceState(null, '', url);
  if (matchMedia('(min-width:761px)').matches) element?.scrollIntoView({block: 'nearest'});
  if (fromMap) {
    if (isMobileSheet()) openPlaceSheet(p);
    return;
  }
  if (p.lat === null) return;
  // Revealing the map must not start a competing fitBounds animation over this selection.
  const marker = state.markers.get(id);
  if (state.map && marker) requestAnimationFrame(() => {
    if (state.selected !== id || state.view !== 'map') return;
    runProgrammaticMove(() => {
      state.map.invalidateSize?.();
      state.map.setView([p.lat, p.lng], pinZoom, {animate: false});
      if (isMobileSheet()) openPlaceSheet(p);
      else if (state.map.hasLayer(marker)) marker.openPopup();
      else state.pins.zoomToShowLayer(marker, () => marker.openPopup());
    });
  });
}
function setMark(id, mark) {
  if (!state.places.some(p => p.id === id)) return;
  window.baliEvent?.(marks[id] === mark ? 'unmark' : mark, id);
  if (marks[id] === mark) delete marks[id]; else marks[id] = mark;
  try {localStorage.setItem(MARKS_KEY, JSON.stringify(marks));} catch {}
  document.querySelectorAll(`[data-mark][data-id="${id}"]`).forEach(b => b.setAttribute('aria-pressed', String(marks[id] === b.dataset.mark)));
  state.markers.get(id)?.redraw?.();
  updateMarksDialogSummary();
  if (selectedMark()) render();
  if (state.view === 'saved') renderSaved();
}
let listGeneration = 0, pendingCards;
function renderList(now = baliTime(), restoreScroll = false) {
  const sortBy = !state.similar ? $('sort').value : '';
  const shown = sortBy === 'near' && state.here
    ? [...state.visible].sort((a, b) => (a.lat === null) - (b.lat === null) || (a.lat !== null && km(state.here, [a.lat, a.lng]) - km(state.here, [b.lat, b.lng])))
    : sortBy === 'area'
      ? [...state.visible].sort((a, b) => districtRank(a.district) - districtRank(b.district))
      : sortBy === 'bloggers'
        ? [...state.visible].sort((a, b) => b.bloggers.length - a.bloggers.length)
        : state.visible;
  const pins = state.visible.filter(p => p.lat !== null).length;
  $('count').textContent = places(state.visible.length) + (pins < state.visible.length ? `, ${pins} ${t('на карте')}` : '');
  $('filters-done').textContent = t('Показать') + ' ' + places(state.visible.length);
  // Keep the full scroll range and stable IDs, but build only the first screen now and
  // the rest as it nears the viewport: hundreds of cards in the background made phones lag.
  pendingCards?.disconnect();
  pendingCards = null;
  const generation = ++listGeneration;
  // Keep the existing buffer when restoring a nonzero scroll offset on Back.
  // On first load, build two rows in the desktop grid or three cards in one column.
  const mobile = isMobileSheet();
  let batch = !mobile && state.view === 'list' ? 6 : 3;
  if (restoreScroll) batch = 24;
  else if (mobile && state.view === 'map') batch = 0;
  const defer = typeof IntersectionObserver !== 'undefined';
  const cards = $('cards');
  const firstScreen = state.view === 'list' && !restoreScroll && generation === 1 && mobile && defer;
  cards.innerHTML = shown.length ? shown.map((p, i) => card(p, now, defer && i >= batch, firstScreen && i > 0)).join('') : `<div class="empty"><strong>${t('Ничего не нашлось')}</strong>${state.similar ? t('Совпадений по описаниям нет. Выберите другой признак или сбросьте фильтры.') : selectedMark() ? t('Сохраните место закладкой или выберите «Был» в меню «Ещё».') : t('Измените запрос или сбросьте фильтры.')}</div>`;
  if (!shown.length) return;
  if (state.view === 'list' && !restoreScroll) {
    const cover = cards.querySelector('img.card-photo[src]');
    if (cover) {
      cover.fetchPriority = 'high';
      cover.loading = 'eager';
    }
    // On a slow phone three concurrent downloads can triple the wait for the first image.
    // Never hold the next covers behind a stalled request or a scroll.
    if (firstScreen) {
      const sidebar = cards.closest('.sidebar');
      const release = () => {
        clearTimeout(timer);
        sidebar.removeEventListener('scroll', release);
        if (generation !== listGeneration) return;
        for (const img of cards.querySelectorAll('.photo-wrap img[data-src]:first-child')) {
          img.src = img.dataset.src;
          delete img.dataset.src;
        }
      };
      const timer = setTimeout(release, 1200);
      sidebar.addEventListener('scroll', release, {once:true, passive:true});
      if (cover?.decode) cover.decode().then(release, release);
      else release();
    }
  }
  const byId = new Map(shown.map(p => [p.id, p]));
  const hydrate = row => fillCard(row, byId.get(row.dataset.id));
  if (defer) {
    // The margins build the next cards before a fling reaches them: scrollMargin inside the scrolling
    // .sidebar, rootMargin when the page itself scrolls. The sidebar is not the root, because before
    // style.css arrives it does not scroll and would count every card as visible.
    // Eagerly load only their first slide; slides 2-3 load on intentional carousel interaction.
    pendingCards = new IntersectionObserver((entries, observer) => {
      if (generation !== listGeneration) return;
      for (const {target, isIntersecting} of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        hydrate(target);
        const first = target.querySelector('.photo-wrap img[src]');
        if (first) {
          if (state.view === 'list' && target === cards.firstElementChild) first.fetchPriority = 'high';
          first.loading = 'eager';
        }
      }
    }, {rootMargin:'600px 0px', scrollMargin:'600px 0px'});
    for (const row of cards.children) pendingCards.observe(row);
  }
}
// The filter dialog applies changes live.
const picked = id => [...$(id).querySelectorAll('input:checked')].map(box => box.value);
function pick(id, values) {
  $(id).querySelectorAll('input').forEach(box => {box.checked = values.includes(box.value);});
}
const selectedMark = () => picked('mark')[0] || '';
const districtCounts = new Map();
function updateChoices(id, button, limit, expanded, label, query = '') {
  const options = [...$(id).querySelectorAll('input')];
  // Shortlist the most represented districts, keeping their geographic order.
  const shortlist = id === 'area' ? [...options].sort((a, b) => districtCounts.get(b.value) - districtCounts.get(a.value)) : options;
  const featured = new Set(shortlist.slice(0, limit));
  let matches = 0, hidden = 0;
  for (const box of options) {
    const matchesQuery = fold(box.value).includes(query);
    if (matchesQuery) matches++;
    const extra = !featured.has(box) && !box.checked;
    if (extra) hidden++;
    box.parentElement.hidden = query ? !matchesQuery : extra && !expanded;
  }
  button.hidden = Boolean(query) || !hidden;
  button.setAttribute('aria-expanded', String(expanded));
  button.textContent = expanded ? t('Свернуть') : t(label) + ' (' + (id === 'area' ? options.length : hidden) + ')';
  if (id === 'area') $('area-empty').hidden = matches > 0;
}
function showAreas(expanded) {
  updateChoices('area', $('more-areas'), 10, expanded, 'Все районы', fold($('area-search').value.trim()));
}
function showAtmospheres(expanded) {
  updateChoices('atmosphere', $('more-atmospheres'), 8, expanded, 'Ещё');
}
function showBloggers(expanded) {
  if ($('more-bloggers')) updateChoices('blogger', $('more-bloggers'), 10, expanded, 'Ещё');
}
function openFilters() {
  const dialog = $('filter-drawer');
  if ($('marks-trip-status')) {
    $('marks-trip-status').hidden = true;
    $('marks-trip-status').textContent = '';
  }
  $('area-search').value = '';
  showAreas(false);
  showAtmospheres(false);
  showBloggers(false);
  dialog.showModal();
  window.baliEvent?.('filters');
  dialog.querySelector('.filter-options').scrollTop = 0;
}
function categoryLabel(value) {
  const sample = state.places.find(p => p.category === value);
  const text = sample ? label(sample, 'category') : t(value);
  return text.replace(/^\S+\s+/, '');
}
const collectionLabels = {
  breakfast: 'Завтраки в Чангу', matcha: 'Где пить матчу', work: 'Кафе для работы',
  date: 'Ужин вдвоём', family: 'С детьми'
};
function clearFilters() {
  clearTimeout(searchEventTimer);
  $('search').value = '';
  for (const id of ['area', 'category', 'collection', 'blogger', 'price', 'atmosphere']) pick(id, []);
  pick('mark', ['']);
  $('open-now').checked = false;
  state.bounds = null;
}
function resetAll() {
  clearFilters();
  state.similar = null; state.focus = 'all';
  state.userViewport = false;
  render({fit: true});
}
function breakfastMarker(p) {
  // Angle the two neighbouring pins away from each other, keeping both tips on the exact coordinates.
  const at = L.latLng(p.lat, p.lng);
  const near = state.places.find(other => other !== p && at.distanceTo([other.lat, other.lng]) < 80);
  const side = !near ? '' : near.lng < p.lng ? ' east' : ' west';
  const icon = L.divIcon({className: 'breakfast-pin' + side, iconSize: [32, 32],
    iconAnchor: [side === ' east' ? 0 : side ? 32 : 16, side ? 16 : 32], html: categoryIcon(p.category)});
  return L.marker(at, {icon, title: label(p, 'name')});
}
function render(options = {}) {
  clearTimeout(searchTimer);
  const q = $('search').value.trim();
  const words = fold(q).split(/\s+/).filter(Boolean);
  const areas = picked('area'), categories = picked('category');
  const collections = showcase ? [] : picked('collection');
  const bloggers = premium && $('blogger') ? picked('blogger') : [];
  const prices = premium && $('price') ? picked('price') : [];
  const atmospheres = premium && $('atmosphere') ? picked('atmosphere') : [];
  const mark = selectedMark();
  const openNow = !showcase && $('open-now')?.checked;
  const areaKey = areas.join('\0');
  const areaChanged = areaKey !== state.lastAreas;
  state.lastAreas = areaKey;
  const now = baliTime();
  const source = state.places.find(p => p.id === state.similar);
  $('similar-panel').hidden = !source;
  $('similar-close').hidden = !source;
  $('similar-name').textContent = source ? label(source, 'name') : '';
  document.querySelectorAll('[data-focus]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.focus === state.focus)));
  $('sort-option').hidden = Boolean(source);
  const activeFilters = [areas.length, categories.length, collections.length, bloggers.length, prices.length, atmospheres.length, mark, openNow, state.bounds].filter(Boolean).length;
  $('filter-label').textContent = t('Фильтры') + (activeFilters ? ' (' + activeFilters + ')' : '');
  $('all-filters').classList.toggle('has-filters', activeFilters > 0);
  $('sort').disabled = Boolean(source);
  const matches = source ? similarPlaces(source, state.places, state.focus) : [];
  state.matches = new Map(matches.map(match => [match.place.id, match]));
  const candidates = source ? matches.map(match => match.place) : state.places;
  state.visible = candidates.filter(p => (!areas.length || areas.includes(p.district)) && (!categories.length || categories.includes(p.category))
    && (!collections.length || collections.some(key => p.collections?.includes(key)))
    && (!bloggers.length || bloggers.some(name => p.bloggers?.includes(name)))
    && (!prices.length || prices.includes(priceBucket(p)))
    && (!atmospheres.length || atmospheres.some(tag => p.atmosphere?.includes(tag)))
    && (!mark || marks[p.id] === mark)
    && (!openNow || (p.hours && openingStatus(p.hours, now).open))
    && (!state.bounds || (p.lat !== null && state.bounds.contains([p.lat, p.lng])))
    && words.every(word => fold([p.name, p.description, p.recommendation, p.district, p.category, ...['name', 'description', 'recommendation', 'area', 'category'].map(field => label(p, field))].join(' ')).includes(word)));
  // A phone on the map hides the list: paint the pins first and build the list right after that frame.
  if (options.listLater) requestAnimationFrame(() => setTimeout(() => renderList()));
  else renderList(now, options.restoreScroll);
  if (state.map) {
    state.openDistrict = null;
    state.categoryPins = categories.length > 0;
    const wanted = new Set(state.visible.filter(p => p.lat !== null).map(p => p.id));
    const removed = [...state.markers].filter(([id]) => !wanted.has(id));
    state.pins.removeLayers(removed.map(([, marker]) => marker));
    removed.forEach(([id]) => state.markers.delete(id));
    const added = [];
    state.visible.filter(p => p.lat !== null && !state.markers.has(p.id)).forEach(p => {
      let marker = state.markerCache.get(p.id);
      if (!marker) {
        marker = (collection ? breakfastMarker(p) : state.emojiCanvas.marker(p)).bindTooltip(escaped(label(p, 'name'))).bindPopup(layer => {
          // Build on open to use current marks, distance and map dimensions.
          layer.getPopup().options.autoPanPaddingBottomRight = [5, mapBottomPadding(5)];
          layer.getPopup().options.maxHeight = Math.max(80, state.map.getSize().y - 100);
          return popup(p);
        }, {maxWidth: 340, offset: [0, -16]});
        const origOpenPopup = marker.openPopup?.bind(marker);
        if (origOpenPopup) {
          marker.openPopup = function (...args) {
            if (isMobileSheet()) {openPlaceSheet(p); return this;}
            return origOpenPopup(...args);
          };
        }
        marker.on('popupopen', () => window.baliCard?.(p.id));
        marker.on('popupclose', () => window.baliCard?.(null));
        marker.on('click', () => select(p.id, true));
        state.markerCache.set(p.id, marker);
      }
      state.markers.set(p.id, marker);
      added.push(marker);
    });
    state.pins.addLayers(added);
    if (options.fit || (areaChanged && areas.length > 0 && !state.bounds)) {
      if (options.fit) state.userViewport = false;
      fit();
    }
    drawDistricts();
  }
  const url = new URL(location.href);
  for (const [key, values] of [['area', areas.map(canonicalArea)], ['type', categories], ['collection', collections], ['blogger', bloggers], ['price', prices], ['atmosphere', atmospheres]]) {url.searchParams.delete(key); values.forEach(value => url.searchParams.append(key, value));}
  for (const [key, value] of [['mark', mark], ['q', $('search').value], ['open', openNow ? '1' : ''], ['similar', state.similar || ''], ['focus', state.similar && state.focus !== 'all' ? state.focus : '']]) {if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);}
  if (state.bounds) {
    const b = state.bounds;
    url.searchParams.set('bounds', [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map(n => n.toFixed(4)).join(','));
  } else url.searchParams.delete('bounds');
  if (!state.visible.some(p => p.id === state.selected)) {state.selected = null; url.searchParams.delete('place');}
  history.replaceState(null, '', url);
}
// Only bounded diagnostic codes leave the browser; Telegram credentials stay on the server.
function reportMapProblem(provider, code) {
  // Synthetic runs block tile hosts. Keep diagnostics and recovery, but don't
  // consume the shared Telegram cooldown for real visitors.
  if (navigator.webdriver) return;
  const endpoint = document.querySelector('meta[name="bali-map-alert"]')?.content;
  if (!endpoint) return;
  fetch(endpoint, {method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
    headers: {'Content-Type': 'text/plain'}, body: JSON.stringify({provider, code})}).catch(() => {});
}
function monitorMapTiles(gl) {
  let errors = [], reportedAt = -Infinity;
  gl.on('error', event => {
    const now = Date.now();
    errors = errors.filter(at => now - at < 30000); errors.push(now);
    if (errors.length < 3 || now - reportedAt < 900000) return;
    reportedAt = now;
    const error = event.error, status = Number(error?.status);
    const code = !navigator.onLine ? 'offline' : status >= 400 && status <= 599 ? 'http-' + status
      : /webgl|context/i.test(error?.message || '') ? 'webgl'
      : /network|fetch|load|ajax/i.test(error?.message || '') ? 'network' : 'unknown';
    reportMapProblem('vector', code);
    window.baliEvent?.('vector_' + code);
  });
  gl.on('idle', () => {errors = [];});
}

// Leaflet can display and operate the pins while the vector renderer downloads.
// A list-only visit does not need the renderer, its stylesheet or background tiles.
const mapVendor = collection ? '/vendor/' : 'vendor/';
let baseStarted = false;
function startBase(map) {
  if (baseStarted || !map) return;
  baseStarted = true;
  if (!document.createElement || !window.WebGLRenderingContext) return window.baliEvent?.('no_webgl');
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = mapVendor + 'maplibre-gl.css';
  document.head.append(css);
  const scripts = ['maplibre-gl', 'leaflet-maplibre-gl'].map(name => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = mapVendor + name + '.js';
    script.async = false;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  }));
  // A slow download must not permanently disable the base layer.
  const timer = setTimeout(() => window.baliEvent?.('base_timeout'), 5000);
  Promise.all(scripts).then(() => {
    clearTimeout(timer);
    installBase(map);
  }, () => {
    clearTimeout(timer);
    window.baliEvent?.('base_script');
  });
}

// OpenFreeMap sits behind Cloudflare, which Russian networks block without a VPN.
// On our own domain its requests go through our server (/ofm/, see deploy/baliplaces.caddy).
// There is no raster fallback: the free OSM tile server forbids commercial sites.
// Without WebGL the pins and cards still work on a plain background.
const OFM = 'https://tiles.openfreemap.org/';
function ofmRequest(url) {
  return /(^|\.)baliplaces\.ru$/.test(location.hostname) && url.startsWith(OFM)
    ? {url: location.origin + '/ofm/' + url.slice(OFM.length)} : {url};
}
function installBase(map) {
  if (typeof L.maplibreGL !== 'function' || typeof maplibregl === 'undefined') return window.baliEvent?.('base_missing');
  try {
    if (!document.createElement('canvas').getContext('webgl')) return window.baliEvent?.('no_webgl');
    const vector = L.maplibreGL({style:mapVendor + 'map-style.json', transformRequest:ofmRequest,
      attribution:'<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'});
    vector.addTo(map);
    const gl = vector.getMaplibreMap();
    monitorMapTiles(gl);
    let received = false, timer;
    gl.on('sourcedata', event => {
      if (received || event.sourceId !== 'openmaptiles' || !event.tile || event.tile.state !== 'loaded') return;
      received = true;
      clearTimeout(timer);
      window.baliEvent?.('vector_ok');
    });
    // Diagnostics only: a slow base map is reported, the renderer keeps trying.
    function checkTiles() {
      if (received) return;
      if (!navigator.onLine) window.addEventListener('online', checkTiles, {once:true});
      else if (document.hidden) document.addEventListener('visibilitychange', checkTiles, {once:true});
      else window.baliEvent?.('vector_timeout');
    }
    timer = setTimeout(checkTiles, 9000);
  } catch {
    window.baliEvent?.('gl_error');
  }
}

function restoreFilters(params) {
  $('search').value = params.get('q') || '';
  const openOption = $('open-option'), openFilter = $('open-now');
  if (openOption && openFilter && !showcase) {
    openOption.hidden = !state.places.some(p => p.hours && Object.keys(p.hours).length);
    openFilter.checked = !openOption.hidden && params.get('open') === '1';
  }
  pick('area', params.getAll('area').map(displayArea)); pick('category', params.getAll('type'));
  if ($('price')) pick('price', premium ? params.getAll('price') : []);
  if ($('atmosphere')) pick('atmosphere', premium ? params.getAll('atmosphere') : []);
  pick('collection', showcase ? [] : params.getAll('collection'));
  if ($('blogger')) pick('blogger', premium ? params.getAll('blogger') : []);
  const savedMark = params.get('mark');
  pick('mark', [['want', 'been'].includes(savedMark) ? savedMark : '']);
  const similar = premium && state.places.find(p => p.id === params.get('similar') && dining(p));
  state.similar = similar?.id || null;
  state.focus = ['all', ...Object.keys(similarityTraits)].includes(params.get('focus')) ? params.get('focus') : 'all';
  state.bounds = null;
  // Existing shared links can still carry an area filter, removable via its chip.
  const rawBounds = params.get('bounds');
  if (rawBounds && typeof L !== 'undefined' && typeof L.latLngBounds === 'function') {
    const nums = rawBounds.split(',').map(Number);
    if (nums.length === 4 && nums.every(Number.isFinite)) {
      state.bounds = L.latLngBounds([nums[0], nums[1]], [nums[2], nums[3]]);
    }
  }
}

// The paid datasets pack full weeks Monday first, or one value for all seven days.
// Partial weeks and older offline copies already have named days.
function unpackPlace(p) {
  if (Array.isArray(p.hours)) {
    const week = p.hours;
    p.hours = Object.fromEntries(weekdays.map((day, i) => [day, week.length === 1 ? week[0] : week[i]]));
  }
  if (p.googlePriceSourceUrl === true) p.googlePriceSourceUrl = p.mapUrl;
  if (!p.image && p.images?.length) p.image = p.images[0];
}

async function start() {
  // The server has resolved the delivery. Keep its code out of shared URLs and reloads.
  if (breakfast || collection === 'dinner') {
    const url = new URL(location.href);
    const dmSource = breakfast ? 'ig_breakfast__dm' : 'ig_dinner__uluwatu';
    if (url.searchParams.get('src') === dmSource && url.searchParams.has('d')) {
      url.searchParams.delete('d');
      history.replaceState(history.state, '', url);
    }
  }
  window.baliEvent?.('app');
  applyTelegramSource();
  const files = english ? ['places.json', 'places.en.json'] : ['places.json'];
  const [response, localized] = await (window.guideData ||
    Promise.all(files.map(file => fetch(datasetPath + file + (window.guideVersions?.[file] || '')))));
  delete window.guideData;
  if (!response.ok) throw new Error(t('Не удалось загрузить подборку'));
  const data = await response.json(); state.places = data.places;
  window.baliEvent?.('data');
  state.lockedPlaces = showcase ? data.lockedPlaces || [] : [];
  if (showcase) {
    $('saved-transfer').hidden = true;
    const guideStatus = {
      breakfast: '9 мест для завтрака в Чангу. Серые точки — на полной карте.',
      dinner: '9 мест для ужина в Улувату. Серые точки — на полной карте.'
    }[collection];
    $('showcase-status').textContent = guideStatus ? t(guideStatus)
      : collection ? places(state.places.length) + t(' из подборки. Серые точки — на полной карте.')
      : t('Открыто ') + places(state.places.length) + t(' из ') + (state.places.length + state.lockedPlaces.length) + t('. Серые точки — в обоих тарифах. Поиск и фильтры — по открытым местам.');
  } else {
    if ($('marks-transfer')) $('marks-transfer').hidden = false;
    if ($('marks-to-trip')) $('marks-to-trip').hidden = false;
    if ($('footer-marks-transfer')) $('footer-marks-transfer').hidden = false;
    updateMarksDialogSummary();
  }
  if ($('recover')) $('recover').hidden = !(showcase && $('plans'));
  if ($('premium-teaser')) $('premium-teaser').hidden = !standardTier;
  const siteAccount = !showcase && !preview && document.body.dataset?.site === '1';
  if ($('telegram-link')) {
    $('telegram-link').hidden = !siteAccount;
    if (siteAccount && $('telegram-link-btn')) {
      $('telegram-link-btn').textContent = t(premium ? 'Подключить консьержа' : 'Подключить Telegram');
    }
  }
  if (english) {
    if (!localized.ok) throw new Error('Could not load English translations');
    translations = await localized.json();
    if (!showcase && !preview && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(worker => worker.active?.postMessage({english: true})).catch(() => {});
    }
  }
  state.youtubeChannels = premium && data.youtubeChannels && typeof data.youtubeChannels === 'object' ? data.youtubeChannels : {};
  state.instagramAuthors = premium && data.instagramAuthors && typeof data.instagramAuthors === 'object' ? data.instagramAuthors : {};
  // Keep the area filter options in canonical geographic district order.
  const bloggerCounts = new Map();
  const atmosphereCounts = new Map();
  state.places.forEach(p => {
    unpackPlace(p);
    p.district = label(p, 'area');
    districtCounts.set(p.district, (districtCounts.get(p.district) || 0) + 1);
    p.bloggers = placeBloggers(p);
    p.bloggers.forEach(name => bloggerCounts.set(name, (bloggerCounts.get(name) || 0) + 1));
    if (premium && Array.isArray(p.atmosphere)) {
      p.atmosphere.forEach(tag => atmosphereCounts.set(tag, (atmosphereCounts.get(tag) || 0) + 1));
    }
  });
  computeDistrictZooms(state.places);
  const bloggers = [...bloggerCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name);
  const atmospheres = [...atmosphereCounts.entries()].sort((a, b) => b[1] - a[1] || t(a[0]).localeCompare(t(b[0]))).map(([tag]) => tag);
  // «16.12.2026» or «16/12/2026», as toLocaleDateString would print, without loading date-format data at startup.
  $('updated').textContent = t('Обновлено ') + data.updated.split('-').reverse().join(english ? '/' : '.');
  function boxes(id, items) {
    $(id).querySelector('.pick-list').innerHTML = items.map(([value, text, count]) => {
      let content = escaped(text);
      if (id === 'category') content = categoryIcon(value) + ' ' + content;
      if (id === 'collection') content += ' <small>' + count + '</small>';
      if (id === 'blogger') content += ' <small>' + bloggerCounts.get(value) + '</small>';
      if (id === 'price') {
        content = content.replace(/^(\$+) \((.+)\)$/, '<strong>$1</strong>$2');
      }
      return `<label><input type="checkbox" value="${escaped(value)}"> ${content}</label>`;
    }).join('');
  }
  if (!showcase) {
    const options = Object.entries(collectionLabels).map(([key, title]) =>
      [key, t(title), state.places.filter(p => p.collections?.includes(key)).length]
    ).filter(([, , count]) => count);
    $('collection-option').hidden = !options.length;
    boxes('collection', options);
  }
  boxes('area', [...new Set(state.places.map(p => p.district).filter(Boolean))].sort((a, b) => districtRank(a) - districtRank(b)).map(name => [name, name]));
  boxes('category', [...new Set(state.places.map(p => p.category))].map(value => [value, categoryLabel(value)]));
  if ($('price-option') && $('price')) {
    const availablePrices = PRICE_TIERS.filter(([tier]) => premium && state.places.some(p => priceBucket(p) === tier));
    $('price-option').hidden = !availablePrices.length;
    if (availablePrices.length) boxes('price', availablePrices.map(([tier, lbl]) => [tier, t(lbl)]));
  }
  if ($('atmosphere-option') && $('atmosphere')) {
    $('atmosphere-option').hidden = !atmospheres.length;
    if (atmospheres.length) boxes('atmosphere', atmospheres.map(tag => [tag, t(tag)]));
  }
  if ($('blogger-option') && $('blogger')) {
    $('blogger-option').hidden = !bloggers.length;
    if (bloggers.length) boxes('blogger', bloggers.map(name => [name, bloggerLabel(name)]));
  }
  // Without Premium every card has zero bloggers, so the order would change nothing.
  if (!bloggers.length) $('sort').querySelector('option[value="bloggers"]')?.remove();
  const params = new URLSearchParams(location.search); const savedPlace = params.get('place');
  if (typeof L !== 'undefined') {
    state.map = L.map('map', {zoomControl: false, scrollWheelZoom: true, maxZoom: 19}).setView([-8.52, 115.18], 10);
    // Map credit: no Leaflet flag; the sources stay (OSM/OpenMapTiles require them) but fold into an «i» that opens on tap.
    const credit = state.map.attributionControl.setPrefix(false).getContainer();
    credit.classList.add('folded');
    credit.addEventListener('click', event => {if (!event.target.closest('a')) credit.classList.toggle('folded'); else if (credit.classList.contains('folded')) {event.preventDefault(); credit.classList.remove('folded');}});
    L.control.zoom({position: 'topright', zoomInTitle: t('Приблизить'), zoomOutTitle: t('Отдалить')}).addTo(state.map);
    if (savedPlace || guideView(params) === 'map') startBase(state.map);
    state.emojiCanvas = emojiRenderer();
    // Markercluster culls offscreen pins. Only drawDistricts decides when to group them.
    state.pins = L.markerClusterGroup(collection && !breakfast ? {
      // Island-wide guides: pins closer than a finger merge into a numbered pin that zooms in on tap.
      animate: false, maxClusterRadius: 36, showCoverageOnHover: false, chunkedLoading: true,
      iconCreateFunction: cluster => L.divIcon({className: 'breakfast-pin guide-cluster', iconSize: [32, 32], html: '<b>' + cluster.getChildCount() + '</b>'}),
    } : {animate: false, disableClusteringAtZoom: 1, chunkedLoading: true});
    state.districts = L.layerGroup().addTo(state.map);
    state.map.on('autopanstart', () => {state.autoPanning = true;});
    if (window.baliEvent) {
      // Ignore recentering after a search, a marker selection or a popup.
      let zoom = state.map.getZoom(), gesture = 0, last = -Infinity;
      const activity = code => {
        if (performance.now() - last < 700) return;
        last = performance.now();
        window.baliEvent(code);
      };
      const container = state.map.getContainer();
      for (const type of ['wheel', 'dblclick', 'keydown', 'touchmove', 'click']) {
        container.addEventListener(type, event => {
          if (type === 'click' && !event.target.closest('.leaflet-control-zoom')) return;
          if (type === 'touchmove' && event.touches.length < 2) return;
          if (type === 'keydown' && !['+', '-', '='].includes(event.key)) return;
          gesture = performance.now() + 1200;
        }, {capture: true, passive: true});
      }
      state.map.on('zoomend', () => {
        const next = state.map.getZoom();
        if (gesture > performance.now() && next !== zoom && !state.programmaticDepth && !state.programmaticMoves)
          activity(next > zoom ? 'zoom_in' : 'zoom_out');
        zoom = next;
        gesture = 0;
      });
      state.map.on('dragend', () => activity('pan'));
    }
    state.map.on('dragstart', () => {
      state.programmaticMoves = 0;
      state.autoPanning = false;
      state.userViewport = true;
    });
    state.map.on('movestart', () => {
      if (state.programmaticDepth > 0) state.programmaticMoves++;
    });
    state.map.on('moveend', event => {
      drawDistricts(event);
      if (state.programmaticMoves > 0) {state.programmaticMoves--; return;}
      if (state.programmaticDepth > 0) return;
      if (state.autoPanning) {state.autoPanning = false; return;}
      state.userViewport = true;
    });
    state.map.on('click', () => {if (isMobileSheet()) closePlaceSheet();});
    state.map.getContainer?.()?.addEventListener('wheel', () => {state.autoPanning = false;}, {passive: true});
    // An opened list (sources, week hours) grows the popup upwards past the map top: shift the map down to show it whole.
    state.map.getContainer?.()?.addEventListener('toggle', event => {
      const popup = event.target.open && event.target.closest?.('.leaflet-popup');
      if (!popup) return;
      const over = popup.getBoundingClientRect().top - state.map.getContainer().getBoundingClientRect().top - 10;
      if (over < 0) runProgrammaticMove(() => state.map.panBy([0, over]));
    }, true);
    // Interactive showcase dots open a teaser with a link to the plans or the bot on static previews.
    // A second canvas above these dots would steal clicks from them.
    const dots = state.emojiCanvas;
    L.layerGroup(state.lockedPlaces.map(p => {
      const dot = L.circleMarker([p.lat, p.lng], {renderer: dots, radius: collection ? 5 : 4, color: '#777', weight: 1, fillColor: '#999', fillOpacity: 0.65, interactive: true});
      dot.bindPopup?.(layer => {
        layer.getPopup().options.autoPanPaddingBottomRight = [5, mapBottomPadding(5)];
        window.baliEvent?.('locked');
        return lockedPopup(p);
      }, {maxWidth: 260});
      return dot;
    })).addTo(state.map);
    new ResizeObserver(() => runProgrammaticMove(() => state.map.invalidateSize())).observe($('map-panel'));
  } else {window.baliEvent?.('library_error'); reportMapProblem('library', 'unavailable');}
  checkIncomingMarks();
  checkIncomingTrip();
  if (!showcase) syncTripUI();
  restoreFilters(params);
  document.body.classList?.add('catalog');
  const initialView = savedPlace ? 'map' : guideView(params);
  state.view = 'map';
  if (initialView !== 'map') showView(initialView);
  const hasSavedPlace = savedPlace && state.places.some(p => p.id === savedPlace);
  render({fit: !hasSavedPlace && !state.bounds, listLater: initialView === 'map' && !hasSavedPlace && isMobileSheet()});
  if (state.bounds && state.map) {
    runProgrammaticMove(() => state.map.fitBounds(state.bounds, {animate: false}));
  }
  if (hasSavedPlace) select(savedPlace);
  if (!showcase && state.pendingTrip && initialView !== 'trip') openTripDialog();
}
let searchEventTimer;
$('search').addEventListener('input', () => {
  clearTimeout(searchTimer);
  clearTimeout(searchEventTimer);
  searchTimer = setTimeout(clearSimilar, 160);
  searchEventTimer = setTimeout(() => {
    window.baliEvent?.($('search').value.trim() ? 'search' : 'search_clear');
    if (!state.visible.length) window.baliEvent?.('empty');
  }, 650);
});
$('area')?.addEventListener('change', () => {state.bounds = null; render({fit: true});});
for (const id of ['category', 'collection', 'blogger', 'price', 'atmosphere']) $(id)?.addEventListener('change', () => render());
$('mark').addEventListener('change', render);
$('open-now')?.addEventListener('change', render);
$('sort').addEventListener('change', () => {if ($('sort').value === 'near' && !watchLocation()) $('sort').value = ''; renderList(); document.querySelector('.sidebar').scrollTop = 0;});
// For an area or category, reference a catalogue item with that value.
// Never forward the input value itself.
for (const id of ['area', 'category', 'collection', 'blogger', 'price', 'atmosphere', 'mark', 'open-now']) {
  $(id)?.addEventListener('change', event => {
    const field = id === 'area' ? 'district' : id === 'category' ? 'category' : null;
    const example = field && event.target.checked && state.places.find(p => p[field] === event.target.value);
    window.baliEvent?.('filter_' + id, example?.id);
    if (!state.visible.length) window.baliEvent?.('empty');
  });
}
$('sort').addEventListener('change', () => window.baliEvent?.('sort'));
$('filter-drawer').addEventListener('close', () => window.baliEvent?.('filters_close'));
// List: scrolling down hides the header (body.compact-top) and leaves the search row;
// scrolling up 40px or reaching the top brings it back.
// The class survives a trip to the map, so Back returns to the same layout and scroll.
{
  const list = document.querySelector('.sidebar');
  let lastY = 0, upward = 0, quietUntil = 0;
  list.addEventListener('scroll', () => {
    const y = list.scrollTop, dy = y - lastY, now = performance.now();
    lastY = y;
    if (now < quietUntil || !document.body.classList.contains('list-mode')) return; // the fold itself can shift the scroll
    const compact = document.body.classList.contains('compact-top');
    let next = compact;
    if (dy > 0) {upward = 0; if (y > 80) next = true;}
    else if ((upward -= dy) > 40 || y <= 0) next = false;
    if (next === compact) return;
    document.body.classList.toggle('compact-top', next);
    upward = 0;
    quietUntil = now + 350;
  }, {passive: true});
}
function eventPlace(element) {
  return element.closest('[data-place-id]')?.dataset.placeId || element.closest('.card')?.dataset.id
    || element.closest('.leaflet-popup')?.querySelector('[data-place-options]')?.dataset.placeOptions;
}
if (window.baliEvent) {
  const actions = [
    ['#plans,.locked-cta', 'plans'], ['#telegram,.bot-link', 'telegram'],
    ['.place-more', 'more'], ['[data-similar]', 'similar'],
    ['.place-actions a,.options-links a,.source-link', 'external']
  ];
  document.addEventListener('click', event => {
    const action = actions.find(([selector]) => event.target.closest(selector));
    if (!action) return;
    let code = action[1];
    if (code === 'external') {
      const link = event.target.closest('a');
      const label = link.textContent.trim();
      if (link.closest('.options-links')) {
        code = label === t('Меню') ? 'menu' : label === t('Маршрут') ? 'directions' : 'booking';
      } else if (label === 'Google Maps') code = 'maps';
      else if (label === 'Instagram' || link.dataset.kind === 'instagram') code = 'instagram';
      else if (!link.classList.contains('source-link')) code = 'website';
    }
    const detail = ['plans', 'telegram'].includes(code) ? undefined : eventPlace(event.target);
    window.baliEvent(code, detail);
  }, true);
}
// A single reusable modal keeps long action lists clear of the scrolling Leaflet popup and mobile sheet.
document.addEventListener('click', event => {
  const more = event.target.closest('.place-more');
  if (more) {
    openPlaceOptions(more);
    return;
  }
  const menu = event.target.closest('.place-options');
  if (!menu || event.target.closest('[data-copy-link]')) return;
  if (event.target === menu) {
    const r = menu.getBoundingClientRect();
    if (event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom) return;
  } else if (!event.target.closest('button,a')) return;
  const shiftsFocus = Boolean(event.target.closest('[data-jump],[data-similar]'));
  closePlaceOptions(!shiftsFocus);
}, true);
$('cards').addEventListener('click', event => {const button = event.target.closest('[data-place]'); if (button) select(button.dataset.place);});
document.addEventListener('click', event => {const button = event.target.closest('[data-jump]'); if (button) select(button.dataset.jump);});
document.addEventListener('click', event => {
  const summary = event.target.closest('.hours-week > summary');
  if (summary) populateHoursWeek(summary.parentElement);
});
document.addEventListener('toggle', event => {
  const details = event.target;
  if (details?.open && details.classList?.contains?.('hours-week')) populateHoursWeek(details);
}, true);
$('similar-focus').addEventListener('click', event => {
  const button = event.target.closest('[data-focus]');
  if (button) {state.focus = button.dataset.focus; render();}
});
$('all-filters').addEventListener('click', openFilters);
$('area-search').addEventListener('input', () => showAreas($('more-areas').getAttribute('aria-expanded') === 'true'));
$('more-areas').addEventListener('click', event => showAreas(event.currentTarget.getAttribute('aria-expanded') !== 'true'));
$('more-atmospheres').addEventListener('click', event => showAtmospheres(event.currentTarget.getAttribute('aria-expanded') !== 'true'));
$('more-bloggers').addEventListener('click', event => showBloggers(event.currentTarget.getAttribute('aria-expanded') !== 'true'));
$('reset').addEventListener('click', () => {
  window.baliEvent?.('reset');
  resetAll();
  $('area-search').value = '';
  showAreas(false);
  showAtmospheres(false);
  showBloggers(false);
  $('filter-drawer').querySelector('.filter-options').scrollTop = 0;
});
$('filters-done').addEventListener('click', () => {
  window.baliEvent?.('apply');
  $('filter-drawer').close();
  document.querySelector('.sidebar').scrollTop = 0;
});
$('filters-close-x').addEventListener('click', () => $('filter-drawer').close());
$('filter-drawer').addEventListener('click', event => {
  if (event.target === event.currentTarget) event.currentTarget.close();
});
$('location-close').addEventListener('click', () => locationStatus(''));
$('similar-close').addEventListener('click', () => {clearSimilar(); $('search').focus();});
document.addEventListener('click', event => {const button = event.target.closest('[data-similar]'); if (button) chooseSimilar(button.dataset.similar);});
// Mark buttons and copy-link buttons sit in cards and in map popups.
document.addEventListener('click', event => {const button = event.target.closest('[data-mark]'); if (button) setMark(button.dataset.id, button.dataset.mark);});
document.addEventListener('click', event => {const button = event.target.closest('[data-copy-link]'); if (button) copyPlaceLink(button.dataset.copyLink, button);});
function openMarksDialog() {
  const dlg = $('marks-dialog');
  if (!dlg || showcase) return;
  updateMarksDialogSummary();
  if ($('marks-import-status')) $('marks-import-status').hidden = true;
  if ($('marks-import-input')) $('marks-import-input').value = '';
  if (typeof dlg.showModal === 'function') dlg.showModal();
}
$('marks-transfer')?.addEventListener('click', openMarksDialog);
$('footer-marks-transfer')?.addEventListener('click', openMarksDialog);
$('marks-dialog-close')?.addEventListener('click', () => $('marks-dialog')?.close());
$('marks-dialog')?.addEventListener('click', event => {if (event.target === $('marks-dialog')) $('marks-dialog').close();});
$('marks-copy-link')?.addEventListener('click', async () => {
  const url = marksShareUrl();
  if (!url) return;
  if (await copyText(url) && $('marks-import-status')) {
    $('marks-import-status').textContent = t('Скопировано');
    $('marks-import-status').hidden = false;
  }
});
$('marks-copy-json')?.addEventListener('click', async () => {
  if (!Object.keys(marks).length) return;
  if (await copyText(exportMarksJson()) && $('marks-import-status')) {
    $('marks-import-status').textContent = t('Скопировано');
    $('marks-import-status').hidden = false;
  }
});
for (const [btnId, mode] of [['marks-import-merge', 'merge'], ['marks-import-replace', 'replace']]) {
  $(btnId)?.addEventListener('click', () => {
    const parsed = parseMarksInput($('marks-import-input')?.value || '');
    const status = $('marks-import-status');
    if (!parsed) {
      if (status) {status.textContent = t('Ничего не найдено для импорта.'); status.hidden = false;}
      return;
    }
    const count = applyImportedMarks(parsed.map, mode);
    if (status) {
      let message = mode === 'merge' && count === 0
        ? t('Новых отметок не добавлено: все уже сохранены.')
        : t('Импортировано отметок: ') + count;
      if (parsed.skipped) message += ' ' + t('Пропущено неизвестных или некорректных записей: ') + parsed.skipped + '.';
      status.textContent = message;
      status.hidden = false;
    }
    if ($('marks-import-input')) $('marks-import-input').value = '';
  });
}
$('marks-import-banner')?.addEventListener('click', event => {
  const btn = event.target.closest('[data-import-banner]');
  if (!btn) return;
  const action = btn.dataset.importBanner;
  if (action === 'merge' || action === 'replace') applyImportedMarks(state.pendingMarks?.map, action);
  state.pendingMarks = null;
  renderMarksImportBanner();
});
$('telegram-link-btn')?.addEventListener('click', async () => {
  const btn = $('telegram-link-btn');
  const status = $('telegram-link-status');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  if (status) status.hidden = true;
  try {
    const response = await fetch('/telegram/link', {method: 'POST', credentials: 'same-origin'});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    if (typeof data?.url === 'string' && data.url) {
      const opened = window.open(data.url);
      if (!opened) location.href = data.url;
    } else {
      throw new Error('Missing URL');
    }
  } catch {
    if (status) {
      status.textContent = t('Не удалось создать ссылку. Попробуйте позже.');
      status.hidden = false;
    }
  } finally {
    btn.disabled = false;
  }
});
const viewSwitch = document.querySelector('.view-switch');
viewSwitch.append($('telegram'));
viewSwitch.addEventListener('click', event => {
  const button = event.target.closest('[data-view]');
  if (button && state.view) navigate(button.dataset.view);
});
$('saved-filter').addEventListener('click', event => {
  const button = event.target.closest('[data-saved]');
  if (!button) return;
  state.savedFilter = button.dataset.saved;
  renderSaved();
});
$('trip-fab').addEventListener('click', () => navigate('trip'));
$('saved-transfer').addEventListener('click', openMarksDialog);
$('saved-list').addEventListener('click', event => {
  if (event.target.closest('[data-browse]')) navigate('list');
  const button = event.target.closest('[data-saved-place]');
  if (!button) return;
  const id = button.dataset.savedPlace;
  navigate('map', id);
  if (!state.visible.some(p => p.id === id)) resetAll();
  select(id);
});
$('trip-browse').addEventListener('click', () => {
  if (state.view !== 'trip') $('trip-dialog').close();
  navigate('list');
});
addEventListener('popstate', event => {
  if (!state.view) return;
  window.baliEvent?.('history');
  const params = new URLSearchParams(location.search);
  closePlaceOptions(false);
  closePlaceSheet(false);
  state.map?.closePopup();
  state.selected = null;
  restoreFilters(params);
  showView(guideView(params), false);
  render({restoreScroll: event.state?.scroll});
  if (params.get('place')) select(params.get('place'));
  else if (event.state?.center && state.map) {
    runProgrammaticMove(() => {
      state.map.invalidateSize();
      state.map.setView(event.state.center, event.state.zoom, {animate: false});
    });
  }
  if (event.state) {
    history.replaceState(event.state, '', location.href);
    document.querySelector('.sidebar').scrollTop = event.state.scroll;
    $('saved-panel').scrollTop = event.state.savedScroll;
  }
});
$('locate').addEventListener('click', locate);
addEventListener('pagehide', stopLocation);
if ('serviceWorker' in navigator && (!showcase || preview)) navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).catch(() => {});
// Mobile bottom sheet controls, swipe-down dismiss, and Day Trip Planner events.
$('place-sheet-close')?.addEventListener('click', () => closePlaceSheet());
$('place-sheet-backdrop')?.addEventListener('click', () => closePlaceSheet());
if (typeof matchMedia === 'function') {
  const mobileQuery = matchMedia('(max-width:760px)');
  mobileQuery.addEventListener?.('change', event => {
    if (!event.matches) {
      const id = $('place-sheet')?.dataset.placeId;
      closePlaceSheet(false);
      if (id) state.markers.get(id)?.openPopup();
    } else if (state.selected && state.markers.get(state.selected)?.isPopupOpen?.()) {
      const p = state.places.find(place => place.id === state.selected);
      state.markers.get(state.selected).closePopup();
      if (p) openPlaceSheet(p);
    }
  });
}
(() => {
  const sheet = $('place-sheet'), body = $('place-sheet-body');
  if (!sheet || !body) return;
  let drag = null;
  sheet.addEventListener('touchstart', event => {
    if (event.touches.length !== 1 || sheet.hidden || event.target.closest('.place-options')) return;
    const onGrab = Boolean(event.target.closest('.place-sheet-grab'));
    if (!onGrab && (body.scrollTop > 0 || event.target.closest('.photo-track'))) return;
    const touch = event.touches[0];
    drag = {startX: touch.clientX, startY: touch.clientY, dy: 0, locked: onGrab};
  }, {passive: true});
  sheet.addEventListener('touchmove', event => {
    if (!drag || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = touch.clientX - drag.startX;
    const dy = touch.clientY - drag.startY;
    if (!drag.locked) {
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 6) {drag = null; return;}
      if (dy > 6) drag.locked = true;
      else return;
    }
    if (dy <= 0) {drag.dy = 0; sheet.style.transform = ''; return;}
    drag.dy = dy;
    sheet.style.transition = 'none';
    sheet.style.transform = `translateY(${dy}px)`;
  }, {passive: true});
  const finishSheetDrag = () => {
    if (!drag) return;
    const shouldClose = drag.dy > 80;
    drag = null;
    sheet.style.transition = '';
    if (shouldClose) closePlaceSheet();
    else sheet.style.transform = '';
  };
  sheet.addEventListener('touchend', finishSheetDrag, {passive: true});
  sheet.addEventListener('touchcancel', finishSheetDrag, {passive: true});
})();
document.addEventListener('keydown', event => {
  const sheet = $('place-sheet');
  if (!sheet || sheet.hidden || document.querySelector('dialog[open]')) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closePlaceSheet();
    return;
  }
  if (event.key === 'Tab') {
    const items = focusableIn(sheet);
    if (!items.length) {
      event.preventDefault();
      sheet.focus?.({preventScroll: true});
      return;
    }
    const first = items[0], last = items[items.length - 1];
    const active = document.activeElement;
    if (active === sheet || !sheet.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus({preventScroll: true});
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus({preventScroll: true});
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus({preventScroll: true});
    }
  }
});
document.addEventListener('click', event => {
  const btn = event.target.closest('[data-trip]');
  if (btn) toggleTripPlace(btn.dataset.trip);
});
$('trip-import-banner')?.addEventListener('click', event => {
  const btn = event.target.closest('[data-trip-import]');
  if (!btn || !state.pendingTrip) return;
  const action = btn.dataset.tripImport;
  if (action === 'replace') {
    tripIds = [...state.pendingTrip];
    state.pendingTrip = null;
    saveTrip();
    syncTripUI();
    renderTripDialog();
  } else if (action === 'merge') {
    const merged = [];
    for (const id of [...tripIds, ...state.pendingTrip]) {
      if (!merged.includes(id) && state.places.some(p => p.id === id && p.lat !== null && p.lng !== null)) {
        merged.push(id);
        if (merged.length >= MAX_TRIP_STOPS) break;
      }
    }
    tripIds = merged;
    state.pendingTrip = null;
    saveTrip();
    syncTripUI();
    renderTripDialog();
  } else if (action === 'keep') {
    state.pendingTrip = null;
    renderTripDialog();
  }
});
$('marks-to-trip')?.addEventListener('click', () => buildTripFromWant(true));
$('trip-from-want')?.addEventListener('click', () => buildTripFromWant(false));
$('trip-dialog-close')?.addEventListener('click', () => $('trip-dialog')?.close());
$('trip-dialog')?.addEventListener('click', event => {if (event.target === $('trip-dialog') && state.view !== 'trip') $('trip-dialog').close();});
$('trip-clear')?.addEventListener('click', () => {
  tripIds = [];
  saveTrip();
  syncTripUI();
});
$('trip-share')?.addEventListener('click', async () => {
  const url = tripShareUrl();
  if (!url) return;
  if (await copyText(url) && $('trip-status')) {
    $('trip-status').textContent = t('Скопировано');
    $('trip-status').hidden = false;
  }
});
$('trip-stops')?.addEventListener('click', event => {
  const move = event.target.closest('[data-trip-move]');
  if (move) {
    const idx = Number(move.dataset.index), delta = Number(move.dataset.tripMove), next = idx + delta;
    if (idx >= 0 && next >= 0 && next < tripIds.length) {
      [tripIds[idx], tripIds[next]] = [tripIds[next], tripIds[idx]];
      saveTrip();
      syncTripUI();
    }
    return;
  }
  const remove = event.target.closest('[data-trip-remove]');
  if (remove) {
    tripIds = tripIds.filter(id => id !== remove.dataset.tripRemove);
    saveTrip();
    syncTripUI();
  }
});
// Instagram-like photo carousel: scroll-snap swipe, dots, navigation buttons, keyboard and mouse drag.
function loadCarouselSlides(carousel, priorityIndex = null) {
  if (!carousel) return;
  const slides = carousel.querySelectorAll('.carousel-slide[data-src]');
  if (!slides.length) return;
  const activate = img => {
    const src = img.dataset.src;
    if (!src) return;
    img.loading = 'eager';
    if (priorityIndex !== null && Number(img.dataset.slideIndex) === priorityIndex) {
      img.removeAttribute('fetchpriority');
    }
    img.src = src;
    delete img.dataset.src;
  };
  if (priorityIndex !== null) {
    const priority = carousel.querySelector(`.carousel-slide[data-src][data-slide-index="${priorityIndex}"]`);
    if (priority) activate(priority);
  }
  for (const img of slides) activate(img);
}
let hoverCarousel = null, hoverCarouselTimer = null, lastHoverPointer = null;
function cancelCarouselHover() {
  if (hoverCarouselTimer) {clearTimeout(hoverCarouselTimer); hoverCarouselTimer = null;}
  hoverCarousel = null;
}
function syncCarouselControls(track) {
  const carousel = track?.closest('.photo-carousel');
  if (!carousel) return;
  const dots = [...carousel.querySelectorAll('.carousel-dot')];
  const width = track.clientWidth;
  if (!dots.length || !width) return;
  const index = Math.max(0, Math.min(dots.length - 1, Math.round(track.scrollLeft / width)));
  dots.forEach((dot, i) => {
    const active = i === index;
    dot.classList.toggle('is-active', active);
    dot.setAttribute('aria-pressed', String(active));
  });
  for (const credit of carousel.parentElement.querySelectorAll('.photo-credit')) {
    credit.hidden = Number(credit.dataset.creditIndex) !== index;
    if (credit.hidden) credit.open = false;
  }
  const prev = carousel.querySelector('.carousel-prev');
  const next = carousel.querySelector('.carousel-next');
  prev.dataset.slide = index - 1;
  next.dataset.slide = index + 1;
  prev.hidden = index === 0;
  next.hidden = index === dots.length - 1;
  if ((prev.hidden && document.activeElement === prev) || (next.hidden && document.activeElement === next)) {
    carousel.focus({preventScroll: true});
  }
}
function goCarouselSlide(carousel, index) {
  const track = carousel?.querySelector('.photo-track');
  if (!track) return;
  const target = Math.max(0, Math.min(track.children.length - 1, index));
  if (target > 0) loadCarouselSlides(carousel, target);
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  track.scrollTo({left: target * track.clientWidth, behavior});
}
document.addEventListener('scroll', event => {
  if (event.target?.classList?.contains('photo-track')) {
    if (event.target.scrollLeft > 0) {
      const width = event.target.clientWidth;
      const index = width ? Math.max(1, Math.round(event.target.scrollLeft / width)) : 1;
      loadCarouselSlides(event.target.closest('.photo-carousel'), index);
    }
    const track = event.target;
    clearTimeout(track.photoTimer);
    track.photoTimer = setTimeout(() => {
      const index = Math.round(track.scrollLeft / (track.clientWidth || 1));
      if (index !== (track.photoIndex || 0)) window.baliEvent?.('photo', eventPlace(track));
      track.photoIndex = index;
    }, 250);
    syncCarouselControls(track);
    return;
  }
  cancelCarouselHover();
}, true);
document.addEventListener('wheel', cancelCarouselHover, {passive: true});
document.addEventListener('click', event => {
  const control = event.target.closest('.carousel-dot, .carousel-arrow');
  if (!control) return;
  event.stopPropagation();
  goCarouselSlide(control.closest('.photo-carousel'), Number(control.dataset.slide));
});
document.addEventListener('focusin', event => {
  const carousel = event.target.closest?.('.photo-carousel');
  if (!carousel) return;
  if (event.target.matches?.(':focus-visible') || event.target.closest('.carousel-arrow, .carousel-dot')) {
    loadCarouselSlides(carousel, 1);
  }
});
document.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  const carousel = document.activeElement?.closest?.('.photo-carousel');
  if (!carousel) return;
  const track = carousel.querySelector('.photo-track');
  const width = track?.clientWidth || 0;
  if (!width) return;
  event.preventDefault();
  const current = Math.round(track.scrollLeft / width);
  goCarouselSlide(carousel, current + (event.key === 'ArrowRight' ? 1 : -1));
});
// Prevent Leaflet from panning the map when swiping a popup carousel, and support desktop mouse drag.
let dragCarousel = null, touchCarousel = null;
document.addEventListener('touchstart', event => {
  if (event.target.closest('.leaflet-popup-content .photo-carousel, .place-sheet .photo-carousel')) event.stopPropagation();
  const track = event.target.closest('.photo-track');
  if (!track || event.touches.length !== 1) {touchCarousel = null; return;}
  const touch = event.touches[0];
  touchCarousel = {track, startX: touch.clientX, startY: touch.clientY};
}, {passive: true});
document.addEventListener('touchmove', event => {
  if (!touchCarousel || event.touches.length !== 1) return;
  const touch = event.touches[0];
  const dx = Math.abs(touch.clientX - touchCarousel.startX);
  const dy = Math.abs(touch.clientY - touchCarousel.startY);
  if (dx > 8 && dx > dy) {
    loadCarouselSlides(touchCarousel.track.closest('.photo-carousel'), 1);
    touchCarousel = null;
  } else if (dy > 8 && dy >= dx) {
    touchCarousel = null;
  }
}, {passive: true});
const endTouchCarousel = () => {touchCarousel = null;};
document.addEventListener('touchend', endTouchCarousel, {passive: true});
document.addEventListener('touchcancel', endTouchCarousel, {passive: true});
document.addEventListener('pointerdown', event => {
  const track = event.target.closest('.photo-track');
  if (!track) return;
  if (track.closest('.leaflet-popup-content, .place-sheet')) event.stopPropagation();
  if (event.pointerType !== 'mouse' || event.button !== 0) return;
  dragCarousel = {track, startX: event.clientX, startScroll: track.scrollLeft, moved: false};
  track.style.scrollSnapType = 'none';
});
document.addEventListener('pointermove', event => {
  if (dragCarousel) {
    const dx = event.clientX - dragCarousel.startX;
    if (Math.abs(dx) > 4) {
      if (!dragCarousel.moved) loadCarouselSlides(dragCarousel.track.closest('.photo-carousel'), 1);
      dragCarousel.moved = true;
    }
    dragCarousel.track.scrollLeft = dragCarousel.startScroll - dx;
    return;
  }
  if (event.pointerType !== 'mouse') return;
  if (lastHoverPointer && lastHoverPointer.x === event.clientX && lastHoverPointer.y === event.clientY) return;
  lastHoverPointer = {x: event.clientX, y: event.clientY};
  const carousel = event.target.closest?.('.photo-carousel');
  if (!carousel || !carousel.querySelector('.carousel-slide[data-src]')) {
    if (hoverCarousel && hoverCarousel !== carousel) cancelCarouselHover();
    return;
  }
  if (carousel === hoverCarousel) return;
  cancelCarouselHover();
  hoverCarousel = carousel;
  hoverCarouselTimer = setTimeout(() => {
    const target = hoverCarousel;
    cancelCarouselHover();
    loadCarouselSlides(target, 1);
  }, 120);
});
document.addEventListener('pointerout', event => {
  if (hoverCarousel && !hoverCarousel.contains(event.relatedTarget)) cancelCarouselHover();
});
function endCarouselDrag() {
  if (!dragCarousel) return;
  const {track, moved} = dragCarousel;
  dragCarousel = null;
  track.style.scrollSnapType = '';
  if (moved && track.clientWidth) {
    const index = Math.round(track.scrollLeft / track.clientWidth);
    goCarouselSlide(track.closest('.photo-carousel'), index);
  }
}
document.addEventListener('pointerup', endCarouselDrag);
document.addEventListener('pointercancel', endCarouselDrag);
start().then(() => window.guideProgress?.('ready')).catch(error => {
  window.guideProgress?.('error');
  $('count').textContent = t('Ошибка загрузки');
  $('cards').innerHTML = `<div class="empty"><strong>${escaped(error.message)}</strong>${t('Обновите страницу.')}</div>`;
});
