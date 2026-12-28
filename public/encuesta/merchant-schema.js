import { parseField } from './schema.js';
export const merchantVersion = 1;
const weekdays = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo','No hay un patrón claro'];
const provinces = ['Panamá','Panamá Oeste','Colón','Coclé','Chiriquí','Veraguas','Herrera','Los Santos','Bocas del Toro','Darién','Comarca indígena','Otra / fuera de Panamá'];
export const merchantSteps = [
  { title:'Conoce tu negocio', intro:'Queremos entender cómo funciona tu lavaauto. Responde según una semana habitual.', fields:[
    {id:'business',label:'¿Cómo se llama tu lavaauto?',type:'text',max:120,placeholder:'Nombre comercial'},
    {id:'position',label:'¿Qué función tienes en el negocio?',options:['Dueño o socio','Administrador o gerente','Encargado de operación','Colaborador que conoce la operación']},
    {id:'province',label:'¿En qué provincia está el local?',options:provinces},
    {id:'area',label:'¿En qué distrito, corregimiento o sector está?',type:'text',max:120,placeholder:'Ej. Bejuco, Chame'},
    {id:'mainService',label:'¿Qué servicio solicitan más tus clientes?',options:['Lavado exterior rápido','Lavado exterior e interior / aspirado','Lavado completo con extras','Detailing / limpieza profunda','Pulido o encerado','Lavado a domicilio','Otro']},
    {id:'acquisition',label:'¿De dónde llegan la mayoría de clientes nuevos?',options:['Referidos','Personas que pasan por el local','Google / Maps','WhatsApp','Instagram / Facebook / TikTok','Otros / no lo sé']}
  ]},
  { title:'Demanda y capacidad', intro:'Usa cifras aproximadas. No te pediremos tu tarifario.', fields:[
    {id:'dailyCars',label:'¿Cuántos autos atiendes en promedio al día?',type:'integer',min:0,max:5000,placeholder:'Ej. 15',help:'Número aproximado en un día de operación normal.'},
    {id:'bestDays',label:'¿Qué días de la semana tienes más ventas?',options:weekdays,multi:7,exclusive:'No hay un patrón claro',help:'Marca todos los días que correspondan.'},
    {id:'worstDays',label:'¿Qué días de la semana tienes menos ventas?',options:weekdays,multi:7,exclusive:'No hay un patrón claro',help:'Marca todos los días que correspondan.'},
    {id:'slowHours',label:'¿En qué horarios suelen quedar cupos libres?',type:'text',optional:true,max:180,placeholder:'Ej. Lunes y martes, de 8 a 11 a. m.'},
    {id:'extraCars',label:'¿Cuántos autos adicionales podrías atender en un día de baja demanda?',type:'integer',min:0,max:5000,optional:true,placeholder:'Ej. 5'},
    {id:'washTime',label:'¿Cuánto tarda normalmente un lavado básico?',options:['Menos de 20 minutos','20–30 minutos','31–45 minutos','46–60 minutos','Más de una hora']}
  ]},
  { title:'Tu servicio y tus clientes', intro:'Cuéntanos qué haces actualmente. No hay respuestas correctas o incorrectas.', fields:[
    {id:'priority',label:'¿Qué priorizas al atender a un cliente?',options:['Calidad del lavado','Rapidez del servicio','Equilibrio entre rapidez y calidad','Precio accesible','Experiencia y atención al cliente']},
    {id:'promotions',label:'¿Realizas ofertas o promociones para captar clientes?',options:['Sí, frecuentemente','Sí, de vez en cuando','Solo en días de baja demanda','No, pero me interesa probar','No, no me interesan']},
    {id:'promoMethod',label:'¿Qué promociones te funcionan mejor?',type:'text',optional:true,max:240,placeholder:'Ej. descuentos, paquetes o días especiales'},
    {id:'loyalty',label:'¿Tienes algún programa de fidelización?',options:['Descuentos o beneficios por recurrencia','Tarjeta de sellos o puntos','Membresía o plan de lavados','No, pero me interesa implementar uno','No, por ahora no me interesa']},
    {id:'records',label:'¿Cómo registras actualmente los servicios y ventas?',options:['Cuaderno o registro manual','Excel / Google Sheets','Sistema POS o software','WhatsApp u otro método digital','No llevo un registro formal']},
    {id:'arrivals',label:'¿Cómo organizas la llegada de clientes?',options:['Por orden de llegada (sin cita)','Citas por WhatsApp o llamadas','Citas mediante un sistema digital','Combinación de citas y orden de llegada','Otro']},
    {id:'challenge',label:'¿Cuál es tu mayor dificultad para aumentar las ventas?',options:['Conseguir clientes nuevos','Llenar horas y días de baja demanda','Lograr que los clientes regresen','Competencia o presión de precios','Organizar capacidad, citas y personal','Otra / ninguna']}
  ]},
  { title:'Validemos Clyk', intro:'Clyk busca conectar conductores con lavaautos, facilitar reservas y registrar ventas para ofrecer beneficios a los clientes.',fields:[
    {id:'promoInterest',label:'¿Ofrecerías promociones en Clyk para aumentar la demanda en días flojos?',options:['Sí','Sí, si compartimos el costo','Depende de los resultados','Solo si Clyk cubre el beneficio','No']},
    {id:'adoption',label:'Si tus clientes habituales pudieran obtener puntos o beneficios, ¿los invitarías a usar Clyk y registrarías sus servicios en la plataforma?',options:['Sí, con cada cliente','Sí, con algunos durante una prueba','Depende de los beneficios para mi negocio','Depende del tiempo que tome registrar','No, prefiero mi sistema actual']},
    {id:'features',label:'¿Qué funciones de Clyk serían más útiles para tu lavaauto?',multi:3,options:['Captar clientes cercanos','Gestionar citas y disponibilidad','Ofertas para días de baja demanda','Puntos y fidelización','Registrar ventas y ver estadísticas','Pagos digitales / POS','Reseñas y visibilidad del negocio']},
    {id:'paymentModel',label:'Si Clyk te trae un cliente nuevo que paga, ¿qué modelo de cobro considerarías?',options:['Comisión porcentual por venta completada','Tarifa fija por cliente nuevo','Suscripción mensual por la plataforma','Probar gratis antes de decidir','No pagaría / depende de la propuesta']},
    {id:'fee',label:'¿Qué comisión te parecería razonable y de qué dependería?',type:'text',optional:true,max:160,placeholder:'Ej. un porcentaje por venta nueva'},
    {id:'concern',label:'¿Qué sería tu principal preocupación al usar Clyk?',options:['Comisiones o costos','Que sea difícil o lento registrar servicios','Perder el control de mis clientes','No recibir suficientes ventas nuevas','Gestión de pagos o soporte','No tengo preocupaciones por ahora']},
    {id:'pilot',label:'¿Qué paso podrías dar para probar Clyk?',options:['Confirmar cupos para una prueba','Agendar una conversación','Recibir más información primero','Ninguno por ahora']}
  ]},
  {title:'Seguimos en contacto',intro:'Puedes enviar tus respuestas sin compartir tus datos de contacto. Clyk usará las respuestas para validar el mercado.',fields:[
    {id:'comment',label:'¿Qué necesitarías de Clyk para confiar y comenzar a usarlo?',type:'textarea',optional:true,max:500,placeholder:'Cuéntanos en tus palabras'},
    {id:'consent',label:'Sí, autorizo que Clyk me contacte para compartir detalles del piloto y coordinar una conversación.',heading:'Contacto opcional',type:'consent'},
    {id:'name',label:'Tu nombre',type:'text',from:'contact',optional:true,max:100},
    {id:'email',label:'Correo electrónico',type:'email',from:'contact',optional:true,max:254},
    {id:'phone',label:'WhatsApp',type:'text',from:'contact',optional:true,max:30,placeholder:'Ej. +507 6000-0000'}
  ]}
];
export const showMerchantField = (field, answers) => field.from !== 'contact' || answers.consent === true;
export const activeMerchantSteps = () => merchantSteps;
export function cleanMerchantSubmission(raw, version = merchantVersion) {
  if(version !== merchantVersion) throw new Error('Versión inválida.');
  const result={};
  for(const step of merchantSteps) for(const field of step.fields) {
    if(!showMerchantField(field,result))continue;
    const value=parseField(field,raw[field.id]);
    if(value!==undefined)result[field.id]=value;
  }
  if(result.phone && !/^[+()\d .-]{6,30}$/.test(result.phone))throw Error('Revisa el número de WhatsApp.');
  return result;
}
