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
| ICO / CUR | lossy | lossy | Reads the largest picture (PNG or BMP entries). Writes PNG-based icons resized to 16 to 256 pixel squares. |
| TIFF | lossy | local | UTIF (MIT). First page, 8 bits per colour; most compressions read. Writes uncompressed RGBA. |
| ICNS | lossy | lossy | macOS icons: reads the largest PNG inside; writes 16 to 1024 pixel PNG entries. |
| PCX | local | lossy | Reads 8-bit palette, 24-bit and 1-bit; writes 24-bit (transparency becomes white). |
| DDS | lossy | local | Reads uncompressed and DXT1/3/5 (largest picture only, no DX10); writes uncompressed 32-bit. |
| Radiance HDR | lossy | lossy | The brightness range is tone mapped to 8 bits when read (exposure option); written as normal-range HDR. |
| farbfeld | lossy | local | 16-bit reduced to 8-bit when read. |
| XBM | local | lossy | Black and white C-source bitmaps. |
| GIF | lossy | no | First frame only. |
| AVIF | local | no | Decoded by your browser. Writing AVIF is not offered because browsers can't write it reliably. |
| HEIC / HEIF | local | no | libheif (LGPL-3.0). Main picture only. |
| PSD | lossy | no | Flattened picture; the file must have been saved with "Maximize Compatibility". |
| TGA | local | local | Palette, truecolour and grey, plain or RLE read. Written as 32-bit with alpha. |
| QOI | local | local | Lossless. |
| PPM / PGM / PBM | local | lossy | Netpbm, plain and binary read. Written as a colour PPM, so transparency becomes white. |
| SVG | local | local | Reading draws it at a size you choose (your browser draws it; nothing inside it is fetched). Writing SVG is for DXF drawings. |

### 3D and engineering
| Format | Reads | Writes | Notes |
|---|---|---|---|
| STL | local | local | Binary and ASCII read; binary written. |
| OBJ | lossy | local | Shapes only: materials, textures and normals are dropped. |
| DAE (COLLADA) | lossy | local | Triangles, polygons and polygon lists; part placement, materials and animation dropped. |
| AMF | lossy | local | Plain or zipped; units converted to millimetres. Colours and materials dropped. |
| VTK | lossy | local | Legacy text files with polygon data only. |
| 3DS | lossy | no | Meshes only. |
| OFF | lossy | local | Text OFF; colours dropped, polygons split into triangles. |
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

### Documents
| Format | Reads | Writes | Notes |
|---|---|---|---|
| DOCX (Word) | lossy | local | Reads text, headings, bold, italic, lists; tables become lines of text. Pictures, layout, fonts, comments and tracked changes are dropped. Writes a clean, plain document with real headings and lists. Old `.doc` files are not supported. |
| PDF | lossy | lossy | Reads the **text only** (pdf.js), rebuilding headings, paragraphs and bullet lists from position and size. Layout, columns, tables and pictures are not kept, and **scanned PDFs have no text** to take (no OCR). Writes plain A4 pages in the standard Helvetica fonts; characters outside Western European text become "?". A picture can also be written as a one-page PDF (local). |
| Markdown | lossy | local | Headings, paragraphs, bold, italic, lists. Links, tables, code formatting and pictures are simplified. |
| HTML | lossy | local | Text, headings, bold, italic, lists. Styling, tables, links, pictures dropped. Scripts are never run. |
| Plain text | local | lossy | Writing drops bold, italic and heading marks. |

PDF to Word is therefore "get the words out", not "same pages in Word". Password-protected PDFs are refused with a message.

### More documents
| Format | Reads | Writes | Notes |
|---|---|---|---|
| ODT | lossy | local | Text, headings, bold, italic, lists. Pictures and layout dropped. |
| RTF | lossy | local | Text, bold, italic, paragraphs, Unicode. Fonts, sizes, colours, tables and pictures dropped. |
| EPUB | lossy | no | Chapter text in reading order. DRM-protected books are refused. |

### Subtitles
SRT, WebVTT, ASS/SSA, SBV and LRC all convert to each other. Text and timing are kept; styling, positions and colours are dropped. A shift option moves every time by a number of seconds. ASS is written with one plain style. LRC (lyrics) loses end times.

### Maps
GeoJSON, GPX and KML convert to each other: points, lines and areas with their names. Timestamps, speed, styles and photos are dropped. GPX has no areas, so polygons become tracks.

### Fonts
TTF, OTF, WOFF and WOFF2 convert between each other **without changing the outlines**, so every glyph is byte-exact. TTF
↔ OTF is not offered: it would mean redrawing every curve (quadratic ↔ cubic), which Alter does not do.

### Data
JSON, JSON Lines (one value per line), CSV, TSV, YAML, TOML, XML (attributes become `@name` keys), INI / .properties / .env, XLSX, MessagePack and CBOR. Calendars (ICS) and contacts (VCF) read to and write from a list of objects. Any list of rows can also be written as a Markdown or HTML table. CSV values stay text unless you tick "Detect numbers". XLSX reads the first sheet
as values (formulas keep their last result, dates come through as Excel serial numbers). TOML needs a top-level table
and has no null. A conversion that can't fit the data (a nested object into CSV) says so.

### Archives
ZIP, TAR, TAR.GZ and GZ convert between each other. Paths that try to leave the folder (`../`) are neutralised. Archives
are unpacked in memory, with a 1.5 GB cap. Password-protected zips can't be opened.

### Audio
WAV (16/24-bit PCM, 32/64-bit float), AU (including mu-law and A-law) and AIFF (PCM, 16/24-bit written) read and write. MP3 writes (LAME, LGPL). FLAC, Ogg Vorbis/Opus and AAC/M4A are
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
