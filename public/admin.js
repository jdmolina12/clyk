(() => {
  const by = id => document.getElementById(id);
  const PAGE = 25;
  const SHEET_LIMIT = 999; // lib/admin.mjs lee hasta la fila 1000, encabezado incluido.
  const groups = { businesses: 'Comercios y servicios', bookings: 'Reservas', users: 'Usuarios', vehicles: 'Vehículos', schedules: 'Horarios', logs: 'Auditoría' };
  // [clave, etiqueta, pestaña, filtro de estado, requiere atención]
  const stats = [
    ['pending_businesses', 'Solicitudes pendientes', 'businesses', 'pending', true],
    ['pending_bookings', 'Reservas pendientes', 'bookings', 'pending', true],
    ['businesses', 'Comercios activos', 'businesses', 'active'],
    ['bookings', 'Reservas', 'bookings', ''],
    ['users', 'Usuarios activos', 'users', 'active'],
    ['services', 'Servicios publicados', 'businesses', ''],
    ['vehicles', 'Vehículos', 'vehicles', ''],
    ['schedules', 'Horarios', 'schedules', 'active']
  ];
  const states = { active: 'Activo', primary: 'Principal', pending: 'Pendiente', inactive: 'Oculto', archived: 'Archivado', rejected: 'Rechazado', suspended: 'Suspendido', confirmed: 'Confirmada', completed: 'Completada', cancelled: 'Cancelada', success: 'Correcto', failed: 'Fallido' };
  const tones = { active: 'good', primary: 'good', confirmed: 'good', completed: 'good', success: 'good', paid: 'good', pending: 'wait', unpaid: 'wait', rejected: 'bad', suspended: 'bad', cancelled: 'bad', failed: 'bad' };
  const payments = { paid: 'Pagada', unpaid: 'Sin pagar' };
  const roles = { admin: 'Administrador', user: 'Usuario' };
  const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const entities = { business: 'Comercio', service: 'Servicio', schedule: 'Horario', booking: 'Reserva', vehicles: 'Vehículo', bank: 'Cuenta bancaria', finance: 'Finanzas', yappy: 'Yappy', notification: 'Notificación', profile: 'Perfil' };
  const actions = {
    business_create: 'Comercio registrado', business_identity_read: 'Identificación consultada', business_review: 'Comercio revisado', business_edit: 'Comercio editado', business_image: 'Imagen de comercio actualizada',
    service_create: 'Servicio creado', service_update: 'Servicio editado', service_status: 'Estado de servicio cambiado', schedule_save: 'Horario guardado', schedule_remove: 'Horario eliminado',
    booking_create: 'Reserva creada', booking_cancel: 'Reserva cancelada', booking_merchant_status: 'Estado de reserva cambiado',
    vehicles_create: 'Vehículo agregado', vehicles_update: 'Vehículo editado', vehicles_primary: 'Vehículo principal cambiado', vehicles_remove: 'Vehículo eliminado', vehicles_photo: 'Foto de vehículo actualizada',
    update: 'Perfil actualizado', photo: 'Foto de perfil actualizada', notification_read: 'Notificación leída',
    bank_read: 'Datos bancarios consultados', bank_submit: 'Cuenta bancaria enviada', bank_admin_read: 'Datos bancarios consultados por administración', bank_review: 'Cuenta bancaria revisada',
    finance_admin_setup: 'Registro financiero inicializado', finance_admin_receive: 'Cobro registrado', finance_admin_payout: 'Transferencia registrada', finance_admin_reconcile: 'Pago conciliado',
    yappy_setup: 'Yappy configurado', yappy_create: 'Cobro Yappy creado'
  };
  const money = new Intl.NumberFormat('es-PA', { style: 'currency', currency: 'USD' });
  const dayFormat = new Intl.DateTimeFormat('es-PA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const stampFormat = new Intl.DateTimeFormat('es-PA', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Panama' });

  let data;
  let tab = 'businesses';
  let query = '';
  let status = '';
  let limit = PAGE;
  const expanded = new Set();

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  const price = value => Number.isFinite(value) ? money.format(value) : 'Sin precio';
  const plain = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const matches = values => plain(values.join(' ')).includes(plain(query));
  const badge = (value, labels = states) => el('span', labels[value] || value, 'badge ' + (tones[value] || ''));
  function day(value) {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T00:00:00Z') : null;
    return date && !isNaN(date) ? dayFormat.format(date) : value;
  }
  function stamp(value) {
    const date = new Date(value);
    return value && !isNaN(date) ? stampFormat.format(date) : value;
  }

  // Cada pestaña se reduce a la misma forma: título, detalle, estados y orden.
  const readers = {
    businesses: () => data.businesses.map(b => {
      const services = data.services.filter(s => s.business_id === b.id);
      return { id: b.id, title: b.name, details: [b.province], status: b.status, services, order: b.status === 'pending' ? 0 : 1 };
    }).concat(orphans()).sort((a, b) => a.order - b.order),
    bookings: () => data.bookings.map(b => ({
      title: nameOf(data.services, b.service_id) || 'Reserva',
      details: [nameOf(data.businesses, b.business_id), day(b.date), b.time, price(b.price)],
      status: b.status, payment: b.payment_status, sort: b.date + b.time
    })).sort((a, b) => b.sort.localeCompare(a.sort)),
    users: () => data.users.map(u => ({ title: u.name || u.email, details: [u.email, roles[u.role] || u.role], status: u.status })),
    vehicles: () => data.vehicles.map(v => ({ title: [v.brand, v.model, v.year].filter(Boolean).join(' ') || 'Vehículo', details: [userName(v.user_id)], status: v.status })),
    schedules: () => data.schedules.map(s => ({
      title: nameOf(data.services, s.service_id) || 'Servicio',
      details: [nameOf(data.businesses, s.business_id), days[Number(s.day_of_week)], s.start_time + ' – ' + s.end_time, 'Capacidad: ' + s.capacity],
      status: s.status
    })),
    logs: () => data.logs.map(l => ({
      title: actions[l.action] || l.action,
      details: [userName(l.user_id), stamp(l.created_at)],
      reference: l.entity_id ? (entities[l.entity_type] || l.entity_type) + ' ' + l.entity_id : '',
      status: l.result
    }))
  };
  const nameOf = (rows, id) => rows.find(row => row.id === id)?.name;
  const userName = id => data.users.find(u => u.id === id)?.name || id;
  function orphans() {
    const services = data.services.filter(s => !data.businesses.some(b => b.id === s.business_id));
    return services.length ? [{ id: 'orphans', title: 'Servicios sin comercio asociado', details: [], services, order: 2 }] : [];
  }

  function businessCard(item) {
    const card = el('details', undefined, 'record record-group');
    card.open = expanded.has(item.id) || !!query;
    card.addEventListener('toggle', () => {
      if (query) return;
      if (card.open) expanded.add(item.id); else expanded.delete(item.id);
    });
    const summary = el('summary');
    const total = item.services.length;
    const live = item.services.filter(s => s.status === 'active').length;
    summary.append(recordText(item, [...item.details, total + (total === 1 ? ' servicio' : ' servicios') + ', ' + live + (live === 1 ? ' publicado' : ' publicados')]), badges(item));
    const body = el('div', undefined, 'record-body');
    if (!total) body.append(el('p', 'Este comercio todavía no tiene servicios.', 'muted'));
    for (const service of item.services) {
      const row = el('div', undefined, 'service-row');
      row.append(el('span', service.name), el('span', price(service.price)), badge(service.status));
      body.append(row);
    }
    card.append(summary, body);
    return card;
  }
  function recordText(item, details) {
    const text = el('div', undefined, 'record-text');
    text.append(el('h3', item.title), el('p', details.filter(Boolean).join(' · ')));
    if (item.reference) text.append(el('p', item.reference, 'record-reference'));
    return text;
  }
  function badges(item) {
    const box = el('div', undefined, 'badges');
    if (item.payment) box.append(badge(item.payment, payments));
    if (item.status) box.append(badge(item.status));
    return box;
  }
  function record(item) {
    if (tab === 'businesses') return businessCard(item);
    const card = el('article', undefined, 'record');
    card.append(recordText(item, item.details), badges(item));
    return card;
  }

  function render() {
    for (const button of by('admin-tabs').children) {
      if (button.dataset.tab === tab) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    const all = readers[tab]();
    const options = [...new Set(all.map(item => item.status).filter(Boolean))];
    if (status && !options.includes(status)) options.push(status);
    by('admin-status').replaceChildren(new Option('Todos', ''), ...options.map(value => new Option(states[value] || value, value)));
    by('admin-status').value = status;
    by('admin-status-field').hidden = options.length < 2 && !status;

    const found = all.filter(item => (!status || item.status === status) && matches([
      item.title, ...item.details, item.reference, states[item.status], payments[item.payment],
      ...(item.services || []).map(s => s.name + ' ' + (states[s.status] || ''))
    ]));
    by('admin-list').replaceChildren(...found.slice(0, limit).map(record));
    const unavailable = tab === 'logs' && data.auditUnavailable;
    if (!found.length && !unavailable) by('admin-list').append(el('p', query || status ? 'Nada coincide con esta búsqueda.' : 'Todavía no hay registros.', 'muted'));
    by('admin-count').textContent = found.length > limit ? 'Mostrando ' + limit + ' de ' + found.length : found.length + (found.length === 1 ? ' registro' : ' registros');
    by('admin-count').hidden = unavailable;
    by('admin-more').hidden = found.length <= limit;
    const warning = unavailable ? 'No se pudo cargar la auditoría. Recarga la página para reintentar.'
      : tab !== 'logs' && data[tab].length >= SHEET_LIMIT ? 'Se alcanzó el límite de lectura de 1,000 filas. Puede haber registros que no aparecen aquí.' : '';
    by('admin-warning').textContent = warning;
    by('admin-warning').hidden = !warning;
  }
  function show(nextTab, nextStatus = '') {
    tab = nextTab;
    status = nextStatus;
    query = '';
    limit = PAGE;
    by('admin-search').value = '';
    render();
  }

  async function init() {
    const response = await fetch('/api/account?admin_overview=1', { cache: 'no-store' });
    data = await response.json();
    if (!response.ok) throw Error(data.error || 'Acceso no disponible.');
    try {
      const audit = await fetch('/api/account?audit=1', { cache: 'no-store' });
      if (!audit.ok) throw Error();
      data.logs = (await audit.json()).logs;
    } catch {
      data.logs = [];
      data.auditUnavailable = true;
    }
    for (const [key, label, target, filter, urgent] of stats) {
      const count = data.counts[key] || 0;
      const card = el('button', undefined, 'stat' + (urgent && count ? ' stat-urgent' : ''));
      card.type = 'button';
      card.append(el('span', label), el('strong', String(count)));
      card.addEventListener('click', () => { show(target, filter); by('admin-tabs').scrollIntoView({ block: 'start' }); });
      by('admin-stats').append(card);
    }
    for (const [key, label] of Object.entries(groups)) {
      const button = el('button', label);
      button.type = 'button';
      button.dataset.tab = key;
      button.addEventListener('click', () => show(key));
      by('admin-tabs').append(button);
    }
    by('admin-search').addEventListener('input', event => { query = event.target.value.trim(); limit = PAGE; render(); });
    by('admin-status').addEventListener('change', event => { status = event.target.value; limit = PAGE; render(); });
    by('admin-more').addEventListener('click', () => { limit += PAGE; render(); });
    by('admin-content').hidden = false;
    by('admin-message').hidden = true;
    render();
  }
  init().catch(error => { by('admin-message').textContent = error.message; });
})();
