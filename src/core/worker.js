// The conversion worker: all heavy work happens here so the page never freezes.
import formats from '../formats/index.js';
import { createRegistry } from './registry.js';
import { runPipeline } from './pipeline.js';
import { friendlyError } from './errors.js';
import { collectTransfer } from './transfer.js';
import { makeBrowserCtx } from './env.js';

const registry = createRegistry(formats);

self.onmessage = async ({ data: msg }) => {
  if (msg.type !== 'run') return;
  const { id } = msg;
  try {
    const path = registry.pair(msg.from, msg.to);
    const from = { ...path.from, decode: path.decode }, to = { ...path.to, encode: path.encode };
    const out = await runPipeline({
      from, to, bytes: msg.bytes, data: msg.data, options: msg.options, filename: msg.filename,
      makeCtx: makeBrowserCtx,
      onProgress: (value, stage) => self.postMessage({ type: 'progress', id, value, stage }),
    });
    self.postMessage({ type: 'done', id, bytes: out.bytes, mime: out.mime }, collectTransfer(out.bytes));
  } catch (err) {
    const e = friendlyError(err);
    if (!(err && err.name === 'ConvertError')) console.error(err);
    self.postMessage({ type: 'error', id, message: e.message, code: e.code });
  }
};
self.postMessage({ type: 'ready' });
