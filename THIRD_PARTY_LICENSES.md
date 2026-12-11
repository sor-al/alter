# Third-party licences

Alter itself is MIT-licensed (see `LICENSE`). It uses the libraries below. Everything is loaded from the same
server as the page: nothing is fetched from a CDN.

## Copyleft libraries: kept separate on purpose

These three are LGPL. Alter ships each one **unmodified, unminified and as its own file** under `vendor/`, and loads it
at run time by URL, so you can replace it with your own build of the same library. Alter's own code is not linked
into them. Their licence texts are in `licenses/`.

| Library | Used for | Licence | Shipped as | Upstream source |
|---|---|---|---|---|
| occt-import-js (OpenCascade Technology) | reading STEP, IGES, BREP | LGPL-2.1 (OCCT also carries the OCCT exception) | `vendor/occt-import-js.*.js` + `.wasm` (~7.4 MB) | https://github.com/kovacsv/occt-import-js · https://github.com/Open-Cascade-SAS/OCCT |
| libheif-js (libheif, libde265) | reading HEIC / HEIF | LGPL-3.0 | `vendor/libheif.*.js` + `.wasm` (~1.4 MB) | https://github.com/catdad-experiments/libheif-js · https://github.com/strukturag/libheif |
| @breezystack/lamejs (LAME) | writing MP3 | LGPL-3.0 | `vendor/lamejs.*.js` | https://github.com/breezystack/lamejs |

If you build Alter yourself, `npm run build` reproduces these files from the unmodified npm packages listed in
`package-lock.json`.

## Permissive libraries (bundled into Alter's own files)

| Library | Used for | Licence |
|---|---|---|
| fflate | zip, gzip, zlib (archives, 3MF, XLSX, WOFF, DOCX, PDF) | MIT |
| UTIF.js (Photopea) with pako | reading and writing TIFF | MIT |
| pdfjs-dist (Mozilla pdf.js) | reading text from PDF files | Apache-2.0 |
| ag-psd | reading Photoshop PSD | MIT |
| dxf-parser | reading DXF | MIT |
| yaml | YAML | ISC |
| smol-toml | TOML | BSD-3-Clause |
| wawoff2 (Google woff2 and brotli, compiled to wasm) | WOFF2 | MIT |

Build tools only (not shipped): esbuild (MIT).

## Deliberately not included

| Library | Why |
|---|---|
| LibreDWG (DWG) | GPL-3.0. It would force the whole bundle to GPL-3.0. |
| GPL builds of ffmpeg | GPL. A small LGPL-only build is possible but is not built yet. |

## How to check a new dependency

1. Read its licence file, not just the `license` field in `package.json`.
2. MIT, BSD, ISC, Apache-2.0: fine to bundle.
3. LGPL: only as a separate unmodified file under `vendor/` (see `scripts/build.mjs`).
4. GPL, AGPL, "non-commercial", or no licence: do not add.
5. Add it to this file in the same pull request.
