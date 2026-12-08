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
const money = new Intl.NumberFormat('es-PA', {style: 'currency', currency: 'USD'});
const panamaDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Panama', year: 'numeric', month: '2-digit', day: '2-digit',
});
const formatDate = new Intl.DateTimeFormat('es-PA', {
  dateStyle: 'medium', timeZone: 'America/Panama',
});
const normalize = text => text.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu, '');
const provinces = [...new Set(merchantCatalog.map(([name]) => name))];
const serviceByKey = new Map(demoServices.map(service => [service.key, service]));
const categories = [{id: 'all', name: 'Todos'}, ...serviceTypes];

let category = 'all';
let limit = pageSize;
let chosen;
let toastTimer;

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
  const card = make('article', 'service-card');
  const top = make('div', 'service-top');
  const bottom = make('div', 'service-end');
  const action = make('button', 'button button-outline', 'Elegir servicio ↗');
  action.type = 'button';
  action.dataset.service = service.key;
  action.setAttribute('aria-label', 'Elegir ' + service.title + ' en ' + service.shop);
  top.append(make('span', 'service-category', service.name), make('span', 'service-time', service.minutes + ' min'));
  bottom.append(make('span', 'service-price', money.format(service.price)), action);
  card.append(
    top,
    make('h3', '', service.title),
    make('p', 'service-shop', service.shop + ' · ' + service.town),
    make('p', 'service-description', service.detail),
    bottom,
  );
  return card;
}

function renderResults() {
  const terms = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
  const matching = demoServices.filter(service =>
    service.province === province.value &&
    (category === 'all' || service.id === category) &&
    terms.every(term => normalize([service.name, service.title, service.shop, service.town, service.detail].join(' ')).includes(term)),
  );

  byId('results-status').textContent = matching.length + (matching.length === 1 ? ' servicio en ' : ' servicios en ') + province.value;
  if (matching.length) {
    results.replaceChildren(...matching.slice(0, limit).map(serviceCard));
  } else {
    const empty = make('div', 'empty');
    const reset = make('button', 'button button-outline', 'Quitar filtros');
    reset.type = 'button';
    reset.dataset.reset = '';
    empty.append(make('p', '', 'No encontramos servicios con esos filtros.'), reset);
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
    history.replaceChildren(make('p', 'dialog-note', 'Todavía no tienes solicitudes. Elige un servicio para probar cómo se agenda una visita.'));
    return;
  }
  history.replaceChildren(...entries.map(entry => {
    const service = serviceByKey.get(entry.service);
    const card = make('article', 'history-entry');
    const stamp = new Date(entry.date + 'T12:00:00-05:00');
    card.append(
      make('h3', '', service.title),
      make('p', '', service.shop + ' · ' + entry.vehicle),
      make('p', '', formatDate.format(stamp) + ' · ' + entry.time + ' · ' + money.format(service.price)),
      make('p', '', entry.cancelled ? 'Cancelada' : 'Guardada como prueba'),
    );
    if (!entry.cancelled) {
      const cancel = make('button', '', 'Cancelar solicitud');
      cancel.type = 'button';
      cancel.dataset.cancel = entry.id;
      cancel.setAttribute('aria-label', 'Cancelar solicitud de ' + service.title + ' del ' + formatDate.format(stamp) + ' a las ' + entry.time);
      card.append(cancel);
    }
    return card;
  }));
}

options(province, provinces);
province.value = 'Panamá';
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
    chosen.title, chosen.shop, chosen.province, money.format(chosen.price),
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
    showBookingError('Selecciona una fecha y hora futuras.');
    return;
  }
  const entries = readRequests();
  if (entries.some(entry => entry && !entry.cancelled && entry.service === chosen.key && entry.date === date.value && entry.time === time.value)) {
    showBookingError('Ya tienes una solicitud guardada para este servicio y horario.');
    return;
  }
  const entry = {
    id: globalThis.crypto?.randomUUID?.() ?? String(Date.now()),
    service: chosen.key, vehicle: vehicle.value, date: date.value, time: time.value, cancelled: false,
  };
  if (!saveRequests([entry, ...entries])) {
    showBookingError('Este navegador no pudo guardar la solicitud.');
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
    showToast('Solicitud cancelada.');
  } else {
    showToast('El navegador no pudo cancelar la solicitud.');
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

applyFilters();
renderRequests();

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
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
