'use strict';

// Locations and business information from the Clyk car wash catalog.
const carWashRecords = [
  {
    "id": "car-wash-pacific",
    "name": "Car Wash Pacific",
    "area": "Las Lajas",
    "address": "Ctra. Panamericana 48-14, Las Lajas, Panamá Oeste",
    "coordinates": [
      8.5454697,
      -79.9142631
    ],
    "placeId": "ChIJZ_e6WgDvrI8RGkX-fjMAtHA",
    "serviceIds": [
      "wash",
      "interior"
    ],
    "initials": "CP",
    "logo": "car-wash-pacific.webp",
    "phone": "+50766410668",
    "instagram": "https://www.instagram.com/carwashpacific/",
    "hours": [
      "Lun–sáb 07:30–20:30 · Dom 07:30–15:00",
      "Mon–Sat 07:30–20:30 · Sun 07:30–15:00"
    ],
    "publishedRates": true
  },
  {
    "id": "car-wash-alexis507",
    "name": "Car Wash Alexis507",
    "area": "Chame",
    "address": "H4Q8+82R, Chame, Provincia de Panamá Oeste",
    "coordinates": [
      8.5883403,
      -79.8850408
    ],
    "placeId": "ChIJYW08PADvrI8RmbIynP1wEdU",
    "serviceIds": [
      "wash"
    ],
    "initials": "AX",
    "instagram": "https://www.instagram.com/carwashalexis507/"
  },
  {
    "id": "lava-auto-superclean",
    "name": "Lava Auto Súper Clean",
    "area": "Chame",
    "address": "H4Q7+XPC, Chame, Provincia de Panamá Oeste",
    "coordinates": [
      8.5899268,
      -79.8857227
    ],
    "placeId": "ChIJj68pXgDvrI8RFvRnhX21aQc",
    "serviceIds": [
      "wash"
    ],
    "initials": "SC",
    "instagram": "https://www.instagram.com/lavaauto_super_clean/"
  },
  {
    "id": "emir-car-wash",
    "name": "EMIR Car Wash",
    "area": "Chame",
    "address": "Ctra. Panamericana 9-5, Chame, Provincia de Panamá Oeste",
    "coordinates": [
      8.5918552,
      -79.8862053
    ],
    "placeId": "ChIJlxTHZwDvrI8Ra6-8_2t-Wf8",
    "serviceIds": [
      "wash"
    ],
    "initials": "EM",
    "instagram": "https://www.instagram.com/emir_car_wash/"
  },
  {
    "id": "lava-auto-krlito",
    "name": "Lava Auto Krlito",
    "area": "Coloncito",
    "address": "Frente a la Entrada de Gorgona, Coloncito",
    "coordinates": [
      8.5650878,
      -79.8905747
    ],
    "placeId": "ChIJC7ApyIXvrI8RDPL6InNpZSU",
    "serviceIds": [
      "wash",
      "detailing"
    ],
    "initials": "KR",
    "hours": [
      "Lun–jue 08:00–21:00 · Vie–sáb 08:00–21:30 · Dom 08:00–18:00",
      "Mon–Thu 08:00–21:00 · Fri–Sat 08:00–21:30 · Sun 08:00–18:00"
    ],
    "phone": "+50760204419"
  },
  {
    "id": "eco-service",
    "name": "Eco Service & Car Wash",
    "area": "Coloncito",
    "address": "H35X+XM4, Ctra. Panamericana, Coloncito, Provincia de Panamá Oeste",
    "coordinates": [
      8.5598818,
      -79.9007925
    ],
    "placeId": "ChIJ683tOsbvrI8RZLBZbM8sT5Y",
    "serviceIds": [
      "wash",
      "detailing",
      "oil",
      "ac",
      "alignment",
      "inspection"
    ],
    "initials": "EC",
    "logo": "eco-service.webp",
    "phone": "+50766578947"
  },
  {
    "id": "wash-and-play",
    "name": "Wash & Play",
    "area": "Nueva Gorgona",
    "address": "Plaza Coronado Center, Nueva Gorgona, Provincia de Panamá Oeste",
    "coordinates": [
      8.5608383,
      -79.9018817
    ],
    "placeId": "ChIJXb3g0RPvrI8Rx7hRpdyhZa4",
    "serviceIds": [
      "wash",
      "detailing"
    ],
    "initials": "WP",
    "logo": "wash-and-play.webp",
    "hours": [
      "Lun–vie 07:00–19:00 · Sáb 07:00–13:00 · Dom cerrado",
      "Mon–Fri 07:00–19:00 · Sat 07:00–13:00 · Sun closed"
    ],
    "phone": "+50766443285",
    "instagram": "https://www.instagram.com/washnplaypty/"
  },
  {
    "id": "west-car-wash-coronado",
    "name": "West Car Wash | Coronado",
    "area": "Las Lajas",
    "address": "G3WQ+RG2, Las Lajas, Provincia de Panamá Oeste",
    "coordinates": [
      8.5467959,
      -79.9112152
    ],
    "placeId": "ChIJFzHBU7GprI8RBLwh5HLdRqc",
    "serviceIds": [
      "wash",
      "used-tires",
      "tire-change"
    ],
    "initials": "WC",
    "instagram": "https://www.instagram.com/westcarwashcoronado/"
  },
  {
    "id": "lava-auto-las-uvas",
    "name": "Lava Auto Las Uvas",
    "area": "Las Uvas, San Carlos",
    "address": "F2RR+HJF, Calle principal las uvas despues de la tienda a mano derecha panama, San Carlos",
    "coordinates": [
      8.4914358,
      -79.9584397
    ],
    "placeId": "ChIJN--dNyL7rI8R49Su9vNk23U",
    "serviceIds": [
      "wash"
    ],
    "initials": "LU",
    "hours": [
      "Lun–dom 08:00–21:00",
      "Mon–Sun 08:00–21:00"
    ],
    "phone": "+50767212112",
    "waze": "https://www.waze.com/live-map/directions/pa/provincia-de-panama-oeste/san-carlos/lava-auto-las-uvas?to=place.ChIJN--dNyL7rI8R49Su9vNk23U"
  }
];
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

const directoryBusinesses = carWashRecords.map(record => ({
  ...record,
  province: 'Panamá Oeste',
  address: [record.address, record.address],
  hours: record.hours || ['Horario por confirmar', 'Hours to be confirmed'],
  services: record.serviceIds.map(id => carWashServices[id]),
  logo: record.logo ? '/web/web-assets/merchants/' + record.logo : undefined,
}));
