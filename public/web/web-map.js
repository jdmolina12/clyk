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
const mapDirectoryTravel = byId('map-directory-travel');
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
const mapStart = {center: [-80, 8.5], zoom: 5.5};
const countryBounds = [[-83.1, 7.1], [-77.05, 9.85]];
const mapPadding = {top: 72, bottom: 42, left: 36, right: 36};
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
let mapInView = false;
let introPlayed = false;
let introTimer;
let directoryTravel;
let mapReturnTimer;
let exploredMap = false;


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

function nearbyMapBusinesses(origin) {
  if (!origin) return new Map();
  return nearbyCatalogDistances(origin, businessesOnMap.map(business => [business.id, business.coordinates]));
}

function regionalCamera() {
  const origin = visitorLocation?.status === 'nearby' ? visitorLocation : undefined;
  if (!origin) {
    return clykMap.cameraForBounds(countryBounds, {padding: 34, maxZoom: 7}) || mapStart;
  }
  const latitudeSpan = catalogRadiusKm / 111.2;
  const longitudeSpan = latitudeSpan / Math.max(.01, Math.cos(origin.latitude * Math.PI / 180));
  const bounds = [[origin.longitude - longitudeSpan, Math.max(-85, origin.latitude - latitudeSpan)],
    [origin.longitude + longitudeSpan, Math.min(85, origin.latitude + latitudeSpan)]];
  return clykMap.cameraForBounds(bounds, {padding: 32, maxZoom: 13.15})
    || {center: [origin.longitude, origin.latitude], zoom: 10};
}

function queueMapReturn(delay) {
  clearTimeout(mapReturnTimer);
  if (!exploredMap || currentBusiness || visitorLocation?.status !== 'nearby') return;
  mapReturnTimer = setTimeout(() => {
    if (clykMap?.isMoving() || currentBusiness || !exploredMap) return;
    exploredMap = false;
    approachMap(640);
  }, delay);
}

function approachMap(duration) {
  if (mapStatus !== 'ready') return;
  const camera = regionalCamera();
  if (reducedMotion.matches || !duration) clykMap.jumpTo(camera);
  else clykMap.flyTo({...camera, duration, curve: 1.18});
}

function startMapIntro() {
  if (!mapInView || mapStatus !== 'ready' || introPlayed || introTimer) return;
  if (reducedMotion.matches) {
    introPlayed = true;
    approachMap(0);
    return;
  }
  // Leave the country view on screen briefly before starting the approach.
  introTimer = setTimeout(() => {
    introTimer = undefined;
    introPlayed = true;
    approachMap(1250);
  }, 460);
}

function takeMapControl() {
  clearTimeout(mapReturnTimer);
  exploredMap = false;
  clearTimeout(introTimer);
  introTimer = undefined;
  introPlayed = true;
}

function showNearbyBusinesses() {
  if (mapStatus !== 'ready') return;
  takeMapControl();
  currentBusiness = undefined;
  renderMapDetails();
  syncMapSelection();
  const origin = visitorLocation?.status === 'nearby' ? visitorLocation : undefined;
  mapNearbyStatus.hidden = !origin || nearbyMapBusinesses(origin).size > 0;
  mapLocationStatus.hidden = true;
  approachMap(630);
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
  const directoryMinutes = directoryTravel?.origin === visitorLocation && directoryTravel?.minutes?.get(business.id);
  const estimate = directoryMinutes ? {status: 'ready', minutes: directoryMinutes}
    : routeEstimate?.business?.id === business.id && routeEstimate.origin === visitorLocation ? routeEstimate : undefined;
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
  placeMapLabels();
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
  const directions = businessLink(say('Cómo llegar', 'Directions'), merchantGoogleUrl(business, true), 'button map-service-link');
  const navigate = businessLink(say('Iniciar ruta', 'Start navigation'), merchantGoogleUrl(business, true, true), 'map-secondary-link');
  for (const link of [directions, navigate]) {
    link.target = '_blank';
    link.rel = 'noopener';
  }
  const target = new URL(location.pathname, location.origin);
  target.searchParams.set('provincia', business.province);
  target.searchParams.set('buscar',business.name);
  target.hash = business.isDirectory ? business.id : 'servicios';
  const services = businessLink(say('Ver planes', 'View plans'), target.href, 'button button-lime');
  const reserveOptions = liveServices.filter(service => service.business_id === business.id);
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
      if (profile) {
        profile.open = true;
        profile.querySelector('.directory-rates').open = true;
      }
      listing.tabIndex = -1;
      listing.focus({preventScroll: true});
      listing.scrollIntoView({block: 'start'});
    }
  });
  actions.append(services);
  if (reserveOptions.length === 1) {
    actions.append(businessLink(say('Reservar', 'Book'), '/reservar?service_id='
      + encodeURIComponent(reserveOptions[0].id), 'button map-service-link'));
    directions.className = 'map-secondary-link';
    linksInSecondRow(actions, directions, navigate);
  } else {
    actions.append(directions);
    if (reserveOptions.length > 1) {
      const reserve = businessLink(say('Reservar', 'Book'), target.href, 'map-secondary-link');
      reserve.addEventListener('click', event => {
        if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
          event.preventDefault();
          services.click();
        }
      });
      linksInSecondRow(actions, reserve, navigate);
    } else {
      const google = externalMerchantLink('Google Maps', merchantGoogleUrl(business), 'map-secondary-link');
      linksInSecondRow(actions, google, navigate);
    }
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

function linksInSecondRow(actions, ...links) {
  const row = make('div', 'map-secondary-actions');
  row.append(...links);
  actions.append(row);
}

function centerOnBusiness(business) {
  if (mapStatus !== 'ready') return;
  const view = {center: business.coordinates.slice().reverse(), zoom: Math.max(16.25, clykMap.getZoom()), offset: [0, -88]};
  // Ease rather than fly for nearby places; the pin stays above the details.
  if (reducedMotion.matches) clykMap.easeTo({...view, duration: 0});
  else clykMap.easeTo({...view, duration: 670});
}

function openMapBusiness(business, trigger, keyboard = false, scroll = false) {
  takeMapControl();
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
  const origin = visitorLocation?.status === 'nearby' ? visitorLocation : undefined;
  const distances = nearbyMapBusinesses(origin);
  const travel = directoryTravel?.origin === origin ? directoryTravel : undefined;
  const matching = visibleMapBusinesses();
  if (distances.size) {
    matching.sort((a, b) => (distances.get(a.id) ?? Infinity) - (distances.get(b.id) ?? Infinity));
  }
  renderDirectoryTravel(origin, distances, travel);
  if (!matching.length) {
    const message = catalogLoading ? say('Cargando comercios…', 'Loading businesses…')
      : say('No hay comercios con ubicación registrada que coincidan.', 'No businesses with registered locations match your search.');
    mapDirectory.replaceChildren(make('p', 'map-no-results', message));
    return;
  }
  const scroll = mapDirectory.scrollTop;
  mapDirectory.replaceChildren(...matching.map(business => {
    const button = make('button', 'map-directory-entry');
    button.type = 'button';
    button.dataset.mapBusiness = business.id;
    button.setAttribute('aria-controls', 'map-details');
    button.setAttribute('aria-expanded', String(business.id === currentBusiness?.id));
    const copy = make('span', 'map-directory-copy');
    copy.append(make('strong', '', business.name), make('small', '', business.area));
    const minutes = travel?.minutes?.get(business.id);
    if (minutes) {
      copy.append(make('span', 'map-card-time', say('A ', 'About ') + minutes + say(' min en auto', ' min by car')));
    }
    const arrow = make('span', 'map-directory-arrow');
    arrow.innerHTML='<svg class="ui-icon" aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5M7 5h12v12"/></svg>';
    arrow.setAttribute('aria-hidden', 'true');
    button.append(merchantAvatar(business, 'merchant-avatar map-directory-pin'), copy, arrow);
    button.addEventListener('click', event => openMapBusiness(business, button, event.detail === 0, true));
    return button;
  }));
  mapDirectory.scrollTop = scroll;
}

function renderDirectoryTravel(origin, distances, travel) {
  mapDirectoryTravel.hidden = !origin || origin.accuracy > 500 || !distances.size;
  if (mapDirectoryTravel.hidden) return;
  const note = make('span', '', travel?.status === 'ready'
    ? say('Tiempos estimados sin tráfico en vivo.', 'Estimated times without live traffic.')
    : travel?.status === 'failed' ? say('No pudimos calcular los tiempos.', 'Could not calculate drive times.')
      : say('Se comparte el punto de partida con OSRM.', 'Your starting point is shared with OSRM.'));
  note.setAttribute('role', 'status');
  if (travel?.status === 'ready') {
    mapDirectoryTravel.replaceChildren(note);
    return;
  }
  const calculate = make('button', 'map-drive-toggle',
    travel?.status === 'pending' ? say('Calculando…', 'Calculating…') : say('Calcular tiempos en auto', 'Estimate drive times'));
  calculate.type = 'button';
  calculate.disabled = directoryTravel?.status === 'pending';
  calculate.addEventListener('click', () => estimateDirectoryTravel(origin, distances));
  mapDirectoryTravel.replaceChildren(calculate, note);
}

async function estimateDirectoryTravel(origin, distances) {
  if (directoryTravel?.status === 'pending' || performance.now() - lastRouteRequest < 1000) return;
  lastRouteRequest = performance.now();
  const places = businessesOnMap.filter(business => distances.has(business.id))
    .sort((a, b) => distances.get(a.id) - distances.get(b.id)).slice(0, 12);
  const attempt = {origin, status: 'pending'};
  directoryTravel = attempt;
  renderMapDirectory();
  try {
    const start = [origin.longitude.toFixed(4), origin.latitude.toFixed(4)].join(',');
    const coordinates = [start, ...places.map(business => business.coordinates.slice().reverse().join(','))];
    const url = new URL('https://routing.openstreetmap.de/routed-car/table/v1/driving/' + coordinates.join(';'));
    url.searchParams.set('sources', '0');
    url.searchParams.set('destinations', places.map((_, index) => index + 1).join(';'));
    const response = await fetch(url, {signal: AbortSignal.timeout(8500), cache: 'no-store', credentials: 'omit'});
    if (!response.ok) throw new Error('Travel estimates unavailable');
    const data = await response.json();
    const durations = data.durations?.[0];
    if (data.code !== 'Ok' || durations?.length !== places.length) throw new Error('Invalid travel estimates');
    attempt.minutes = new Map();
    durations.forEach((seconds, index) => {
      if (Number.isFinite(seconds) && seconds >= 0) {
        attempt.minutes.set(places[index].id, Math.max(1, Math.round(seconds / 60)));
      }
    });
    attempt.status = attempt.minutes.size ? 'ready' : 'failed';
  } catch {
    attempt.status = 'failed';
  }
  renderMapDirectory();
  renderDriveTime();
}

function installMapPins() {
  for (const [index, business] of businessesOnMap.entries()) {
    const pin = make('button', 'map-merchant-pin');
    pin.type = 'button';
    pin.tabIndex = clykMap.getZoom() >= 10.4 ? 0 : -1;
    pin.style.setProperty('--pin-delay', Math.min(index, 8) * 36 + 'ms');
    pin.setAttribute('aria-label', business.name);
    pin.setAttribute('aria-controls', 'map-details');
    const image = merchantIcon(mapIcons.default, 'map-marker-image');
    const name = make('span', 'map-marker-name');
    name.append(merchantAvatar(business, 'merchant-avatar map-label-logo'), make('span', '', business.name));
    name.setAttribute('aria-hidden', 'true');
    pin.append(image, name);
    if (business.isDirectory) pin.classList.add('map-directory-marker');
    if (business.logo && business.isDirectory) pin.classList.add('has-merchant-logo');
    pin.addEventListener('click', event => {
      event.stopPropagation();
      openMapBusiness(business, pin, event.detail === 0);
    });
    const marker=new mapLibrary.Marker({element: pin, anchor: 'bottom', offset: [0, 5]})
      .setLngLat(business.coordinates.slice().reverse()).addTo(clykMap);
    pinsOnMap.set(business.id, {node: pin, image, marker, name});
  }
  updateMapPins();
  syncMapSelection();
}

function updateMapPins() {
  const zoom = clykMap.getZoom();
  const shopZoom = visitorLocation?.status === 'nearby' ? 8.7 : 10.4;
  const level = zoom < 8.7 ? 'country' : zoom < shopZoom ? 'area' : 'shops';
  if (mapCanvas.dataset.markerLevel === level) return;
  mapCanvas.dataset.markerLevel = level;
  for (const pin of pinsOnMap.values()) pin.node.tabIndex = level === 'shops' ? 0 : -1;
}

function placeMapLabels() {
  if (mapStatus !== 'ready' || !clykMap) return;
  const zoom = clykMap.getZoom();
  const pins = [...pinsOnMap.values()].map(pin => ({
    ...pin, point: clykMap.project(pin.marker.getLngLat()),
    selected: pin.node.classList.contains('is-selected'),
  }));
  const width = mapCanvas.clientWidth;
  const height = mapCanvas.clientHeight;
  const occupied = pins.map(({point}) => [point.x - 12, point.y - 35, point.x + 12, point.y + 4]);
  pins.sort((a, b) => Number(b.selected) - Number(a.selected));
  for (const {node, point, name, selected} of pins) {
    delete node.dataset.labelSide;
    if (zoom < 11.7 || (!selected && zoom < 15 && !node.classList.contains('has-merchant-logo'))) continue;
    const w = name.offsetWidth;
    const h = name.offsetHeight;
    const y = point.y - 20 - h / 2;
    const left = [point.x - 16 - w, y, point.x - 16, y + h];
    const right = [point.x + 16, y, point.x + 16 + w, y + h];
    const above = [point.x - w / 2, point.y - 43 - h, point.x + w / 2, point.y - 43];
    const sides = point.x < width / 2 ? [['right', right], ['left', left]] : [['left', left], ['right', right]];
    if (selected) sides.unshift(['above', above]);
    const match = sides.find(([, [x1, y1, x2, y2]]) =>
      x1 >= 8 && y1 >= 59 && x2 <= width - 8 && y2 <= height - 12
      && !occupied.some(([a, b, c, d]) => x1 < c && x2 > a && y1 < d && y2 > b));
    if (match) {
      node.dataset.labelSide = match[0];
      occupied.push(match[1]);
    }
  }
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
      import('./web-assets/maplibre/maplibre-gl.mjs'), import('./web-map-style.mjs?v=2'), loadMapCss(),
    ]);
    mapLibrary = library;
    mapLibrary.setWorkerUrl(new URL('/web/web-assets/maplibre/maplibre-gl-worker.mjs?v=2', document.baseURI).href);
    const instance = new mapLibrary.Map({
      container: mapCanvas,
      style: style.default,
      ...mapStart,
      minZoom: 4.5,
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
    instance.jumpTo(instance.cameraForBounds(countryBounds, {padding: 34, maxZoom: 7}) || mapStart);
    await new Promise((resolve, reject) => {
      const layers = ['clyk-water', 'clyk-main-roads', 'clyk-places', 'clyk-neighborhoods'];
      const confirmMapData = () => {
        if (!instance.isStyleLoaded() || !instance.getSource('panama')) return;
        if (!instance.queryRenderedFeatures({layers}).length) return;
        finish();
        resolve();
      };
      const deadline = setTimeout(() => {
        finish();
        reject(new Error('Map data unavailable'));
      }, 14000);
      function finish() {
        clearTimeout(deadline);
        instance.off('render', confirmMapData);
      }
      instance.on('render', confirmMapData);
    });
    mapStatus = 'ready';
    mapCanvas.querySelector('.maplibregl-compact-show summary')?.click();
    installMapPins();
    instance.on('zoom', updateMapPins);
    instance.on('moveend', () => {
      placeMapLabels();
      queueMapReturn(8000);
    });
    instance.on('resize', placeMapLabels);
    instance.on('movestart', event => {
      if (!event.originalEvent) return;
      takeMapControl();
      exploredMap = true;
    });
    updateMapPins();
    renderMapLocation();
    if (currentBusiness) centerOnBusiness(currentBusiness);
    else startMapIntro();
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
mapPanel.addEventListener('pointerleave', event => {
  if (event.pointerType !== 'touch') queueMapReturn(600);
});
mapNearby.addEventListener('click', showNearbyBusinesses);
mapLocate.addEventListener('click', async () => {
  takeMapControl();
  mapNearbyStatus.hidden = true;
  usingMapLocation = true;
  if (visitorLocation?.status === 'nearby') {
    approachMap(540);
    return;
  }
  const lookup = requestLocation();
  renderMapLocation();
  await lookup;
  renderMapLocation();
});
document.addEventListener('clyk:location', () => {
  renderMapLocation();
  if (mapStatus === 'ready') updateMapPins();
  renderDriveTime();
  renderMapDirectory();
  if (visitorLocation?.status === 'nearby' && introPlayed && (!currentBusiness || usingMapLocation)) approachMap(740);
});
for (const [id, direction] of [['map-zoom-in', 1], ['map-zoom-out', -1]]) {
  byId(id).addEventListener('click', () => {
    if (mapStatus !== 'ready') return;
    takeMapControl();
    exploredMap = true;
    clykMap.zoomTo(clykMap.getZoom() + direction, {duration: reducedMotion.matches ? 0 : 290});
  });
}
byId('map-reset').addEventListener('click', () => {
  takeMapControl();
  mapNearbyStatus.hidden = true;
  currentBusiness = undefined;
  renderMapDetails();
  syncMapSelection();
  approachMap(630);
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
   updateMapPins();
 }
 renderMapDirectory();
});
renderMapDirectory();
const mapPreload = new IntersectionObserver(entries => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  mapPreload.disconnect();
  openClykMap();
}, {rootMargin: '220px'});
mapPreload.observe(mapPanel);

const mapEntrance = new IntersectionObserver(entries => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  mapEntrance.disconnect();
  mapInView = true;
  startMapIntro();
}, {threshold: .22});
mapEntrance.observe(mapPanel);

document.addEventListener('clyk:show-business', ({detail}) => {
  const business = businessesOnMap.find(item => item.id === detail);
  if (!business) return;
  openMapBusiness(business, null);
  openClykMap();
});
