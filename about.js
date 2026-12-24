// Loaded on the first About visit. All copy and icons are static, with no user HTML.
const features = [
  {
    path: 'M21 10c0 6-9 12-9 12S3 16 3 10a9 9 0 1 1 18 0 M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    ru: [
      "Посмотреть, что рядом",
      "Карта, список и сортировка по расстоянию",
      "Выберите район и категорию или включите «Ближе ко мне». В карточке найдёте фото, описание, советы и ссылку на Google Maps. Для мест с известным расписанием есть фильтр «Открыто сейчас». Карта доступна на русском и английском."
    ],
    en: [
      "See what’s nearby",
      "Map, list and distance sorting",
      "Pick a district and category or choose “Nearest to me”. Each place has photos, a description, tips and a Google Maps link. Filter by “Open now” where hours are available. The map is available in English and Russian."
    ]
  },
  {
    path: 'M3 5h8m4 0h6M3 12h2m4 0h12M3 19h12m4 0h2M15 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M9 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M19 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    ru: [
      "Выбрать место по теме",
      "Завтраки, матча, работа, свидания и отдых с детьми",
      "Откройте подборку и уточните район. В Премиуме есть фильтры по цене и атмосфере и поиск похожих кафе и ресторанов."
    ],
    en: [
      "Find a place by theme",
      "Breakfast, matcha, remote work, dates and family outings",
      "Choose a collection and narrow it down by district. With Premium, filter by price and atmosphere or find similar cafés and restaurants."
    ]
  },
  {
    path: 'M12 21 3.8 12.6C-1 7 6 0 12 6.5 18 0 25 7 20.2 12.6Z',
    ru: [
      "Сохранить свои места",
      "Отметки «Хочу» и «Был»",
      "Все отметки попадают в «Мои места» в этом браузере. В платных тарифах их можно перенести на другое устройство с помощью ссылки или кода или отправить друзьям по ссылке."
    ],
    en: [
      "Save your places",
      "“Want to go” and “Visited”",
      "Find your picks in My places on this browser. Both paid plans let you move them between devices using a link or code or share them with friends via a link."
    ]
  },
  {
    path: 'M9 19h8a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h8M9 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    ru: [
      "Собрать маршрут на день",
      "До 8 остановок и маршрут в Google Maps",
      "Добавьте места вручную или из списка «Хочу». Карта предложит порядок остановок и покажет примерное время в пути. Готовым маршрутом можно поделиться по ссылке."
    ],
    en: [
      "Plan a day out",
      "Up to 8 stops with Google Maps directions",
      "Add stops by hand or from your “Want to go” list. The map suggests an order and estimates travel time. Send the route to a friend with a link."
    ]
  },
  {
    path: 'M3 5l6-3 6 3 6-3v10M3 5v16l6-3 3 1M9 2v16M15 5v5M18 14v8m-4-4 4 4 4-4',
    ru: [
      "Открыть карту без интернета",
      "Загрузите нужные районы до поездки",
      "Пока есть интернет, откройте карту и просмотрите нужные районы. Для новых данных и внешних ссылок понадобится сеть. В Премиуме карту также можно скачать в формате KML для сервиса «Google Мои карты»."
    ],
    en: [
      "Use the map offline",
      "Load the areas you need before you travel",
      "Open the map and explore the areas you need while online. Updates and external links require a connection. Premium also includes a KML download for Google My Maps."
    ]
  },
  {
    path: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM10 8l6 4-6 4Z',
    ru: [
      "Найти место из влога",
      "Поиск по блогерам и ссылки на YouTube и Instagram",
      "В Премиуме у каждого места есть ссылка на влог, рилс или пост. Выберите любимых авторов, чтобы найти места из их видео и сравнить впечатления."
    ],
    en: [
      "Find a place from a vlog",
      "Filter by creator and open YouTube and Instagram links",
      "Every place in Premium links to the original vlog, reel or post. Choose your favourite creators to find places from their videos and compare their impressions."
    ]
  },
  {
    path: 'M21 12a9 9 0 0 1-9 9c-1.6 0-3-.3-4.3-1L3 21l1-4.7A9 9 0 1 1 21 12ZM8 10h8m-8 4h5',
    ru: [
      "Попросить ИИ-консьержа о помощи",
      "Маршруты и проверка свободных столиков в Telegram",
      "Напишите, где вы остановились и что любите. Например, «Хочу позавтракать в Убуде и успеть к водопаду до обеда». Консьерж предложит маршрут. В Премиуме он также проверит свободные столики, если ресторан показывает доступное время в Google Maps."
    ],
    en: [
      "Ask the AI concierge",
      "Itineraries and table availability in Telegram",
      "Share your location and preferences. Try “I’d like breakfast in Ubud and a waterfall visit before lunch.” The concierge will suggest a route. With Premium, the concierge can also check for free tables when a restaurant lists available times on Google Maps."
    ]
  }
];

function comparison(t, count, prices) {
  const yes = `<svg viewBox="0 0 24 24" role="img" aria-label="${t('Да', 'Yes')}"><path d="m5 12 5 5L20 6" stroke-width="2.4"/></svg>`;
  const no = `<span aria-label="${t('Нет', 'No')}">—</span>`;
  const rows = [
    [t('Места на карте', 'Places on the map'), count, count],
    [t('Подборки и фильтр «Открыто сейчас»', 'Collections and “Open now”'), yes, yes],
    [t('Маршрут дня и обмен отметками', 'Day planner and sharing saved places'), yes, yes],
    [t('Доступ офлайн', 'Offline access'), yes, yes],
    [t('Маршруты от ИИ-консьержа в Telegram', 'AI concierge itineraries in Telegram'), t('1 пробный', '1 trial'), t('До 20 в день', 'Up to 20 a day')],
    [t('Цены и фильтр по атмосфере', 'Price and atmosphere filters'), no, yes],
    [t('Поиск похожих кафе и ресторанов', 'Similar cafés and restaurants'), no, yes],
    [t('Ссылка на влог, рилс или пост у каждого места', 'Original vlog, reel or post for every place'), no, yes],
    [t('Фильтр по блогерам и мнения авторов', 'Creator filter and reviews'), no, yes],
    [t('Проверка свободных столиков', 'Table availability'), no, yes],
    [t('Экспорт KML', 'KML download'), no, yes]
  ];
  return `<table aria-label="${t('Сравнение тарифов', 'Plan comparison')}">
    <thead><tr>
      <th scope="col">${t('Разовая<br>оплата', 'One-time<br>payment')}</th>
      <th scope="col">${t('Обычный', 'Standard')}<strong>${prices.standard} ₽</strong></th>
      <th scope="col">${t('Премиум', 'Premium')}<strong>${prices.premium} ₽</strong></th>
    </tr></thead>
    <tbody>${rows.map(([name, standard, premium]) =>
      `<tr><th scope="row">${name}</th><td>${standard}</td><td>${premium}</td></tr>`).join('')}</tbody>
  </table>`;
}

function content(lang, count, prices) {
  const t = (ru, en) => lang === 'en' ? en : ru;
  const items = features.map(item => {
    const [title, subtitle, description] = item[lang];
    return `<details>
      <summary><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${item.path}"/></svg>
        <span>${title}<small>${subtitle}</small></span></summary>
      <p>${description}</p>
    </details>`;
  }).join('');
  return `<style>
    #about .lead{margin:10px 0 16px;color:var(--dim);font-size:15px;text-wrap:pretty}
    #about .about-section{padding-top:23px;border-top:1px solid var(--line)}
    #about summary small{display:block;color:var(--dim);font-size:14px;font-weight:400;margin-top:3px;line-height:1.35}
    #about .about-features summary{align-items:flex-start;padding-block:14px;font-size:16px}
    #about .about-features summary svg{margin-top:2px}
    #about .about-features summary:after{top:22px}
    #about .about-features details p{padding-left:34px}
    #about .jump{gap:9px;font-weight:600;min-height:44px;margin-top:10px}
    #about .jump svg{width:18px}
    #about .free{margin:16px 0;font-size:15px}
    #about table{width:100%;border-spacing:0;font:14px/1.3 'Inter Tight',Arial,sans-serif;color:inherit;text-align:center;table-layout:fixed;font-variant-numeric:tabular-nums}
    #about td,#about th{border-bottom:1px solid var(--line);padding:10px 2px;overflow-wrap:break-word}
    #about thead th{font-weight:600;vertical-align:bottom;background:var(--paper);position:sticky;top:0;z-index:1}
    #about thead strong{display:block;font:700 21px/1.5 'Inter Tight',Arial,sans-serif;letter-spacing:-.04em}
    #about th:first-child{text-align:left;width:44%;font-weight:480;padding-left:0}
    #about tr>:last-child{background:#f3efe6}
    #about thead th:last-child{border-radius:10px 10px 0 0}
    #about td svg{vertical-align:middle;color:var(--ink)}
    #about .note{font-size:14px;color:var(--dim);margin:14px 0}
    #about .lead b{color:var(--ink)}
    @media(max-width:385px){#about table{font-size:13px}}
    @media(max-width:385px){#about thead strong{font-size:19px}}
    @media(max-width:385px){#about th:first-child{width:42%}}
    @media(max-width:330px){#about table{font-size:12px}}
  </style>
  <div class="about-section about-features">
    <h3>${t('Что умеет карта', 'What you can do')}</h3>
    <p class="lead">${t('Выберите задачу, чтобы узнать подробности.', 'Choose a task to learn more.')}</p>
    ${items}
    <button class="jump">${t('Сравнить тарифы', 'Compare plans')}
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v17m-7-7 7 7 7-7"/></svg>
    </button>
  </div>
  <div class="about-section about-plans">
    <h3>${t('Какой тариф выбрать?', 'Which plan is right for you?')}</h3>
    <p class="free">${t(
      '<strong>Бесплатно открыты 17 мест.</strong> Попробуйте поиск, посмотрите фото и советы, сохраните место в «Хочу» и откройте маршрут в Google Maps.',
      '<strong>Explore 17 places for free.</strong> Search, see photos and tips, mark a place as “Want to go” and get directions in Google Maps.')}</p>
    <p class="lead">${t(
      '<b>Обычный</b> подойдёт, если вы сами планируете день. <b>Премиум</b> нужен, если хотите поручить маршрут консьержу, сравнить цены и найти места из любимых влогов.',
      '<b>Standard</b> is for planning your own day. Choose <b>Premium</b> for concierge itineraries, price comparisons and places from your favourite vlogs.')}</p>
    ${comparison(t, count, prices)}
    <p class="free">${t(
      'Оба тарифа включают обновления и доступ с 10 устройств. Оплата разовая, без подписки.',
      'Both plans include updates and access on 10 devices. Pay once, with no subscription.')}</p>
    <p class="free">${t(
      `Можно начать с Обычного и позже доплатить <b>${prices.upgrade} ₽</b> за Премиум.`,
      `Start with Standard and upgrade to Premium later for <b>${prices.upgrade} ₽</b>.`)}</p>
    <p class="note">${t(
      'ИИ-консьерж в Telegram бесплатно составит один маршрут на аккаунт. Попробовать можно до покупки или на тарифе «Обычный».',
      'The AI concierge in Telegram offers one free itinerary per account. Use it before buying or on the Standard plan.')}</p>
    <p class="note">${t(
      'Цены указываем, когда их можно подтвердить по меню или данным Google Maps. Консьерж проверяет свободные столики, если ресторан показывает доступное время в Google Maps.',
      'We show prices when we can verify them on a menu or Google Maps. The concierge can check table availability when a restaurant lists available times on Google Maps.')}</p>
  </div>`;
}

export function prepareAbout(dialog) {
  const lang = document.documentElement.lang === 'en' ? 'en' : 'ru';
  const story = dialog.querySelector('.story');
  const more = dialog.querySelector('.about-more');
  const tabs = [...dialog.querySelectorAll('.about-nav button')];
  const map = dialog.querySelector('.about-actions .map');
  const checkout = dialog.querySelector('.about-checkout');
  const tier = document.body.dataset.access;
  const paid = tier === 'standard' || tier === 'premium';
  if (more.lang !== lang) {
    const total = parseInt(dialog.querySelector('#place-count').textContent, 10);
    more.innerHTML = content(lang, total, dialog.dataset);
    more.lang = lang;
  }
  const blocks = [dialog.querySelector('article'), more.querySelector('.about-features'), more.querySelector('.about-plans')];
  const offset = block => block.getBoundingClientRect().top - story.getBoundingClientRect().top;
  function sync() {
    const index = offset(blocks[2]) <= 12 ? 2 : offset(blocks[1]) <= 12 ? 1 : 0;
    tabs.forEach((tab, i) => {
      if (i === index) tab.setAttribute('aria-current', 'location');
      else tab.removeAttribute('aria-current');
    });
    const offer = index === 2 && !paid;
    checkout.hidden = !offer;
    map.hidden = offer;
  }
  function jump(index) {
    story.scrollTop += offset(blocks[index]);
    sync();
  }
  if (!paid) {
    // Reuse the site's attributed checkout link. The static showcase has no checkout of its own.
    const plans = document.getElementById('plans') || document.querySelector('#guide')?.content.querySelector('#plans');
    checkout.href = plans?.href || 'https://baliplaces.ru/checkout';
  }
  tabs.forEach((tab, index) => {
    tab.disabled = false;
    tab.onclick = () => jump(index);
  });
  more.querySelector('.jump').onclick = () => {
    jump(2);
    tabs[2].focus({preventScroll:true});
  };
  story.onscroll = sync;
  sync();
}
