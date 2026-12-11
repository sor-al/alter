// esbuild plugins shared by the build.
import { readFileSync } from 'node:fs';

// Node-only branches inside emscripten glue ask for these; in a browser they never run.
export const stubNode = {
  name: 'stub-node',
  setup(b) {
    b.onResolve({ filter: /^(node:)?(fs|path|crypto|worker_threads|module|url|os|child_process|util|stream|perf_hooks|v8|vm|zlib)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
  },
};

// wawoff2's emscripten glue only exports itself when it thinks it runs in Node; in a browser bundle that leaves
// an empty module. Appending one line makes it export the module in every environment.
export const exportWawoff2 = {
  name: 'export-wawoff2',
  setup(b) {
    // "." stands for either kind of slash, so this matches Windows and POSIX paths alike
    b.onLoad({ filter: /wawoff2.build.(de)?compress_binding\.js$/ }, (a) => ({
      contents: readFileSync(a.path, 'utf8') + '\n;module.exports = Module;',
      loader: 'js',
    }));
  },
};
