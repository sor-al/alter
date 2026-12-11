"""Makes every sample file in test/samples from scratch (nothing here is copied from anywhere).

Needs: pip install pillow pillow-heif trimesh numpy cadquery-ocp ezdxf soundfile openpyxl fonttools brotli
Run:   python tools/make-samples.py
The samples are released under CC0 along with the rest of the tests.
"""
import io, json, math, pathlib, tarfile, wave, zipfile, gzip, struct
import numpy as np
from PIL import Image, ImageDraw

out = pathlib.Path(__file__).resolve().parent.parent / "test" / "samples"
out.mkdir(parents=True, exist_ok=True)

# ---- pictures: a 64x48 gradient with a red square, a green circle and a half-transparent corner ----
def picture():
    w, h = 64, 48
    img = Image.new("RGBA", (w, h))
    px = img.load()
    for y in range(h):
        for x in range(w):
            px[x, y] = (int(255 * x / (w - 1)), int(255 * y / (h - 1)), 128, 255)
    d = ImageDraw.Draw(img)
    d.rectangle([4, 4, 19, 19], fill=(255, 0, 0, 255))
    d.ellipse([36, 22, 58, 44], fill=(0, 200, 0, 255))
    return img
pic = picture()
pic.save(out / "picture.png")
pic.convert("RGB").save(out / "picture.jpg", quality=95)
pic.save(out / "picture.webp", lossless=True)
pic.save(out / "picture.bmp")
pic.convert("P").save(out / "picture.gif")
pic.save(out / "picture.avif", quality=95)
import pillow_heif
pillow_heif.register_heif_opener()
pic.convert("RGB").save(out / "picture.heic", quality=95)
(out / "drawing.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" width="100" height="50"><rect width="100" height="50" fill="#fff"/><rect x="5" y="5" width="30" height="40" fill="#e00"/><circle cx="70" cy="25" r="18" fill="#0a0"/></svg>\n')

# ---- 3D: a box with a round hole, made in OpenCascade (STEP, IGES, BREP) ----
from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox, BRepPrimAPI_MakeCylinder
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
from OCP.gp import gp_Ax2, gp_Pnt, gp_Dir
from OCP.STEPControl import STEPControl_Writer, STEPControl_AsIs
from OCP.IGESControl import IGESControl_Writer
from OCP.BRepTools import BRepTools
box = BRepPrimAPI_MakeBox(20.0, 10.0, 5.0).Shape()
hole = BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(10, 5, -1), gp_Dir(0, 0, 1)), 2.0, 7.0).Shape()
solid = BRepAlgoAPI_Cut(box, hole).Shape()
w = STEPControl_Writer(); w.Transfer(solid, STEPControl_AsIs); w.Write(str(out / "part.step"))
w = IGESControl_Writer(); w.AddShape(solid); w.Write(str(out / "part.igs"))
BRepTools.Write_s(solid, str(out / "part.brep"))

# ---- mesh formats from an independent writer (trimesh): a 2x3x4 box ----
import trimesh
m = trimesh.creation.box(extents=(2, 3, 4))
m.export(out / "box.stl")                       # binary
(out / "box-ascii.stl").write_text(m.export(file_type="stl_ascii"))
m.export(out / "box.obj")
m.export(out / "box.ply")                       # binary
m.export(out / "box-ascii.ply", encoding="ascii")
m.export(out / "box.glb")
m.export(out / "box.3mf")

# ---- a DXF from ezdxf ----
import ezdxf
doc = ezdxf.new("R2010")
msp = doc.modelspace()
msp.add_line((0, 0), (100, 0)); msp.add_line((100, 0), (100, 60))
msp.add_circle((50, 30), 20)
msp.add_arc((50, 30), 30, 0, 90)
msp.add_lwpolyline([(0, 60), (30, 60, 0, 0, 0.5), (60, 60)], format="xyseb")
msp.add_text("ALTER", height=8, dxfattribs={"insert": (10, 70)})
blk = doc.blocks.new("SQUARE"); blk.add_lwpolyline([(0, 0), (10, 0), (10, 10), (0, 10)], close=True)
msp.add_blockref("SQUARE", (80, 40), dxfattribs={"rotation": 0})
doc.saveas(out / "plan.dxf")

# ---- a tiny font with three glyphs ----
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder([".notdef", "A", "B"])
fb.setupCharacterMap({65: "A", 66: "B"})
def box_glyph(x0, y0, x1, y1):
    p = TTGlyphPen(None); p.moveTo((x0, y0)); p.lineTo((x0, y1)); p.lineTo((x1, y1)); p.lineTo((x1, y0)); p.closePath(); return p.glyph()
fb.setupGlyf({".notdef": box_glyph(50, 0, 450, 700), "A": box_glyph(50, 0, 550, 700), "B": box_glyph(100, 0, 500, 500)})
fb.setupHorizontalMetrics({".notdef": (500, 50), "A": (600, 50), "B": (600, 100)})
fb.setupHorizontalHeader(ascent=800, descent=-200)
fb.setupNameTable({"familyName": "Alter Sample", "styleName": "Regular"})
fb.setupOS2(sTypoAscender=800, usWinAscent=800, usWinDescent=200)
fb.setupPost()
fb.save(out / "sample.ttf")
from fontTools.ttLib import TTFont
f = TTFont(out / "sample.ttf"); f.flavor = "woff"; f.save(out / "sample.woff")
f = TTFont(out / "sample.ttf"); f.flavor = "woff2"; f.save(out / "sample.woff2")

# ---- data ----
rows = [{"name": "Ada", "age": 36, "ok": True, "note": "likes, commas"}, {"name": "Grace", "age": 45, "ok": False, "note": 'says "hi"'}, {"name": "Linus", "age": 28, "ok": True, "note": "line\nbreak"}]
(out / "people.json").write_text(json.dumps(rows, indent=2))
import csv
with open(out / "people.csv", "w", newline="", encoding="utf8") as fh:
    wr = csv.DictWriter(fh, fieldnames=list(rows[0])); wr.writeheader(); wr.writerows(rows)
(out / "config.yaml").write_text("title: Alter\nserver:\n  host: localhost\n  ports: [80, 443]\nfeatures:\n  - name: convert\n    enabled: true\n  - name: upload\n    enabled: false\n")
(out / "config.toml").write_text('title = "Alter"\n[server]\nhost = "localhost"\nports = [80, 443]\n[[features]]\nname = "convert"\nenabled = true\n[[features]]\nname = "upload"\nenabled = false\n')
import openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "People"
ws.append(["name", "age", "ok", "note"])
for r in rows: ws.append([r["name"], r["age"], r["ok"], r["note"]])
wb.create_sheet("Second").append(["ignored"])
wb.save(out / "people.xlsx")

# ---- archives ----
files = {"hello.txt": b"hello from alter\n", "dir/nested.txt": "nested file éè\n".encode(), "binary.bin": bytes(range(256)) * 10}
with zipfile.ZipFile(out / "bundle.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for k, v in files.items(): z.writestr(k, v)
for name, mode in (("bundle.tar", "w"), ("bundle.tar.gz", "w:gz")):
    with tarfile.open(out / name, mode) as t:
        for k, v in files.items():
            ti = tarfile.TarInfo(k); ti.size = len(v); t.addfile(ti, io.BytesIO(v))
(out / "notes.txt.gz").write_bytes(gzip.compress(b"just one file\n"))

# ---- audio: one second, 440 Hz left / 660 Hz right, 44.1 kHz ----
import soundfile as sf
t = np.arange(44100) / 44100
stereo = np.stack([0.5 * np.sin(2 * np.pi * 440 * t), 0.5 * np.sin(2 * np.pi * 660 * t)], axis=1).astype("float32")
sf.write(out / "tone.wav", stereo, 44100, subtype="PCM_16")
sf.write(out / "tone24.wav", stereo, 44100, subtype="PCM_24")
sf.write(out / "tone-float.wav", stereo, 44100, subtype="FLOAT")
sf.write(out / "tone.flac", stereo, 44100)
sf.write(out / "tone.ogg", stereo, 44100, format="OGG", subtype="VORBIS")
sf.write(out / "tone.mp3", stereo, 44100, format="MP3")
print("samples:", sorted(p.name for p in out.iterdir()))
