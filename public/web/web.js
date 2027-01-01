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

const panamaDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Panama', year: 'numeric', month: '2-digit', day: '2-digit',
});
const formatDate = value => new Intl.DateTimeFormat(numberLocale(), {dateStyle: 'medium', timeZone: 'America/Panama'}).format(value);
const normalize = text => text.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu, '');
const provinces=['Bocas del Toro','Chiriquí','Coclé','Colón','Darién','Herrera','Los Santos','Panamá','Panamá Oeste','Veraguas'];
const categories=[{id:'all',name:'Todos',en:'All'},{id:'car-wash',name:'Lavados',en:'Car washes'},{id:'detailing',name:'Detailing',en:'Detailing'},{id:'workshops',name:'Talleres',en:'Workshops'},{id:'tires',name:'Llantas',en:'Tires'},{id:'batteries',name:'Baterías',en:'Batteries'},{id:'oil-change',name:'Aceite',en:'Oil change'},{id:'accessories',name:'Accesorios',en:'Accessories'}];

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

  nearbyDistances = location.status === 'nearby' ? catalogDistances(location) : undefined;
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

function businessLink(label,href,className=''){const a=make('a',className,label);a.href=href;return a;}
let liveServices = [];
let directoryBusinesses = [];
let catalogFailed = false;
let catalogLoading = true;

function catalogDistances(location) {
  const businesses = [...directoryBusinesses, ...liveMapBusinesses()].filter(business => business.coordinates);
  return nearbyCatalogDistances(location, businesses.map(business => [business.id, business.coordinates]));
}
function liveMapBusinesses(){
 const grouped=new Map();
 for(const s of liveServices){if(!Array.isArray(s.coordinates)||s.coordinates.length!==2||!s.coordinates.every(Number.isFinite))continue;
 if(!grouped.has(s.business_id))grouped.set(s.business_id,{id:s.business_id,name:s.business_name,province:s.province,area:s.district,address:[s.address,s.address],coordinates:s.coordinates,logo:'/web/web-assets/clyk-icono-lima.png',hours:['Consulta disponibilidad por servicio','Check availability by service'],services:[]});
 grouped.get(s.business_id).services.push({title:[s.name,s.name]});}
 return [...grouped.values()];
}
function serviceCard(s){
 const card=make('article','service-card');card.dataset.businessId=s.business_id;
 const top=make('div','service-top');top.append(make('span','service-category',s.category_name),make('span','service-time',s.duration_minutes+' min'));
 const bottom=make('div','service-end');bottom.append(make('span','service-price',money(s.price)),businessLink(say('Solicitar reserva','Request booking'),'/reservar?service_id='+encodeURIComponent(s.id),'button button-lime'));
 card.append(top,make('h3','',s.name),make('p','service-shop',s.business_name+' · '+s.district),make('p','service-description',s.description),bottom);return card;
}
function merchantAvatar(business, className) {
  if (business.logo) {
    const image = make('img', className);
    image.src = business.logo;
    image.alt = '';
    return image;
  }
  const initials = make('span', className, business.initials);
  initials.setAttribute('aria-hidden', 'true');
  return initials;
}

function externalMerchantLink(label, href, className) {
  const link = businessLink(label, href, className);
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

function directoryRates(business) {
  const details = make('details', 'directory-rates');
  details.append(make('summary', '', say('Ver tarifas por vehículo', 'See rates by vehicle')));
  const groups = business.publishedRates
    ? [[carWashServices.wash.title, regularWashRates.filter(rate => rate[2])]]
    : referenceRateGroups;
  for (const [title, rates] of groups) {
    details.append(make('h5', '', say(...title)));
    const list = make('dl', 'directory-rate-list');
    for (const [label, price] of rates) {
      const row = make('div', 'directory-rate-row');
      row.append(make('dt', '', say(...label)), make('dd', '', money(price)));
      list.append(row);
    }
    details.append(list);
  }
  if (business.publishedRates) {
    details.append(make('p', 'directory-note', say(
      'Moto y limpieza de interiores: consulta el precio actual con el comercio.',
      'Motorcycles and interior cleaning: ask the business for current prices.',
    )));
  }
  return details;
}

const openDirectoryCards = new Set();

function directoryCard(business) {
  const card = make('article', 'service-card directory-card');
  card.id = business.id;
  card.dataset.businessId = business.id;
  const header = make('div', 'directory-card-header');
  const identity = make('div', 'directory-identity');
  identity.append(make('h3', '', business.name), make('p', 'service-shop', business.area + ' · ' + business.province));
  header.append(merchantAvatar(business, 'merchant-avatar'), identity);
  const price = make('p', 'directory-price');
  const washPrice = business.services.find(service => service.category === 'car-wash' && Number.isFinite(service.price))?.price;
  if (washPrice) {
    price.append(make('strong', '', say('Lavado desde ', 'Wash from ') + money(washPrice)),
      make('small', '', business.publishedRates
        ? say('Según tarifario publicado', 'From the published price list')
        : say('Precio de referencia', 'Estimated price')));
  } else {
    price.append(make('strong', '', say('Consultar precio', 'Ask for pricing')));
  }
  const details = make('details', 'directory-profile');
  details.open = openDirectoryCards.has(business.id);
  details.addEventListener('toggle', () => {
    if (!details.isConnected) return;
    if (details.open) openDirectoryCards.add(business.id);
    else openDirectoryCards.delete(business.id);
  });
  const offerings = make('p', 'directory-offerings', business.services.map(service => say(...service.title)).join(' · '));
  const contacts = make('div', 'directory-contacts');
  const map = businessLink(say('Ver en Clyk Map', 'View in Clyk Map'), '#mapa', 'button button-outline');
  map.addEventListener('click', () => document.dispatchEvent(new CustomEvent('clyk:show-business', {detail: business.id})));
  if (business.coordinates) {
    contacts.append(map, externalMerchantLink('Google Maps', merchantGoogleUrl(business), 'button button-outline'));
  }
  if (business.phone) contacts.append(businessLink(say('Llamar', 'Call'), 'tel:' + business.phone, 'button button-outline'));
  if (business.instagram) contacts.append(externalMerchantLink('Instagram', business.instagram, 'button button-outline'));
  if (business.waze) contacts.append(externalMerchantLink('Waze', business.waze, 'button button-outline'));
  details.append(make('summary', '', say('Ver ficha', 'View details')),
    make('p', 'directory-address', say(...business.address)),
    make('p', 'directory-hours', say(...business.hours)), offerings, directoryRates(business), contacts);
  card.append(header, price);
  if (business.coordinates) {
    card.append(externalMerchantLink(say('Cómo llegar', 'Directions'), merchantGoogleUrl(business, true), 'button button-lime directory-directions'));
  }
  card.append(details);
  return card;
}

function renderResults() {
  const terms = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
  const matchesText = fields => {
    const text = normalize(fields.join(' '));
    return terms.every(term => text.includes(term));
  };
  const matchesLocation = (id, area) => nearbyDistances ? nearbyDistances.has(id) : area === province.value;
  const matchesCategory = value => category === 'all' || category === value;

  const services = liveServices.filter(service =>
    matchesLocation(service.business_id, service.province)
    && matchesCategory(service.category_slug)
    && matchesText([service.name, service.description, service.business_name, service.district, service.category_name, service.address]));
  const businesses = directoryBusinesses.filter(business =>
    matchesLocation(business.id, business.province)
    && business.services.some(service => matchesCategory(service.category))
    && matchesText([business.name, business.province, business.area, ...business.address,
      ...business.services.flatMap(service => service.title)]));

  const entries = [
    ...services.map(service => ({id: service.business_id, card: () => serviceCard(service)})),
    ...businesses.map(business => ({id: business.id, card: () => directoryCard(business)})),
  ];
  if (nearbyDistances) entries.sort((a, b) => nearbyDistances.get(a.id) - nearbyDistances.get(b.id));
  const place = nearbyDistances ? say(' cerca de ti', ' near you') : say(' en ', ' in ') + province.value;
  const count = entries.length;
  const label = count === 1 ? say(' resultado', ' result') : say(' resultados', ' results');
  const status = byId('results-status');
  status.textContent = catalogLoading ? say('Cargando servicios…', 'Loading services…')
    : catalogFailed ? say('Catálogo no disponible', 'Catalog unavailable') : count + label + place;
  showMore.hidden = count <= limit;
  if (count) {
    results.replaceChildren(...entries.slice(0, limit).map(entry => entry.card()));
    return;
  }

  const empty = make('div', 'empty');
  const message = catalogLoading ? say('Cargando catálogo…', 'Loading catalog…')
    : catalogFailed ? say('No pudimos cargar el catálogo. Intenta nuevamente.', 'Unable to load the catalog. Try again.')
    : nearbyDistances ? say('No hay resultados a menos de 20 km. Puedes elegir una provincia.', 'No matches within 20 km. You can choose a province.')
    : say('No encontramos resultados con estos filtros.', 'No matches for these filters.');
  empty.append(make('p', '', message));
  if (!catalogLoading) {
    const button = make('button', 'button button-outline',
      catalogFailed ? say('Reintentar', 'Retry') : say('Quitar filtros', 'Clear filters'));
    button.type = 'button';
    if (catalogFailed) button.onclick = loadLiveCatalog;
    else button.dataset.reset = '';
    empty.append(button);
  }
  results.replaceChildren(empty);
}

async function loadLiveCatalog() {
  catalogLoading = true;
  catalogFailed = false;
  renderResults();
  let linkedBusiness;
  try {
    const response = await fetch('/api/catalog', {cache: 'no-store'});
    if (!response.ok) throw new Error('Catalog unavailable');
    const data = await response.json();
    liveServices = Array.isArray(data.services) ? data.services : [];
    directoryBusinesses = Array.isArray(data.directory) ? data.directory.map(directoryBusiness) : [];
    linkedBusiness = directoryBusinesses.find(business => '#' + business.id === location.hash);
    if (linkedBusiness) {
      openDirectoryCards.add(linkedBusiness.id);
      if (!requestedProvince) province.value = linkedBusiness.province;
      if (!search.value) search.value = linkedBusiness.name;
    } else if (!provinceSelected && !nearbyDistances) {
      const available = new Set([...liveServices, ...directoryBusinesses].map(entry => entry.province));
      if (!available.has(province.value)) province.value = provinces.find(name => available.has(name)) || province.value;
    }
    if (nearbyDistances && visitorLocation?.status === 'nearby') nearbyDistances = catalogDistances(visitorLocation);
  } catch {
    catalogFailed = true;
  } finally {
    catalogLoading = false;
    renderResults();
    if (linkedBusiness) byId(linkedBusiness.id)?.scrollIntoView({block: 'start'});
    document.dispatchEvent(new Event('clyk:catalog'));
  }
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
search.value=(new URLSearchParams(location.search).get('buscar')||'').slice(0,100);
let provinceSelected = provinces.includes(requestedProvince);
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
province.addEventListener('change', () => {
  provinceSelected = true;
  useProvince();
});
search.addEventListener('input', applyFilters);
showMore.addEventListener('click', () => {
  const oldLimit = limit;
  limit += pageSize;
  renderResults();
  results.children[oldLimit]?.querySelector('a, button, summary')?.focus();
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
    button.textContent = say(categories.find(item=>item.id===button.dataset.category).name,categories.find(item=>item.id===button.dataset.category).en);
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
    if(languagePanel.contains(button))byId('language-label').focus();else button.focus();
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

// One sheet of glass across the pills, their joins and the account button.
if (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)')) {
  const cluster = document.querySelector('.mast-cluster');
  const segments = [...cluster.querySelectorAll(':scope > :is(.brand-chip,.nav-panel,.language-panel,.request-link,.account-icon)')];
  const sheet = cluster.querySelector('.mast-glass');
  const lights = [...cluster.querySelectorAll('[data-glass-light]')];
  // The sheet overhangs the pills (.mast-glass inset) so the blur has real page to sample at the edges.
  // Sideways it stays short: on phones a wider overhang would make the page scroll horizontally.
  const bleed = {x: 10, y: 40};
  const outlines = [...cluster.querySelectorAll('[data-glass-outline]')];
  // Safari and Firefox accept url() in backdrop-filter but draw nothing, so CSS.supports cannot tell.
  const canRefract = Boolean(navigator.userAgentData?.brands.some(({brand}) => brand === 'Chromium'));
  const reducedTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const updateGlassPreference = () => cluster.classList.toggle('has-glass', !reducedTransparency.matches);
  // Displacement map: the slope of the blurred silhouette, so the bend peaks at the rim and the centre stays flat.
  const updateLens = (outline, w, h) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext('2d', {willReadFrequently: true});
    if (!context) return false;
    context.filter = 'blur(6px)';
    context.fill(new Path2D(outline));
    const alpha = context.getImageData(0, 0, w, h).data;
    const at = (x, y) => alpha[(y * w + x) * 4 + 3] || 0;
    const map = new ImageData(w, h);
    const strength = 127 / 34; // 34: alpha change over two pixels at a straight edge with this blur.
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const offset = (y * w + x) * 4;
        map.data[offset] = 128 + (at(x + 1, y) - at(x - 1, y)) * strength;
        map.data[offset + 1] = 128 + (at(x, y + 1) - at(x, y - 1)) * strength;
        map.data[offset + 2] = 128;
        map.data[offset + 3] = 255;
      }
    }
    context.putImageData(map, 0, 0);
    const image = byId('mast-lens-map');
    image.setAttribute('width', w);
    image.setAttribute('height', h);
    image.setAttribute('href', canvas.toDataURL());
    return true;
  };
  const glassObserver = new ResizeObserver(() => {
    const origin = cluster.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(cluster).columnGap);
    if (!origin.width) return;
    const shapes = [];
    for (const [index, segment] of segments.filter(node=>node.getClientRects().length>0&&node.getBoundingClientRect().width>0).entries()) {
      const bounds = segment.getBoundingClientRect();
      const x = bounds.left - origin.left + bleed.x;
      const y = bounds.top - origin.top + bleed.y;
      const radius = Math.min(bounds.width, bounds.height) / 2;
      // Every piece runs clockwise, so overlaps add up instead of cutting holes.
      shapes.push(`M${x + radius} ${y}H${x + bounds.width - radius}A${radius} ${radius} 0 0 1 ${x + bounds.width - radius} ${y + bounds.height}H${x + radius}A${radius} ${radius} 0 0 1 ${x + radius} ${y}Z`);
      if (index === 0 || segment.matches('.account-icon')) continue;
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
      shapes.push(path.join(' '));
    }
    const outline = shapes.join('');
    for (const light of lights) {
      const box = {x: bleed.x - 1, y: bleed.y - 1, width: origin.width + 2, height: origin.height + 2};
      for (const [name, value] of Object.entries(box)) light.setAttribute(name, value);
    }
    for (const path of outlines) path.setAttribute('d', outline);
    // An inline path, not url(#id): Chromium kept a stale clip after the mobile menu collapsed and left the logo bare.
    sheet.style.clipPath = `path("${outline}")`;
    if (canRefract) cluster.classList.toggle('has-lens', updateLens(outline, Math.ceil(origin.width) + bleed.x * 2, Math.ceil(origin.height) + bleed.y * 2));
    updateGlassPreference();
  });
  for (const element of [cluster, ...segments]) glassObserver.observe(element, {box: 'border-box'});
  reducedTransparency.addEventListener('change', updateGlassPreference);
}
navPanel.querySelector('nav').addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link) return;
  startNavJump(link);
  // On phones, let the drop reach the chosen row before the panel closes.
  if (compactNav.matches) setTimeout(() => { navPanel.open = false; }, reducedMotion.matches ? 0 : 380);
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
const footer = document.querySelector('.footer');
const darkSections = [hero, document.querySelector('.journey'), footer];
let footerGlowFrame = 0;
let footerPointer;

function resetFooterGlow() {
  cancelAnimationFrame(footerGlowFrame);
  footerGlowFrame = 0;
  footer.style.removeProperty('--footer-glow-x');
  footer.style.removeProperty('--footer-glow-y');
}

footer.addEventListener('pointermove', event => {
  if (reducedMotion.matches || event.pointerType === 'touch') return;
  footerPointer = event;
  if (footerGlowFrame) return;
  footerGlowFrame = requestAnimationFrame(() => {
    footerGlowFrame = 0;
    const bounds = footer.getBoundingClientRect();
    footer.style.setProperty('--footer-glow-x', (footerPointer.clientX - bounds.left) + 'px');
    footer.style.setProperty('--footer-glow-y', (footerPointer.clientY - bounds.top) + 'px');
  });
}, {passive: true});
footer.addEventListener('pointerleave', resetFooterGlow);
reducedMotion.addEventListener('change', resetFooterGlow);
const progressSampleY = 1;
const navLinks = [...document.querySelectorAll('.mast-inner nav a')];
const sections = navLinks.map(link => document.querySelector(link.hash));
const clamp = n => Math.max(0, Math.min(1, n));
let pendingFrame = false;

// Glass drop behind the current link. The edge facing the next section leads and the other catches up.
const navList = navPanel.querySelector('nav');
const navDrop = document.createElement('span');
navDrop.className = 'nav-drop';
navDrop.setAttribute('aria-hidden', 'true');
navList.prepend(navDrop);
navList.classList.add('has-drop');
let dropLink = null;
function moveNavDrop(link, animate = true) {
  const visible = Boolean(link?.offsetWidth);
  navDrop.classList.toggle('is-visible', visible);
  if (!visible) { dropLink = null; return; }
  const slide = animate && dropLink && dropLink !== link && !reducedMotion.matches;
  if (slide) navDrop.dataset.direction = navLinks.indexOf(link) > navLinks.indexOf(dropLink) ? 'forward' : 'back';
  else delete navDrop.dataset.direction;
  const {offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height} = link;
  Object.assign(navDrop.style, {
    left: `${left}px`, top: `${top}px`,
    right: `${navList.clientWidth - left - width}px`, bottom: `${navList.clientHeight - top - height}px`,
  });
  if (slide) {
    const squash = compactNav.matches ? 'scaleX(.95)' : 'scaleY(.84)';
    navDrop.animate({transform: ['none', squash, 'none']}, {duration: 420, easing: 'ease-in-out'});
  }
  dropLink = link;
}
new ResizeObserver(() => moveNavDrop(navLinks.find(link => link.hasAttribute('aria-current')), false)).observe(navList);

// A tapped link stays current, with the header in view, until its scroll settles.
let navJump = null;
let navJumpTimer;
function endNavJump() {
  clearTimeout(navJumpTimer);
  if (!navJump) return;
  navJump = null;
  queueScrollUpdate();
}
function holdNavJump() {
  clearTimeout(navJumpTimer);
  navJumpTimer = setTimeout(endNavJump, 450);
}
function startNavJump(link) {
  navJump = link;
  holdNavJump();
  queueScrollUpdate();
}
for (const type of ['wheel', 'touchmove']) addEventListener(type, endNavJump, {passive: true});

function updateScroll() {
  pendingFrame = false;
  const root = document.documentElement;
  const heroEnd = hero.getBoundingClientRect().bottom;
  const roadBox = road.getBoundingClientRect();
  const current = navJump ? navLinks.indexOf(navJump) : sections.findLastIndex(section => section.getBoundingClientRect().top <= innerHeight * .35);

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
  updateMasthead();
  navLinks.forEach((link, index) => {
    if (index === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  if (navLinks[current] !== dropLink) moveNavDrop(navLinks[current]);
}

// Header: slide out while scrolling down, glide back in on any scroll up.
const masthead = document.querySelector('.masthead');
let lastScrollY = Math.max(0, scrollY);
let scrollTravel = 0;
function updateMasthead() {
  const y = Math.max(0, scrollY);
  const delta = y - lastScrollY;
  lastScrollY = y;
  masthead.classList.toggle('is-scrolled', y > 24);
  const menuOpen = Boolean(navJump) || languagePanel.open || (compactNav.matches && navPanel.open) || Boolean(masthead.querySelector(':focus-visible'));
  if (y < innerHeight * .25 || menuOpen) {
    scrollTravel = 0;
    masthead.classList.remove('is-hidden');
    return;
  }
  scrollTravel = Math.sign(delta) === Math.sign(scrollTravel) ? scrollTravel + delta : delta;
  if (scrollTravel > 14) masthead.classList.add('is-hidden');
  else if (scrollTravel < -6) masthead.classList.remove('is-hidden');
}
masthead.addEventListener('focusin', event => {
  if (event.target.matches(':focus-visible')) masthead.classList.remove('is-hidden');
});

function queueScrollUpdate(event) {
  if (navJump && event?.type === 'scroll') holdNavJump();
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
