# Sample files

Every file here was made for this project, independently of Alter's own converters, and is released under
CC0 (public domain). Nothing is copied from anywhere else.

They are deliberately written by **independent programs**, so the tests prove Alter reads real files and not just its
own output:

| Files | Made by |
|---|---|
| `picture.png/jpg/webp/bmp/gif/avif` | Pillow |
| `picture.heic` | pillow-heif (libheif) |
| `picture.psd` | ag-psd (checked to open in Pillow) |
| `drawing.svg` | by hand |
| `part.step`, `part.igs`, `part.brep` | OpenCascade (a 20 × 10 × 5 box with a 2 mm radius hole) |
| `box.stl`, `box-ascii.stl`, `box.obj`, `box.ply`, `box-ascii.ply`, `box.glb`, `box.3mf` | trimesh (a 2 × 3 × 4 box) |
| `plan.dxf` | ezdxf |
| `sample.ttf/woff/woff2` | fontTools (three square glyphs) |
| `people.json/csv/xlsx`, `config.yaml/toml` | Python (csv, openpyxl) and by hand |
| `bundle.zip/tar/tar.gz`, `notes.txt.gz` | Python (zipfile, tarfile, gzip) |
| `picture-raw.tga`, `picture-rle.tga`, `picture.ppm`, `picture-grey.pgm`, `picture-bw.pbm` | Pillow (a red square, green circle and half-transparent blue stripe) |
| `box.off` | by hand (a unit cube) |
| `events.jsonl` | by hand |
| `tone.aiff` | libsndfile via soundfile |
| `notes.docx` | python-docx |
| `report.pdf` | reportlab |
| `sample-readme.md`, `page.html`, `letter.txt` | by hand |
| `tone.wav/flac/ogg/mp3`, `tone24.wav`, `tone-float.wav` | libsndfile via soundfile (one second, 440 Hz left, 660 Hz right) |

The scripts used to generate them are not part of this repository: they are not needed to build, run or test Alter, so they were left out of the public release.
