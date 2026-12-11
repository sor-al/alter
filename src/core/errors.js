// A problem the user can understand and act on (as opposed to a bug).
export class ConvertError extends Error {
  constructor(message, code = 'convert-failed') {
    super(message);
    this.name = 'ConvertError';
    this.code = code;
  }
}

// Turn whatever a library threw into a message a person can read.
export function friendlyError(err) {
  if (err instanceof ConvertError) return err;
  const text = String(err && err.message ? err.message : err);
  if (err instanceof RangeError || /out of memory|OOM|allocation failed|Array buffer allocation|Invalid typed array length|memory access out of bounds/i.test(text)) {
    return new ConvertError('This file is too big for your browser to hold in memory. Close other tabs and try again, or use a smaller file.', 'out-of-memory');
  }
  return new ConvertError(text || 'Something went wrong while converting this file.', 'unknown');
}
