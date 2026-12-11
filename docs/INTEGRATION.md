# Embedding Alter in another site

Alter has no build-time dependency on the host. The host copies a finished bundle into its own folder.

## 1. Get the bundle

```powershell
npm run build
```

`dist/bundle.json` lists every file that makes up the bundle (everything except the standalone `index.html` and
`standalone.css`):

* `alter.js`, `alter.css`, `worker.js`: stable names; add `?v=N` to the `<script>` and `<link>` URLs and raise N when
  you update. `alter.js` passes the same `?v=` on to the worker.
* `c-*.js`: lazy chunks with content hashes in their names. They never change under the same name.
* `vendor/*`: the LGPL libraries and wasm, also content-hashed.
* `licenses/*`: licence texts. Ship them.

Copy all of them into one folder on the host (keep the structure), for example `/alter/`.

## 2. Add it to a page

```html
<link rel="stylesheet" href="alter.css?v=1">
<div data-alter></div>
<script type="module" src="alter.js?v=1"></script>
```

or mount it yourself:

```js
import { mount } from './alter.js?v=1';
const alter = mount(document.querySelector('#converter'), { privacyNote: 'Your own wording.' });
```

Alter must be served over http(s). Web Workers and WebAssembly do not run from `file://`.

## 3. Theme it

Alter is unstyled beyond neutral defaults and reads these CSS variables from `.alter` or any ancestor:

| Variable | Meaning | Default |
|---|---|---|
| `--alter-font` | font stack | system UI |
| `--alter-fg`, `--alter-muted` | text, secondary text | dark grey |
| `--alter-bg` | background of the whole component | transparent |
| `--alter-surface` | cards and inputs | white |
| `--alter-border` | outlines | light grey |
| `--alter-accent`, `--alter-accent-fg` | primary buttons and their text | blue, white |
| `--alter-radius` | corner radius | 10px |
| `--alter-gap` | spacing between cards | 14px |
| `--alter-ok`, `--alter-warn`, `--alter-bad` | "works locally", "lossy", "not possible" colours | green, amber, red |
| `--alter-focus` | keyboard focus ring | blue |
| `--alter-shadow` | card shadow | none |

Set `data-theme="light"` on the element to stop it following the visitor's dark-mode setting.

## 4. Headers (optional but recommended)

A Content-Security-Policy keeps the "no third-party requests" promise enforceable:

```
Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:;
  style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: data:;
  font-src 'self'; media-src blob:; base-uri 'none'; form-action 'none'
```

Alter needs no special headers otherwise: no cross-origin isolation, no SharedArrayBuffer.
