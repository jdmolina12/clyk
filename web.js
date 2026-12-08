'use strict';

const byId = id => document.getElementById(id);
const province = byId('province');
const search = byId('search');
const filters = byId('filters');
const results = byId('results');
const showMore = byId('show-more');
const booking = byId('booking');
const requests = byId('requests');
const vehicle = byId('vehicle');
const date = byId('date');
const time = byId('time');
const bookingError = byId('booking-error');
const storageKey = 'clyk.web.draft.requests';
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
const vehicleName = name => language === 'en' ? englishVehicles[name] ?? name : name;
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
let chosen;
let toastTimer;
let nearbyDistances;
let locationMessage = null;
let locationRequest = 0;
const radiusKm = 20;
const locateButtons = [...document.querySelectorAll('[data-locate]')];
const manualLocation = byId('manual-location');

function renderLocation() {
  if (locationMessage) byId('location-status').textContent = say(...locationMessage);
  province.disabled = Boolean(nearbyDistances);
  manualLocation.hidden = !nearbyDistances;
}

function distanceKm(latitude, longitude, center) {
  const radians = Math.PI / 180;
  const latDelta = (latitude - center[0]) * radians / 2;
  const lonDelta = (longitude - center[1]) * radians / 2;
  const chord = Math.sin(latDelta) ** 2 + Math.cos(latitude * radians) * Math.cos(center[0] * radians) * Math.sin(lonDelta) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, chord)));
}

function finishLocation(message) {
  locationMessage = message;
  for (const button of locateButtons) button.disabled = false;
  renderLocation();
  applyFilters();
}

function requestLocation() {
  byId('servicios').scrollIntoView();
  if (!navigator.geolocation || !isSecureContext) {
    finishLocation(['La ubicación no está disponible. Puedes elegir una provincia.', 'Location is unavailable. You can choose a province.']);
    return;
  }
  const request = ++locationRequest;
  for (const button of locateButtons) button.disabled = true;
  locationMessage = ['Esperando tu ubicación…', 'Waiting for your location…'];
  renderLocation();
  navigator.geolocation.getCurrentPosition(({coords}) => {
    if (request !== locationRequest) return;
    if (coords.accuracy > radiusKm * 1000) {
      finishLocation(['La ubicación es demasiado imprecisa. Puedes elegir una provincia.', 'Your location is too imprecise. You can choose a province.']);
      return;
    }
    const latitude = Math.round(coords.latitude * 100) / 100;
    const longitude = Math.round(coords.longitude * 100) / 100;
    nearbyDistances = new Map();
    const locations = [
      ...Object.entries(catalogAreaCenters),
      ...localBusinesses.map(business => [business.id, business.coordinates]),
    ];
    for (const [key, center] of locations) {
      const distance = distanceKm(latitude, longitude, center);
      if (distance <= radiusKm) nearbyDistances.set(key, distance);
    }
    finishLocation(['Mostrando opciones a un máximo de 20 km en línea recta.', 'Showing options within 20 km as the crow flies.']);
  }, error => {
    if (request !== locationRequest) return;
    finishLocation(error.code === 1
      ? ['El navegador no dio acceso a tu ubicación. Puedes elegir una provincia.', 'Your browser did not allow location access. You can choose a province.']
      : ['No pudimos obtener tu ubicación. Intenta de nuevo o elige una provincia.', 'We could not get your location. Try again or choose a province.']);
  }, {enableHighAccuracy: false, timeout: 10000, maximumAge: 0});
}
for (const button of locateButtons) button.addEventListener('click', requestLocation);
manualLocation.addEventListener('click', () => {
  locationRequest += 1;
  nearbyDistances = undefined;
  finishLocation(['Elige una provincia para ver sus servicios.', 'Choose a province to see its services.']);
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
  const action = make('button', 'button button-outline', say('Elegir servicio ↗', 'Choose service ↗'));
  action.type = 'button';
  action.dataset.service = service.key;
  action.setAttribute('aria-label', say('Elegir ' + title + ' en ', 'Choose ' + title + ' at ') + service.shop);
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
  const quote = say('Consultar precio', 'Ask for price');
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

  const contact = make('div', 'business-contact');
  contact.append(
    businessLink(say('Llamar ', 'Call ') + business.phoneLabel, 'tel:' + business.phone, 'button button-dark'),
    businessLink(say('Ver en Maps ↗', 'View on Maps ↗'), business.maps, 'button button-outline'),
  );
  head.append(identity, contact);

  const information = make('p', 'business-info');
  information.append(
    make('span', '', say(...business.hours) + ' · '),
    businessLink('Instagram', business.instagram),
    make('span', 'business-payment', say(...business.payment)),
  );
  card.append(head, information);

  const tariff = make('div', 'business-tariff');
  for (const service of services) {
    const group = make('section', 'business-service');
    group.append(make('h4', '', say(...service.title)));
    if (service.rates.length) {
      group.append(businessRates(service.rates));
    } else {
      group.append(make('p', 'quote', say('Consultar precio', 'Ask for price')));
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
    group.append(businessLink(sourceLabel, service.source, 'business-source'));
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

function readRequests() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveRequests(entries) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

function showToast(text) {
  const toast = byId('toast');
  toast.textContent = text;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.classList.remove('visible'); toast.textContent = ''; }, 4000);
}

function renderRequests() {
  const entries = readRequests().filter(entry => entry && serviceByKey.has(entry.service));
  const current = entries.filter(entry => !entry.cancelled).length;
  for (const counter of document.querySelectorAll('.request-count')) {
    counter.hidden = !current;
    counter.textContent = current;
  }

  const history = byId('request-history');
  if (!entries.length) {
    history.replaceChildren(make('p', 'dialog-note', say('Todavía no tienes solicitudes. Elige un servicio para probar cómo se agenda una visita.', 'You do not have any requests yet. Choose a service to try scheduling a visit.')));
    return;
  }
  history.replaceChildren(...entries.map(entry => {
    const service = serviceByKey.get(entry.service);
    const card = make('article', 'history-entry');
    const stamp = new Date(entry.date + 'T12:00:00-05:00');
    const [, title] = serviceCopy(service);
    card.append(
      make('h3', '', title),
      make('p', '', service.shop + ' · ' + vehicleName(entry.vehicle)),
      make('p', '', formatDate(stamp) + ' · ' + entry.time + ' · ' + money(service.price)),
      make('p', '', entry.cancelled ? say('Cancelada', 'Canceled') : say('Guardada como prueba', 'Saved as a demo')),
    );
    if (!entry.cancelled) {
      const cancel = make('button', '', say('Cancelar solicitud', 'Cancel request'));
      cancel.type = 'button';
      cancel.dataset.cancel = entry.id;
      cancel.setAttribute('aria-label', say('Cancelar solicitud de ' + title + ' del ', 'Cancel ' + title + ' request for ') + formatDate(stamp) + say(' a las ', ' at ') + entry.time);
      card.append(cancel);
    }
    return card;
  }));
}

options(province, provinces);
const requestedProvince = new URLSearchParams(location.search).get('provincia');
province.value = provinces.includes(requestedProvince) ? requestedProvince : 'Panamá';
options(vehicle, vehicleTypes);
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
province.addEventListener('change', applyFilters);
search.addEventListener('input', applyFilters);
showMore.addEventListener('click', () => {
  const oldLimit = limit;
  limit += pageSize;
  renderResults();
  results.children[oldLimit]?.querySelector('button')?.focus();
});

results.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if ('reset' in button.dataset) {
    category = 'all';
    search.value = '';
    applyFilters();
    search.focus();
    return;
  }
  chosen = serviceByKey.get(button.dataset.service);
  if (!chosen) return;
  bookingError.hidden = true;
  byId('booking-form').reset();
  date.min = panamaDate.format(new Date());
  date.value = panamaDate.format(new Date(Date.now() + 86400000));
  byId('booking-summary').textContent = [
    serviceCopy(chosen)[1], chosen.shop, chosen.province, money(chosen.price),
  ].join(' · ');
  booking.showModal();
});

function showBookingError(message) {
  bookingError.textContent = message;
  bookingError.hidden = false;
}

byId('booking-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!chosen) return;
  if (new Date(date.value + 'T' + time.value + ':00-05:00') <= new Date()) {
    showBookingError(say('Selecciona una fecha y hora futuras.', 'Choose a future date and time.'));
    return;
  }
  const entries = readRequests();
  if (entries.some(entry => entry && !entry.cancelled && entry.service === chosen.key && entry.date === date.value && entry.time === time.value)) {
    showBookingError(say('Ya tienes una solicitud guardada para este servicio y horario.', 'You already have a request for this service and time.'));
    return;
  }
  const entry = {
    id: globalThis.crypto?.randomUUID?.() ?? String(Date.now()),
    service: chosen.key, vehicle: vehicle.value, date: date.value, time: time.value, cancelled: false,
  };
  if (!saveRequests([entry, ...entries])) {
    showBookingError(say('Este navegador no pudo guardar la solicitud.', 'This browser could not save the request.'));
    return;
  }
  booking.close();
  renderRequests();
  requests.showModal();
});

requests.addEventListener('click', event => {
  const id = event.target.closest('[data-cancel]')?.dataset.cancel;
  if (!id) return;
  const entries = readRequests();
  if (saveRequests(entries.map(entry => entry?.id === id ? {...entry, cancelled: true} : entry))) {
    renderRequests();
    requests.querySelector('[data-close]').focus();
    showToast(say('Solicitud cancelada.', 'Request canceled.'));
  } else {
    showToast(say('El navegador no pudo cancelar la solicitud.', 'The browser could not cancel the request.'));
  }
});

for (const button of document.querySelectorAll('[data-open-requests]')) {
  button.addEventListener('click', () => {
    renderRequests();
    requests.showModal();
  });
}
for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) renderRequests();
});

const headline = byId('hero-title');
const typeLines = [...headline.querySelectorAll('.type-text')];
const typeSizes = [...headline.querySelectorAll('.type-size')];
let typeTimer;

function renderHeadline(animate) {
  clearTimeout(typeTimer);
  const [first, second] = language === 'en' ? ['Your car,', 'one '] : ['Tu carro,', 'a un '];
  headline.setAttribute('aria-label', first + ' ' + second + 'Clyk.');
  const prefix = typeLines[1].querySelector('span');
  const accent = typeLines[1].querySelector('em');
  const typeParts = [[typeLines[0], first], [prefix, second], [accent, 'Clyk.']];
  typeSizes[0].textContent = first;
  typeSizes[1].firstChild.textContent = second;

  const applyLetters = count => {
    for (const [element, full] of typeParts) {
      element.textContent = full.slice(0, Math.max(0, count));
      count -= full.length;
    }
  };
  const total = first.length + second.length + 5;
  typeLines.forEach(line => line.classList.remove('typing'));
  if (!animate || reducedMotion.matches) {
    applyLetters(total);
    return;
  }
  let count = 0;
  function typeNext() {
    applyLetters(count);
    typeLines[0].classList.toggle('typing', count <= first.length);
    typeLines[1].classList.toggle('typing', count > first.length && count < total);
    if (count === total) return;
    count += 1;
    typeTimer = setTimeout(typeNext, count === first.length + 1 ? 155 : 49);
  }
  typeNext();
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
  for (const option of vehicle.options) option.textContent = vehicleName(option.value);
  for (const option of time.options) {
    const stamp = new Date('2026-01-01T' + option.value + ':00-05:00');
    option.textContent = new Intl.DateTimeFormat(numberLocale(), {hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Panama'}).format(stamp);
  }
  renderHeadline(animate);
  renderLocation();
  renderResults();
  renderRequests();
}
for (const button of languageOptions) {
  button.addEventListener('click', () => {
    language = button.dataset.language;
    try { localStorage.setItem(languageKey, language); } catch {}
    renderLanguage();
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
let firstVisit = true;
try {
  firstVisit = !sessionStorage.getItem('clyk.web.seen-intro');
  sessionStorage.setItem('clyk.web.seen-intro', '1');
} catch {}
renderLanguage(firstVisit);
applyFilters();
reducedMotion.addEventListener('change', () => renderHeadline(false));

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
const imageCount = gallery.children.length;
const galleryIndex = () => Math.round(gallery.scrollLeft / Math.max(1, gallery.clientWidth));
const showImage = index => {
  const next = (index + imageCount) % imageCount;
  gallery.scrollTo({left: next * gallery.clientWidth, behavior: reducedMotion.matches ? 'instant' : 'smooth'});
};

gallery.addEventListener('scroll', () => {
  byId('gallery-status').textContent = `${galleryIndex() + 1} / ${imageCount}`;
}, {passive: true});
for (const button of document.querySelectorAll('[data-gallery-step]')) {
  button.addEventListener('click', () => showImage(galleryIndex() + Number(button.dataset.galleryStep)));
}
gallery.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  showImage(galleryIndex() + (event.key === 'ArrowLeft' ? -1 : 1));
});
