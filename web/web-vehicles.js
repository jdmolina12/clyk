'use strict';

const checkoutClasses = {
  hatch: ['Hatchback', 'Hatchback'],
  sedan: ['Sedán', 'Sedan'],
  coupe: ['Coupé', 'Coupe'],
  suvA: ['Camioneta / SUV A (compacta)', 'SUV A (compact)'],
  suvB: ['Camioneta / SUV B (grande)', 'SUV B (large)'],
  pickup: ['Pickup', 'Pickup'],
  motorcycle: ['Moto', 'Motorcycle'],
  atv: ['Cuatrimoto', 'ATV'],
  van: ['Panel / van de carga', 'Cargo van'],
  minibus: ['Busito', 'Passenger van'],
  coaster: ['Bus Coaster', 'Coaster bus'],
  bus: ['Bus', 'Full-size bus'],
  truck: ['Camión', 'Truck'],
  other: ['Otro', 'Other'],
};

const transportTypes = {
  taxi: {label: ['Taxi', 'Taxi']},
  minibus: {label: ['Busito', 'Passenger van'], vehicleClass: 'minibus'},
  coaster: {label: ['Bus Coaster', 'Coaster bus'], vehicleClass: 'coaster'},
  bus: {label: ['Bus', 'Full-size bus'], vehicleClass: 'bus'},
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
  changan: {sedan: ['Alsvin'], suvA: ['CS35 Plus', 'CS55 Plus', 'UNI-T', 'Deepal S05'], suvB: ['CS75 Plus', 'UNI-K', 'Deepal S07'], pickup: ['Hunter', 'Hunter Plus']},
  chery: {suvA: ['Tiggo 2', 'Tiggo 2 Pro', 'Tiggo 4', 'Tiggo 4 Pro', 'Tiggo 7', 'Tiggo 7 Pro'], suvB: ['Tiggo 8', 'Tiggo 8 Pro', 'Tiggo 8 Pro Max']},
  geely: {sedan: ['Emgrand'], suvA: ['GX3 Pro', 'Coolray', 'Cityray', 'EX5'], suvB: ['Starray', 'Okavango', 'Monjaro']},
  jetour: {suvA: ['X50', 'Dashing'], suvB: ['X70', 'X70 Plus', 'X90 Plus', 'T1', 'T2', 'T2 PHEV']},
  gac: {sedan: ['Empow', 'GA4'], suvA: ['Emzoom', 'Emkoo', 'GS3', 'GS4', 'GS4 Max', 'GS5'], suvB: ['GS7', 'GS8'], minibus: ['M6 Pro', 'M8']},
  byd: {hatch: ['Dolphin', 'Dolphin Mini', 'Seagull'], sedan: ['Seal', 'Qin Plus', 'King'], suvA: ['Yuan Plus', 'Atto 3', 'Yuan Pro', 'Song Pro'], suvB: ['Tang', 'Song Plus', 'Sealion 7'], pickup: ['Shark', 'Shark 6']},
  jac: {suvA: ['JS2', 'JS2 Pro', 'JS4', 'JS6'], suvB: ['JS8', 'JS8 Pro'], pickup: ['T6', 'T8', 'T8 Pro', 'T9'], truck: ['N55', 'N75', 'N90', 'N120']},
  foton: {pickup: ['Tunland', 'Tunland G7', 'Tunland V9'], truck: ['Aumark', 'Aumark S', 'Auman', 'Auman EST'], van: ['View CS2 cargo'], minibus: ['View CS2 pasajeros']},
  maxus: {pickup: ['T60', 'T70', 'T90'], suvB: ['D90'], van: ['V80 Cargo', 'V90 Cargo', 'eDeliver 3', 'eDeliver 9'], minibus: ['V80 Pasajeros', 'V90 Pasajeros']},
  dfsk: {suvA: ['Glory 500', 'Glory 560', 'Glory 580'], pickup: ['K01', 'K02'], van: ['C35 Cargo'], minibus: ['C37']},
  jmc: {pickup: ['Vigus', 'Vigus Plus'], van: ['Touring Cargo'], minibus: ['Touring Pasajeros'], truck: ['JX1040', 'Conquer']},
  gwm: {pickup: ['Poer', 'Poer Plus', 'Wingle 5', 'Wingle 7'], suvB: ['Tank 300', 'Tank 500']},
  haval: {suvA: ['Jolion', 'H6'], suvB: ['H9', 'Dargo']},
  mg: {hatch: ['MG3', 'MG4'], sedan: ['MG5', 'MG GT'], suvA: ['ZS', 'HS', 'One'], suvB: ['RX8']},
  omoda: {suvA: ['C5', 'Omoda 5', 'E5', 'Omoda E5'], suvB: ['C9', 'Omoda 9']},
  jaecoo: {suvA: ['J5', 'Jaecoo 5', 'J7', 'Jaecoo 7'], suvB: ['J8', 'Jaecoo 8']},
  baic: {sedan: ['U5 Plus'], suvA: ['X35', 'X55'], suvB: ['BJ40', 'BJ60', 'X7']},
  kaiyi: {sedan: ['E5', 'Xuandu'], suvA: ['X3 Pro', 'X3'], suvB: ['X7', 'Kunlun']},
  soueast: {suvA: ['S06'], suvB: ['S07', 'S09']},
  dongfeng: {sedan: ['Shine', 'Aeolus Shine'], suvA: ['T5 Evo', 'Mage', 'T5L'], pickup: ['Rich 6', 'Rich 7'], truck: ['Captain', 'KX', 'KL', 'KR']},
  geelyfarizon: {van: ['SuperVan', 'SV'], truck: ['H9E', 'H8E']},
  hino: {truck: ['300', '500', '700', 'Serie 300', 'Serie 500', 'Dutro', 'Ranger', 'Profia']},
  fuso: {truck: ['Canter', 'Fighter', 'Super Great', 'FE', 'FG', 'FJ', 'FK', 'FM'], bus: ['Rosa Bus']},
  freightliner: {truck: ['M2', 'M2 106', 'Cascadia', 'Business Class M2', '114SD', '108SD']},
  international: {truck: ['Durastar', 'WorkStar', 'LT', 'HX', 'MV', '4300', '4700']},
  kenworth: {truck: ['T270', 'T370', 'T680', 'T800', 'T880', 'W900']},
  peterbilt: {truck: ['337', '348', '389', '567', '579']},
  mack: {truck: ['Anthem', 'Granite', 'Pinnacle', 'LR']},
  scania: {truck: ['P-series', 'G-series', 'R-series', 'S-series'], bus: ['K-series', 'Citywide', 'Interlink']},
  volvo: {truck: ['FM', 'FH', 'FMX', 'VNL', 'VNR'], bus: ['B7R', 'B8R', 'B11R', 'B13R', 'B270F']},
  mercedesbenz: {truck: ['Actros', 'Atego', 'Arocs', 'Axor'], bus: ['OF 1721', 'O 500', 'OC 500', 'Citaro'], van: ['Sprinter Cargo', 'Vito Cargo'], minibus: ['Sprinter Pasajeros', 'Vito Pasajeros']},
  yutong: {bus: ['ZK6122H9', 'ZK6128H', 'ZK6116', 'ZK6128', 'U12', 'E12', 'C12', 'TC12', 'T12'], minibus: ['T7']},
  kinglong: {bus: ['XMQ6127', 'XMQ6119', 'XMQ6129'], minibus: ['Kingwin', 'XMQ6530']},
  goldendragon: {bus: ['XML6125', 'XML6127', 'XML6112'], minibus: ['XML6532', 'Hiace']},
  bluebird: {bus: ['Vision', 'All American', 'All American FE', 'All American RE', 'Micro Bird']},
  thomasbuiltbuses: {bus: ['Saf-T-Liner C2', 'Saf-T-Liner HDX', 'Minotour']},
  haojue: {motorcycle: ['NK 150', 'DR160', 'DK150', 'TR150', 'Xpress 125', 'Master Ride 150', 'HJ125']},
  akt: {motorcycle: ['NKD 125', 'CR4 125', 'TT DS 200', 'TTR 125', 'Dynamic Pro']},
  italika: {motorcycle: ['FT125', 'FT150', 'FT200', 'DM150', 'DM200', 'Vort-X 200']},
  hero: {motorcycle: ['Splendor', 'Xtreme 160R', 'Xpulse 200', 'Hunk 160R', 'Dash 125', 'Glamour']},
  tvs: {motorcycle: ['Apache RTR 160', 'Apache RTR 200', 'Apache RR 310', 'Ntorq 125', 'Raider 125', 'Sport', 'HLX 150']},
  ktm: {motorcycle: ['Duke 200', 'Duke 390', '390 Duke', '250 Adventure', '390 Adventure', 'RC 390']},
  royalenfield: {motorcycle: ['Classic 350', 'Meteor 350', 'Hunter 350', 'Himalayan', 'Interceptor 650']},
  kawasaki: {motorcycle: ['Ninja 400', 'Ninja 650', 'Z400', 'Z650', 'Versys 650', 'KLX 150', 'KLR 650'], atv: ['Brute Force 750']},
  benelli: {motorcycle: ['TNT 135', 'TRK 502', 'Leoncino 500', '302S', 'Imperiale 400']},
  cfmoto: {motorcycle: ['300NK', '450NK', '450MT', '450SR', '650MT', '800MT'], atv: ['CForce 450', 'CForce 600', 'CForce 1000']},
  canam: {atv: ['Outlander', 'Outlander 450', 'Outlander 650', 'Renegade', 'Maverick X3']},
  polaris: {atv: ['Sportsman', 'Sportsman 570', 'RZR', 'Ranger XP 1000']},
};

// Regional variants missing from vPIC, plus distinctions that affect Clyk's demo tariff.
vehicleModels.toyota.suvB.push('Land Cruiser 250', 'Land Cruiser 300', 'Prado TXL', 'Prado VX');
vehicleModels.toyota.minibus.push('Hiace Pasajeros', 'Commuter');
vehicleModels.toyota.van = ['Hiace Panel', 'Hiace Cargo', 'Proace City'];
vehicleModels.honda.motorcycle = ['CB125F', 'CB190R', 'XR150L', 'XR190L', 'CB500X', 'CB500F', 'Africa Twin', 'PCX 160', 'ADV 160', 'Wave 110', 'NAVi', 'CG 125', 'CBR500R', 'Transalp'];
vehicleModels.honda.atv = ['FourTrax', 'TRX420', 'TRX500'];
vehicleModels.suzuki.motorcycle = ['GN125', 'GSX-S150', 'GSX-R150', 'Gixxer 150', 'Gixxer 250', 'V-Strom 650', 'DR650', 'Burgman 125', 'Address 110'];
vehicleModels.suzuki.atv = ['KingQuad 400', 'KingQuad 750'];
vehicleModels.yamaha.motorcycle.push('FZ 2.0', 'FZ25', 'FZ 16', 'MT-07', 'MT-09', 'YZF-R3', 'R3', 'R15', 'NMAX 155', 'XMAX 300', 'XTZ 125', 'XTZ 250', 'YBR 125', 'Tenere 700');
vehicleModels.yamaha.atv = ['Grizzly 700', 'Raptor 700', 'Kodiak 450'];
vehicleModels.bajaj.motorcycle.push('Pulsar NS 160', 'Pulsar NS 200', 'Pulsar 220F', 'Pulsar N250', 'Boxer 150', 'Dominar 400');
vehicleModels.nissan.van = ['Urvan Cargo', 'NV200'];
vehicleModels.hyundai.van = ['H1 Cargo', 'Staria Carga'];
vehicleModels.kia.pickup = ['Tasman'];
vehicleModels.kia.truck = ['K2500', 'K2700', 'K3000'];
vehicleModels.mitsubishi.truck = ['Canter', 'Fuso Canter', 'Fighter'];
vehicleModels.ford.van = ['Transit Cargo', 'Transit Connect'];
vehicleModels.ford.minibus = ['Transit Pasajeros'];
vehicleModels.chevrolet.truck = ['NPR', 'NQR', 'NKR', 'NLR'];
vehicleModels.isuzu.truck.push('NKR', 'NLR', 'NMR', 'FRR', 'FVR', 'Giga');

const makeAliases = {
  vw: 'volkswagen', chevy: 'chevrolet', mercedes: 'mercedesbenz', benz: 'mercedesbenz',
  mb: 'mercedesbenz', gacmotor: 'gac', jacmotors: 'jac', cheryauto: 'chery',
  greatwall: 'gwm', mitsubishifuso: 'fuso', harley: 'harleydavidson',
  internationaltrucks: 'international', thomas: 'thomasbuiltbuses',
};

function vehicleKey(label) {
  return normalize(label).replace(/\b(?:19|20)\d{2}\b/g, '').replace(/[^a-z0-9]/g, '');
}

function modelKeyFor(brand, model) {
  const key = vehicleKey(model);
  return key.startsWith(brand) && key.length > brand.length ? key.slice(brand.length) : key;
}

function modelDistance(first, second) {
  let last = Array.from({length: second.length + 1}, (_, i) => i);
  for (let i = 0; i < first.length; i += 1) {
    const row = [i + 1];
    for (let j = 0; j < second.length; j += 1) {
      row.push(Math.min(last[j + 1] + 1, row[j] + 1, last[j] + (first[i] === second[j] ? 0 : 1)));
    }
    last = row;
  }
  return last[second.length];
}

function findVehicle(make, model, transportType, index) {
  const fixed = transportTypes[transportType]?.vehicleClass;
  if (fixed) return {confirmedClass: fixed, options: []};
  const makeKey = vehicleKey(make);
  const brand = makeAliases[makeKey] ?? makeKey;
  const modelKey = modelKeyFor(brand, model);
  if (!brand || !modelKey) return {options: []};

  const local = Object.entries(vehicleModels[brand] ?? {}).flatMap(([vehicleClass, models]) =>
    models.map(name => ({name, key: modelKeyFor(brand, name), vehicleClass})));
  const exact = local.find(entry => entry.key === modelKey);
  if (exact) return {confirmedClass: exact.vehicleClass, options: []};

  const source = index[brand] ?? index[makeKey];
  const registered = (source?.[2] ?? []).map(name => ({name, key: modelKeyFor(brand, name)}));
  const known = registered.some(entry => entry.key === modelKey);
  const candidates = new Map();
  for (const entry of [...local, ...registered]) {
    const {key} = entry;
    if (!key || candidates.has(key)) continue;
    let score = Infinity;
    if (key === modelKey) score = 0;
    else if (key.startsWith(modelKey)) score = entry.vehicleClass ? 1 : 2;
    else if (modelKey.startsWith(key) && key.length >= 3) score = 3;
    else if (modelKey.length >= 3 && Math.abs(key.length - modelKey.length) <= 2) {
      const distance = modelDistance(key, modelKey);
      if (distance <= (modelKey.length >= 6 ? 2 : 1)) score = 3 + distance;
    }
    if (Number.isFinite(score)) candidates.set(key, {...entry, score});
  }
  const options = [...candidates.values()].sort((a, b) => a.score - b.score || a.name.length - b.name.length).slice(0, 8);
  const variants = options.some(entry => entry.vehicleClass && entry.score === 1);
  return {options, known: known && !variants, suggestedClass: known && !variants ? source?.[1] : ''};
}
