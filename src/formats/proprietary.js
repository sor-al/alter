// Formats Alter recognises so it can tell you honestly why it will not convert them.
const closed = (id, name, exts, note, workaround) => ({ id, name, group: 'Closed engineering formats', exts, impossible: { note, workaround } });

const SW = 'SolidWorks files are a closed binary format. There is no public specification and no open library that can read or write them, so no program except SolidWorks itself can convert them, and there is no way to save a file for an older release.';
const SW_WAY = 'In SolidWorks, use File > Save As and choose STEP (AP214 or AP242) or Parasolid (.x_t). Older SolidWorks releases can import those. Drop the STEP file here to turn it into STL, OBJ, GLB, PLY or 3MF. You get the shape only: the feature tree, sketches and parametric history do not survive.';

export default [
  closed('sldprt', 'SolidWorks part', ['sldprt'], SW, SW_WAY),
  closed('sldasm', 'SolidWorks assembly', ['sldasm'], SW, SW_WAY),
  closed('slddrw', 'SolidWorks drawing', ['slddrw'], SW, 'In SolidWorks, use File > Save As and choose PDF or DXF/DWG for the drawing sheet. DXF files can be converted here to SVG.'),
  closed('dwg', 'AutoCAD DWG', ['dwg'], 'The only open DWG reader (LibreDWG) is GPL-licensed, which cannot ship inside Alter\'s MIT-licensed bundle, so Alter does not read DWG.', 'In AutoCAD (or a free viewer such as the one from Autodesk), save the drawing as DXF, then drop the DXF here.'),
  closed('ipt', 'Inventor part', ['ipt', 'iam'], 'Autodesk Inventor files are a closed binary format with no open reader or writer.', 'In Inventor, use Save Copy As and choose STEP.'),
  closed('f3d', 'Fusion design', ['f3d'], 'Fusion files are a closed format that lives in Autodesk\'s cloud tooling; there is no open reader.', 'In Fusion, use File > Export and choose STEP.'),
  closed('catpart', 'CATIA part', ['catpart', 'catproduct'], 'CATIA files are a closed binary format with no open reader or writer.', 'In CATIA, use File > Save As and choose STEP.'),
];
