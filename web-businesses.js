'use strict';

const establishedBusinesses = [{
  id: 'car-wash-pacific',
  name: 'Car Wash Pacific',
  province: 'Panamá Oeste',
  initials: 'CP',
  bookingEnabled: true,
  area: 'Coronado, Las Lajas',
  address: ['Detrás de El Machetazo', 'Behind El Machetazo'],
  coordinates: [8.5454697, -79.9142631],
  logo: 'web-assets/car-wash-pacific.png',
  maps: 'https://maps.app.goo.gl/eSB3qTBp1pE47mjZ6',
  hours: ['Lun–sáb, 8:00 a. m.–7:00 p. m. · Dom cerrado', 'Mon–Sat, 8:00 AM–7:00 PM · Sun closed'],
  bookingClosedDays: [0],
  services: [
    {
      id: 'regular-wash',
      category: 'wash',
      title: ['Lavado regular', 'Regular wash'],
      source: 'https://www.instagram.com/carwashpacific/p/DeXdcaXNcJb/',
      rates: [
        {vehicleClass: 'hatch', label: ['Hatchback', 'Hatchback'], amount: 5},
        {vehicleClass: 'sedan', label: ['Sedán', 'Sedan'], amount: 6},
        {vehicleClass: 'suvA', label: ['Camioneta (A)', 'SUV (A)'], amount: 7},
        {vehicleClass: 'suvB', label: ['Camioneta (B)', 'SUV (B)'], amount: 8},
        {vehicleClass: 'pickup', label: ['Pickup', 'Pickup'], amount: 8},
        {vehicleClass: 'motorcycle', label: ['Moto', 'Motorcycle'], amount: null},
      ],
    },
    {
      category: 'detail',
      title: ['Limpieza de interiores', 'Interior cleaning'],
      source: 'https://www.instagram.com/carwashpacific/p/DJ7qebGSVDw/',
      rates: [],
      pastOffer: {
        validUntil: '2025-06-21',
        includes: ['Incluía limpieza de asientos, techo y piso, más lavado exterior completo.',
          'Included cleaning the seats, headliner and floor, plus a full exterior wash.'],
        rates: [
          {label: ['Sedán', 'Sedan'], amount: 65},
          {label: ['SUV', 'SUV'], amount: 75},
          {label: ['4x4', '4x4'], amount: 90},
        ],
      },
    },
    {
      category: 'detail',
      title: ['Recubrimiento cerámico', 'Ceramic coating'],
      source: 'https://www.instagram.com/carwashpacific/reel/DQHb09kjSop/',
      rates: [],
    },
  ],
}];

const merchantServiceNames = {
  'Lavado de vehículos': ['wash', 'Vehicle wash'],
  Detailing: ['detail', 'Detailing'],
  'Detailing interior y exterior': ['detail', 'Interior and exterior detailing'],
  'Cambio de aceite': ['oil', 'Oil change'],
  'Cambio de filtro de aire acondicionado': ['mechanic', 'Cabin air filter replacement'],
  'Alineación de llantas': ['wheel', 'Wheel alignment'],
  'Revisión general': ['mechanic', 'General inspection'],
  'Venta de llantas usadas': ['wheel', 'Used tire sales'],
  'Cambio de llantas': ['wheel', 'Tire replacement'],
};

function formatMerchantHours(record, english) {
  if (!record.horario || record.estadoHorario === 'fuentes_discrepan') {
    return english ? 'Hours pending confirmation' : 'Horario por confirmar';
  }
  const days = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const labels = english ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const groups = [];
  for (const [index, day] of days.entries()) {
    const periods = record.horario[day];
    if (!periods) continue;
    const label = periods.map(({abre, cierra}) => abre + '–' + cierra).join(', ')
      || (english ? 'closed' : 'cerrado');
    const previous = groups.at(-1);
    if (previous?.label === label && previous.last === index - 1) previous.last = index;
    else groups.push({first: index, last: index, label});
  }
  const summary = groups.map(({first, last, label}) => {
    if (first === 0 && last === 6) return (english ? 'Daily ' : 'Todos los días ') + label;
    return labels[first] + (first === last ? '' : '–' + labels[last]) + ' ' + label;
  }).join(' · ');
  return summary + (record.estadoHorario === 'ficha_compartida'
    ? (english ? ' · shared listing' : ' · ficha compartida') : '');
}

function importLocalBusinesses(existing, records) {
  const businesses = [...existing];
  for (const record of records) {
    const {ubicacion, contacto, logo} = record;
    const match = businesses.findIndex(business => business.id === record.id ||
      (ubicacion.placeId && business.placeId === ubicacion.placeId));
    const prior = businesses[match];
    const imported = {
      id: record.id,
      name: record.nombre,
      initials: record.iniciales,
      province: 'Panamá Oeste',
      area: ubicacion.zona,
      address: [ubicacion.direccion, ubicacion.direccion],
      coordinates: [ubicacion.latitud, ubicacion.longitud],
      placeId: ubicacion.placeId,
      maps: ubicacion.googleMaps,
      directions: ubicacion.comoLlegar,
      logo: logo.archivo ? 'web-assets/merchant-logos/' + logo.archivo.split('/').at(-1) : null,
      hours: [formatMerchantHours(record, false), formatMerchantHours(record, true)],
      phone: contacto.telefono,
      instagram: contacto.instagram,
      waze: contacto.waze,
      publicPrice: null,
      services: record.servicios.map(title => {
        const [category, translated] = merchantServiceNames[title] ?? ['wash', title];
        return {category, title: [title, translated], rates: []};
      }),
      catalogRecord: record,
    };
    if (prior) {
      const original = !prior.catalogRecord;
      businesses[match] = {
        ...prior,
        ...imported,
        id: prior.id,
        directions: original ? prior.directions ?? imported.directions : imported.directions,
        maps: original ? prior.maps ?? imported.maps : imported.maps,
        logo: original ? prior.logo ?? imported.logo : imported.logo,
        services: original ? prior.services ?? imported.services : imported.services,
      };
    } else {
      businesses.push(imported);
    }
  }
  return businesses;
}

const localBusinesses = importLocalBusinesses(establishedBusinesses, panamaOesteCatalog.negocios);
