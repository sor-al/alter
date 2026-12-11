import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { parseXml } from '../lib/xml.js';
import { readGeoJson, readGpx, readKml, writeGeoJson, writeGpx, writeKml } from '../lib/geo.js';

const enc = (s) => new TextEncoder().encode(s);
const need = (features) => { if (!features.length) throw new ConvertError('No points, lines or areas were found in this file.'); return { features }; };
const NOTE = 'Points, lines and areas with their names are kept. Styles, photos, times and extra fields are dropped.';
export default [
  { id: 'geojson', name: 'GeoJSON', group: 'Maps', exts: ['geojson'], mime: 'application/geo+json',
    decode: { kind: 'geo', status: 'lossy', note: NOTE, run: async (b) => { let v; try { v = JSON.parse(decodeText(b)); } catch { throw new ConvertError('This is not valid GeoJSON.'); } return { features: readGeoJson(v) }; } },
    encode: { kind: 'geo', status: 'local', run: async ({ features }) => ({ bytes: enc(writeGeoJson(features)) }) } },
  { id: 'gpx', name: 'GPX', group: 'Maps', exts: ['gpx'], mime: 'application/gpx+xml',
    decode: { kind: 'geo', status: 'lossy', note: 'Waypoints, routes and tracks with their names. Timestamps, speed and heart rate are dropped.', run: async (b) => need(readGpx(parseXml(decodeText(b), 'GPX'))) },
    encode: { kind: 'geo', status: 'lossy', note: 'Lines and areas are written as tracks; points as waypoints. Holes in areas are dropped.', run: async ({ features }) => ({ bytes: enc(writeGpx(features)) }) } },
  { id: 'kml', name: 'KML', group: 'Maps', exts: ['kml'], mime: 'application/vnd.google-earth.kml+xml',
    decode: { kind: 'geo', status: 'lossy', note: NOTE, run: async (b) => need(readKml(parseXml(decodeText(b), 'KML'))) },
    encode: { kind: 'geo', status: 'local', run: async ({ features }) => ({ bytes: enc(writeKml(features)) }) } },
];
