// Geographic data shares the GeoJSON shape: { features: [ { name, geometry: { type, coordinates } } ] }, longitude first.
import { ConvertError } from '../core/errors.js';
import { find, first, kids, textOf, num, esc, local } from './xml.js';

export function readGpx(root) {
  const features = [];
  for (const w of find(root, 'wpt')) features.push({ name: textOf(first(w, 'name') || { children: [] }).trim(), geometry: { type: 'Point', coordinates: pt(w) } });
  for (const r of find(root, 'rte')) features.push({ name: textOf(first(r, 'name') || { children: [] }).trim(), geometry: { type: 'LineString', coordinates: kids(r, 'rtept').map(pt) } });
  for (const t of find(root, 'trk')) {
    const segs = kids(t, 'trkseg').map((s) => kids(s, 'trkpt').map(pt)).filter((s) => s.length);
    if (segs.length) features.push({ name: textOf(first(t, 'name') || { children: [] }).trim(), geometry: segs.length === 1 ? { type: 'LineString', coordinates: segs[0] } : { type: 'MultiLineString', coordinates: segs } });
  }
  return features;
}
function pt(n) { const ele = first(n, 'ele'); return [num(n.attrs.lon), num(n.attrs.lat), ...(ele ? [num(textOf(ele))] : [])]; }

const coord = (s) => s.trim().split(/\s+/).filter(Boolean).map((c) => c.split(',').map(Number)).filter((c) => c.length >= 2 && !c.some(Number.isNaN));
export function readKml(root) {
  const features = [];
  for (const p of find(root, 'Placemark')) {
    const name = textOf(first(p, 'name') || { children: [] }).trim(), geoms = [];
    const grab = (n) => {
      for (const c of kids(n)) {
        const t = local(c.name);
        if (t === 'Point') geoms.push({ type: 'Point', coordinates: coord(textOf(first(c, 'coordinates') || { children: [] }))[0] });
        else if (t === 'LineString') geoms.push({ type: 'LineString', coordinates: coord(textOf(first(c, 'coordinates') || { children: [] })) });
        else if (t === 'Polygon') { const rings = [find(first(c, 'outerBoundaryIs') || c, 'coordinates')[0], ...find(c, 'innerBoundaryIs').flatMap((i) => find(i, 'coordinates'))].filter(Boolean); geoms.push({ type: 'Polygon', coordinates: rings.map((r) => coord(textOf(r))) }); }
        else if (t === 'MultiGeometry') grab(c);
      }
    };
    grab(p);
    for (const g of geoms) if (g.coordinates && g.coordinates.length) features.push({ name, geometry: g });
  }
  return features;
}

export function readGeoJson(value) {
  const out = [];
  const add = (g, name) => { if (!g) return; if (g.type === 'GeometryCollection') g.geometries.forEach((x) => add(x, name)); else if (g.coordinates) out.push({ name: name || '', geometry: { type: g.type, coordinates: g.coordinates } }); };
  if (value.type === 'FeatureCollection') for (const f of value.features || []) add(f.geometry, f.properties && (f.properties.name ?? f.properties.Name ?? f.properties.title));
  else if (value.type === 'Feature') add(value.geometry, value.properties && value.properties.name);
  else if (value.type) add(value, '');
  if (!out.length) throw new ConvertError('No shapes were found in this file.');
  return out;
}
export function writeGeoJson(features) {
  return JSON.stringify({ type: 'FeatureCollection', features: features.map((f) => ({ type: 'Feature', properties: f.name ? { name: f.name } : {}, geometry: f.geometry })) }, null, 2) + '\n';
}
const lonlat = (c) => `${c[0]},${c[1]}${c.length > 2 ? ',' + c[2] : ''}`;
export function writeKml(features) {
  const g = (geo) => {
    switch (geo.type) {
      case 'Point': return `<Point><coordinates>${lonlat(geo.coordinates)}</coordinates></Point>`;
      case 'LineString': return `<LineString><coordinates>${geo.coordinates.map(lonlat).join(' ')}</coordinates></LineString>`;
      case 'Polygon': return `<Polygon><outerBoundaryIs><LinearRing><coordinates>${geo.coordinates[0].map(lonlat).join(' ')}</coordinates></LinearRing></outerBoundaryIs>${geo.coordinates.slice(1).map((r) => `<innerBoundaryIs><LinearRing><coordinates>${r.map(lonlat).join(' ')}</coordinates></LinearRing></innerBoundaryIs>`).join('')}</Polygon>`;
      case 'MultiPoint': return `<MultiGeometry>${geo.coordinates.map((c) => g({ type: 'Point', coordinates: c })).join('')}</MultiGeometry>`;
      case 'MultiLineString': return `<MultiGeometry>${geo.coordinates.map((c) => g({ type: 'LineString', coordinates: c })).join('')}</MultiGeometry>`;
      case 'MultiPolygon': return `<MultiGeometry>${geo.coordinates.map((c) => g({ type: 'Polygon', coordinates: c })).join('')}</MultiGeometry>`;
      default: return '';
    }
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document>\n${features.map((f) => `<Placemark>${f.name ? `<name>${esc(f.name)}</name>` : ''}${g(f.geometry)}</Placemark>`).filter((x) => x.includes('<Point') || x.includes('<Line') || x.includes('<Poly') || x.includes('<Multi')).join('\n')}\n</Document></kml>\n`;
}
export function writeGpx(features) {
  const p = (c, tag) => `<${tag} lat="${c[1]}" lon="${c[0]}">${c.length > 2 ? `<ele>${c[2]}</ele>` : ''}</${tag}>`;
  const out = [];
  for (const f of features) {
    const nm = f.name ? `<name>${esc(f.name)}</name>` : '', gt = f.geometry;
    if (gt.type === 'Point') out.push(`<wpt lat="${gt.coordinates[1]}" lon="${gt.coordinates[0]}">${gt.coordinates.length > 2 ? `<ele>${gt.coordinates[2]}</ele>` : ''}${nm}</wpt>`);
    else if (gt.type === 'MultiPoint') gt.coordinates.forEach((c) => out.push(`<wpt lat="${c[1]}" lon="${c[0]}">${nm}</wpt>`));
    else if (gt.type === 'LineString') out.push(`<trk>${nm}<trkseg>${gt.coordinates.map((c) => p(c, 'trkpt')).join('')}</trkseg></trk>`);
    else if (gt.type === 'MultiLineString') out.push(`<trk>${nm}${gt.coordinates.map((s) => `<trkseg>${s.map((c) => p(c, 'trkpt')).join('')}</trkseg>`).join('')}</trk>`);
    else if (gt.type === 'Polygon') out.push(`<trk>${nm}<trkseg>${gt.coordinates[0].map((c) => p(c, 'trkpt')).join('')}</trkseg></trk>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Alter" xmlns="http://www.topografix.com/GPX/1/1">\n${out.join('\n')}\n</gpx>\n`;
}
