'use strict';

const byId = id => document.getElementById(id);
const province = byId('province');
const search = byId('search');
const filters = byId('filters');
const results = byId('results');
const showMore = byId('show-more');
const pageSize = 6;
const languageKey = 'clyk.web.language';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const languageOptions = [...document.querySelectorAll('[data-language]')];
const languagePanel = document.querySelector('.language-panel');
const navPanel = document.querySelector('.nav-panel');
const compactNav = matchMedia('(max-width: 860px)');
const copy = [];
for (const attribute of ['text', 'aria-label', 'alt', 'placeholder', 'content']) {
  const selector = attribute === 'text' ? 'data-copy' : 'data-copy-' + attribute;
  for (const element of document.querySelectorAll('[' + selector + ']')) {
    const key = element.getAttribute(selector);
    const original = attribute === 'text' ? element.textContent : element.getAttribute(attribute);
    copy.push({element, attribute, original, translated: englishCopy[key]});
  }
}
let language = 'es';
try {
  if (localStorage.getItem(languageKey) === 'en') language = 'en';
} catch {}
const say = (spanish, english) => language === 'en' ? english : spanish;
const numberLocale = () => say('es-PA', 'en-US');
const money = price => new Intl.NumberFormat(numberLocale(), {style: 'currency', currency: 'USD'}).format(price);
const serviceCopy = service => language === 'en' ? englishServices[service.id] : [service.name, service.title, service.detail];
const panamaDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Panama', year: 'numeric', month: '2-digit', day: '2-digit',
});
const formatDate = value => new Intl.DateTimeFormat(numberLocale(), {dateStyle: 'medium', timeZone: 'America/Panama'}).format(value);
const normalize = text => text.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu, '');
const provinces = [...new Set(merchantCatalog.map(([name]) => name))];
const serviceByKey = new Map(demoServices.map(service => [service.key, service]));
const categories = [{id: 'all', name: 'Todos'}, ...serviceTypes];

let category = 'all';
let limit = pageSize;
let toastTimer;
let nearbyDistances;
let visitorLocation;
let locationMessage = null;
let locationRequest = 0;
let requestingLocation = false;
const locateButtons = [...document.querySelectorAll('[data-locate]')];
const manualLocation = byId('manual-location');
const geoMessages = {
  pending: ['Esperando tu ubicación…', 'Waiting for your location…'],
  unavailable: ['La ubicación no está disponible. Puedes elegir una provincia.', 'Location is unavailable. You can choose a province.'],
  imprecise: ['La ubicación es demasiado imprecisa. Puedes elegir una provincia.', 'Your location is too imprecise. You can choose a province.'],
  denied: ['El navegador no dio acceso a tu ubicación. Puedes elegir una provincia o revisar los permisos.', 'Your browser did not allow location access. Choose a province or check your permissions.'],
  failed: ['No pudimos obtener tu ubicación. Intenta de nuevo o elige una provincia.', 'We could not get your location. Try again or choose a province.'],
  nearby: ['Mostrando opciones a un máximo de 20 km en línea recta.', 'Showing options within 20 km as the crow flies.'],
  manual: ['Elige una provincia para ver sus servicios.', 'Choose a province to see its services.'],
};

function renderLocation() {
  if (locationMessage) byId('location-status').textContent = say(...geoMessages[locationMessage]);
  province.disabled = Boolean(nearbyDistances);
  manualLocation.hidden = !(requestingLocation || nearbyDistances);
  for (const button of locateButtons) button.disabled = requestingLocation;
}

function publishVisitorLocation(location) {
  visitorLocation = location;
  document.dispatchEvent(new Event('clyk:location'));
}

function finishLocation(status) {
  requestingLocation = false;
  locationMessage = status;
  renderLocation();
  applyFilters();
}

async function requestLocation({scroll = false} = {}) {
  if (requestingLocation) return;
  if (scroll) byId('servicios').scrollIntoView();
  const request = ++locationRequest;
  requestingLocation = true;
  locationMessage = 'pending';
  renderLocation();
  const location = await readCatalogLocation({precise: true});
  if (request !== locationRequest) return;

  const searchOrigin = {
    latitude: Math.round(location.latitude * 100) / 100,
    longitude: Math.round(location.longitude * 100) / 100,
  };
  nearbyDistances = location.status === 'nearby' ? nearbyCatalogDistances(searchOrigin, [
    ...Object.entries(catalogAreaCenters),
    ...localBusinesses.map(business => [business.id, business.coordinates]),
  ]) : undefined;
  finishLocation(location.status);
  publishVisitorLocation(location);
}

function useProvince() {
  locationRequest += 1;
  nearbyDistances = undefined;
  finishLocation('manual');
}

for (const button of locateButtons) button.addEventListener('click', () => requestLocation({scroll: true}));
manualLocation.addEventListener('click', () => {
  useProvince();
  province.focus();
});

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function options(select, values) {
  select.replaceChildren(...values.map(value => new Option(value, value)));
}

function serviceCard(service) {
  const [name, title, detail] = serviceCopy(service);
  const card = make('article', 'service-card');
  const top = make('div', 'service-top');
  const bottom = make('div', 'service-end');
  const action = make('button', 'button button-outline', say('Reservar ↗', 'Book ↗'));
  action.type = 'button';
  action.dataset.service = service.key;
  action.setAttribute('aria-label', say('Reservar ' + title + ' en ', 'Book ' + title + ' at ') + service.shop);
  top.append(make('span', 'service-category', name), make('span', 'service-time', service.minutes + ' min'));
  bottom.append(make('span', 'service-price', money(service.price)), action);
  const shop = make('p', 'service-shop', service.shop + ' · ' + service.town);
  if (nearbyDistances) {
    const distance = Math.round(nearbyDistances.get(service.town));
    const label = distance === 0 ? say('Zona a menos de 1 km', 'Area less than 1 km away')
      : say('Zona a unos ', 'Area about ') + distance + ' km';
    shop.append(make('span', 'service-distance', label));
  }
  card.append(top, make('h3', '', title), shop, make('p', 'service-description', detail), bottom);
  return card;
}

function businessLink(label, href, className = '') {
  const link = make('a', className, label);
  link.href = href;
  return link;
}

function businessRates(items) {
  const rates = make('dl', 'business-rates');
  const quote = say('Tarifa por confirmar', 'Price pending');
  for (const {label, amount} of items) {
    const row = make('div', 'business-rate');
    row.append(
      make('dt', '', say(...label)),
      make('dd', amount === null ? 'quote' : '', amount === null ? quote : 'B/. ' + amount.toFixed(2)),
    );
    rates.append(row);
  }
  return rates;
}

let catalogVehicle;
const expandedMerchants = new Set();

function businessCard(business, services) {
  const card = make('article', 'business-card');
  card.id = business.id;
  const listing = make('details', 'business-listing');
  listing.open = expandedMerchants.has(business.id);
  listing.addEventListener('toggle', () => {
    if (!listing.isConnected) return;
    if (listing.open) expandedMerchants.add(business.id);
    else expandedMerchants.delete(business.id);
  });
  const head = make('summary', 'business-head');
  const identity = make('div', 'business-identity');
  const logo = make('img', 'business-logo');
  logo.src = business.logo;
  logo.alt = '';
  logo.width = 78;
  logo.height = 78;
  const district = [business.area, say(...business.address)].join(' · ');
  const about = make('div', 'business-about');
  about.append(make('h3', '', business.name), make('p', '', district));
  if (nearbyDistances) {
    const distance = nearbyDistances.get(business.id);
    const label = distance < 1 ? say('A menos de 1 km', 'Less than 1 km away')
      : say('A unos ', 'About ') + Math.round(distance) + ' km';
    about.append(make('p', 'service-distance', label));
  }
  identity.append(logo, about);

  const eligible = services.flatMap(service => service.rates).filter(rate =>
    Number.isFinite(rate.amount) && (!catalogVehicle || rate.vehicleClass === catalogVehicle.vehicleClass));
  const quote = eligible.length
    ? say('Desde ', 'From ') + money(Math.min(...eligible.map(rate => rate.amount)))
    : say('Tarifa por confirmar', 'Price pending');
  const pricing = make('div', 'business-summary-price');
  pricing.append(make('strong', '', quote));
  if (catalogVehicle) pricing.append(make('small', '', catalogVehicle.make + ' ' + catalogVehicle.model));
  const chevron = make('span', 'business-chevron');
  chevron.setAttribute('aria-hidden', 'true');
  pricing.append(chevron);
  head.append(identity, pricing);
  const information = make('div', 'business-info');
  information.append(make('span', '', say(...business.hours)));
  const mapLink = businessLink(say('Ver en Clyk Map', 'View in Clyk Map'), '#mapa', 'button button-outline');
  mapLink.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('clyk:show-business', {detail: business.id}));
  });
  information.append(mapLink);
  listing.append(head, information);
  card.append(listing);

  const tariff = make('div', 'business-tariff');
  for (const service of services) {
    const group = make('section', 'business-service');
    group.append(make('h4', '', say(...service.title)));
    if (service.rates.length) {
      group.append(businessRates(service.rates));
    } else {
      group.append(make('p', 'quote', say('Tarifa por confirmar', 'Price pending')));
    }
    const actions = make('div', 'business-service-actions');
    if (service.rates.some(rate => rate.amount !== null)) {
      const order = make('button', 'button button-lime', say('Reservar y pagar', 'Book and pay'));
      order.type = 'button';
      order.dataset.business = business.id;
      order.dataset.offer = service.id;
      actions.append(order);
    }
    group.append(actions);
    tariff.append(group);
  }
  listing.append(tariff);
  return card;
}

function renderBusinesses(terms) {
  const selected = localBusinesses.filter(business =>
    nearbyDistances ? nearbyDistances.has(business.id) : business.province === province.value,
  );
  if (nearbyDistances) selected.sort((a, b) => nearbyDistances.get(a.id) - nearbyDistances.get(b.id));
  const cards = [];
  for (const business of selected) {
    const services = business.services.filter(service =>
      (category === 'all' || service.category === category) &&
      terms.every(term => normalize([
        business.name, business.area, business.province, ...business.address,
        ...service.title, ...service.rates.flatMap(rate => rate.label),
      ].join(' ')).includes(term)),
    );
    if (services.length) cards.push(businessCard(business, services));
  }
  byId('business-results').replaceChildren(...cards);
  return cards.length;
}

let liveServices=[];
let liveCatalogFailed=false;
const liveCategoryMap={'car-wash':'wash','detailing':'detail','workshops':'mechanic','tires':'wheel','batteries':'battery','oil-change':'oil','accessories':'accessories'};
function renderLiveServices(terms){
 const matches=liveServices.filter(s=>!nearbyDistances&&s.province===province.value&&(category==='all'||liveCategoryMap[s.category_slug]===category)&&terms.every(t=>normalize([s.name,s.description,s.business_name,s.district,s.category_name].join(' ')).includes(t)));
 const cards=matches.map(s=>{const card=make('article','service-card');const top=make('div','service-top');top.append(make('span','service-category',s.category_name),make('span','service-time',s.duration_minutes+' min'));const bottom=make('div','service-end');bottom.append(make('span','service-price',money(s.price)),businessLink(say('Solicitar reserva','Request booking'),'/reservar?service_id='+encodeURIComponent(s.id),'button button-lime'));card.append(top,make('h3','',s.name),make('p','service-shop',s.business_name+' · '+s.district),make('p','service-description',s.description),bottom);return card;});
 const host=byId('live-results');host.replaceChildren(...cards);byId('live-catalog').hidden=!matches.length&&!liveCatalogFailed;byId('live-catalog-status').textContent=liveCatalogFailed?say('No pudimos cargar los servicios publicados.','Published services could not be loaded.'):say('Servicios publicados por comercios','Services published by businesses');return matches.length;
}
async function loadLiveCatalog(){try{const r=await fetch('/api/catalog',{cache:'no-store'});if(!r.ok)throw Error('catalog');const d=await r.json();liveServices=Array.isArray(d.services)?d.services:[];liveCatalogFailed=false;}catch{liveCatalogFailed=true;}renderResults();}
function renderResults() {
  const terms = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
  const businesses = renderBusinesses(terms);
  const liveCount=renderLiveServices(terms);
  const matching = demoServices.filter(service =>
    (nearbyDistances ? nearbyDistances.has(service.town) : service.province === province.value) &&
    (category === 'all' || service.id === category) &&
    terms.every(term => normalize([
      service.name, service.title, service.detail, service.shop, service.town, ...englishServices[service.id],
    ].join(' ')).includes(term)),
  );
  if (nearbyDistances) matching.sort((a, b) => nearbyDistances.get(a.town) - nearbyDistances.get(b.town));
  const label = matching.length === 1 ? say(' servicio', ' service') : say(' servicios', ' services');
  const place = nearbyDistances ? say(' cerca de ti', ' near you') : say(' en ', ' in ') + province.value;
  const businessCount = businesses === 1 ? say('1 comercio', '1 business') : businesses + say(' comercios', ' businesses');
  byId('results-status').textContent = (matching.length === 0 && businesses && !liveCount ? businessCount : (matching.length+liveCount) + (matching.length+liveCount===1?say(' servicio',' service'):say(' servicios',' services'))) + place;
  byId('demo-label').hidden = matching.length === 0;
  if (matching.length) {
    results.replaceChildren(...matching.slice(0, limit).map(serviceCard));
  } else if (businesses || liveCount) {
    results.replaceChildren();
  } else {
    const empty = make('div', 'empty');
    if (nearbyDistances?.size === 0) {
      empty.textContent = say('No encontramos comercios dentro de este radio. Puedes elegir una provincia.', 'There are no shops within this radius. You can choose a province.');
    } else {
      const reset = make('button', 'button button-outline', say('Quitar filtros', 'Clear filters'));
      reset.type = 'button';
      reset.dataset.reset = '';
      empty.append(make('p', '', say('No encontramos servicios con esos filtros.', 'No services match those filters.')), reset);
    }
    results.replaceChildren(empty);
  }
  showMore.hidden = matching.length <= limit;
}

function applyFilters() {
  limit = pageSize;
  for (const button of filters.children) {
    button.setAttribute('aria-pressed', String(button.dataset.category === category));
  }
  renderResults();
}

function showToast(text) {
  const toast = byId('toast');
  toast.textContent = text;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.classList.remove('visible'); toast.textContent = ''; }, 4000);
}

options(province, provinces);
const requestedProvince = new URLSearchParams(location.search).get('provincia');
province.value = provinces.includes(requestedProvince) ? requestedProvince : 'Panamá';
filters.append(...categories.map(item => {
  const button = make('button', 'filter', item.name);
  button.type = 'button';
  button.dataset.category = item.id;
  return button;
}));

filters.addEventListener('click', event => {
  const button = event.target.closest('button[data-category]');
  if (!button) return;
  category = button.dataset.category;
  applyFilters();
});

search.form.addEventListener('submit', event => {
  event.preventDefault();
  applyFilters();
  byId('results-status').scrollIntoView({block: 'nearest'});
});
province.addEventListener('change', useProvince);
search.addEventListener('input', applyFilters);
showMore.addEventListener('click', () => {
  const oldLimit = limit;
  limit += pageSize;
  renderResults();
  results.children[oldLimit]?.querySelector('button')?.focus();
});

results.addEventListener('click', event => {
  if (!event.target.closest('[data-reset]')) return;
  category = 'all';
  search.value = '';
  applyFilters();
  search.focus();
});
for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}

const headline = byId('hero-title');
const typeLines = [...headline.querySelectorAll('.type-text')];
const typeSizes = [...headline.querySelectorAll('.type-size')];
let typeTimer;

function renderHeadline(animate) {
  clearTimeout(typeTimer);
  const [first, second] = language === 'en' ? ['Your car,', 'one '] : ['Tu carro,', 'a un '];
  const word = 'Clyk.';
  headline.setAttribute('aria-label', first + ' ' + second + word);
  const prefix = typeLines[1].querySelector('span');
  const accent = typeLines[1].querySelector('em');
  const typeParts = [[typeLines[0], first], [prefix, second], [accent, word]];
  typeSizes[0].textContent = first;
  typeSizes[1].firstChild.textContent = second;

  const prefixEnd = first.length + second.length;
  const total = prefixEnd + word.length;
  const applyFrame = (count, caret, selected = false) => {
    for (const [element, full] of typeParts) {
      element.textContent = full.slice(0, Math.max(0, count));
      count -= full.length;
    }
    typeLines.forEach((line, index) => line.classList.toggle('typing', index === caret));
    accent.classList.toggle('is-selected', selected);
  };

  if (!animate || reducedMotion.matches) {
    applyFrame(total, -1);
    return;
  }

  const frames = [[90, 0, 0]];
  for (let count = 1; count <= total; count += 1) {
    const pause = count === first.length ? 180 : count === total ? 535 : 55;
    frames.push([pause, count, count <= first.length ? 0 : 1]);
  }
  frames.push([410, total, -1, true]);
  for (let count = total - 1; count >= prefixEnd; count -= 1) {
    frames.push([count === prefixEnd ? 115 : 45, count, 1]);
  }
  for (let count = prefixEnd + 1; count <= total; count += 1) {
    frames.push([count === total ? 260 : 84, count, 1]);
  }
  frames.push([0, total, -1]);

  let index = 0;
  function nextFrame() {
    const [delay, count, caret, selected] = frames[index++];
    applyFrame(count, caret, selected);
    if (index < frames.length) typeTimer = setTimeout(nextFrame, delay);
  }
  nextFrame();
}

function renderLanguage(animate = false) {
  document.documentElement.lang = say('es-PA', 'en');
  document.title = say('Clyk | Servicios para tu carro, cerca de ti', 'Clyk | Car services near you');
  byId('language-code').textContent = language.toUpperCase();
  byId('language-label').setAttribute('aria-label', say('Idioma: Español', 'Language: English'));
  for (const {element, attribute, original, translated} of copy) {
    const value = say(original, translated ?? original);
    if (attribute === 'text') element.textContent = value;
    else element.setAttribute(attribute, value);
  }
  for (const button of languageOptions) {
    button.setAttribute('aria-pressed', String(button.dataset.language === language));
  }
  for (const button of filters.children) {
    button.textContent = button.dataset.category === 'all'
      ? say('Todos', 'All') : serviceCopy(serviceTypes.find(service => service.id === button.dataset.category))[0];
  }
  renderHeadline(animate);
  renderLocation();
  renderResults();
  document.dispatchEvent(new Event('clyk:language'));
}
for (const button of languageOptions) {
  button.addEventListener('click', () => {
    const switched = language !== button.dataset.language;
    language = button.dataset.language;
    try { localStorage.setItem(languageKey, language); } catch {}
    renderLanguage(switched);
    languagePanel.open = false;
    byId('language-label').focus();
  });
}
const reservationsButton = document.querySelector('[data-open-requests]');
reservationsButton.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch') reservationsButton.classList.add('is-pressed');
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  reservationsButton.addEventListener(type, () => reservationsButton.classList.remove('is-pressed'));
}

function syncNav() {
  navPanel.open = !compactNav.matches;
}
syncNav();
compactNav.addEventListener('change', syncNav);

// Sample the background once across the four pills and their joins.
if (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)')) {
  const cluster = document.querySelector('.mast-cluster');
  const segments = [...cluster.querySelectorAll(':scope > :is(.brand-chip,.nav-panel,.language-panel,.request-link)')];
  const clip = byId('mast-glass-shape');
  const reducedTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const updateGlassPreference = () => cluster.classList.toggle('has-glass', !reducedTransparency.matches);
  const makeShape = (tag, attributes) => {
    const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
    return shape;
  };
  const glassObserver = new ResizeObserver(() => {
    const origin = cluster.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(cluster).columnGap);
    const shapes = [];
    for (const [index, segment] of segments.entries()) {
      const bounds = segment.getBoundingClientRect();
      const x = bounds.left - origin.left;
      const y = bounds.top - origin.top;
      const radius = Math.min(bounds.width, bounds.height) / 2;
      shapes.push(makeShape('rect', {x, y, width: bounds.width, height: bounds.height, rx: radius, ry: radius}));
      if (index === 0) continue;
      const left = x - gap - 15;
      const right = x + 15;
      const center = y + bounds.height / 2;
      const middle = (left + right) / 2;
      const shoulder = Math.min(19, bounds.height * .36);
      const waist = Math.min(9, bounds.height * .22);
      const curve = 10;
      const path = [
        'M', left, center - shoulder,
        'C', middle - curve, center - shoulder, middle - curve, center - waist, middle, center - waist,
        'S', middle + curve, center - shoulder, right, center - shoulder,
        'L', right, center + shoulder,
        'C', middle + curve, center + shoulder, middle + curve, center + waist, middle, center + waist,
        'S', middle - curve, center + shoulder, left, center + shoulder, 'Z',
      ];
      shapes.push(makeShape('path', {d: path.join(' ')}));
    }
    clip.replaceChildren(...shapes);
    updateGlassPreference();
  });
  for (const element of [cluster, ...segments]) glassObserver.observe(element, {box: 'border-box'});
  reducedTransparency.addEventListener('change', updateGlassPreference);
}
navPanel.querySelector('nav').addEventListener('click', event => {
  if (compactNav.matches && event.target.closest('a')) navPanel.open = false;
});
document.addEventListener('click', event => {
  if (!languagePanel.contains(event.target)) languagePanel.open = false;
  if (compactNav.matches && !navPanel.contains(event.target)) navPanel.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  for (const panel of [languagePanel, ...(compactNav.matches ? [navPanel] : [])]) {
    if (!panel.open) continue;
    panel.open = false;
    if (panel.contains(document.activeElement)) panel.querySelector('summary').focus();
  }
});
renderLanguage(true);
applyFilters();
loadLiveCatalog();
reducedMotion.addEventListener('change', () => renderHeadline(false));
addEventListener('pageshow', event => {
  if (event.persisted) renderHeadline(true);
});

const reveal = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.add('in-view');
      reveal.unobserve(entry.target);
    }
  }
}, {threshold: .12});
document.documentElement.classList.add('motion');
for (const element of document.querySelectorAll('.reveal')) reveal.observe(element);

const road = document.querySelector('.road');
const steps = [...road.children];
const hero = document.querySelector('.hero');
const progressBar = document.querySelector('.page-progress');
const darkSections = [hero, document.querySelector('.journey'), document.querySelector('.footer')];
const progressSampleY = 1;
const navLinks = [...document.querySelectorAll('.mast-inner nav a')];
const sections = navLinks.map(link => document.querySelector(link.hash));
const clamp = n => Math.max(0, Math.min(1, n));
let pendingFrame = false;

function updateScroll() {
  pendingFrame = false;
  const root = document.documentElement;
  const heroEnd = hero.getBoundingClientRect().bottom;
  const roadBox = road.getBoundingClientRect();
  const current = sections.findLastIndex(section => section.getBoundingClientRect().top <= innerHeight * .35);

  const darkAtTop = darkSections.some(section => {
    const bounds = section.getBoundingClientRect();
    return bounds.top <= progressSampleY && bounds.bottom > progressSampleY;
  });
  progressBar.toggleAttribute('data-dark-background', darkAtTop);
  root.style.setProperty('--page-scroll', clamp(scrollY / Math.max(1, root.scrollHeight - root.clientHeight)));
  const progress = reducedMotion.matches ? 1 :
    clamp((innerHeight * .88 - roadBox.top) / (innerHeight * .48 + roadBox.height * .45));
  road.style.setProperty('--road-scroll', progress);
  steps.forEach((step, index) => step.classList.toggle('active', progress >= index / (steps.length - 1)));
  if (heroEnd > 0) {
    hero.style.setProperty('--hero-shift', reducedMotion.matches ? 0 : Math.min(27, scrollY * .055));
  }
  navLinks.forEach((link, index) => {
    if (index === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

function queueScrollUpdate() {
  if (pendingFrame) return;
  pendingFrame = true;
  requestAnimationFrame(updateScroll);
}
addEventListener('scroll', queueScrollUpdate, {passive: true});
addEventListener('resize', queueScrollUpdate);
reducedMotion.addEventListener('change', queueScrollUpdate);
new ResizeObserver(queueScrollUpdate).observe(document.body);
queueScrollUpdate();

// Shared merchant links open the province the visitor selected in that link.
if (!provinces.includes(requestedProvince)) {
  requestLocation();
} else {
  navigator.permissions?.query({name: 'geolocation'}).then(async permission => {
    if (permission.state !== 'granted') return;
    const previousRequest = locationRequest;
    const location = await readCatalogLocation({precise: true});
    if (previousRequest === locationRequest && !requestingLocation) publishVisitorLocation(location);
  }).catch(() => {});
}
