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

  const searchOrigin = {
    latitude: Math.round(location.latitude * 100) / 100,
    longitude: Math.round(location.longitude * 100) / 100,
  };
  nearbyDistances = location.status === 'nearby' ? nearbyCatalogDistances(searchOrigin, [
    ...liveMapBusinesses().map(business => [business.id, business.coordinates]),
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

function businessLink(label,href,className=''){const a=make('a',className,label);a.href=href;return a;}
let liveServices=[],liveCatalogFailed=false,liveCatalogLoading=true;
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
function renderShowcase(){
 const target=byId('showcase-results'),terms=normalize(search.value.trim()).split(/\s+/).filter(Boolean);
 const grouped=new Map();
 for(const s of showcaseServices){if(!grouped.has(s.business_id))grouped.set(s.business_id,[]);grouped.get(s.business_id).push(s);}
 const groups=[...grouped.values()].sort((a,b)=>Number(b[0].province===province.value)-Number(a[0].province===province.value));
 target.replaceChildren();
 for(const group of groups){
 const s=group[0];if(!group.some(x=>(category==='all'||x.category_slug===category)&&terms.every(t=>normalize([x.name,x.business_name,x.province,x.district].join(' ')).includes(t))))continue;
 const card=make('article','service-card showcase-card'),top=make('div','service-top'),cat=categories.find(x=>x.id===s.category_slug);
 top.append(make('span','service-category',cat?say(cat.name,cat.en):s.category_slug),make('span','showcase-label',say('Demostración','Demo')));
 const offerings=make('div','showcase-offerings');
 for(const item of group){const row=make('div','showcase-service-row');row.append(make('span','',item.name),make('strong','',money(item.price)));offerings.append(row);}
 const bottom=make('div','service-end');bottom.append(make('span','showcase-duration',group.length+say(' servicios',' services')),businessLink(say('Ver comercio','View business'),'/demo?business_id='+encodeURIComponent(s.business_id),'button button-lime'));
 card.append(top,make('h3','',s.business_name),make('p','service-shop',s.district+' · '+s.province),offerings,bottom);target.append(card);
 }
 if(!target.children.length)target.append(make('p','empty',say('No hay ejemplos con estos filtros.','No examples match these filters.')));
}
function renderResults(){
 renderShowcase();
 const terms=normalize(search.value.trim()).split(/\s+/).filter(Boolean);
 const matching=liveServices.filter(s=>(nearbyDistances?nearbyDistances.has(s.business_id):s.province===province.value)&&(category==='all'||s.category_slug===category)&&terms.every(t=>normalize([s.name,s.description,s.business_name,s.district,s.category_name,s.address].join(' ')).includes(t)));
 if(nearbyDistances)matching.sort((a,b)=>nearbyDistances.get(a.business_id)-nearbyDistances.get(b.business_id));
 const place=nearbyDistances?say(' cerca de ti',' near you'):say(' en ',' in ')+province.value;
 byId('results-status').textContent=liveCatalogLoading?say('Cargando servicios…','Loading services…'):matching.length+(matching.length===1?say(' servicio',' service'):say(' servicios',' services'))+place;
 if(matching.length)results.replaceChildren(...matching.slice(0,limit).map(serviceCard));
 else {const empty=make('div','empty');empty.append(make('p','',liveCatalogLoading?say('Cargando catálogo…','Loading catalog…'):liveCatalogFailed?say('No pudimos cargar los servicios. Intenta nuevamente.','Unable to load services. Try again.'):nearbyDistances?say('No hay servicios con ubicación registrada en este radio. Puedes elegir una provincia.','No services with a registered location in this radius. Choose a province.'):say('No hay servicios publicados con estos filtros.','No published services match these filters.')));
 if(liveCatalogFailed){const retry=make('button','button button-outline',say('Reintentar','Retry'));retry.type='button';retry.onclick=loadLiveCatalog;empty.append(retry);}
 else if(!liveCatalogLoading){const reset=make('button','button button-outline',say('Quitar filtros','Clear filters'));reset.type='button';reset.dataset.reset='';empty.append(reset);}results.replaceChildren(empty);}
 showMore.hidden=matching.length<=limit;
}
async function loadLiveCatalog(){
 liveCatalogLoading=true;renderResults();
 try{const r=await fetch('/api/catalog',{cache:'no-store'});if(!r.ok)throw Error('catalog');const d=await r.json();liveServices=Array.isArray(d.services)?d.services:[];liveCatalogFailed=false;
 if(nearbyDistances&&visitorLocation?.status==='nearby')nearbyDistances=nearbyCatalogDistances(visitorLocation,liveMapBusinesses().map(b=>[b.id,b.coordinates]));
 }catch{liveCatalogFailed=true;}finally{liveCatalogLoading=false;renderResults();document.dispatchEvent(new Event('clyk:catalog'));}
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
    for (const [index, segment] of segments.filter(node=>node.getClientRects().length>0&&node.getBoundingClientRect().width>0).entries()) {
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
  updateMasthead();
  navLinks.forEach((link, index) => {
    if (index === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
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
  const menuOpen = languagePanel.open || (compactNav.matches && navPanel.open) || Boolean(masthead.querySelector(':focus-visible'));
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
