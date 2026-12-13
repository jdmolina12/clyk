'use strict';

const mapCanvas = byId('clyk-map');
const mapPanel = byId('map-panel');
const mapText = byId('map-message');
const mapRetry = byId('map-retry');
const mapDetails = byId('map-details');
const mapLocate = byId('map-locate');
const mapLocationStatus = byId('map-location-status');
const mapNearby = byId('map-nearby');
const mapNearbyStatus = byId('map-nearby-status');
const mapSearch = byId('map-search');
const mapDirectory = byId('map-businesses');
function mapBusinesses() {
  const listed = directoryBusinesses.filter(business => business.coordinates);
  const ids = new Set(listed.map(business => business.id));
  const coordinates = new Set(listed.map(business => business.coordinates.join(',')));
  return [...listed, ...liveMapBusinesses().filter(business =>
    !ids.has(business.id) && !coordinates.has(business.coordinates.join(',')))];
}

let businessesOnMap = mapBusinesses();
const pinsOnMap = new Map();
const mapIcons = {default: '/web/web-assets/map-pin-lime.svg', selected: '/web/web-assets/map-pin-violet.svg'};
const mapStart = {center: [-79.922, 8.544], zoom: 11.7};
let clykMap;
let mapStatus = 'loading';
let mapLibrary;
let currentBusiness;
let lastMapTrigger;
let loadingMap = false;
let mapStylesheet;
let userMarker;
let usingMapLocation = false;
let routeEstimate;
let routePending = false;
let lastRouteRequest = -Infinity;

function renderMapStatus() {
  const failed = mapStatus === 'failed';
  const available = mapStatus === 'ready';
  mapPanel.toggleAttribute('data-map-ready', available);
  mapNearby.disabled = !available;
  byId('map-controls').hidden = !available;
  byId('map-load').hidden = available;
  mapRetry.hidden = !failed;
  mapText.textContent = failed ? say(
    'El mapa no pudo cargar. Puedes abrir la ficha del comercio o ver la ruta.',
    'The map could not load. You can still open the business card or directions.',
  ) : say('Cargando mapa…', 'Loading map…');
}

function centerOnVisitor() {
  if (mapStatus !== 'ready' || visitorLocation?.status !== 'nearby') return;
  clykMap.easeTo({
    center: [visitorLocation.longitude, visitorLocation.latitude],
    zoom: mapStart.zoom,
    duration: reducedMotion.matches ? 0 : 540,
  });
}

function fitDirectoryMap(duration = 0) {
  const points = directoryBusinesses.filter(business => business.coordinates)
    .map(business => business.coordinates.slice().reverse());
  if (!points.length) {
    clykMap.easeTo({...mapStart, duration});
    return;
  }
  const bounds = new mapLibrary.LngLatBounds(points[0], points[0]);
  for (const point of points.slice(1)) bounds.extend(point);
  clykMap.fitBounds(bounds, {padding: {top: 75, bottom: 46, left: 29, right: 29},
    maxZoom: 13.15, duration, linear: true});
}

function showNearbyBusinesses() {
  if (mapStatus !== 'ready') return;
  currentBusiness = undefined;
  renderMapDetails();
  syncMapSelection();
  const origin = visitorLocation?.status === 'nearby' ? visitorLocation : undefined;
  const nearby = origin ? nearbyCatalogDistances(origin, businessesOnMap.map(business =>
    [business.id, business.coordinates])) : undefined;
  const places = businessesOnMap.filter(business => !nearby || nearby.has(business.id));
  mapNearbyStatus.hidden = !origin || places.length > 0;
  mapLocationStatus.hidden = true;
  const duration = reducedMotion.matches ? 0 : 800;
  const points = places.map(business => business.coordinates.slice().reverse());
  if (origin) points.push([origin.longitude, origin.latitude]);
  if (!points.length) return;
  const zoom = Math.min(13.15, clykMap.getZoom());
  if (points.length === 1) {
    clykMap.easeTo({center: points[0], zoom, duration});
  } else {
    const bounds = new mapLibrary.LngLatBounds(points[0], points[0]);
    for (const point of points.slice(1)) bounds.extend(point);
    clykMap.fitBounds(bounds, {padding: 65, maxZoom: zoom, duration, linear: true});
  }
}

function renderMapLocation() {
  const found = visitorLocation?.status === 'nearby';
  mapLocate.toggleAttribute('data-has-location', found);
  mapLocate.disabled = usingMapLocation && requestingLocation;
  mapLocationStatus.hidden = !usingMapLocation || found;
  if (!mapLocationStatus.hidden) {
    const status = requestingLocation ? 'pending' : visitorLocation?.status;
    mapLocationStatus.textContent = geoMessages[status] ? say(...geoMessages[status]) : '';
    mapLocationStatus.hidden = !status;
  }
  if (mapStatus !== 'ready' || !found) {
    userMarker?.remove();
    userMarker = undefined;
    return;
  }
  if (!userMarker) {
    const dot = make('div', 'map-user-position');
    dot.setAttribute('role', 'img');
    userMarker = new mapLibrary.Marker({element: dot, anchor: 'center'});
    userMarker.setLngLat([visitorLocation.longitude, visitorLocation.latitude]).addTo(clykMap);
  } else {
    userMarker.setLngLat([visitorLocation.longitude, visitorLocation.latitude]);
  }
  const dot = userMarker.getElement();
  const accuracy = new Intl.NumberFormat(numberLocale(), {
    style: 'unit', unit: 'meter', maximumFractionDigits: 0,
  }).format(visitorLocation.accuracy);
  const label = say('Tu ubicación · precisión de ', 'Your location · accuracy ') + accuracy;
  dot.title = label;
  dot.setAttribute('aria-label', label);
}

async function calculateDriveTime(business) {
  const origin = visitorLocation;
  if (origin?.status !== 'nearby' || routePending || performance.now() - lastRouteRequest < 1000) return;
  routePending = true;
  lastRouteRequest = performance.now();
  routeEstimate = {business, origin, status: 'pending'};
  renderDriveTime();
  try {
    const start = [origin.longitude.toFixed(4), origin.latitude.toFixed(4)].join(',');
    const end = business.coordinates.slice().reverse().join(',');
    const url = new URL('https://routing.openstreetmap.de/routed-car/route/v1/driving/' + start + ';' + end);
    url.searchParams.set('overview', 'false');
    url.searchParams.set('radiuses', '250;150');
    const response = await fetch(url, {signal: AbortSignal.timeout(8500), cache: 'no-store', credentials: 'omit'});
    if (!response.ok) throw new Error('Route unavailable');
    const data = await response.json();
    const seconds = data.routes?.[0]?.duration;
    if (data.code !== 'Ok' || !Number.isFinite(seconds) || seconds < 0) throw new Error('No valid route');
    routeEstimate = {business, origin, status: 'ready', minutes: Math.max(1, Math.round(seconds / 60))};
  } catch {
    routeEstimate = {business, origin, status: 'failed'};
  } finally {
    routePending = false;
    renderDriveTime();
  }
}

function renderDriveTime() {
  const panel = byId('map-drive-time');
  if (!panel || !currentBusiness) return;
  const business = currentBusiness;
  const located = visitorLocation?.status === 'nearby';
  const canEstimate = located && visitorLocation.accuracy <= 500;
  const estimate = routeEstimate?.business === business && routeEstimate.origin === visitorLocation
    ? routeEstimate : undefined;
  const control = make('button', '', canEstimate
    ? say('Calcular tiempo en auto', 'Estimate drive time')
    : located ? say('Actualizar ubicación', 'Refresh location')
    : say('Activa tu ubicación para estimar el viaje', 'Enable location to estimate the drive'));
  control.type = 'button';
  control.disabled = routePending || requestingLocation;
  control.addEventListener('click', async () => {
    if (canEstimate) {
      calculateDriveTime(business);
    } else {
      const lookup = requestLocation();
      renderDriveTime();
      await lookup;
      renderDriveTime();
    }
  });
  const status = panel.querySelector('[role=status]');
  const content = panel.querySelector('.map-drive-content');
  const toggle = byId('map-drive-toggle');
  const hint = make('p');
  const provider = businessLink('OSRM / FOSSGIS', 'https://routing.openstreetmap.de/about.html', '');
  const correction = businessLink(say('Corregir mapa', 'Fix the map'), 'https://www.openstreetmap.org/fixthemap', '');
  for (const link of [provider, correction]) {
    link.target = '_blank';
    link.rel = 'noopener';
  }
  if (estimate?.status === 'ready') {
    status.textContent = say('A unos ', 'About ') + estimate.minutes + say(' min en auto', ' min by car');
    toggle.textContent = estimate.minutes + say(' min en auto', ' min by car');
    hint.append(say('Estimación sin tráfico en vivo · ', 'Estimate without live traffic · '), provider, ' · ', correction);
    content.replaceChildren(hint);
    return;
  }
  toggle.textContent = say('Tiempo en auto', 'Drive time');
  status.textContent = estimate?.status === 'pending' ? say('Calculando…', 'Calculating…')
    : estimate?.status === 'failed' ? say('Tiempo no disponible. Puedes consultar Google Maps.', 'Drive time unavailable. You can check Google Maps.')
    : located && !canEstimate ? say('Necesitamos una ubicación más precisa para estimar el viaje.', 'The drive estimate needs a more accurate location.')
    : visitorLocation?.status === 'denied' ? say('Revisa el permiso de ubicación en el navegador.', 'Check your browser’s location permission.')
    : visitorLocation && !located ? say('No pudimos obtener tu ubicación. Intenta de nuevo.', 'Your location is unavailable. Try again.')
    : '';
  if (canEstimate) {
    hint.append(say('Para calcular, se comparte el punto de partida con ', 'Calculating shares your starting point with '), provider, ' · ', correction);
  }
  content.replaceChildren(control, ...(canEstimate ? [hint] : []));
}

function merchantIcon(src, className) {
  const icon = make('img', className);
  icon.src = src;
  icon.alt = '';
  return icon;
}

function syncMapSelection() {
  for (const [id, pin] of pinsOnMap) {
    const selected = id === currentBusiness?.id;
    pin.node.classList.toggle('is-selected', selected);
    pin.node.setAttribute('aria-expanded', String(selected));
    pin.image.src = selected ? mapIcons.selected : mapIcons.default;
  }
  for (const button of mapDirectory.querySelectorAll('[data-map-business]')) {
    button.setAttribute('aria-expanded', String(button.dataset.mapBusiness === currentBusiness?.id));
  }
}

function renderMapDetails() {
  mapDetails.hidden = !currentBusiness;
  if (!currentBusiness) {
    mapDetails.replaceChildren();
    return;
  }
  const business = currentBusiness;
  const expandedDriveTime = byId('map-drive-toggle')?.getAttribute('aria-expanded') === 'true'
    && mapDetails.dataset.business === business.id;
  mapDetails.dataset.business = business.id;
  const top = make('div', 'map-details-top');
  const info = make('div', 'map-details-info');
  const heading = make('h3', '', business.name);
  heading.id = 'map-business-title';
  heading.tabIndex = -1;
  const close = make('button', 'map-dismiss', '×');
  close.type = 'button';
  close.setAttribute('aria-label', say('Cerrar ficha', 'Close business details'));
  close.addEventListener('click', () => {
    currentBusiness = undefined;
    renderMapDetails();
    syncMapSelection();
    if (lastMapTrigger?.isConnected) lastMapTrigger.focus({preventScroll: true});
  });
  info.append(heading, make('p', '', business.area + ' · ' + say(...business.address)));
  top.append(merchantAvatar(business, 'merchant-avatar map-business-logo'), info, close);
  const offerings = business.services.map(service => say(...service.title)).join(' · ');
  const facts = make('div', 'map-facts');
  const hours = make('div', 'map-hours');
  const driveToggle = make('button', 'map-drive-toggle', say('Tiempo en auto', 'Drive time'));
  driveToggle.id = 'map-drive-toggle';
  driveToggle.type = 'button';
  driveToggle.setAttribute('aria-controls', 'map-drive-time');
  driveToggle.setAttribute('aria-expanded', String(expandedDriveTime));
  hours.append(make('p', '', say(...business.hours)), driveToggle);
  facts.append(hours, make('p', '', offerings));

  const actions = make('div', 'map-detail-actions');
  const directions = businessLink(say('Cómo llegar', 'Directions'), merchantGoogleUrl(business, true), 'button button-lime');
  const navigate = businessLink(say('Iniciar ruta', 'Start navigation'), merchantGoogleUrl(business, true, true), 'button button-outline');
  for (const link of [directions, navigate]) {
    link.target = '_blank';
    link.rel = 'noopener';
  }
  const target = new URL(location.pathname, location.origin);
  target.searchParams.set('provincia', business.province);
  target.searchParams.set('buscar',business.name);
  target.hash = business.isDirectory ? business.id : 'servicios';
  const label = business.isDirectory ? say('Ver ficha', 'View details') : say('Ver ficha y reservar', 'View listing and book');
  const services = businessLink(label, target.href, 'button map-service-link');
  services.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    province.value = business.province;
    search.value = business.name;
    category = 'all';
    useProvince();
    const listing = business.isDirectory ? byId(business.id)
      : [...results.querySelectorAll('[data-business-id]')].find(node => node.dataset.businessId === business.id);
    if (listing) {
      const profile = listing.querySelector('details');
      if (profile) profile.open = true;
      listing.tabIndex = -1;
      listing.focus({preventScroll: true});
      listing.scrollIntoView({block: 'start'});
    }
  });
  actions.append(directions, navigate, services);
  if (business.isDirectory) {
    actions.append(externalMerchantLink('Google Maps', merchantGoogleUrl(business), 'button button-outline'));
  }
  const driveTime = make('div', 'map-drive-time');
  driveTime.id = 'map-drive-time';
  driveTime.hidden = !expandedDriveTime;
  driveToggle.addEventListener('click', () => {
    driveTime.hidden = !driveTime.hidden;
    driveToggle.setAttribute('aria-expanded', String(!driveTime.hidden));
  });
  const driveStatus = make('div', 'map-drive-result');
  driveStatus.setAttribute('role', 'status');
  driveTime.append(driveStatus, make('div', 'map-drive-content'));
  mapDetails.replaceChildren(top, facts, driveTime, actions);
  renderDriveTime();
}

function centerOnBusiness(business) {
  if (mapStatus !== 'ready') return;
  const view = {center: business.coordinates.slice().reverse(), zoom: Math.max(16.25, clykMap.getZoom()), offset: [0, -88]};
  // Ease rather than fly for nearby places; the pin stays above the details.
  if (reducedMotion.matches) clykMap.easeTo({...view, duration: 0});
  else clykMap.easeTo({...view, duration: 670});
}

function openMapBusiness(business, trigger, keyboard = false, scroll = false) {
  mapNearbyStatus.hidden = true;
  currentBusiness = business;
  lastMapTrigger = trigger;
  renderMapDetails();
  syncMapSelection();
  centerOnBusiness(business);
  if (scroll && compactNav.matches) mapPanel.scrollIntoView({block: 'start'});
  if (keyboard) byId('map-business-title').focus({preventScroll: true});
}

function visibleMapBusinesses() {
  const terms = normalize(mapSearch.value.trim()).split(/\s+/).filter(Boolean);
  return businessesOnMap.filter(business => terms.every(term => normalize([
    business.name, business.area, business.province, ...business.address,
    ...business.services.flatMap(service => service.title),
  ].join(' ')).includes(term)));
}

function renderMapDirectory() {
  const matching = visibleMapBusinesses();
  if (!matching.length) {
    mapDirectory.replaceChildren(make('p', 'map-no-results', say('No hay comercios con ubicación registrada que coincidan.', 'No businesses with registered locations match your search.')));
    return;
  }
  mapDirectory.replaceChildren(...matching.map(business => {
    const button = make('button', 'map-directory-entry');
    button.type = 'button';
    button.dataset.mapBusiness = business.id;
    button.setAttribute('aria-controls', 'map-details');
    button.setAttribute('aria-expanded', String(business.id === currentBusiness?.id));
    const copy = make('span', 'map-directory-copy');
    copy.append(make('strong', '', business.name), make('small', '', business.area));
    const arrow = make('span', 'map-directory-arrow');
    arrow.innerHTML='<svg class="ui-icon" aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5M7 5h12v12"/></svg>';
    arrow.setAttribute('aria-hidden', 'true');
    button.append(merchantAvatar(business, 'merchant-avatar map-directory-pin'), copy, arrow);
    button.addEventListener('click', event => openMapBusiness(business, button, event.detail === 0, true));
    return button;
  }));
}

function installMapPins() {
  for (const business of businessesOnMap) {
    const pin = make('button', 'map-merchant-pin');
    pin.type = 'button';
    pin.setAttribute('aria-label', business.name);
    pin.setAttribute('aria-controls', 'map-details');
    const image = merchantIcon(mapIcons.default, 'map-marker-image');
    const name = make('span', 'map-marker-name', business.name);
    name.setAttribute('aria-hidden', 'true');
    pin.append(image, name);
    if (business.isDirectory) {
      pin.classList.add('map-directory-marker');
      pin.append(merchantAvatar(business, 'merchant-avatar map-pin-avatar'));
    }
    pin.addEventListener('click', event => {
      event.stopPropagation();
      openMapBusiness(business, pin, event.detail === 0);
    });
    const marker=new mapLibrary.Marker({element: pin, anchor: 'bottom', offset: [0, 5]})
      .setLngLat(business.coordinates.slice().reverse()).addTo(clykMap);
    pinsOnMap.set(business.id, {node: pin, image, marker});
  }
  syncMapSelection();
}

function updateVisibleMapLabels() {
  mapCanvas.toggleAttribute('data-zoom-labels', clykMap.getZoom() >= 14.7);
}

function loadMapCss() {
  if (!mapStylesheet) {
    mapStylesheet = new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = '/web/web-assets/maplibre/maplibre-gl.css';
      link.onload = resolve;
      link.onerror = () => {
        link.remove();
        mapStylesheet = undefined;
        reject(new Error('Map stylesheet unavailable'));
      };
      document.head.append(link);
    });
  }
  return mapStylesheet;
}

async function openClykMap() {
  if (loadingMap || mapStatus === 'ready') return;
  loadingMap = true;
  mapStatus = 'loading';
  renderMapStatus();
  try {
    const [library, style] = await Promise.all([
      import('./web-assets/maplibre/maplibre-gl.mjs'), import('./web-map-style.mjs'), loadMapCss(),
    ]);
    mapLibrary = library;
    mapLibrary.setWorkerUrl(new URL('/web/web-assets/maplibre/maplibre-gl-worker.mjs', document.baseURI).href);
    const instance = new mapLibrary.Map({
      container: mapCanvas,
      style: style.default,
      ...mapStart,
      minZoom: 5,
      maxZoom: 19,
      cooperativeGestures: true,
      doubleClickZoom: !matchMedia('(pointer: coarse)').matches,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: {compact: true},
      locale: {
        'AttributionControl.ToggleAttribution': say('Mostrar créditos del mapa', 'Show map credits'),
        'ScrollZoomBlocker.CtrlMessage': say('Usa Ctrl + scroll para acercar el mapa', 'Use Ctrl + scroll to zoom the map'),
        'ScrollZoomBlocker.CmdMessage': say('Usa ⌘ + scroll para acercar el mapa', 'Use ⌘ + scroll to zoom the map'),
        'TouchPanBlocker.Message': say('Usa dos dedos para mover el mapa', 'Use two fingers to move the map'),
      },
    });
    clykMap = instance;
    await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error('Map data unavailable')), 14000);
      instance.once('load', () => {
        clearTimeout(deadline);
        resolve();
      });
    });
    mapStatus = 'ready';
    mapCanvas.querySelector('.maplibregl-compact-show summary')?.click();
    installMapPins();
    instance.on('zoom', updateVisibleMapLabels);
    updateVisibleMapLabels();
    renderMapLocation();
    if (currentBusiness) centerOnBusiness(currentBusiness);
    else if (visitorLocation?.status === 'nearby') centerOnVisitor();
    else fitDirectoryMap();
  } catch {
    clykMap?.remove();
    clykMap = undefined;
    pinsOnMap.clear();
    mapStatus = 'failed';
  } finally {
    loadingMap = false;
    renderMapStatus();
  }
}

byId('map-search-form').addEventListener('submit', event => {
  event.preventDefault();
  const business = visibleMapBusinesses()[0];
  if (business) openMapBusiness(business, mapSearch, true, true);
});
mapSearch.addEventListener('input', renderMapDirectory);
mapRetry.addEventListener('click', openClykMap);
mapNearby.addEventListener('click', showNearbyBusinesses);
mapLocate.addEventListener('click', async () => {
  mapNearbyStatus.hidden = true;
  usingMapLocation = true;
  if (visitorLocation?.status === 'nearby') {
    centerOnVisitor();
    return;
  }
  const lookup = requestLocation();
  renderMapLocation();
  await lookup;
  renderMapLocation();
});
document.addEventListener('clyk:location', () => {
  renderMapLocation();
  renderDriveTime();
  if (!currentBusiness || usingMapLocation) centerOnVisitor();
});
byId('map-zoom-in').addEventListener('click', () => clykMap?.zoomIn({duration: reducedMotion.matches ? 0 : 320}));
byId('map-zoom-out').addEventListener('click', () => clykMap?.zoomOut({duration: reducedMotion.matches ? 0 : 320}));
byId('map-reset').addEventListener('click', () => {
  mapNearbyStatus.hidden = true;
  currentBusiness = undefined;
  renderMapDetails();
  syncMapSelection();
  if (mapStatus === 'ready') fitDirectoryMap(reducedMotion.matches ? 0 : 570);
});
document.addEventListener('clyk:language', () => {
  renderMapStatus();
  renderMapLocation();
  renderMapDirectory();
  renderMapDetails();
});

document.addEventListener('clyk:catalog',()=>{
 businessesOnMap = mapBusinesses();
 if (currentBusiness) {
   currentBusiness = businessesOnMap.find(business => business.id === currentBusiness.id);
   renderMapDetails();
 }
 for(const pin of pinsOnMap.values())pin.marker?.remove();
 pinsOnMap.clear();
 if (mapStatus === 'ready') {
   installMapPins();
   if (!currentBusiness && visitorLocation?.status !== 'nearby') fitDirectoryMap();
 }
 renderMapDirectory();
});
renderMapDirectory();
const mapObserver = new IntersectionObserver(entries => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  mapObserver.disconnect();
  openClykMap();
}, {rootMargin: '240px'});
mapObserver.observe(mapPanel);

document.addEventListener('clyk:show-business', ({detail}) => {
  const business = businessesOnMap.find(item => item.id === detail);
  if (!business) return;
  openMapBusiness(business, null);
  openClykMap();
});
