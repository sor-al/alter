// Runs one conversion: decode the input into a neutral in-memory shape, then
// encode that shape as the target. Environment-neutral: the caller supplies ctx.
import { ConvertError } from './errors.js';

// Real progress where converters report it; stage text otherwise.
// `share` is how much of the bar the decode step owns.
export async function runPipeline({ from, to, bytes, data, options = {}, filename = '', makeCtx, onProgress = () => {} }) {
  const decodeShare = data ? 0 : from.decode.share ?? 0.5;
  const scoped = (base, span) => makeCtx({
    options,
    filename,
    progress: (f) => onProgress(f == null ? null : base + Math.min(Math.max(f, 0), 1) * span),
    stage: (text) => onProgress(undefined, text),
  });

  if (!data) {
    onProgress(0, `Reading ${from.name}`);
    data = await from.decode.run(bytes, scoped(0, decodeShare));
    if (data == null) throw new ConvertError(`Could not read this ${from.name} file.`);
  }
  onProgress(decodeShare, `Writing ${to.name}`);
  const out = await to.encode.run(data, scoped(decodeShare, 1 - decodeShare));
  if (!out || !out.bytes) throw new ConvertError(`Could not write ${to.name}.`);
  onProgress(1, 'Done');
  return { bytes: out.bytes, mime: out.mime || to.mime || 'application/octet-stream' };
}
