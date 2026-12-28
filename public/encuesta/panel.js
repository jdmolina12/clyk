import { steps, normalizeLabel } from './schema.js';

const $ = id => document.getElementById(id);
const channels = { whatsapp: 'WhatsApp', campo: 'Presencial', directo: 'Enlace directo' };
const fieldNames = Object.fromEntries(steps.flatMap(step => step.fields).map(field => [field.id, field.label]));
fieldNames.nextService = '¿Qué buscarías primero en Clyk?';
const fieldIds = Object.keys(fieldNames).filter(id => !['name', 'email'].includes(id));
const versionOf = row => row.answers.surveyVersion ?? 1;
const serviceMonths = row => versionOf(row) === 1 ? 6 : 1;
const localDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Panama', year: 'numeric', month: '2-digit', day: '2-digit' });
const dateLabel = new Intl.DateTimeFormat('es-PA', { timeZone: 'America/Panama', dateStyle: 'medium' });
const money = number => number == null ? '—' : 'B/. ' + new Intl.NumberFormat('es-PA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(number);
const quantity = new Intl.NumberFormat('es-PA');
const shareUrl = 'https://clyk-sigma.vercel.app/encuesta?via=whatsapp';
const filters = ['province', 'area', 'channel', 'from', 'to'];
let rows = [];
let selected = [];
let aliases = new Map();
let showCount = 25;
let medianPrice;

const node = (tag, value, className) => {
  const element = document.createElement(tag);
  if (value != null) element.textContent = value;
  if (className) element.className = className;
  return element;
};
const reported = group => group.map(row => row.answers.price).filter(Number.isFinite);
const median = values => {
  if (!values.length) return null;
  const sorted = values.toSorted((a, b) => a - b);
  return (sorted[Math.floor((values.length - 1) / 2)] + sorted[Math.floor(values.length / 2)]) / 2;
};
const average = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const rawLabel = row => [row.answers.business, row.answers.branch, row.answers.province].filter(Boolean).join(' · ');
const businessLabel = row => aliases.get(row.business_key) || rawLabel(row);
const fmt = value => Array.isArray(value) ? value.join(' / ') : typeof value === 'boolean' ? (value ? 'Sí' : 'No') : value ?? '—';

function say(id, text) {
  $(id).textContent = text;
  $(id).hidden = !text;
}

function tableRow(values) {
  const row = node('tr');
  for (const value of values) {
    const cell = node('td');
    if (value instanceof Node) cell.append(value);
    else cell.textContent = value;
    row.append(cell);
  }
  return row;
}
function emptyTable(id, columns, message) {
  const entry = tableRow([message]);
  entry.firstChild.colSpan = columns;
  $(id).append(entry);
}

function tally(field, group) {
  const counts = new Map();
  let base = 0;
  for (const row of group) {
    const value = row.answers[field];
    if (!value) continue;
    base += 1;
    for (const item of [].concat(value)) counts.set(item, (counts.get(item) || 0) + 1);
  }
  return { base, entries: [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')) };
}
function chart(id, field, group = selected) {
  const { base, entries } = tally(field, group);
  const target = $(id);
  target.replaceChildren(node('p', base ? 'Personas que respondieron: ' + quantity.format(base) : 'Todavía no hay respuestas para este indicador.', 'muted'));
  for (const [label, count] of entries) {
    const value = Math.round(count / base * 100);
    const line = node('div', null, 'bar-row');
    const meta = node('div', null, 'bar-meta');
    const bar = node('progress');
    bar.max = base;
    bar.value = count;
    bar.setAttribute('aria-label', label);
    meta.append(node('span', label), node('strong', count + ' · ' + value + '%'));
    line.append(meta, bar);
    target.append(line);
  }
}

function chartPrices() {
  const target = $('prices');
  const bins = new Map();
  for (const { answers } of selected) {
    if (!Number.isFinite(answers.price)) continue;
    if (!bins.has(answers.washType)) bins.set(answers.washType, []);
    bins.get(answers.washType).push(answers.price);
  }
  target.replaceChildren(node('p', bins.size ? 'Precio mediano y cantidad de montos reportados.' : 'Todavía no hay precios reportados.', 'muted'));
  const highest = Math.max(...[...bins.values()].map(median), 1);
  for (const [type, prices] of [...bins].sort((a, b) => b[1].length - a[1].length)) {
    const block = node('div', null, 'bar-row');
    const label = node('div', null, 'bar-meta');
    label.append(node('span', type), node('strong', money(median(prices)) + ' · n=' + prices.length));
    const bar = node('progress');
    bar.max = highest;
    bar.value = median(prices);
    bar.setAttribute('aria-label', type);
    block.append(label, bar);
    target.append(block);
  }
}

function ranking() {
  const groups = new Map();
  for (const row of selected) {
    if (!row.business_key) continue;
    const label = businessLabel(row);
    const key = aliases.has(row.business_key) ? 'alias:' + normalizeLabel(label) : row.business_key;
    if (!groups.has(key)) groups.set(key, { label, rows: [] });
    groups.get(key).rows.push(row);
  }
  $('rank').replaceChildren();
  for (const group of [...groups.values()].sort((a, b) => b.rows.length - a.rows.length || a.label.localeCompare(b.label, 'es'))) {
    const prices = reported(group.rows);
    $('rank').append(tableRow([group.label, group.rows.length, prices.length, money(median(prices)), money(average(prices))]));
  }
  if (!groups.size) emptyTable('rank', 5, 'Todavía no hay lavaautos identificados en esta selección.');
}

function renderRecent() {
  $('recent').replaceChildren();
  for (const row of selected.slice(0, showCount)) {
    const details = node('details');
    const content = node('dl');
    if (row.contact_name) content.append(node('dt', 'Nombre'), node('dd', row.contact_name));
    for (const id of fieldIds) {
      if (!Object.hasOwn(row.answers, id)) continue;
      const label = id === 'paidServices' && serviceMonths(row) === 6
        ? 'En los últimos 6 meses, ¿pagaste por algún servicio para tu carro?'
        : fieldNames[id];
      content.append(node('dt', label), node('dd', fmt(row.answers[id])));
    }
    details.append(node('summary', 'Ver respuesta'), content);
    $('recent').append(tableRow([dateLabel.format(new Date(row.created_at)), channels[row.source], row.answers.area || '—',
      row.answers.business ? businessLabel(row) : '—', money(row.answers.price), details]));
  }
  if (!selected.length) emptyTable('recent', 6, 'No hay respuestas en esta selección.');
  $('view-count').textContent = selected.length ? 'Mostrando ' + Math.min(showCount, selected.length) + ' de ' + selected.length + ' respuestas.' : '';
  $('more').hidden = showCount >= selected.length;
}

function render() {
  const [province, area, channel, from, to] = filters.map(id => $(id).value);
  selected = rows.filter(row => {
    const day = localDay.format(new Date(row.created_at));
    const inArea = normalizeLabel(row.answers.area || '').includes(normalizeLabel(area));
    return (!province || row.answers.province === province) && inArea && (!channel || row.source === channel) &&
      (!from || day >= from) && (!to || day <= to);
  });
  showCount = 25;
  $('selection').textContent = quantity.format(selected.length) + ' de ' + quantity.format(rows.length) + ' respuestas';
  const prices = reported(selected);
  medianPrice = median(prices);
  $('use-median').disabled = medianPrice == null;
  const permission = selected.filter(row => row.email && row.answers.consent).length;
  const totalBusinesses = selected.filter(row => row.business_key).length;
  const answersWithCount = selected.filter(row => Number.isFinite(row.answers.washCount));
  const cards = [
    [quantity.format(selected.length), 'Respuestas', 'Según los filtros seleccionados'],
    [quantity.format(totalBusinesses), 'Menciones identificables', 'Negocio reportado por encuestado'],
    [money(medianPrice), 'Precio mediano', prices.length + ' precios válidos'],
    [quantity.format(permission), 'Contactos autorizados', 'Aceptaron recibir novedades']
  ];
  $('kpis').replaceChildren(...cards.map(([value, label, note]) => {
    const card = node('article', null, 'kpi');
    card.append(node('span', label), node('strong', value), node('small', note));
    return card;
  }));
  ranking();
  chart('frequency', 'frequency');
  chartPrices();
  chart('preference', 'channel');
  chart('motivation', 'trigger');
  chart('rewards', 'rewards');
  chart('discovery', 'discovery');
  chart('services', 'services', selected.filter(row => serviceMonths(row) === 1));
  const legacyServices = selected.filter(row => serviceMonths(row) === 6 && row.answers.services?.length);
  $('legacy-services-box').hidden = !legacyServices.length;
  chart('legacy-services', 'services', legacyServices);
  chart('future-services', 'futureServices');
  chart('friction', 'friction');
  if (answersWithCount.length) {
    const monthly = average(answersWithCount.map(row => row.answers.washCount)) / 3;
    $('frequency').append(node('p', 'Promedio observado: ' + monthly.toFixed(1) + ' lavados pagados al mes (n=' + answersWithCount.length + ').', 'muted'));
  }
  $('export').disabled = !selected.length;
  $('contacts').disabled = !permission;
  renderRecent();
}

function syncOptions() {
  const existing = $('province').value;
  $('province').replaceChildren(new Option('Todas', ''));
  for (const name of [...new Set(rows.map(row => row.answers.province).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))) {
    $('province').append(new Option(name, name));
  }
  $('province').value = [...$('province').options].some(option => option.value === existing) ? existing : '';
  const key = $('alias-key').value;
  const names = new Map(rows.filter(row => row.business_key).map(row => [row.business_key, rawLabel(row)]));
  $('alias-key').replaceChildren(...[...names].sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([value, label]) => new Option(label, value)));
  if (names.has(key)) $('alias-key').value = key;
  $('normalize').hidden = !names.size;
  $('alias-label').value = aliases.get($('alias-key').value) || '';
}

async function load() {
  $('refresh').disabled = true;
  try {
    const page = await fetch('/api/survey-admin', { cache: 'no-store' });
    if (page.status === 403) {
      $('dashboard').hidden = true;
      $('refresh').hidden = true;
      $('gate').hidden = false;
      $('loading').textContent = 'Entra con la cuenta propietaria de Clyk para consultar los datos.';
      $('login').hidden = false;
      return;
    }
    if (!page.ok) throw new Error();
    const first = await page.json();
    const collected = [...first.rows];
    let current = first.rows;
    while (current.length === 250) {
      const last = current.at(-1);
      const query = new URLSearchParams({ before: last.created_at, id: last.id });
      const next = await fetch('/api/survey-admin?' + query, { cache: 'no-store' });
      if (!next.ok) throw new Error();
      current = (await next.json()).rows;
      collected.push(...current);
    }
    rows = collected;
    aliases = new Map(first.aliases.map(item => [item.alias_key, item.canonical_label]));
    syncOptions();
    render();
    $('gate').hidden = true;
    $('dashboard').hidden = false;
    $('refresh').hidden = false;
  } catch {
    $('gate').hidden = false;
    $('refresh').hidden = false;
    $('loading').textContent = 'No se pudieron actualizar las respuestas. Selecciona «Actualizar datos» para reintentar.';
    $('login').hidden = true;
  } finally {
    $('refresh').disabled = false;
  }
}

function download(name, data) {
  const cell = value => {
    if (value == null) return '""';
    const text = String(value);
    const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const url = URL.createObjectURL(new Blob(['\uFEFF' + data.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = node('a');
  link.download = name + '-' + localDay.format(new Date()) + '.csv';
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function commission() {
  const inputs = ['scenario-price', 'scenario-rate', 'scenario-volume'].map($);
  const [price, rate, volume] = inputs.map(input => input.valueAsNumber);
  $('scenario').textContent = inputs.every(input => Number.isFinite(input.valueAsNumber) && input.checkValidity())
    ? money(price * rate / 100) + ' por lavado · ' + money(price * rate / 100 * volume) + ' al mes'
    : 'Completa los tres supuestos con valores válidos.';
}

$('whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent('¿Me ayudas con una encuesta corta para Clyk sobre cómo cuidas tu carro? ' + shareUrl);
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(shareUrl); say('notice', 'Enlace copiado.'); }
  catch { say('notice', shareUrl); }
});
$('refresh').addEventListener('click', load);
for (const id of filters) $(id).addEventListener('input', render);
$('more').addEventListener('click', () => { showCount += 25; renderRecent(); });
$('alias-key').addEventListener('change', () => { $('alias-label').value = aliases.get($('alias-key').value) || ''; });
$('alias-form').addEventListener('submit', async event => {
  event.preventDefault();
  const key = $('alias-key').value;
  const label = $('alias-label').value.trim();
  const button = event.currentTarget.querySelector('button');
  button.disabled = true;
  try {
    const response = await fetch('/api/survey-admin', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, label })
    });
    if (!response.ok) throw new Error((await response.json()).error);
    await load();
    say('alias-status', 'Alias guardado.');
  } catch (error) { say('alias-status', error.message || 'No se pudo guardar el alias.'); }
  finally { button.disabled = false; }
});
for (const id of ['scenario-price', 'scenario-rate', 'scenario-volume']) $(id).addEventListener('input', commission);
$('use-median').addEventListener('click', () => { $('scenario-price').value = medianPrice.toFixed(2); commission(); });
$('export').addEventListener('click', () => download('clyk-respuestas', [
  ['id', 'fecha_utc', 'fecha_panama', 'canal', 'lavaauto_agrupado', ...fieldIds, 'version_encuesta', 'periodo_servicios_meses'],
  ...selected.map(row => [row.id, row.created_at, localDay.format(new Date(row.created_at)), channels[row.source],
    row.business_key ? businessLabel(row) : '', ...fieldIds.map(id => Object.hasOwn(row.answers, id) ? fmt(row.answers[id]) : ''),
    versionOf(row), serviceMonths(row)])
]));
$('contacts').addEventListener('click', () => download('clyk-contactos-autorizados', [
  ['id_respuesta', 'fecha_consentimiento_utc', 'canal', 'nombre', 'correo', 'edad'],
  ...selected.filter(row => row.email && row.answers.consent).map(row => [row.id, row.created_at, channels[row.source], row.contact_name, row.email, row.answers.age])
]));
load();
