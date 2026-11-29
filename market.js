const paths = {
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  wash: '<path d="M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Z"/><path d="M8 15a4 4 0 0 0 4 4"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  battery: '<rect x="2" y="6" width="18" height="12" rx="3"/><path d="M22 10v4M11 8l-3 5h5l-2 3"/>',
  home: '<path d="m2 11 10-8 10 8M5 10v11h5v-7h4v7h5V10"/>',
  offer: '<circle cx="12" cy="12" r="9"/><path d="m8 16 8-8M8 8h1M15 16h1"/>',
  ticket: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2ZM8 8h8M8 12h6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M3 21c0-9 18-9 18 0Z"/>'
};
document.querySelectorAll('[data-icon]').forEach(node => {
  node.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + paths[node.dataset.icon] + '</svg>';
});
function drafts() {
  try { return JSON.parse(get('drafts') || '[]'); } catch { return []; }
}
function saveDraft(message) {
  set('drafts', JSON.stringify([message, ...drafts().filter(item => item !== message)].slice(0, 20)));
}
function showScreen() {
  const route = location.hash.slice(1) || 'inicio';
  const home = route === 'inicio' || route === 'lavados';
  el('home').hidden = route !== 'inicio';
  el('lavados').hidden = !home;
  el('request').hidden = true;
  for (const name of ['ofertas','reservas','perfil']) el(name).hidden = route !== name;
  el('perfil').open = route === 'perfil';
  document.querySelector('.searchbar').hidden = !home;
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + route || (home && link.hash === '#inicio')) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  if (route === 'reservas') {
    const history = el('history');
    history.replaceChildren();
    for (const message of drafts()) {
      const item = document.createElement('article');
      item.className = 'card';
      const heading = document.createElement('strong');
      heading.textContent = 'Solicitud preparada · Pendiente de confirmación';
      const body = document.createElement('p');
      body.textContent = message;
      item.append(heading,body);
      history.append(item);
    }
    if (!history.children.length) history.textContent = 'Aquí verás las solicitudes que prepares en este teléfono.';
  }
  window.scrollTo(0,0);
}
function offerFeedback() {
  el('offerStatus').textContent = el('offers').children.length ? '' : el('status').textContent || 'Activa las ofertas y permite usar tu ubicación para consultar disponibilidad.';
  if (coords && el('promos').checked && !el('offers').children.length) el('offerStatus').textContent = 'No hay ofertas disponibles cerca en este momento.';
}
new MutationObserver(offerFeedback).observe(el('status'), {childList:true,subtree:true});
new MutationObserver(offerFeedback).observe(el('offers'), {childList:true});
el('offerLocation').onclick = () => el('loc').click();
el('promos').addEventListener('change',offerFeedback);
el('search').addEventListener('input', () => { el('home').hidden = Boolean(el('search').value.trim()) || location.hash === '#lavados'; });
window.addEventListener('hashchange',showScreen);
showScreen();
offerFeedback();
