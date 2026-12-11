import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';

export default {
  id: 'yaml', name: 'YAML', group: 'Data', exts: ['yaml', 'yml'], mime: 'application/yaml',
  decode: {
    kind: 'data', status: 'local', note: 'Comments and anchors are not kept.',
    run: async (bytes) => {
      const YAML = await import('yaml');
      try { return { value: YAML.parse(decodeText(bytes)) }; }
      catch (e) { throw new ConvertError('This is not valid YAML: ' + (e.message || '').split('\n')[0]); }
    },
  },
  encode: {
    kind: 'data', status: 'local',
    run: async ({ value }) => {
      const YAML = await import('yaml');
      return { bytes: new TextEncoder().encode(YAML.stringify(value ?? null)) };
    },
  },
};
