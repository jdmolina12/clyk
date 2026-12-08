'use strict';

const checkoutClasses = {
  hatch: ['Hatchback', 'Hatchback'],
  sedan: ['Sedán', 'Sedan'],
  suvA: ['Camioneta / SUV A (compacta)', 'SUV A (compact)'],
  suvB: ['Camioneta / SUV B (grande)', 'SUV B (large)'],
  pickup: ['Pickup', 'Pickup'],
  motorcycle: ['Moto', 'Motorcycle'],
  minibus: ['Busito', 'Passenger van'],
  coaster: ['Bus Coaster', 'Coaster bus'],
  truck: ['Camión', 'Truck'],
  other: ['Otro', 'Other'],
};

const transportTypes = {
  taxi: {label: ['Taxi', 'Taxi']},
  minibus: {label: ['Busito', 'Passenger van'], vehicleClass: 'minibus'},
  coaster: {label: ['Bus Coaster', 'Coaster bus'], vehicleClass: 'coaster'},
  truck: {label: ['Camión', 'Truck'], vehicleClass: 'truck'},
  delivery: {label: ['Reparto / carga ligera', 'Delivery / light cargo']},
  other: {label: ['Otro transporte', 'Other transport']},
};

// Demo tariff classes. Size classes must be agreed with each merchant.
const vehicleModels = {
  mazda: {hatch: ['2 hatchback', '3 hatchback'], sedan: ['2 sedan', '3 sedan', '6'], suvA: ['CX-3', 'CX-30', 'CX-5', 'CX-50'], suvB: ['CX-9', 'CX-90'], pickup: ['BT-50']},
  toyota: {hatch: ['Wigo', 'Yaris Hatchback'], sedan: ['Corolla', 'Camry', 'Yaris Sedan'], suvA: ['Raize', 'RAV4', 'Corolla Cross', 'Rush', 'Yaris Cross'], suvB: ['Fortuner', 'Prado', 'Land Cruiser', 'Land Cruiser Prado', 'Highlander', '4Runner'], pickup: ['Hilux', 'Tacoma', 'Tundra'], minibus: ['Hiace'], coaster: ['Coaster']},
  lexus: {sedan: ['IS', 'ES', 'LS'], suvA: ['UX', 'NX'], suvB: ['RX', 'GX', 'LX', 'TX', 'RX 350', 'GX 460', 'LX 570']},
  hyundai: {hatch: ['Grand i10', 'i10'], sedan: ['Accent', 'Elantra', 'Sonata'], suvA: ['Venue', 'Creta', 'Tucson', 'Kona'], suvB: ['Santa Fe', 'Palisade'], pickup: ['Santa Cruz'], minibus: ['H1', 'Staria'], truck: ['HD65', 'HD78']},
  kia: {hatch: ['Picanto', 'Rio Hatchback'], sedan: ['Soluto', 'K3 Sedan', 'Rio Sedan', 'Forte', 'Cerato'], suvA: ['Sonet', 'Seltos', 'Sportage', 'Niro'], suvB: ['Sorento', 'Telluride'], minibus: ['Carnival']},
  nissan: {hatch: ['March', 'Note'], sedan: ['Versa', 'Sentra', 'Altima'], suvA: ['Kicks', 'Qashqai', 'X-Trail'], suvB: ['Pathfinder', 'Patrol', 'Armada'], pickup: ['Frontier', 'NP300', 'Navara'], minibus: ['Urvan', 'NV350']},
  honda: {hatch: ['Fit', 'Jazz', 'Civic Hatchback'], sedan: ['City', 'Civic Sedan', 'Accord'], suvA: ['HR-V', 'CR-V', 'WR-V'], suvB: ['Pilot', 'Passport'], pickup: ['Ridgeline']},
  suzuki: {hatch: ['Swift', 'Alto', 'Celerio'], sedan: ['Dzire', 'Ciaz'], suvA: ['Vitara', 'Grand Vitara', 'S-Cross', 'Jimny', 'Fronx'], pickup: ['Carry'], minibus: ['APV']},
  mitsubishi: {hatch: ['Mirage'], sedan: ['Lancer', 'Mirage G4'], suvA: ['ASX', 'Outlander', 'Eclipse Cross'], suvB: ['Montero', 'Montero Sport', 'Pajero', 'Pajero Sport'], pickup: ['L200', 'Triton']},
  ford: {sedan: ['Fusion'], suvA: ['EcoSport', 'Escape', 'Territory'], suvB: ['Everest', 'Explorer', 'Expedition'], pickup: ['Ranger', 'F-150', 'Maverick']},
  chevrolet: {hatch: ['Spark', 'Onix Hatchback'], sedan: ['Onix Sedan', 'Cruze', 'Aveo'], suvA: ['Tracker', 'Captiva'], suvB: ['Trailblazer', 'Tahoe', 'Suburban'], pickup: ['Colorado', 'Silverado', 'D-Max']},
  isuzu: {pickup: ['D-Max'], suvB: ['MU-X'], truck: ['NPR', 'NQR', 'FTR']},
  volkswagen: {hatch: ['Golf', 'Polo'], sedan: ['Jetta', 'Virtus'], suvA: ['T-Cross', 'Taos', 'Tiguan'], suvB: ['Teramont', 'Touareg'], pickup: ['Amarok']},
  yamaha: {motorcycle: ['FZ', 'NMAX', 'XMAX', 'MT-03', 'Crypton']},
  bajaj: {motorcycle: ['Pulsar', 'Boxer', 'Dominar']},
};

function matchVehicleClass(make, model, transportType) {
  const fixedClass = transportTypes[transportType]?.vehicleClass;
  if (fixedClass) return fixedClass;
  const key = value => normalize(value).replace(/\b(?:19|20)\d{2}\b/g, '').replace(/[^a-z0-9]/g, '');
  const makeKey = key(make);
  const modelKey = key(model);
  if (!makeKey || !modelKey) return '';
  const variants = vehicleModels[makeKey];
  for (const [category, models] of Object.entries(variants ?? {})) {
    if (models.some(name => {
      const variant = key(name);
      return modelKey === variant || modelKey === makeKey + variant;
    })) return category;
  }
  return '';
}
