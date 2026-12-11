# Formats

Every conversion is labelled **works locally**, **lossy** or **not possible**. A conversion is lossy if either its
reader or its writer is. Nothing here uploads anything.

## Reads and writes

### Images
| Format | Reads | Writes | Notes |
|---|---|---|---|
| PNG | local | local | Written by Alter's own encoder, identical in every browser. |
| JPEG | local | lossy | Transparency becomes white. Quality slider. |
| WebP | local | lossy | Quality slider. |
| BMP | local | local | 32-bit with alpha. |
| ICO | no | lossy | Resized to 16, 32, 48, 64, 128 and 256 pixel squares. |
| GIF | lossy | no | First frame only. |
| AVIF | local | no | Decoded by your browser. Writing AVIF is not offered because browsers can't write it reliably. |
| HEIC / HEIF | local | no | libheif (LGPL-3.0). Main picture only. |
| PSD | lossy | no | Flattened picture; the file must have been saved with "Maximize Compatibility". |
| SVG | local | local | Reading draws it at a size you choose (your browser draws it; nothing inside it is fetched). Writing SVG is for DXF drawings. |

### 3D and engineering
| Format | Reads | Writes | Notes |
|---|---|---|---|
| STL | local | local | Binary and ASCII read; binary written. |
| OBJ | lossy | local | Shapes only: materials, textures and normals are dropped. |
| PLY | lossy | local | ASCII and binary read; binary written. Colours dropped. |
| GLB | lossy | local | Shapes and placement; materials, animation and skins dropped. Draco/Meshopt compressed files are refused with a clear message. |
| glTF | lossy | no | Only when geometry is embedded in the file. |
| 3MF | lossy | local | Shapes and placement in millimetres; colours, materials and slicer settings dropped. |
| STEP | lossy | no | OpenCascade, meshed. Exact surfaces, assemblies, features and colours are not kept. |
| IGES | lossy | no | Same; wireframe-only IGES has nothing to mesh. |
| BREP | lossy | no | OpenCascade's own format. |
| DXF | lossy | no | 2D only, to SVG. Lines, polylines (with arcs), circles, arcs, ellipses, splines, text and blocks. Hatches, dimensions, 3D solids skipped; spline weights ignored. Text DXF only. |

STEP/IGES→mesh numbers are in millimetres. A mesh detail setting (draft, normal, fine) trades file size for smoothness.

### Closed engineering formats: not possible
`.sldprt`, `.sldasm`, `.slddrw` (SolidWorks), `.ipt`/`.iam` (Inventor), `.f3d` (Fusion), `.catpart`/`.catproduct`
(CATIA) and `.dwg` (AutoCAD) are recognised and explained, never converted.

**SolidWorks version downgrade ("2026 → 2025") is not possible.** The format is proprietary and unpublished; there is no
open library that can write it, and SolidWorks itself offers no "save as older version" (it can open a one-release-newer
file read-only from a service pack, without the feature tree). Reverse-engineering the format would run into the
vendor's licence terms, and Alter will not fake a result. What works: in SolidWorks, *Save As* STEP or Parasolid; older
releases can import those. You keep the shape, not the parametric history.

**DWG:** the only open DWG reader (LibreDWG) is GPL-3.0, which would force Alter's whole bundle to GPL-3.0. Save as DXF
from your design program instead.

### Fonts
TTF, OTF, WOFF and WOFF2 convert between each other **without changing the outlines**, so every glyph is byte-exact. TTF
↔ OTF is not offered: it would mean redrawing every curve (quadratic ↔ cubic), which Alter does not do.

### Data
JSON, CSV/TSV, YAML, TOML and XLSX. CSV values stay text unless you tick "Detect numbers". XLSX reads the first sheet
as values (formulas keep their last result, dates come through as Excel serial numbers). TOML needs a top-level table
and has no null. A conversion that can't fit the data (a nested object into CSV) says so.

### Archives
ZIP, TAR, TAR.GZ and GZ convert between each other. Paths that try to leave the folder (`../`) are neutralised. Archives
are unpacked in memory, with a 1.5 GB cap. Password-protected zips can't be opened.

### Audio
WAV (16/24-bit PCM, 32/64-bit float) reads and writes. MP3 writes (LAME, LGPL). FLAC, Ogg Vorbis/Opus and AAC/M4A are
decoded by your browser, so exactly what opens depends on the browser. Decoding keeps the file's own sample rate.

## Not built yet

| Wanted | Why not yet |
|---|---|
| Video, and audio formats beyond the above | ffmpeg.wasm's core is about 25-31 MB, over Cloudflare Pages' 25 MiB per-file limit. Options: split the file, or build a small LGPL-only ffmpeg ourselves. |
| DWG | GPL licence, see above. |
| RAW photos | No open-licensed sample file to test against; extracting the embedded preview JPEG is the likely first step. |
| FBX | Needs a full FBX parser; planned. |
| 7z, RAR | libarchive.js ships its own worker and needs a different loading approach. |
| Writing STEP/IGES | Needs the full OpenCascade build (40-60 MB). A trimmed custom build is possible but is a project of its own. |
| TTF ↔ OTF | Needs curve conversion. |
| PDF, DOCX and other documents | Not in the first release. |
