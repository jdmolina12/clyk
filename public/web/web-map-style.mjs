const source = {'source': 'panama'};
const localityName = ['coalesce', ['get', 'name:latin'], ['get', 'name']];
const roads = {
  major: ['motorway', 'trunk', 'primary'],
  secondary: ['secondary', 'tertiary'],
  neighborhood: ['minor', 'street', 'street_limited', 'service', 'track'],
};

function streetLayer(id, classes, color, widths, minzoom = 0) {
  return {
    id, type: 'line', ...source, 'source-layer': 'transportation', minzoom,
    filter: ['in', ['get', 'class'], ['literal', classes]],
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': color, 'line-width': ['interpolate', ['linear'], ['zoom'], ...widths]},
  };
}

export default {
  version: 8,
  name: 'Clyk Panamá',
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    panama: {type: 'vector', url: 'https://tiles.openfreemap.org/planet',
      attribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>'},
  },
  layers: [
    {id: 'clyk-land', type: 'background', paint: {'background-color': '#241933'}},
    {
      id: 'clyk-neighborhoods', type: 'fill', ...source, 'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'retail', 'industrial']]],
      paint: {'fill-color': ['match', ['get', 'class'], 'residential', '#30243f', '#382947']},
    },
    {
      id: 'clyk-green-areas', type: 'fill', ...source, 'source-layer': 'landcover',
      filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass']]],
      paint: {'fill-color': ['match', ['get', 'class'], 'wood', '#283339', '#2c3a3a'], 'fill-opacity': .64},
    },
    {id: 'clyk-parks', type: 'fill', ...source, 'source-layer': 'park',
      paint: {'fill-color': '#304341', 'fill-opacity': .7}},
    {id: 'clyk-water', type: 'fill', ...source, 'source-layer': 'water',
      paint: {'fill-color': '#292958'}},
    {id: 'clyk-streams', type: 'line', ...source, 'source-layer': 'waterway',
      paint: {'line-color': '#474478', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, .5, 17, 2.8]}},
    {id: 'clyk-buildings', type: 'fill', ...source, 'source-layer': 'building', minzoom: 14,
      paint: {'fill-color': '#423452', 'fill-outline-color': '#514064'}},
    streetLayer('clyk-local-streets', roads.neighborhood, '#736080', [12, .5, 15, 1.45, 18, 4.4], 11),
    streetLayer('clyk-connector-outline', roads.secondary, '#282033', [9, .6, 15, 4.8, 18, 12]),
    streetLayer('clyk-connectors', roads.secondary, '#a390ba', [9, .4, 15, 2.45, 18, 8.8]),
    streetLayer('clyk-main-outline', roads.major, '#413252', [5, 1, 13, 6.4, 18, 14.5]),
    streetLayer('clyk-main-roads', roads.major, '#c8b2f2', [5, .6, 13, 3, 18, 10.5]),
    {
      id: 'clyk-countries', type: 'symbol', ...source, 'source-layer': 'place', maxzoom: 9.2,
      filter: ['==', ['get', 'class'], 'country'],
      layout: {'text-field': localityName, 'text-font': ['Noto Sans Bold'], 'text-size': 15, 'text-letter-spacing': .08},
      paint: {'text-color': '#f6e9ff', 'text-halo-color': '#251b34', 'text-halo-width': 1.5,
        'text-opacity': ['interpolate', ['linear'], ['zoom'], 7, 1, 9.2, 0]},
    },
    {
      id: 'clyk-places', type: 'symbol', ...source, 'source-layer': 'place', minzoom: 6,
      filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'suburb', 'hamlet', 'neighbourhood']]],
      layout: {'text-field': localityName, 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 8, 11, 15, 16]},
      paint: {'text-color': '#f7eaff', 'text-halo-color': '#251b34', 'text-halo-width': 1.6},
    },
    {
      id: 'clyk-street-labels', type: 'symbol', ...source, 'source-layer': 'transportation_name', minzoom: 13,
      layout: {'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name'], ['get', 'ref']],
        'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-padding': 3},
      paint: {'text-color': '#f2e7fb', 'text-halo-color': '#2c213c', 'text-halo-width': 1.25},
    },
    {
      id: 'clyk-area-references', type: 'symbol', ...source, 'source-layer': 'poi', minzoom: 14,
      filter: ['all', ['has', 'name'], ['<=', ['coalesce', ['get', 'rank'], 30], ['step', ['zoom'], 12, 16, 34]]],
      layout: {'text-field': localityName, 'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 17, 12],
        'text-max-width': 9, 'text-padding': 4},
      paint: {'text-color': '#d4b7f8', 'text-halo-color': '#2a2037', 'text-halo-width': 1.3},
    },
  ],
};
