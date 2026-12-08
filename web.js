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
const compactNav = matchMedia('(max-width: 760px)');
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
  const location = await readCatalogLocation();
  if (request !== locationRequest) return;

  nearbyDistances = location.status === 'nearby' ? nearbyCatalogDistances(location, [
    ...Object.entries(catalogAreaCenters),
    ...localBusinesses.map(business => [business.id, business.coordinates]),
  ]) : undefined;
  finishLocation(location.status);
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

function businessCard(business, services) {
  const card = make('article', 'business-card');
  card.id = business.id;
  const head = make('div', 'business-head');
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

  head.append(identity, businessLink(say('Ver en Maps ↗', 'View on Maps ↗'), business.maps, 'button button-outline'));

  const information = make('p', 'business-info');
  information.append(make('span', '', say(...business.hours)));
  card.append(head, information);

  const tariff = make('div', 'business-tariff');
  for (const service of services) {
    const group = make('section', 'business-service');
    group.append(make('h4', '', say(...service.title)));
    if (service.rates.length) {
      group.append(businessRates(service.rates));
    } else {
      group.append(make('p', 'quote', say('Tarifa por confirmar', 'Price pending')));
    }
    if (service.pastOffer) {
      const archive = make('div', 'past-offer');
      const validUntil = formatDate(new Date(service.pastOffer.validUntil + 'T12:00:00-05:00'));
      archive.append(
        make('p', 'past-offer-label', say('Promoción vencida · ', 'Expired offer · ') + validUntil),
        make('p', '', say(...service.pastOffer.includes)),
        businessRates(service.pastOffer.rates),
      );
      group.append(archive);
    }
    let sourceLabel = say('Ver el servicio ↗', 'View the service ↗');
    if (service.rates.length) sourceLabel = say('Ver tarifas publicadas ↗', 'View published rates ↗');
    if (service.pastOffer) sourceLabel = say('Ver promoción publicada ↗', 'View original offer ↗');
    const actions = make('div', 'business-service-actions');
    if (service.rates.some(rate => rate.amount !== null)) {
      const order = make('button', 'button button-lime', say('Reservar y pagar', 'Book and pay'));
      order.type = 'button';
      order.dataset.business = business.id;
      order.dataset.offer = service.id;
      actions.append(order);
    }
    actions.append(businessLink(sourceLabel, service.source, 'business-source'));
    group.append(actions);
    tariff.append(group);
  }
  card.append(tariff);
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

function renderResults() {
  const terms = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
  const businesses = renderBusinesses(terms);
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
  byId('results-status').textContent = (matching.length === 0 && businesses ? businessCount : matching.length + label) + place;
  byId('demo-label').hidden = matching.length === 0;
  if (matching.length) {
    results.replaceChildren(...matching.slice(0, limit).map(serviceCard));
  } else if (businesses) {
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
      const rx = parseFloat(getComputedStyle(segment).borderTopLeftRadius);
      shapes.push(makeShape('rect', {x, y, width: bounds.width, height: bounds.height, rx}));
      if (index === 0) continue;
      const left = x - gap - 13;
      const top = y + bounds.height / 2 - 17;
      const profile = [[0, 0], [.19, .08], [.33, .25], [.45, .30], [.55, .30],
        [.67, .25], [.81, .08], [1, 0], [1, 1], [.81, .92], [.67, .75],
        [.55, .70], [.45, .70], [.33, .75], [.19, .92], [0, 1]];
      const points = profile.map(([u, v]) => (left + u * (gap + 26)) + ',' + (top + v * 34));
      shapes.push(makeShape('polygon', {points: points.join(' ')}));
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

  root.style.setProperty('--page-scroll', clamp(scrollY / Math.max(1, root.scrollHeight - innerHeight)));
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

const gallery = byId('gallery-track');
const galleryFrame = gallery.closest('.gallery');
const galleryStatus = byId('gallery-status');
const galleryRotation = byId('gallery-rotation');
const imageCount = gallery.children.length;
const galleryDelay = 5200;
let galleryTimer;
let galleryInView = false;
let galleryHovered = false;
let galleryTouched = false;
let galleryFocused = false;
let galleryPreference;

const galleryIndex = () => Math.max(0, Math.min(imageCount - 1, Math.round(gallery.scrollLeft / Math.max(1, gallery.clientWidth))));
const wantsRotation = () => galleryPreference ?? !reducedMotion.matches;
const canRotate = () => wantsRotation() && galleryInView && !document.hidden && !galleryHovered && !galleryTouched && !galleryFocused;

function showImage(index) {
  const next = (index + imageCount) % imageCount;
  const wraps = index < 0 || index >= imageCount;
  gallery.scrollTo({left: next * gallery.clientWidth, behavior: reducedMotion.matches || wraps ? 'instant' : 'smooth'});
}

function scheduleGallery() {
  clearTimeout(galleryTimer);
  const shouldRotate = canRotate();
  const label = wantsRotation() ? say('Pausar galería', 'Pause gallery') : say('Reproducir galería', 'Play gallery');
  galleryRotation.toggleAttribute('data-paused', !wantsRotation());
  galleryRotation.setAttribute('aria-label', label);
  galleryRotation.title = label;
  galleryStatus.setAttribute('aria-live', shouldRotate ? 'off' : 'polite');
  if (shouldRotate) {
    galleryTimer = setTimeout(() => {
      showImage(galleryIndex() + 1);
      scheduleGallery();
    }, galleryDelay);
  }
}

function stepGallery(step) {
  showImage(galleryIndex() + step);
  scheduleGallery();
}

gallery.addEventListener('scroll', () => {
  const value = (galleryIndex() + 1) + ' / ' + imageCount;
  if (galleryStatus.textContent !== value) galleryStatus.textContent = value;
}, {passive: true});
for (const button of document.querySelectorAll('[data-gallery-step]')) {
  button.addEventListener('click', () => stepGallery(Number(button.dataset.galleryStep)));
}
gallery.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  stepGallery(event.key === 'ArrowLeft' ? -1 : 1);
});
gallery.addEventListener('pointerenter', event => {
  if (event.pointerType !== 'mouse') return;
  galleryHovered = true;
  scheduleGallery();
});
gallery.addEventListener('pointerleave', event => {
  if (event.pointerType !== 'mouse') return;
  galleryHovered = false;
  scheduleGallery();
});
gallery.addEventListener('touchstart', () => {
  galleryTouched = true;
  scheduleGallery();
}, {passive: true});
for (const type of ['touchend', 'touchcancel']) {
  gallery.addEventListener(type, () => {
    galleryTouched = false;
    scheduleGallery();
  }, {passive: true});
}
galleryFrame.addEventListener('focusin', () => {
  galleryFocused = true;
  scheduleGallery();
});
galleryFrame.addEventListener('focusout', event => {
  if (galleryFrame.contains(event.relatedTarget)) return;
  galleryFocused = false;
  scheduleGallery();
});
galleryRotation.addEventListener('click', () => {
  galleryPreference = !wantsRotation();
  if (galleryPreference) galleryFocused = false;
  scheduleGallery();
});
new IntersectionObserver(([entry]) => {
  galleryInView = entry.intersectionRatio >= .45;
  scheduleGallery();
}, {threshold: .45}).observe(galleryFrame);
document.addEventListener('visibilitychange', scheduleGallery);
document.addEventListener('clyk:language', scheduleGallery);
reducedMotion.addEventListener('change', scheduleGallery);
galleryRotation.hidden = false;
scheduleGallery();

// Shared merchant links open the province the visitor selected in that link.
if (!provinces.includes(requestedProvince)) requestLocation();
