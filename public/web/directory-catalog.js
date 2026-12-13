'use strict';

// Display assets, Google Place IDs and published reference information.
const directoryProfiles = {
  "car-wash-pacific": {
    "placeId": "ChIJZ_e6WgDvrI8RGkX-fjMAtHA",
    "initials": "CP",
    "logo": "car-wash-pacific.webp",
    "hours": [
      "Lun–sáb 07:30–20:30 · Dom 07:30–15:00",
      "Mon–Sat 07:30–20:30 · Sun 07:30–15:00"
    ],
    "publishedRates": true
  },
  "car-wash-alexis507": {
    "logo": "car-wash-alexis507.webp",
    "placeId": "ChIJYW08PADvrI8RmbIynP1wEdU",
    "initials": "AX"
  },
  "lava-auto-superclean": {
    "placeId": "ChIJj68pXgDvrI8RFvRnhX21aQc",
    "initials": "SC"
  },
  "emir-car-wash": {
    "placeId": "ChIJlxTHZwDvrI8Ra6-8_2t-Wf8",
    "initials": "EM"
  },
  "lava-auto-krlito": {
    "logo": "lava-auto-krlito.webp",
    "placeId": "ChIJC7ApyIXvrI8RDPL6InNpZSU",
    "initials": "KR",
    "hours": [
      "Lun–jue 08:00–21:00 · Vie–sáb 08:00–21:30 · Dom 08:00–18:00",
      "Mon–Thu 08:00–21:00 · Fri–Sat 08:00–21:30 · Sun 08:00–18:00"
    ]
  },
  "eco-service": {
    "placeId": "ChIJ683tOsbvrI8RZLBZbM8sT5Y",
    "initials": "EC",
    "logo": "eco-service.webp"
  },
  "wash-and-play": {
    "placeId": "ChIJXb3g0RPvrI8Rx7hRpdyhZa4",
    "initials": "WP",
    "logo": "wash-and-play.webp",
    "hours": [
      "Lun–vie 07:00–19:00 · Sáb 07:00–13:00 · Dom cerrado",
      "Mon–Fri 07:00–19:00 · Sat 07:00–13:00 · Sun closed"
    ]
  },
  "west-car-wash-coronado": {
    "logo": "west-car-wash-coronado.webp",
    "placeId": "ChIJFzHBU7GprI8RBLwh5HLdRqc",
    "initials": "WC"
  },
  "lava-auto-las-uvas": {
    "placeId": "ChIJN--dNyL7rI8R49Su9vNk23U",
    "initials": "LU",
    "hours": [
      "Lun–dom 08:00–21:00",
      "Mon–Sun 08:00–21:00"
    ],
    "waze": "https://www.waze.com/live-map/directions/pa/provincia-de-panama-oeste/san-carlos/lava-auto-las-uvas?to=place.ChIJN--dNyL7rI8R49Su9vNk23U"
  }
};
const carWashServices = {
  wash: {category: 'car-wash', title: ['Lavado regular', 'Regular wash']},
  interior: {category: 'detailing', title: ['Limpieza de interiores', 'Interior cleaning']},
  detailing: {category: 'detailing', title: ['Detailing', 'Detailing']},
  oil: {category: 'oil-change', title: ['Cambio de aceite', 'Oil change']},
  ac: {category: 'workshops', title: ['Cambio de filtro de aire acondicionado', 'Cabin air filter replacement']},
  alignment: {category: 'tires', title: ['Alineación de llantas', 'Wheel alignment']},
  inspection: {category: 'workshops', title: ['Revisión general', 'General inspection']},
  'used-tires': {category: 'tires', title: ['Venta de llantas usadas', 'Used tire sales']},
  'tire-change': {category: 'tires', title: ['Cambio de llantas', 'Tire replacement']},
};

const regularWashRates = [
  [['Moto', 'Motorcycle'], 4],
  [['Hatchback', 'Hatchback'], 5, true],
  [['Taxi', 'Taxi'], 5],
  [['Sedán', 'Sedan'], 6, true],
  [['Camioneta A / SUV', 'SUV (A)'], 7, true],
  [['Camioneta B / 4x4', '4x4 (B)'], 8, true],
  [['Pick-up', 'Pickup'], 8, true],
  [['Taxi 4x4', '4x4 taxi'], 8],
  [['4x4 grande', 'Large 4x4'], 10],
  [['Busito', 'Minibus'], 10],
];

const referenceRateGroups = [
  [carWashServices.wash.title, regularWashRates],
  [['Chasis + motor + lavado', 'Chassis + engine + wash'], [
    [['Sedán', 'Sedan'], 30],
    [['SUV / 4x4', 'SUV / 4x4'], 35],
  ]],
  [carWashServices.interior.title, [
    [['Sedán', 'Sedan'], 65],
    [['SUV', 'SUV'], 75],
    [['4x4', '4x4'], 90],
  ]],
];

function merchantGoogleUrl(business, directions = false, navigate = false) {
  const url = new URL(directions ? 'https://www.google.com/maps/dir/' : 'https://www.google.com/maps/search/');
  const key = directions ? 'destination' : 'query';
  url.searchParams.set('api', '1');
  url.searchParams.set(key, business.coordinates.join(','));
  if (business.placeId) url.searchParams.set(key + '_place_id', business.placeId);
  if (directions) url.searchParams.set('travelmode', 'driving');
  if (navigate) url.searchParams.set('dir_action', 'navigate');
  return url.href;
}

function directoryBusiness(record) {
  const profile = directoryProfiles[record.id] || {};
  const phone = /^\+?\d{7,15}$/.test(record.phone) ? '+' + record.phone.replace(/^\+/, '') : '';
  const initials = record.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('');
  const instagram = /^https:\/\/www\.instagram\.com\/[\w.]+\/?$/i.test(record.website) ? record.website : '';
  return {
    ...record,
    ...profile,
    isDirectory: true,
    initials: profile.initials || initials,
    address: [record.address, record.address],
    hours: profile.hours || ['Horario por confirmar', 'Hours to be confirmed'],
    logo: profile.logo ? '/web/web-assets/merchants/' + profile.logo : undefined,
    phone,
    instagram,
    services: record.services.map(service => {
      const key = service.id.slice(record.id.length + 1);
      const titles = carWashServices[key]?.title;
      return {...service, title: [service.name, titles?.[0] === service.name ? titles[1] : service.name]};
    }),
  };
}
