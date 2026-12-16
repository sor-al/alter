// Every format Alter knows. To add one, create a module in this folder and list it here.
import png from './png.js';
import jpg from './jpg.js';
import webp from './webp.js';
import bmp from './bmp.js';
import ico from './ico.js';
import gif from './gif.js';
import avif from './avif.js';
import heic from './heic.js';
import psd from './psd.js';
import svg from './svg.js';
import tga from './tga.js';
import qoi from './qoi.js';
import pnm from './pnm.js';
import off from './off.js';
import ndjson from './ndjson.js';
import aiff from './aiff.js';
import stl from './stl.js';
import obj from './obj.js';
import ply from './ply.js';
import glb from './glb.js';
import gltf from './gltf.js';
import threemf from './3mf.js';
import step from './step.js';
import iges from './iges.js';
import brep from './brep.js';
import dxf from './dxf.js';
import ttf from './ttf.js';
import otf from './otf.js';
import woff from './woff.js';
import woff2 from './woff2.js';
import json from './json.js';
import csv from './csv.js';
import yaml from './yaml.js';
import toml from './toml.js';
import xlsx from './xlsx.js';
import zip from './zip.js';
import tar from './tar.js';
import tgz from './tgz.js';
import gz from './gz.js';
import wav from './wav.js';
import mp3 from './mp3.js';
import compressedAudio from './audio-decode.js';
import txt from './txt.js';
import md from './md.js';
import html from './html.js';
import docx from './docx.js';
import pdf from './pdf.js';
import icns from './icns.js';
import pcx from './pcx.js';
import dds from './dds.js';
import hdr from './hdr.js';
import farbfeld from './farbfeld.js';
import xbm from './xbm.js';
import tiff from './tiff.js';
import dae from './dae.js';
import amf from './amf.js';
import vtk from './vtk.js';
import threeds from './threeds.js';
import rtf from './rtf.js';
import odt from './odt.js';
import epub from './epub.js';
import subtitles from './subtitles.js';
import geo from './geo.js';
import contacts from './contacts.js';
import au from './au.js';
import pam from './pam.js';
import xpm from './xpm.js';
import sgi from './sgi.js';
import wbmp from './wbmp.js';
import palettes from './palettes.js';
import textData from './text-data.js';
import xml from './xml.js';
import ini from './ini.js';
import tsv from './tsv.js';
import tables from './tables.js';
import binaryData from './binary-data.js';

export default [
  png, jpg, webp, bmp, ico, gif, avif, heic, psd, svg, tga, qoi, pnm, pam, tiff, xpm, sgi, wbmp, icns, pcx, dds, hdr, farbfeld, xbm,
  stl, obj, ply, glb, gltf, threemf, step, iges, brep, dxf, off, dae, amf, vtk, threeds,
  ttf, otf, woff, woff2,
  json, ndjson, csv, tsv, yaml, toml, xml, ini, xlsx, ...textData, ...contacts, ...binaryData, ...tables,
  zip, tar, tgz, gz,
  wav, aiff, au, mp3, ...compressedAudio,
  ...subtitles, ...geo, ...palettes,
  txt, md, html, docx, pdf, rtf, odt, epub,
];
