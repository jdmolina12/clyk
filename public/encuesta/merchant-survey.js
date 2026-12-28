import { parseField } from './schema.js';
import { activeMerchantSteps as activeSteps, showMerchantField as showField, merchantVersion as surveyVersion } from './merchant-schema.js';

const byId = id => document.getElementById(id);
const form = byId('survey-form');
const questions = byId('questions');
const heading = byId('step-title');
const status = byId('survey-status');
const sourceParam = new URL(location.href).searchParams.get('via');
const source = ['whatsapp', 'campo'].includes(sourceParam) ? sourceParam : 'directo';
let index = 0;
let attempt = crypto.randomUUID();
let answers = {};
let busy = false;

byId('field-mode').hidden = source !== 'campo';
byId('another').hidden = source !== 'campo';
const shareUrl = 'https://clyk-sigma.vercel.app/encuesta/locales?via=whatsapp';
byId('share').href = 'https://wa.me/?text=' + encodeURIComponent('¿Nos ayudas a conocer cómo funciona tu lavaauto? ' + shareUrl);

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

function tell(message) {
  status.textContent = message;
  status.hidden = !message;
}

function values(field) {
  const checked = [...form.querySelectorAll('input[name="' + field.id + '"]:checked')];
  if (field.type === 'consent') return checked.length > 0;
  if (field.multi) return checked.map(input => input.value);
  return field.options ? checked[0]?.value : byId(field.id)?.value;
}

function fieldNode(field) {
  const grouped = field.options || field.type === 'consent';
  const container = element(grouped ? 'fieldset' : 'div', 'question');
  const title = element(grouped ? 'legend' : 'label', 'question-title',
    field.type === 'consent' ? field.heading : field.label);
  if (!grouped) title.htmlFor = field.id;
  if (field.optional) title.append(element('span', 'optional', 'Opcional'));
  container.append(title);
  if (field.help || field.multi) {
    const hint = element('p', 'hint', field.help || 'Marca hasta ' + field.multi + ' opciones.');
    hint.id = field.id + '-hint';
    container.append(hint);
  }

  if (grouped) {
    const options = element('div', 'choices');
    const list = field.options || [field.label];
    for (const choice of list) {
      const label = element('label', 'choice');
      const input = element('input');
      input.name = field.id;
      input.type = field.multi || field.type === 'consent' ? 'checkbox' : 'radio';
      input.value = choice;
      input.checked = field.type === 'consent' ? answers[field.id] === true :
        field.multi ? (answers[field.id] || []).includes(choice) : answers[field.id] === choice;
      if (field.multi) input.setAttribute('aria-describedby', field.id + '-hint');
      label.append(input, element('span', '', choice));
      options.append(label);
    }
    container.append(options);
  } else {
    const input = element(field.type === 'textarea' ? 'textarea' : 'input', 'input');
    input.id = field.id;
    input.name = field.id;
    if (input.tagName === 'INPUT') input.type = field.type === 'email' ? 'email' : 'text';
    if (field.type === 'email') input.autocomplete = 'email';
    if (field.id === 'name') input.autocomplete = 'name';
    if (field.id === 'phone') { input.inputMode = 'tel'; input.autocomplete = 'tel'; }
    if (field.type === 'money') input.inputMode = 'decimal';
    if (field.type === 'integer') input.inputMode = 'numeric';
    if (field.placeholder) input.placeholder = field.placeholder;
    if (field.help) input.setAttribute('aria-describedby', field.id + '-hint');
    if (['text', 'textarea', 'email'].includes(field.type)) input.maxLength = field.max;
    input.value = answers[field.id] ?? '';
    container.append(input);
  }
  container.dataset.field = field.id;
  return container;
}

function renderFields(step) {
  for (const field of step.fields) {
    const node = questions.querySelector('[data-field="' + field.id + '"]');
    if (!showField(field, answers)) {
      delete answers[field.id];
      node?.remove();
      continue;
    }
    if (!node) {
      const position = step.fields.indexOf(field);
      const next = [...questions.children].find(child => step.fields.findIndex(item => item.id === child.dataset.field) > position);
      questions.insertBefore(fieldNode(field), next || null);
    }
  }
}

function render(focus = true) {
  const all = activeSteps(answers);
  const step = all[index];
  heading.textContent = step.title;
  byId('step-intro').textContent = step.intro;
  byId('progress-label').textContent = 'Paso ' + (index + 1) + ' de ' + all.length;
  byId('progress').max = all.length;
  byId('progress').value = index + 1;
  byId('progress').setAttribute('aria-label', byId('progress-label').textContent);
  byId('back').hidden = index === 0;
  byId('next').textContent = index === all.length - 1 ? 'Enviar mis respuestas' : 'Continuar';
  questions.replaceChildren();
  renderFields(step);
  tell('');
  if (focus) {
    heading.focus({ preventScroll: true });
    heading.closest('.survey-card').scrollIntoView({ block: 'start' });
  }
}

form.addEventListener('input', event => {
  const field = activeSteps(answers)[index].fields.find(item => item.id === event.target.name);
  if (!field) return;
  if (field.multi && event.target.checked) {
    const selected = [...form.querySelectorAll('input[name="' + field.id + '"]:checked')];
    const exclusive = selected.find(input => input.value === field.exclusive);
    if (exclusive === event.target) selected.filter(input => input !== exclusive).forEach(input => { input.checked = false; });
    else if (exclusive) exclusive.checked = false;
    if (values(field).length > field.multi) {
      event.target.checked = false;
      tell('Puedes marcar hasta ' + field.multi + ' opciones en esta pregunta.');
      return;
    }
  }
  tell('');
  answers[field.id] = values(field);
  const all = activeSteps(answers);
  byId('progress').max = all.length;
  byId('progress-label').textContent = 'Paso ' + (index + 1) + ' de ' + all.length;
  byId('progress').setAttribute('aria-label', byId('progress-label').textContent);
  renderFields(all[index]);
});

byId('back').addEventListener('click', () => { if (!busy) { index -= 1; render(); } });
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const all = activeSteps(answers);
  for (const field of all[index].fields) {
    if (!showField(field, answers)) continue;
    try { answers[field.id] = parseField(field, values(field)); }
    catch (error) {
      tell(field.label + ' ' + error.message);
      questions.querySelector('[data-field="' + field.id + '"] input, [data-field="' + field.id + '"] textarea')?.focus();
      return;
    }
  }
  if (index < all.length - 1) { index += 1; render(); return; }
  busy = true;
  byId('next').disabled = true;
  byId('back').disabled = true;
  byId('next').textContent = 'Guardando…';
  try {
    const response = await fetch('/api/encuesta', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proof: await (await import("/proof.js")).proof("survey"), id: attempt, answers, source, kind: "local", version: surveyVersion, companyWebsite: byId('company-website').value })
    });
    const result = await response.json().catch(()=>({error:'Servicio no disponible.'}));
    if (!response.ok || !result.ok) throw new Error(result.error || 'No se recibió la confirmación.');
    form.hidden = true;
    byId('step-intro').hidden = true;
    byId('field-mode').hidden = true;
    byId('progress-label').textContent = 'Encuesta completada';
    byId('completed').hidden = false;
    heading.textContent = '¡Gracias por tu tiempo!';
    heading.focus();
  } catch (error) {
    tell('No pudimos enviar la encuesta. Tus respuestas siguen aquí para que puedas reintentar.');
  } finally {
    busy = false;
    byId('next').disabled = false;
    byId('back').disabled = false;
    byId('next').textContent = 'Enviar mis respuestas';
  }
});

byId('another').addEventListener('click', () => {
  answers = {};
  attempt = crypto.randomUUID();
  index = 0;
  form.reset();
  form.hidden = false;
  byId('step-intro').hidden = false;
  byId('field-mode').hidden = false;
  byId('completed').hidden = true;
  render();
});
render(false);
