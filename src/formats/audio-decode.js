import { decodeOnPage } from '../lib/audio-page.js';

const make = (id, name, exts, mime) => ({
  id, name, group: 'Audio', exts, mime,
  decode: { kind: 'audio', status: 'local', mainThread: true, note: 'Decoded by your browser, so what opens depends on your browser.', run: (bytes, ctx) => decodeOnPage(bytes, ctx) },
});

// Formats Alter can read (through the browser) but not write.
export default [
  make('flac', 'FLAC', ['flac'], 'audio/flac'),
  make('ogg', 'Ogg Vorbis / Opus', ['ogg', 'oga', 'opus'], 'audio/ogg'),
  make('m4a', 'AAC / M4A', ['m4a', 'aac', 'mp4a'], 'audio/mp4'),
];
