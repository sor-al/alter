// Decoding that must happen on the page, not in a worker (it needs the DOM or Web Audio).
export async function runPipelineDecodeOnly({ from, bytes, options, filename, makeCtx, onProgress }) {
  onProgress(0, `Reading ${from.name}`);
  const ctx = makeCtx({
    options, filename,
    progress: (f) => onProgress(f),
    stage: (t) => onProgress(undefined, t),
  });
  const data = await from.decode.run(bytes, ctx);
  onProgress(1);
  return data;
}
