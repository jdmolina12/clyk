'use strict';

const companiesText = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
let companiesQuery = '';
let companiesCategory = 'all';

function openAppCompany(business) {
  let dialog = document.getElementById('app-company-dialog');
  if (!dialog) {
    dialog = merchantElement('dialog', 'app-company-dialog');
    dialog.id = 'app-company-dialog';
    dialog.setAttribute('aria-labelledby', 'app-company-title');
    document.body.append(dialog);
  }
  const title = merchantElement('h2', '', business.name);
  title.id = 'app-company-title';
  const details = merchantElement('div', 'app-company-dialog-title');
  details.append(title, merchantElement('small', '', business.area + ' · ' + merchantCategory(merchantSpanish)));
  const close = merchantElement('button', 'close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Cerrar ficha');
  close.addEventListener('click', () => dialog.close());
  const top = merchantElement('div', 'merchant-identity');
  top.append(merchantAvatar(business), details, close);
  dialog.replaceChildren(top, merchantProfile(business));
  dialog.showModal();
}

function renderAppCompanies(container, province, distances) {
  const heading = merchantElement('h1', '', 'Empresas');
  const filters = merchantElement('div', 'app-company-filters');
  const search = merchantElement('input');
  search.type = 'search';
  search.placeholder = 'Buscar empresas';
  search.setAttribute('aria-label', 'Buscar empresas');
  search.value = companiesQuery;
  const category = merchantElement('select');
  category.setAttribute('aria-label', 'Categoría de empresas');
  category.append(new Option('Todas las categorías', 'all'),
    ...serviceTypes.map(type => new Option(type.name, type.id)));
  category.value = companiesCategory;
  filters.append(search, category);
  const status = merchantElement('p', 'muted');
  status.setAttribute('role', 'status');
  const grid = merchantElement('div', 'service-grid');
  const businesses = localBusinesses.filter(business => distances
    ? distances.has(business.id) : business.province === province);
  if (distances) businesses.sort((a, b) => distances.get(a.id) - distances.get(b.id));

  const update = () => {
    companiesQuery = search.value;
    companiesCategory = category.value;
    const terms = companiesText(companiesQuery.trim()).split(/\s+/).filter(Boolean);
    const matches = businesses.filter(business => {
      const labels = companiesText([business.name, business.area, ...business.address,
        ...business.services.map(service => service.title[0])].join(' '));
      return (companiesCategory === 'all' || business.services.some(service => service.category === companiesCategory))
        && terms.every(term => labels.includes(term));
    });
    status.textContent = matches.length
      ? matches.length + (matches.length === 1 ? ' empresa' : ' empresas')
      : 'No encontramos empresas con estos filtros.';
    grid.replaceChildren(...matches.map(business => {
      const card = merchantElement('button', 'card app-company-card');
      card.dataset.company = business.id;
      card.type = 'button';
      card.append(merchantIdentity(business));
      card.addEventListener('click', () => openAppCompany(business));
      return card;
    }));
  };
  search.addEventListener('input', update);
  category.addEventListener('change', update);
  container.replaceChildren(heading, filters, status, grid);
  update();
}
