# Alter

A free, ad-free file converter that runs **entirely in your browser**. Your files are never uploaded: there is no
server, no account, no analytics, and no request to any other website. Everything, including the WebAssembly engines,
is served from the same place as the page.

Alter is built for the unusual formats as much as the common ones: STEP and IGES files, HEIC photos, Photoshop
files, glTF/STL/3MF models, fonts, spreadsheets and archives, with an honest label on every conversion:

| Label | Meaning |
|---|---|
| **works locally** | Nothing meaningful is lost. |
| **lossy** | Something is dropped or approximated (for example, STEP becomes a triangle mesh). Alter says what. |
| **not possible** | It can't be done by Alter or, as far as we know, by anything outside the vendor's own software. Alter says why and what to do instead. |

## What it converts

| Group | Reads | Writes |
|---|---|---|
| Images | PNG, JPEG, WebP, BMP, ICO/CUR, GIF (first frame), AVIF, HEIC/HEIF, PSD (flattened), SVG, TGA, QOI, PPM/PGM/PBM, TIFF, ICNS, PCX, DDS, Radiance HDR, farbfeld, XBM | PNG, JPEG, WebP, BMP, ICO, TGA, QOI, PPM, TIFF, ICNS, PCX, DDS, HDR, farbfeld, XBM; any picture to PDF |
| 3D models | STL, OBJ, PLY, OFF, DAE (COLLADA), AMF, VTK, 3DS, GLB, glTF (embedded), 3MF | STL, OBJ, PLY, OFF, DAE, AMF, VTK, GLB, 3MF |
| Engineering | STEP, IGES, BREP (meshed) | via the 3D formats above |
| Drawings | DXF (2D) | SVG |
| Fonts | TTF, OTF, WOFF, WOFF2 | TTF, OTF, WOFF, WOFF2 |
| Data | JSON, JSON Lines, CSV, TSV, YAML, TOML, XML, INI/.properties/.env, XLSX, MessagePack, CBOR, calendars (ICS), contacts (VCF) | JSON, JSON Lines, CSV, TSV, YAML, TOML, XML, INI, XLSX, MessagePack, CBOR, ICS, VCF, Markdown and HTML tables |
| Documents | DOCX, ODT, RTF, EPUB, PDF (text only), Markdown, HTML, plain text | DOCX, ODT, RTF, PDF, Markdown, HTML, plain text |
| Subtitles | SRT, WebVTT, ASS/SSA, SBV, LRC | SRT, WebVTT, ASS, SBV, LRC |
| Maps | GeoJSON, GPX, KML | GeoJSON, GPX, KML |
| Archives | ZIP, TAR, TAR.GZ, GZ | ZIP, TAR, TAR.GZ, GZ |
| Audio | WAV, AIFF, AU, MP3, FLAC, Ogg Vorbis/Opus, AAC/M4A (decoded by the browser) | WAV, AIFF, AU, MP3 |

The full list with the exact caveats is in [docs/FORMATS.md](docs/FORMATS.md).

### SolidWorks and other closed engineering formats

Alter recognises `.sldprt`, `.sldasm`, `.slddrw` (and Inventor, Fusion, CATIA and DWG files) and tells you plainly that
it can't convert them. SolidWorks files are a closed binary format with no public specification and no open library
that can read or write them, so a "2026 → 2025" downgrade is not something any tool outside SolidWorks can do. The
realistic route is to export **STEP** or **Parasolid** from SolidWorks (older releases can import those) and use Alter
for what comes after. You get the shape, not the feature tree.

## Run it

```powershell
npm install
npm run build        # writes dist/
npm run serve        # http://localhost:5173/  (workers and wasm do not run from file://)
npm test             # Node tests with real sample files
```

The browser tests (real worker, real wasm, real canvas) need a browser: run `node scripts/serve.mjs 5173 .`, then open
`http://localhost:5173/test/browser/`. Every line should say PASS.

## How it works

```
src/core/       registry (what can become what), pipeline, worker, page-side client
src/formats/    one module per format; this is where you add things
src/lib/        shared code (PNG writer, mesh helpers, tar, wav, ...)
src/ui/         the converter component (plain DOM, no framework) and its stylesheet
src/vendor/     entry points that become the separate LGPL library files
public/         the plain standalone page
scripts/        build and local server
test/           Node tests, browser tests, sample files
```

* **Formats are plugins.** A format module says what it can read and write; the registry pairs any reader with any
  writer of the same *kind* (image, mesh, drawing, font, data, archive, audio). Add one reader and it converts to every
  writer of that kind.
* **Heavy work runs in a Web Worker**, so the page never freezes, and reports real progress. Steps that need the page
  itself (SVG drawing, audio decoding) run there first.
* **Libraries load on demand.** First load is about 80 KB; the STEP engine (7.4 MB) loads only when you pick a STEP file.
* **Nothing is hosted elsewhere.** The page ships a Content-Security-Policy that blocks all third-party requests.

## Embedding Alter in another site

Alter publishes a self-contained bundle (`dist/bundle.json` lists its files) and a component you can theme with CSS
variables. See [docs/INTEGRATION.md](docs/INTEGRATION.md).

## Limits

* Files up to 1 GB are accepted; browsers run out of memory well before that with big 3D or image files, and Alter
  reports that clearly instead of crashing.
* Not built yet: video, DWG, RAW photos, FBX, 7z/RAR, writing STEP/IGES, converting TTF↔OTF outlines, documents
  (PDF, DOCX). See [docs/FORMATS.md](docs/FORMATS.md#not-built-yet) for why each is missing.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). New formats are very welcome.

## Licence

MIT, see [LICENSE](LICENSE). Libraries and their licences are listed in
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md). Three of them are LGPL and are shipped as separate, unmodified
files for that reason. The sample files in `test/samples` were made for this project and are released under CC0.
