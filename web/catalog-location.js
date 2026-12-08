'use strict';

// Approximate area centers for the existing demo catalog, not merchant addresses.
const catalogAreaCenters = {
  'Changuinola': [9.456, -82.518],
  'David': [8.429, -82.427],
  'Penonomé': [8.525, -80.347],
  'Aguadulce': [8.243, -80.540],
  'Colón': [9.357, -79.904],
  'Cuatro Altos': [9.352, -79.895],
  'Metetí': [8.503, -77.966],
  'Chitré': [7.962, -80.428],
  'Las Tablas': [7.766, -80.277],
  'Los Santos': [7.938, -80.412],
  'Ciudad de Panamá': [8.983, -79.519],
  'La Chorrera': [8.881, -79.784],
  'Costa Verde': [8.900, -79.751],
  'Guadalupe': [8.853, -79.814],
  'Santiago': [8.095, -80.951],
};

const catalogRadiusKm = 20;

function readCatalogLocation({precise = false} = {}) {
  if (!window.isSecureContext || !navigator.geolocation) return Promise.resolve({status: 'unavailable'});
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude) ||
          !Number.isFinite(coords.accuracy) || coords.accuracy > catalogRadiusKm * 1000) {
        resolve({status: 'imprecise'});
        return;
      }
      const {latitude, longitude, accuracy} = coords;
      resolve(precise
        ? {status: 'nearby', latitude, longitude, accuracy}
        : {status: 'nearby', latitude: Math.round(latitude * 100) / 100, longitude: Math.round(longitude * 100) / 100});
    }, error => {
      resolve({status: error.code === 1 ? 'denied' : 'failed'});
    }, {enableHighAccuracy: precise, timeout: 10000, maximumAge: 0});
  }).catch(() => ({status: 'unavailable'}));
}

function nearbyCatalogDistances(location, locations) {
  const radians = Math.PI / 180;
  const distances = new Map();
  for (const [key, [latitude, longitude]] of locations) {
    const latDelta = (location.latitude - latitude) * radians / 2;
    const lonDelta = (location.longitude - longitude) * radians / 2;
    const chord = Math.sin(latDelta) ** 2 + Math.cos(location.latitude * radians) *
      Math.cos(latitude * radians) * Math.sin(lonDelta) ** 2;
    const distance = 12742 * Math.asin(Math.sqrt(Math.min(1, chord)));
    if (distance <= catalogRadiusKm) distances.set(key, distance);
  }
  return distances;
}
