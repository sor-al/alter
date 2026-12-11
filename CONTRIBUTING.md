# Contributing to Alter

Thank you. The most useful contribution is a new format, and adding one is a single self-contained module.

## Ground rules

1. **Files never leave the device.** No uploads, no servers, no CDN, no third-party requests, no analytics. A
   converter that can only work with a server does not belong here (an opt-in server fallback would need a separate,
   explicit discussion first).
2. **Be honest.** Every reader and writer declares `local` or `lossy`, and says what is lost. If a conversion can't be
   done, say so rather than faking it.
3. **Licences matter.** Read [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) before adding a dependency. MIT, BSD,
   ISC and Apache-2.0 are fine; LGPL only as a separate unmodified file under `vendor/`; no GPL or AGPL.
4. **Test files are original.** Make your samples yourself (a script in `tools/` is ideal) or use files with a clearly
   open licence, and say which in `test/samples/README.md`. No copyrighted engineering, game or media files.
5. **Hosting limit:** no single file may exceed 25 MiB (the build fails if one does). Load big things lazily.

## Add a format in five steps

### 1. Create `src/formats/<name>.js`

```js
// src/formats/xyz.js
import { ConvertError } from '../core/errors.js';

export default {
  id: 'xyz',                       // unique, lower case
  name: 'XYZ point cloud',         // shown to people
  group: '3D models',              // the heading it appears under
  exts: ['xyz'],                   // file extensions (double extensions like 'tar.gz' are fine)
  mime: 'text/plain',

  // Reading: turn the file's bytes into the neutral shape for this kind.
  decode: {
    kind: 'mesh',                  // image | mesh | drawing | font | data | archive | audio
    status: 'lossy',               // 'local' or 'lossy'
    note: 'Says what is dropped, in plain words.',
    run: async (bytes, ctx) => {
      // ctx.progress(0..1)  report real progress (or ctx.progress(null) for "busy, unknown")
      // ctx.stage('Loading the reader')  short text shown next to the bar
      // ctx.options         values of the options you declared
      // ctx.filename        the input file's name
      return { meshes: [{ name: 'XYZ', positions: new Float32Array(/* ... */), indices: new Uint32Array(/* ... */) }] };
    },
  },

  // Writing (optional): turn the neutral shape into bytes.
  encode: {
    kind: 'mesh',
    status: 'local',
    run: async (model, ctx) => ({ bytes: new Uint8Array(/* ... */) }),
  },
};
```

A format may have only `decode`, only `encode`, or both. Because formats are paired by `kind`, a reader you add
immediately converts to every existing writer of that kind, and the reverse.

The neutral shapes:

| kind | shape |
|---|---|
| `image` | `{ width, height, data }`, `data` = RGBA bytes (`Uint8ClampedArray`) |
| `mesh` | `{ meshes: [{ name, positions: Float32Array xyz, indices?: Uint32Array }] }`, triangles only |
| `drawing` | `{ shapes: [...] }`, see `src/lib/svg-drawing.js` |
| `font` | `{ sfnt: Uint8Array }`, plain TrueType/OpenType bytes |
| `data` | `{ value }`, any JSON-like value |
| `archive` | `{ entries: [{ path, data: Uint8Array, mtime? }] }` |
| `audio` | `{ sampleRate, channels: [Float32Array, ...] }` |

### 2. List it in `src/formats/index.js`

Add the `import` and put it in the array. A test fails if a file in `src/formats/` is not listed.

### 3. Rules for your `run` function

* **Load libraries lazily, inside `run`:** `const lib = await import('some-lib')`. The build splits it into its own
  chunk, so it only downloads when someone uses your format. Don't `import` heavy libraries at the top of the file:
  format modules are all loaded on the first page view.
* **Throw `ConvertError` with a sentence a person can act on** ("This PSD has no flattened picture saved in it. Save it
  with Maximize Compatibility on."), not a stack trace.
* **Don't touch the DOM** unless you set `mainThread: true` on the decode step (SVG and compressed audio do, because
  the browser's own decoders live on the page). Everything else runs in the worker.
* **Wasm and LGPL libraries:** add an entry in `src/vendor/`, list it in `scripts/build.mjs`, load it with
  `await ctx.vendor('name.js')` and `ctx.asset('name.wasm')` (see `src/lib/occt.js`). Add its licence text to the
  build's `licenses` list.
* **Options:** declare them as `options: [{ id, label, type: 'range'|'select'|'checkbox'|'number', value, ... }]` on
  the decode or encode step; the UI draws the controls and passes the values in `ctx.options`.
* **`family` / `needs`:** if only some reader/writer pairs of the same kind make sense (TTF can't become OTF), set
  `family` on the reader and `needs` on the writer; the registry hides pairs that don't match.
* **Mark a format `impossible`** (`{ impossible: { note, workaround } }`) to recognise it and explain why it can't be
  converted; see `src/formats/proprietary.js`.

### 4. Add a sample and a test

* Put a small sample in `test/samples/`, made by a script in `tools/` (see `tools/make-samples.py`) or by hand. Prefer
  a file written by an **independent** program: that proves Alter reads the real thing, not just its own output.
* Add Node tests in `test/node/` (copy the style of `formats.test.mjs`). Check real content: sizes, volumes, pixel
  colours, bytes, not just "it didn't crash".
* If your format needs the browser (canvas, audio decoding, the worker), add cases to `test/browser/run.js`.

### 5. Run everything

```powershell
npm test
npm run build
node scripts/serve.mjs 5173 .      # then open http://localhost:5173/test/browser/ and expect all PASS
```

Then add the format to the table in `README.md` and `docs/FORMATS.md`, and its library (if any) to
`THIRD_PARTY_LICENSES.md`.

## Style

Plain modern JavaScript (ES modules), no framework, no TypeScript, no build-time transforms beyond esbuild bundling.
Keep comments for the *why*. Prefer a clear error over a clever fallback.

## Reporting a bad conversion

Open an issue with the format pair, what you expected, and what you got. **Don't attach files you wouldn't want
public**; a minimal file that shows the problem is much better.
