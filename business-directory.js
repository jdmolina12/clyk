'use strict';

const merchantSpanish = spanish => spanish;

function merchantElement(tag, className, label) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (label) element.textContent = label;
  return element;
}

function merchantAvatar(business, className = '') {
  const classes = 'merchant-avatar ' + className;
  const initials = merchantElement('span', classes, business.initials);
  initials.setAttribute('aria-hidden', 'true');
  if (!business.logo) return initials;
  const logo = merchantElement('img', classes);
  logo.alt = '';
  logo.addEventListener('error', () => logo.replaceWith(initials), {once: true});
  logo.src = business.logo;
  return logo;
}

function merchantCategory(translate) {
  return translate('Lavado automotriz', 'Car wash');
}

function merchantLocation(business, translate) {
  const address = translate(...business.address);
  return address.includes(business.area) ? address : business.area + ' · ' + address;
}

function merchantWebUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function merchantDirections(business, navigate = false) {
  let url = merchantWebUrl(business.directions);
  if (!url && business.coordinates?.length === 2 && business.coordinates.every(Number.isFinite)) {
    url = new URL('https://www.google.com/maps/dir/');
    url.searchParams.set('api', '1');
    url.searchParams.set('destination', business.coordinates.join(','));
    url.searchParams.set('travelmode', 'driving');
  }
  if (navigate) url?.searchParams.set('dir_action', 'navigate');
  return url?.href ?? null;
}

function merchantAnchor(label, href, className = '') {
  const link = merchantElement('a', className, label);
  link.href = href;
  if (href.startsWith('https:')) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  return link;
}

function merchantActionLinks(business, translate = merchantSpanish) {
  const directions = merchantDirections(business);
  const phone = /^\+507\d{8}$/.test(business.phone) ? business.phone : null;
  return [
    directions && merchantAnchor(translate('Cómo llegar', 'Directions'), directions, 'merchant-action-primary'),
    phone && merchantAnchor(translate('Llamar', 'Call'), 'tel:' + phone),
    merchantWebUrl(business.instagram) && merchantAnchor('Instagram', business.instagram),
    merchantWebUrl(business.waze) && merchantAnchor('Waze', business.waze),
  ].filter(Boolean);
}

function merchantFacts(business, translate = merchantSpanish) {
  const facts = merchantElement('div', 'merchant-facts');
  facts.append(
    merchantElement('p', '', translate(...business.hours)),
    merchantElement('p', '', business.services.map(service => translate(...service.title)).join(' · ')),
  );
  if (business.catalogRecord) {
    facts.append(merchantElement('p', 'merchant-quote', translate('Consultar al negocio', 'Check with the business')));
  }
  if (business.id === 'eco-service') {
    facts.append(merchantElement('p', '', translate('Bajo el segundo puente elevado de Coloncito.', 'Under the second overpass in Coloncito.')));
  } else if (business.id === 'west-car-wash-coronado') {
    facts.append(merchantElement('p', '', translate(
      'Junto a The Spot Coronado y La Casa de las Baterías. Teléfono del establecimiento compartido.',
      'Next to The Spot Coronado and La Casa de las Baterías. Shared business phone.',
    )));
  }
  return facts;
}

function merchantIdentity(business, translate = merchantSpanish) {
  const identity = merchantElement('div', 'merchant-identity');
  const info = merchantElement('div', 'merchant-name');
  info.append(
    merchantElement('strong', '', business.name),
    merchantElement('small', '', business.area + ' · ' + merchantCategory(translate)),
  );
  identity.append(merchantAvatar(business), info);
  return identity;
}

function merchantProfile(business, translate = merchantSpanish) {
  const profile = merchantElement('div', 'merchant-profile');
  const actions = merchantElement('div', 'merchant-contact');
  actions.append(...merchantActionLinks(business, translate));
  profile.append(
    merchantElement('p', 'merchant-address', merchantLocation(business, translate)),
    merchantFacts(business, translate),
    actions,
  );
  return profile;
}
