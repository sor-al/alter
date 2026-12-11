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
import proprietary from './proprietary.js';

export default [
  png, jpg, webp, bmp, ico, gif, avif, heic, psd, svg, tga, qoi, pnm,
  stl, obj, ply, glb, gltf, threemf, step, iges, brep, dxf, off,
  ttf, otf, woff, woff2,
  json, ndjson, csv, yaml, toml, xlsx,
  zip, tar, tgz, gz,
  wav, aiff, mp3, ...compressedAudio,
  txt, md, html, docx, pdf,
  ...proprietary,
];
