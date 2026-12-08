const legacySteps = [
  {
    title: 'Tu carro y tu zona',
    intro: 'Piensa en el carro que más usas cuando respondas.',
    fields: [
      { id: 'role', label: '¿Qué relación tienes con el carro?', options: ['Es mío', 'Es compartido o familiar', 'Es de trabajo o alquilado', 'Actualmente no uso carro'] },
      { id: 'province', label: '¿En qué provincia o comarca buscas servicios?', from: 'driver', options: ['Panamá', 'Panamá Oeste', 'Colón', 'Coclé', 'Chiriquí', 'Veraguas', 'Herrera', 'Los Santos', 'Bocas del Toro', 'Darién', 'Comarca indígena', 'Otra / fuera de Panamá'] },
      { id: 'area', label: '¿En qué distrito, corregimiento o barrio?', from: 'driver', type: 'text', max: 100, placeholder: 'Ej. San Francisco, Ciudad de Panamá' },
      { id: 'vehicle', label: '¿Qué tipo de carro usas?', from: 'driver', options: ['Sedán / hatchback', 'SUV / crossover', 'Pickup', 'Van / miniván', 'Otro'] },
      { id: 'model', label: '¿Qué marca, modelo y año es?', from: 'driver', type: 'text', optional: true, max: 100, placeholder: 'Ej. Toyota Corolla 2018' },
      { id: 'use', label: '¿Para qué usas más el carro?', from: 'driver', options: ['Traslados personales o familiares', 'Ir al trabajo o estudiar', 'Trabajo, entregas o transporte de pasajeros', 'Otro'] }
    ]
  },
  {
    title: 'Así cuidas tu carro',
    from: 'driver',
    intro: 'Nos interesa lo que ya haces en un mes normal.',
    fields: [
      { id: 'paidServices', label: 'En los últimos 6 meses, ¿pagaste por algún servicio para tu carro?', options: ['Sí', 'No', 'No recuerdo'] },
      { id: 'services', label: '¿Cuáles pagaste con más frecuencia?', from: 'services', multi: 3, options: ['Lavado', 'Detailing / pulido', 'Aceite y filtros', 'Mecánica o diagnóstico', 'Llantas / alineación', 'Aire acondicionado', 'Otro'] },
      { id: 'frequency', label: '¿Cada cuánto lavas tu carro?', options: ['Una vez por semana o más', 'Dos o tres veces al mes', 'Una vez al mes', 'Cada dos o tres meses', 'Menos de una vez cada tres meses', 'Nunca'] },
      { id: 'washCount', label: 'En los últimos 3 meses, ¿cuántos lavados pagaste?', from: 'washed', type: 'integer', max: 150, optional: true, help: 'Escribe 0 si no pagaste ninguno. Si no recuerdas, déjalo en blanco.' },
      { id: 'washMethod', label: '¿Cómo lo lavas normalmente?', from: 'washed', options: ['Voy a un lavaauto', 'Pido lavado a domicilio', 'Lo lavo yo', 'Depende del día'] }
    ]
  },
  {
    title: 'Tu lavaauto habitual',
    from: 'provider',
    intro: 'Si alternas entre varios, piensa en el que más visitaste en los últimos tres meses.',
    fields: [
      { id: 'business', label: '¿A qué lavaauto vas con más frecuencia?', from: 'provider', type: 'text', max: 120, placeholder: 'Nombre tal como aparece en el letrero o en Maps' },
      { id: 'branch', label: '¿En qué sucursal o sector está?', from: 'provider', type: 'text', max: 120, placeholder: 'Ej. Vía Porras, junto al supermercado', help: 'Si no recuerdas el nombre, puedes escribir “No recuerdo” arriba y dar una referencia aquí.' },
      { id: 'washType', label: '¿Qué incluyó el último lavado que pagaste ahí?', from: 'provider', options: ['Solo exterior', 'Exterior y aspirado / interior básico', 'Lavado completo con extras', 'Detailing especializado', 'Otro', 'No recuerdo / aún no he pagado ahí'] },
      { id: 'price', label: '¿Cuánto pagaste por ese lavado?', from: 'priced', type: 'money', max: 2000, optional: true, placeholder: 'Ej. 12.50', help: 'Monto total en B/. o US$, sin propina. Si no recuerdas, puedes dejarlo en blanco.' },
      { id: 'loyalty', label: '¿Por qué sueles volver a ese negocio?', from: 'provider', options: ['Me queda cerca', 'El precio', 'La calidad', 'La rapidez', 'La confianza o el trato', 'Horario conveniente', 'Otro'] },
      { id: 'friction', label: '¿Qué te gustaría mejorar de tu última experiencia?', from: 'provider', options: ['Tiempo de espera', 'Claridad del precio', 'Facilidad para reservar', 'Disponibilidad de horarios', 'Calidad del lavado', 'Ubicación', 'Nada, quedé conforme', 'Otro'] }
    ]
  },
  {
    title: '¿Cuándo usarías Clyk?',
    from: 'driver',
    intro: 'Clyk es una app en desarrollo para encontrar y reservar servicios para tu carro con un solo Clyk.',
    fields: [
      { id: 'channel', label: 'Si el precio fuera igual, ¿cómo reservarías en tu lavaauto habitual?', options: ['Con Clyk', 'Directamente por WhatsApp o llamada', 'Iría sin reservar', 'Me da igual', 'No sé'] },
      { id: 'trigger', label: '¿Qué te daría más motivos para reservar con Clyk?', multi: 2, exclusive: 'Seguiría yendo directamente', options: ['Encontrar mi lavaauto habitual', 'Confirmar horario y evitar filas', 'Ver el precio total antes de ir', 'Ofertas exclusivas', 'Puntos que pueda canjear', 'Ver reseñas y comparar calidad', 'Pagar desde la app', 'Seguiría yendo directamente'] },
      { id: 'rewards', label: 'Si Clyk ofreciera descuentos y puntos por tus compras canjeables por lavados gratis, ¿qué tan probable sería que la probaras?', options: ['Muy probable', 'Algo probable', 'No estoy seguro', 'Poco probable', 'Nada probable'] },
      { id: 'discovery', label: '¿Probarías otro lavaauto o servicio para tu carro que aparezca en Clyk cerca de ti?', options: ['Sí', 'Tal vez', 'No'] },
      { id: 'nextService', label: '¿Qué buscarías primero en Clyk?', options: ['Lavado', 'Detailing', 'Aceite y filtros', 'Mecánica', 'Llantas', 'Otro', 'Ninguno por ahora'] },
      { id: 'comment', label: '¿Qué tendría que ofrecer Clyk para que la usaras?', type: 'textarea', optional: true, max: 500, placeholder: 'Cuéntanos en tus palabras' }
    ]
  },
  {
    title: '¿Seguimos en contacto?',
    intro: 'Clyk usará tus respuestas para investigar el mercado y diseñar sus servicios. Puedes enviar la encuesta sin dejar tus datos de contacto.',
    fields: [
      { id: 'consent', label: 'Sí, quiero recibir por correo novedades y una invitación para probar Clyk.', type: 'consent' },
      { id: 'name', label: '¿Cómo te llamas?', from: 'contact', type: 'text', optional: true, max: 100 },
      { id: 'email', label: '¿Cuál es tu correo?', from: 'contact', type: 'email', max: 254, placeholder: 'tu@correo.com' }
    ]
  }
];

export const surveyVersion = 2;
const [vehicleStep, habitsStep, businessStep, conceptStep, contactStep] = legacySteps;
const [consentField, nameField, emailField] = contactStep.fields;
const futureServices = ['Detailing / pulido', 'Aceite y filtros', 'Mecánica o diagnóstico', 'Llantas / alineación', 'Aire acondicionado', 'Batería', 'Otro', 'Ninguno por ahora'];

export const steps = [
  {
    title: 'Primero, cuéntanos sobre ti',
    intro: 'Clyk usará tus respuestas para conocer tus hábitos y mejorar sus servicios. Tú decides si quieres recibir correos.',
    fields: [
      { ...nameField, from: undefined, label: 'Nombre' },
      { id: 'age', label: 'Edad', type: 'integer', min: 1, max: 120, optional: true, placeholder: 'Ej. 28' },
      { ...consentField, heading: 'Correo electrónico', label: 'Sí, quiero recibir por correo noticias antes y después del lanzamiento de Clyk e invitaciones para probar la app.' },
      { ...emailField, label: 'Escribe tu correo electrónico' }
    ]
  },
  vehicleStep,
  {
    ...habitsStep,
    fields: habitsStep.fields.map(field => {
      if (field.id === 'paidServices') return { ...field, label: 'En el último mes, ¿pagaste por algún servicio para tu carro?' };
      if (field.id === 'frequency') return { ...field, options: ['Dos o más veces por semana', 'Una vez por semana', ...field.options.slice(1)] };
      return field;
    })
  },
  businessStep,
  {
    ...conceptStep,
    intro: 'Clyk es una app en desarrollo para reservar servicios para tu carro con un solo Clyk. Primero empezaremos con lavados.',
    fields: conceptStep.fields.map(field => {
      if (field.id === 'discovery') return { ...field, label: '¿Probarías otro lavaauto cerca de ti que aparezca en Clyk?' };
      if (field.id === 'nextService') return {
        id: 'futureServices', label: '¿Qué servicios te gustaría que agreguemos a la aplicación?',
        options: futureServices, multi: futureServices.length, exclusive: 'Ninguno por ahora', help: 'Puedes marcar varias opciones.'
      };
      return field;
    })
  }
];

export const eligible = answers => answers.role !== 'Actualmente no uso carro';
export const showField = (field, answers) => {
  const used = answers.frequency && answers.frequency !== 'Nunca';
  const provider = eligible(answers) && used && (['Voy a un lavaauto', 'Pido lavado a domicilio', 'Depende del día'].includes(answers.washMethod)
    || Number(answers.washCount) > 0);
  const conditions = {
    driver: eligible(answers),
    services: answers.paidServices === 'Sí',
    washed: !!used,
    provider,
    priced: provider && !!answers.washType && answers.washType !== 'No recuerdo / aún no he pagado ahí',
    contact: answers.consent === true
  };
  return !field.from || !!conditions[field.from];
};
export const activeSteps = (answers = {}) => steps.filter(step => showField(step, answers));

export function parseField(field, value) {
  if (field.type === 'consent') return value === true;
  if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) {
    if (field.optional) return undefined;
    throw new Error('Completa esta respuesta para continuar.');
  }
  if (field.multi) {
    if (!Array.isArray(value) || value.length > field.multi || new Set(value).size !== value.length ||
        !value.every(option => field.options.includes(option)) ||
        (value.length > 1 && value.includes(field.exclusive))) {
      throw new Error('Revisa las opciones que marcaste.');
    }
    return value;
  }
  if (field.options) {
    if (!field.options.includes(value)) throw new Error('Selecciona una opción.');
    return value;
  }
  if (field.type === 'integer' || field.type === 'money') {
    const normalized = String(value).trim().replace(',', '.');
    const pattern = field.type === 'integer' ? /^\d+$/ : /^\d+(?:\.\d{1,2})?$/;
    const number = Number(normalized);
    if (!pattern.test(normalized) || number < (field.min ?? 0) || number > field.max || (field.type === 'money' && number <= 0)) {
      if (field.id === 'age') throw new Error('Escribe una edad entre 1 y 120 años.');
      throw new Error(field.type === 'money' ? 'Escribe un monto mayor que cero, con hasta dos decimales.' : 'Escribe un número entero válido.');
    }
    return number;
  }
  const clean = typeof value === 'string' ? value.trim().replace(/[\x00-\x1f\x7f]/g, ' ') : '';
  if (!clean && field.optional) return undefined;
  if (!clean || clean.length > field.max) throw new Error('Escribe una respuesta válida.');
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new Error('Revisa el formato de tu correo.');
  return clean;
}

export function normalizeLabel(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function cleanSubmission(raw, version = surveyVersion) {
  const result = {};
  const formSteps = version === 1 ? legacySteps : steps;
  for (const step of formSteps) {
    if (!showField(step, result)) continue;
    for (const field of step.fields) {
      if (showField(field, result)) {
        const value = parseField(field, raw[field.id]);
        if (value !== undefined) result[field.id] = value;
      }
    }
  }
  return result;
}
