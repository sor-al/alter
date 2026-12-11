import { ConvertError } from '../core/errors.js';
import { readCbor, readMsgpack, writeCbor, writeMsgpack } from '../lib/binary-data.js';

const wrap = (fn, name) => (bytes) => { try { return { value: fn(bytes) }; } catch (e) { if (e instanceof ConvertError) throw e; throw new ConvertError(`This is not a valid ${name} file.`); } };
export default [
  { id: 'msgpack', name: 'MessagePack', group: 'Data', exts: ['msgpack', 'mpk'], mime: 'application/msgpack',
    decode: { kind: 'data', status: 'lossy', note: 'Binary blobs become lists of numbers; non-text keys become text.', run: async (b) => wrap(readMsgpack, 'MessagePack')(b) },
    encode: { kind: 'data', status: 'local', run: async ({ value }) => ({ bytes: writeMsgpack(value) }) } },
  { id: 'cbor', name: 'CBOR', group: 'Data', exts: ['cbor'], mime: 'application/cbor',
    decode: { kind: 'data', status: 'lossy', note: 'Binary blobs become lists of numbers; non-text keys become text; tags are ignored.', run: async (b) => wrap(readCbor, 'CBOR')(b) },
    encode: { kind: 'data', status: 'local', run: async ({ value }) => ({ bytes: writeCbor(value) }) } },
];
