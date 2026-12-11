// The page-side handle on the converter: one worker, one job at a time.
import formats from '../formats/index.js';
import { createRegistry } from './registry.js';
import { ConvertError } from './errors.js';
import { collectTransfer } from './transfer.js';
import { makeBrowserCtx } from './env.js';

export const registry = createRegistry(formats);

export const LIMITS = { warnBytes: 200 * 2 ** 20, maxBytes: 1024 * 2 ** 20 };

export function createClient({ workerUrl }) {
  let worker = null, seq = 0, current = null, ticket = null;

  function start() {
    worker = new Worker(workerUrl, { type: 'module' });
    worker.onmessage = ({ data: m }) => {
      if (!current || m.id !== current.id) return;
      if (m.type === 'progress') current.progress(m.value, m.stage);
      else if (m.type === 'done') { const c = current; current = null; c.resolve({ bytes: m.bytes, mime: m.mime }); }
      else if (m.type === 'error') { const c = current; current = null; c.reject(new ConvertError(m.message, m.code)); }
    };
    worker.onerror = (e) => {
      if (!current) return;
      const c = current; current = null;
      c.reject(new ConvertError('The converter stopped unexpectedly. ' + (e.message || ''), 'worker-crash'));
      stop();
    };
  }
  function stop() { if (worker) { worker.terminate(); worker = null; } }

  // file: File | { name, arrayBuffer() }. onProgress(value 0..1|null, stage text).
  async function convert({ file, fromId, toId, options = {}, onProgress = () => {} }) {
    if (ticket) throw new ConvertError('Another conversion is still running.');
    ticket = { cancelled: false };
    const mine = ticket;
    try { return await convertInner({ file, fromId, toId, options, onProgress }, mine); } finally { ticket = null; }
  }

  async function convertInner({ file, fromId, toId, options, onProgress }, mine) {
    const stopIfCancelled = () => { if (mine.cancelled) throw new ConvertError('Cancelled.', 'cancelled'); };
    const from = registry.get(fromId), to = registry.get(toId);
    const path = registry.pair(fromId, toId);
    if (!path) throw new ConvertError(`Alter can't convert ${from.name} to ${to.name}.`, 'no-path');
    if (file.size > LIMITS.maxBytes) throw new ConvertError(`This file is ${(file.size / 2 ** 20).toFixed(0)} MB. Alter handles files up to ${LIMITS.maxBytes / 2 ** 20} MB in the browser.`, 'too-big');

    onProgress(0, 'Reading file');
    let bytes;
    try { bytes = new Uint8Array(await file.arrayBuffer()); }
    catch { throw new ConvertError('Your browser could not read this file into memory.', 'out-of-memory'); }

    stopIfCancelled();
    const job = { id: ++seq };
    const msg = { type: 'run', id: job.id, from: fromId, to: toId, options, filename: file.name };
    let transfer;

    // Steps that need the page itself (images from SVG, audio decoding) run here first.
    let share = 0;
    if (path.decode.mainThread) {
      share = path.decode.share ?? 0.4;
      const { runPipelineDecodeOnly } = await import('./main-decode.js');
      msg.data = await runPipelineDecodeOnly({
        from: { ...from, decode: path.decode }, bytes, options, filename: file.name, makeCtx: makeBrowserCtx,
        onProgress: (v, s) => onProgress(v == null ? null : v * share, s),
      });
      transfer = collectTransfer(msg.data);
    } else {
      msg.bytes = bytes;
      transfer = [bytes.buffer];
    }

    stopIfCancelled();
    if (!worker) start();
    return new Promise((resolve, reject) => {
      Object.assign(job, {
        resolve, reject,
        progress: (v, s) => onProgress(v == null ? null : share + v * (1 - share), s),
      });
      current = job;
      worker.postMessage(msg, transfer);
    });
  }

  function cancel() {
    if (ticket) ticket.cancelled = true;
    if (!current) return;
    const c = current; current = null;
    stop();
    c.reject(new ConvertError('Cancelled.', 'cancelled'));
  }

  return { convert, cancel, dispose: stop };
}
