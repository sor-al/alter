// Find the ArrayBuffers inside a result so they can be handed over, not copied.
export function collectTransfer(value, out = new Set(), depth = 0) {
  if (!value || typeof value !== 'object' || depth > 5) return [...out];
  if (ArrayBuffer.isView(value)) { if (value.buffer instanceof ArrayBuffer) out.add(value.buffer); return [...out]; }
  if (value instanceof ArrayBuffer) { out.add(value); return [...out]; }
  for (const v of Array.isArray(value) ? value : Object.values(value)) collectTransfer(v, out, depth + 1);
  return [...out];
}
