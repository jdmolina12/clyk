'use strict';

const checkoutKey = 'clyk.web.checkout.v1';
const legacyRequestsKey = 'clyk.web.draft.requests';
const demoCommission = 0.10;
const demoTimes = ['09:00', '11:00', '14:00', '16:00'];
const daysInAdvance = 45;
const bookingDialog = byId('booking');
const requestsDialog = byId('requests');
const profileForm = byId('profile-form');
const garageForm = byId('garage-form');
const orderForm = byId('booking-form');
const carSelect = byId('vehicle');
const dateSelect = byId('date');
const timeSelect = byId('time');
const payButton = byId('pay-booking');

let selectedOffer;
let profileMode = 'create';
let processingPayment = false;

function readDemo(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function checkoutState() {
  const state = readDemo(checkoutKey, {});
  return {
    activeEmail: typeof state.activeEmail === 'string' ? state.activeEmail : '',
    profiles: Array.isArray(state.profiles) ? state.profiles : [],
    orders: Array.isArray(state.orders) ? state.orders : [],
  };
}

function changeCheckout(change) {
  const update = () => {
    const state = checkoutState();
    const result = change(state);
    localStorage.setItem(checkoutKey, JSON.stringify(state));
    return result;
  };
  return navigator.locks ? navigator.locks.request(checkoutKey, update) : Promise.resolve().then(update);
}

function activeProfile(state) {
  return state.profiles.find(profile => profile.email === state.activeEmail);
}

function classLabel(vehicleClass) {
  return say(...(checkoutClasses[vehicleClass] ?? checkoutClasses.other));
}

function vehicleLabel(car) {
  return [car.make + ' ' + car.model, car.plate, classLabel(car.vehicleClass)].join(' · ');
}

function bookingLine(date, time) {
  return formatDate(new Date(date + 'T12:00:00-05:00')) + ' · ' + time;
}

function funds(cents) {
  return 'B/. ' + (cents / 100).toFixed(2);
}

function newId() {
  return crypto.randomUUID();
}

function formError(message = '') {
  const feedback = byId('checkout-error');
  feedback.textContent = message;
  feedback.hidden = !message;
}

function showStep(form, title) {
  formError();
  for (const step of [profileForm, garageForm, orderForm]) step.hidden = step !== form;
  const heading = byId('booking-title');
  heading.textContent = title;
  bookingDialog.scrollTop = 0;
  heading.focus();
}

function formatPanamaTime(time) {
  const stamp = new Date('2026-01-01T' + time + ':00-05:00');
  return new Intl.DateTimeFormat(numberLocale(), {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Panama',
  }).format(stamp);
}

function optionMenu(select, placeholder, entries, selected = select.value) {
  select.replaceChildren(new Option(placeholder, ''), ...entries.map(([value, label]) => new Option(label, value)));
  select.value = entries.some(([value]) => selected === value) ? selected : '';
}

function openGarage() {
  garageForm.reset();
  vehiclePicker.reset();
  showStep(garageForm, say('Registra tu vehículo.', 'Register your vehicle.'));
}

function nextAvailableDay(start, offer) {
  const day = new Date(start + 'T12:00:00-05:00');
  while (offer.closedDays.includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + 1);
  return panamaDate.format(day);
}

function openOrder(profile, selectedCarId) {
  optionMenu(carSelect, say('Selecciona un vehículo', 'Select a vehicle'), profile.vehicles.map(car => [car.id, vehicleLabel(car)]), selectedCarId || profile.vehicles[0].id);
  const today = new Date();
  dateSelect.min = panamaDate.format(today);
  dateSelect.max = panamaDate.format(new Date(today.getTime() + daysInAdvance * 86400000));
  if (!dateSelect.value || dateSelect.value < dateSelect.min) dateSelect.value = nextAvailableDay(panamaDate.format(new Date(today.getTime() + 86400000)), selectedOffer);
  showStep(orderForm, say('Agenda y paga en Clyk.', 'Book and pay in Clyk.'));
  refreshQuote();
}

function renderAccountMode() {
  const creating = profileMode === 'create';
  const name = byId('profile-name');
  byId('profile-name-field').hidden = !creating;
  name.required = creating;
  for (const button of profileForm.querySelectorAll('[data-profile-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.profileMode === profileMode));
  }
  profileForm.querySelector('[type=submit]').textContent = creating
    ? say('Crear cuenta de prueba', 'Create demo account')
    : say('Iniciar sesión de prueba', 'Sign in to demo');
  byId('booking-title').textContent = creating
    ? say('Crea tu cuenta en Clyk', 'Create your Clyk account')
    : say('Inicia sesión en Clyk', 'Sign in to Clyk');
}

profileForm.addEventListener('click', event => {
  const mode = event.target.closest('[data-profile-mode]')?.dataset.profileMode;
  if (!mode || mode === profileMode) return;
  profileMode = mode;
  formError('');
  renderAccountMode();
});

function proceed(addVehicle = false) {
  const profile = activeProfile(checkoutState());
  if (!profile) {
    profileForm.reset();
    showStep(profileForm, '');
    renderAccountMode();
  } else if (addVehicle || !profile.vehicles.length) {
    openGarage();
  } else if (selectedOffer) {
    openOrder(profile);
  } else {
    bookingDialog.close();
    renderBookings();
    requestsDialog.showModal();
  }
}

function startBooking(offer, addVehicle = false, mode = 'create') {
  profileMode = mode;
  selectedOffer = offer;
  dateSelect.value = '';
  timeSelect.replaceChildren();
  const summary = byId('booking-summary');
  summary.hidden = !offer;
  summary.textContent = offer ? say(...offer.title) + ' · ' + offer.shop : '';
  if (requestsDialog.open) requestsDialog.close();
  if (!bookingDialog.open) bookingDialog.showModal();
  proceed(addVehicle);
}

function offerFrom(button) {
  if (button.dataset.business) {
    const business = localBusinesses.find(item => item.id === button.dataset.business);
    const service = business?.services.find(item => item.id === button.dataset.offer);
    if (!service?.rates.some(rate => rate.amount !== null)) return;
    return {
      key: business.id + ':' + service.id,
      shopKey: business.id,
      shop: business.name,
      title: service.title,
      closedDays: business.bookingClosedDays ?? [],
      rates: service.rates,
    };
  }
  const service = serviceByKey.get(button.dataset.service);
  if (!service) return;
  return {
    key: service.key,
    shopKey: service.province + ':' + service.town + ':' + service.shop,
    shop: service.shop,
    title: [service.title, englishServices[service.id][1]],
    closedDays: [],
    examplePrice: service.price,
  };
}

byId('servicios').addEventListener('click', event => {
  const button = event.target.closest('button[data-service], button[data-business]');
  if (!button) return;
  const offer = offerFrom(button);
  if (offer) startBooking(offer);
});

profileForm.addEventListener('submit', async event => {
  event.preventDefault();
  const name = byId('profile-name').value.trim();
  const email = byId('profile-email').value.trim().toLowerCase();
  if (profileMode === 'create' && !name) {
    formError(say('Escribe el nombre de tu perfil de prueba.', 'Enter a name for your demo profile.'));
    return;
  }
  try {
    const mode = profileMode;
    const result = await changeCheckout(state => {
      const existing = state.profiles.find(profile => profile.email === email);
      if (mode === 'login' && !existing) return 'missing';
      if (mode === 'create' && existing) return 'existing';
      if (mode === 'create') state.profiles.push({name, email, vehicles: []});
      state.activeEmail = email;
      return 'ready';
    });
    if (result === 'missing') {
      formError(say('No hay una cuenta de prueba con ese correo en este navegador.', 'This browser has no demo account with that email.'));
      return;
    }
    if (result === 'existing') {
      formError(say('Ese correo ya tiene una cuenta de prueba. Usa Iniciar sesión.', 'That email already has a demo account. Use Sign in.'));
      return;
    }
    renderBookings();
    proceed();
  } catch {
    formError(say('No se pudo guardar el perfil en este navegador.', 'This browser could not save the profile.'));
  }
});

garageForm.addEventListener('submit', async event => {
  event.preventDefault();
  const values = {
    ...vehiclePicker.values(),
    color: byId('car-color').value.trim(),
    plate: byId('car-plate').value.trim().toUpperCase().replace(/\s+/g, ''),
  };
  if (!values.vehicleClass) {
    formError(say('Elige el modelo o confirma la clase del vehículo antes de guardarlo.', 'Choose a model or confirm the vehicle class before saving.'));
    vehiclePicker.focusChoice();
    return;
  }
  if (![values.make, values.model, values.color, values.plate].every(Boolean)) {
    formError(say('Completa los datos del vehículo.', 'Complete the vehicle details.'));
    return;
  }
  try {
    const result = await changeCheckout(state => {
      const profile = activeProfile(state);
      if (!profile) return null;
      if (profile.vehicles.some(car => car.plate === values.plate)) return {duplicate: true};
      const car = {...values, id: newId()};
      profile.vehicles.push(car);
      return {profile, car};
    });
    if (!result) { proceed(); return; }
    if (result.duplicate) {
      formError(say('Ya tienes un vehículo guardado con esta placa.', 'You already have a vehicle with this plate.'));
      return;
    }
    syncCatalogVehicle();
    if (selectedOffer) {
      openOrder(result.profile, result.car.id);
    } else {
      bookingDialog.close();
      renderBookings();
      requestsDialog.showModal();
    }
  } catch {
    formError(say('No se pudo guardar el vehículo en este navegador.', 'This browser could not save the vehicle.'));
  }
});
orderForm.querySelector('[data-add-car]').addEventListener('click', openGarage);

function priceFor(offer, car) {
  if (!car) return null;
  const amount = offer.rates
    ? offer.rates.find(rate => rate.vehicleClass === car.vehicleClass)?.amount
    : ['hatch', 'sedan', 'suvA', 'suvB', 'pickup'].includes(car.vehicleClass) ? offer.examplePrice : null;
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

function freeTimes(state, offer, day) {
  if (!day || day < dateSelect.min || day > dateSelect.max ||
      offer.closedDays.includes(new Date(day + 'T12:00:00-05:00').getUTCDay())) return [];
  return demoTimes.filter(time => new Date(day + 'T' + time + ':00-05:00') > new Date() &&
    !state.orders.some(order => order.shopKey === offer.shopKey && order.date === day && order.time === time && !order.cancelled));
}

function refreshQuote() {
  if (!selectedOffer || orderForm.hidden) return;
  const state = checkoutState();
  const profile = activeProfile(state);
  const car = profile?.vehicles.find(item => item.id === carSelect.value);
  const total = priceFor(selectedOffer, car);
  const times = freeTimes(state, selectedOffer, dateSelect.value);
  const previous = timeSelect.value;
  const entries = times.map(time => [time, formatPanamaTime(time)]);
  optionMenu(timeSelect, say('Selecciona la hora', 'Select a time'), entries, previous || times[0]);
  const totalView = byId('booking-total');
  const amount = byId('booking-total-amount');
  totalView.toggleAttribute('data-unpriced', total === null);
  amount.hidden = total === null;
  amount.textContent = total === null ? '' : funds(total);
  const label = total === null
    ? say('Esta clase de vehículo aún no tiene una tarifa disponible.', 'There is no rate available for this vehicle class yet.')
    : say('Total a Pagar', 'Total to Pay');
  const slotNote = byId('booking-slot-note');
  slotNote.hidden = total === null || times.length > 0;
  slotNote.textContent = slotNote.hidden ? '' : say('Selecciona otro día.', 'Choose another day.');
  byId('booking-total-label').textContent = label;
  payButton.disabled = processingPayment || total === null || !timeSelect.value;
}
for (const field of [carSelect, dateSelect, timeSelect]) {
  field.addEventListener('change', () => { formError(); refreshQuote(); });
}

orderForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (processingPayment || !selectedOffer) return;
  processingPayment = true;
  payButton.disabled = true;
  formError();
  const offer = selectedOffer;
  const selection = {date: dateSelect.value, time: timeSelect.value, vehicleId: carSelect.value};
  try {
    const order = await changeCheckout(state => {
      const profile = activeProfile(state);
      const car = profile?.vehicles.find(item => item.id === selection.vehicleId);
      const total = priceFor(offer, car);
      if (!profile || total === null || !freeTimes(state, offer, selection.date).includes(selection.time)) return null;
      const receipt = {
        id: newId(), email: profile.email, customer: profile.name,
        vehicle: {...car}, offer: offer.key, shop: offer.shop, shopKey: offer.shopKey, title: offer.title,
        date: selection.date, time: selection.time, total,
        commission: Math.round(total * demoCommission), cancelled: false,
      };
      state.orders.unshift(receipt);
      return receipt;
    });
    if (!order) {
      formError(say('La tarifa o el horario ya no están disponibles. Revisa tu selección.', 'The rate or time is no longer available. Review your selection.'));
      return;
    }
    bookingDialog.close();
    renderBookings();
    requestsDialog.showModal();
    requestsDialog.querySelector('[data-notice="' + order.id + '"]').open = true;
  } catch {
    formError(say('No se pudo guardar la compra de prueba.', 'The demo purchase could not be saved.'));
  } finally {
    processingPayment = false;
    refreshQuote();
  }
});

function accountButton(label, action, primary = false) {
  const button = make('button', 'button ' + (primary ? 'button-dark' : 'button-outline'), label);
  button.type = 'button';
  button.dataset.account = action;
  return button;
}

function renderOrder(order) {
  const card = make('article', 'history-entry');
  const status = order.cancelled ? say('Reserva cancelada', 'Booking canceled') : say('Pago simulado · Reserva guardada', 'Simulated payment · Booking saved');
  const title = say(...order.title);
  const time = bookingLine(order.date, order.time);
  const reference = '#' + order.id.slice(0, 8).toUpperCase();
  card.append(
    make('h3', '', title),
    make('p', '', order.shop + ' · ' + time),
    make('p', '', vehicleLabel(order.vehicle)),
    make('p', '', status + ' · ' + funds(order.total) + ' · ' + reference),
  );
  const notice = make('details', 'notice-details');
  notice.dataset.notice = order.id;
  notice.append(
    make('summary', '', say('Aviso de prueba al comercio', 'Demo notice for the shop')),
    make('p', '', order.shop + ' · ' + title + ' · ' + time + ' · ' + reference),
    make('p', '', order.customer + ' · ' + vehicleLabel(order.vehicle) + ' · ' + order.vehicle.color + ' · ' +
      (order.vehicle.transport ? say(...transportTypes[order.vehicle.transport].label) : say('Uso personal', 'Personal use'))),
    make('p', '', status + ' · ' + say('Compra ', 'Purchase ') + funds(order.total) + ' · ' +
      say('Comisión Clyk ', 'Clyk commission ') + funds(order.commission) + ' · ' +
      say('Para el comercio ', 'Shop proceeds ') + funds(order.total - order.commission)),
  );
  card.append(notice);
  if (!order.cancelled) {
    const cancel = make('button', '', say('Cancelar reserva de prueba', 'Cancel demo booking'));
    cancel.type = 'button';
    cancel.dataset.cancelOrder = order.id;
    card.append(cancel);
  }
  return card;
}

function renderBookings() {
  syncCatalogVehicle();
  const state = checkoutState();
  const profile = activeProfile(state);
  const orders = profile ? state.orders.filter(order => order.email === profile.email) : [];
  const tools = byId('account-tools');
  const actions = make('div', 'account-actions');
  const list = byId('request-history');
  if (profile) {
    actions.append(accountButton(say('Agregar vehículo', 'Add vehicle'), 'garage'),
      accountButton(say('Salir del perfil', 'Sign out of demo profile'), 'logout'));
    tools.replaceChildren(make('p', 'dialog-note', profile.name), actions);
    if (profile.vehicles.length) {
      const garage = make('details', 'notice-details');
      garage.append(make('summary', '', say('Mi garaje', 'My garage')));
      for (const car of profile.vehicles) garage.append(make('p', 'dialog-note', vehicleLabel(car)));
      tools.append(garage);
    }
  } else {
    actions.append(accountButton(say('Crear cuenta', 'Create account'), 'profile', true),
      accountButton(say('Iniciar sesión', 'Sign in'), 'login'));
    tools.replaceChildren(actions);
  }
  const counter = document.querySelector('.request-count');
  const activeCount = orders.filter(order => !order.cancelled).length;
  counter.textContent = activeCount;
  counter.hidden = !activeCount;
  list.replaceChildren(...orders.map(renderOrder));
  if (!orders.length) list.append(make('p', 'dialog-note', say('Tus reservas de prueba aparecerán aquí.', 'Your demo bookings will appear here.')));

  const legacy = readDemo(legacyRequestsKey, []);
  if (Array.isArray(legacy) && legacy.length) {
    const previous = make('details', 'notice-details');
    previous.append(make('summary', '', say('Solicitudes anteriores del navegador', 'Earlier requests in this browser')));
    for (const entry of legacy) {
      const service = serviceByKey.get(entry?.service);
      if (!service) continue;
      previous.append(make('p', '', serviceCopy(service)[1] + ' · ' + service.shop + ' · ' + bookingLine(entry.date, entry.time) +
        (entry.cancelled ? ' · ' + say('Cancelada', 'Canceled') : '')));
    }
    list.append(previous);
  }
}

document.querySelector('[data-open-requests]').addEventListener('click', () => {
  renderBookings();
  requestsDialog.showModal();
});

requestsDialog.addEventListener('click', async event => {
  const button = event.target.closest('button[data-account],button[data-cancel-order]');
  if (!button) return;
  try {
    if (button.dataset.cancelOrder) {
      await changeCheckout(state => {
        const order = state.orders.find(item => item.id === button.dataset.cancelOrder && item.email === state.activeEmail);
        if (order) order.cancelled = true;
      });
      showToast(say('Reserva de prueba cancelada.', 'Demo booking canceled.'));
    } else if (button.dataset.account === 'logout') {
      await changeCheckout(state => { state.activeEmail = ''; });
    } else {
      startBooking(null, button.dataset.account === 'garage', button.dataset.account === 'login' ? 'login' : 'create');
      return;
    }
    renderBookings();
    requestsDialog.querySelector('[data-close]').focus();
  } catch {
    showToast(say('No se pudo guardar el cambio.', 'The change could not be saved.'));
  }
});

window.addEventListener('storage', event => {
  if (event.key === checkoutKey || event.key === null) {
    renderBookings();
    if (bookingDialog.open && !orderForm.hidden && !activeProfile(checkoutState())) proceed();
    else refreshQuote();
  }
});
function syncCatalogVehicle() {
  const vehicle = activeProfile(checkoutState())?.vehicles[0];
  if (catalogVehicle?.id !== vehicle?.id || catalogVehicle?.vehicleClass !== vehicle?.vehicleClass) {
    catalogVehicle = vehicle;
    renderResults();
  }
  byId('catalog-sign-in').hidden = Boolean(activeProfile(checkoutState()));
  byId('catalog-account').textContent = vehicle
    ? say('Mis vehículos', 'My vehicles') : say('Registrar mi vehículo', 'Register my vehicle');
}
byId('catalog-account').addEventListener('click', () => {
  if (catalogVehicle) {
    renderBookings();
    requestsDialog.showModal();
  } else {
    startBooking(null, true);
  }
});
byId('catalog-sign-in').addEventListener('click', () => startBooking(null, false, 'login'));
const vehiclePicker = createVehiclePicker(optionMenu, classLabel);
document.addEventListener('clyk:language', () => { vehiclePicker.render(); if (!profileForm.hidden) renderAccountMode(); renderBookings(); });
renderBookings();
