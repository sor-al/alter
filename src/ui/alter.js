// Alter's user interface: a plain, accessible component with no framework.
//   <div data-alter></div>  is turned into the converter automatically,
// or call mount(element, options) yourself. Style it with the --alter-* CSS variables.
import { createClient, registry, LIMITS } from '../core/client.js';
import { STATUS } from '../core/registry.js';

const ver = new URL(import.meta.url).search;                       // keeps ?v= cache numbers working for the worker too
const WORKER_URL = new URL('worker.js' + ver, import.meta.url).href;

const DEFAULT_TARGET = { image: 'png', mesh: 'stl', drawing: 'svg', font: 'woff2', data: 'json', archive: 'zip', audio: 'wav', document: 'docx', subtitles: 'vtt', geo: 'geojson', palette: 'gpl' };
const GLYPH = { local: '●', lossy: '◐', impossible: '✕' };

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}
const size = (n) => (n < 1024 ? `${n} B` : n < 2 ** 20 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 2 ** 20).toFixed(1)} MB`);
const badge = (status) => h('span', { class: `alter-badge alter-badge--${status}` }, h('span', { 'aria-hidden': 'true' }, GLYPH[status] + ' '), STATUS[status]);

export { createClient, registry };

export function mount(root, opts = {}) {
  const client = createClient({ workerUrl: opts.workerUrl || WORKER_URL });
  const jobs = [];
  let running = false, uid = 0;

  root.classList.add('alter');
  const input = h('input', { type: 'file', multiple: true, class: 'alter-file', 'aria-label': 'Choose files to convert', tabindex: '-1' });
  const pick = h('button', { type: 'button', class: 'alter-pick', onclick: () => input.click() }, 'Choose files');
  const drop = h('div', { class: 'alter-drop' }, h('p', { class: 'alter-drop-text' }, 'Drop files here, or'), pick, input);
  const list = h('ul', { class: 'alter-jobs', 'aria-label': 'Files' });
  const all = h('button', { type: 'button', class: 'alter-button alter-all', hidden: true, onclick: () => runAll() }, 'Convert all');
  const live = h('p', { class: 'alter-live', role: 'status', 'aria-live': 'polite' });
  const privacy = h('p', { class: 'alter-privacy' }, opts.privacyNote || 'Your files are converted on this device and never uploaded. No account, no ads, no tracking.');
  root.append(drop, live, list, all, formatsTable(), privacy);

  input.addEventListener('change', () => { add([...input.files]); input.value = ''; });
  for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); });
  for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-over'); });
  drop.addEventListener('drop', (e) => add([...e.dataTransfer.files]));

  function add(files) {
    for (const file of files) {
      const found = registry.detect(file.name);
      const job = { id: ++uid, file, found, state: 'ready', options: {}, el: h('li', { class: 'alter-job' }) };
      if (!found) { job.state = 'blocked'; job.message = `Alter doesn't know what type of file "${file.name}" is. The list of supported formats is below.`; }
      else if (found.format.impossible) job.state = 'blocked';
      else {
        job.targets = registry.targetsFor(found.format.id);
        if (!job.targets.length) { job.state = 'blocked'; job.message = `Alter can read ${found.format.name} files but has nothing to turn them into yet.`; }
        else {
          const want = DEFAULT_TARGET[found.format.decode.kind];
          job.to = (job.targets.find((t) => t.to.id === want) || job.targets[0]).to.id;
        }
      }
      jobs.push(job); list.append(job.el); draw(job);
    }
    all.hidden = jobs.filter((j) => j.state === 'ready').length < 2;
    if (files.length) live.textContent = `${files.length} file${files.length > 1 ? 's' : ''} added.`;
  }

  function pairOf(job) { return job.targets && job.targets.find((t) => t.to.id === job.to); }

  function draw(job) {
    const { el, file, found } = job;
    const keep = el.querySelector('select') && document.activeElement === el.querySelector('select');
    el.replaceChildren();
    const head = h('div', { class: 'alter-job-head' },
      h('span', { class: 'alter-name', title: file.name }, file.name),
      h('span', { class: 'alter-meta' }, size(file.size), found ? ` · ${found.format.name}` : ''),
      h('button', { type: 'button', class: 'alter-remove', 'aria-label': `Remove ${file.name}`, onclick: () => remove(job) }, '×'));
    el.append(head);

    if (job.state === 'blocked') {
      const imp = found && found.format.impossible;
      el.append(h('div', { class: 'alter-note', role: 'note' }, imp ? badge('impossible') : null,
        h('p', {}, imp ? imp.note : job.message), imp ? h('p', {}, h('strong', {}, 'What you can do: '), imp.workaround) : null));
      return;
    }

    const pair = pairOf(job);
    const groups = {};
    for (const t of job.targets) (groups[t.to.group] ||= []).push(t);
    const select = h('select', { class: 'alter-select', id: `alter-to-${job.id}`, disabled: job.state === 'running', onchange: (e) => { job.to = e.target.value; job.options = {}; job.result = null; if (job.state === 'done') job.state = 'ready'; draw(job); } },
      Object.entries(groups).map(([g, ts]) => h('optgroup', { label: g }, ts.map((t) => h('option', { value: t.to.id, selected: t.to.id === job.to }, `${t.to.name} (${STATUS[t.status]})`)))));
    el.append(h('div', { class: 'alter-row' }, h('label', { for: select.id }, 'Convert to'), select, badge(pair.status)));
    const notes = pair.notes.concat(file.size > LIMITS.warnBytes ? ['This is a large file; it may be slow or run out of memory.'] : []);
    if (notes.length) el.append(h('p', { class: 'alter-note' }, notes.join(' ')));

    if (pair.options.length) {
      el.append(h('div', { class: 'alter-options' }, pair.options.map((o) => {
        const id = `alter-o-${job.id}-${o.id}`;
        job.options[o.id] ??= o.value;
        const common = { id, disabled: job.state === 'running' };
        if (o.type === 'checkbox') return h('label', { class: 'alter-opt' }, h('input', { ...common, type: 'checkbox', checked: !!job.options[o.id], onchange: (e) => { job.options[o.id] = e.target.checked; } }), o.label);
        if (o.type === 'select') return h('label', { class: 'alter-opt', for: id }, o.label, h('select', { ...common, onchange: (e) => { job.options[o.id] = e.target.value; } }, o.choices.map(([v, t]) => h('option', { value: v, selected: String(job.options[o.id]) === v }, t))));
        if (o.type === 'range') { const out = h('output', {}, job.options[o.id]); return h('label', { class: 'alter-opt', for: id }, o.label, h('input', { ...common, type: 'range', min: o.min, max: o.max, value: job.options[o.id], oninput: (e) => { job.options[o.id] = +e.target.value; out.textContent = e.target.value; } }), out); }
        return h('label', { class: 'alter-opt', for: id }, o.label, h('input', { ...common, type: 'number', min: o.min, max: o.max, value: job.options[o.id], onchange: (e) => { job.options[o.id] = +e.target.value; } }));
      })));
    }

    if (job.state === 'running') {
      job.bar = h('progress', { class: 'alter-bar', max: '100', 'aria-label': `Converting ${file.name}` });
      job.stage = h('span', { class: 'alter-stage' }, 'Starting');
      el.append(h('div', { class: 'alter-run' }, job.bar, job.stage, h('button', { type: 'button', class: 'alter-button alter-secondary', onclick: () => client.cancel() }, 'Cancel')));
    } else if (job.state === 'done') {
      el.append(h('div', { class: 'alter-result' }, h('a', { class: 'alter-button alter-download', href: job.result.url, download: job.result.name }, `Download ${job.result.name}`), h('span', { class: 'alter-meta' }, size(job.result.size))));
    } else {
      if (job.error) el.append(h('p', { class: 'alter-error', role: 'alert' }, job.error));
      el.append(h('button', { type: 'button', class: 'alter-button', onclick: () => run(job) }, job.error ? 'Try again' : 'Convert'));
    }
    if (keep) select.focus();
  }

  async function run(job) {
    if (running) return;
    running = true; job.state = 'running'; job.error = null; draw(job);
    const to = registry.get(job.to);
    let last = 0;
    try {
      const out = await client.convert({
        file: job.file, fromId: job.found.format.id, toId: job.to, options: job.options,
        onProgress: (v, stage) => {
          if (job.bar) { if (v == null) job.bar.removeAttribute('value'); else job.bar.value = Math.round(v * 100); }
          if (stage && job.stage) job.stage.textContent = stage;
          const now = performance.now();
          if (stage && now - last > 1500) { live.textContent = `${job.file.name}: ${stage}`; last = now; }
        },
      });
      const name = `${job.found.base || 'file'}.${to.exts[0]}`;
      if (job.result) URL.revokeObjectURL(job.result.url);
      const blob = new Blob([out.bytes], { type: out.mime });
      job.result = { url: URL.createObjectURL(blob), name, size: blob.size };
      job.state = 'done';
      live.textContent = `${job.file.name} converted. ${name} is ready to download.`;
    } catch (err) {
      job.state = 'ready'; job.error = err.message || 'Something went wrong.';
      if (err.code === 'cancelled') job.error = null;
    }
    running = false; draw(job);
  }

  async function runAll() { for (const job of jobs) if (job.state === 'ready' && !job.error) await run(job); }

  function remove(job) {
    if (job.state === 'running') client.cancel();
    if (job.result) URL.revokeObjectURL(job.result.url);
    job.el.remove(); jobs.splice(jobs.indexOf(job), 1);
    all.hidden = jobs.filter((j) => j.state === 'ready').length < 2;
  }

  return { add, destroy() { client.dispose(); jobs.forEach((j) => j.result && URL.revokeObjectURL(j.result.url)); root.replaceChildren(); } };
}

function formatsTable() {
  const groups = {};
  for (const f of registry.formats) (groups[f.group] ||= []).push(f);
  const cell = (side) => (side ? badge(side.status) : h('span', { class: 'alter-dash', 'aria-label': 'no' }, '—'));
  return h('details', { class: 'alter-formats' }, h('summary', {}, 'Supported formats and what to expect'),
    Object.entries(groups).map(([g, fs]) => h('section', {}, h('h3', {}, g),
      h('table', { class: 'alter-table' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Format'), h('th', { scope: 'col' }, 'Reads'), h('th', { scope: 'col' }, 'Writes'))),
        h('tbody', {}, fs.map((f) => f.impossible
          ? h('tr', {}, h('th', { scope: 'row' }, f.name, h('small', {}, ' .' + f.exts.join(' .'))), h('td', { colspan: 2 }, badge('impossible'), ' ', f.impossible.note))
          : h('tr', {}, h('th', { scope: 'row' }, f.name, h('small', {}, ' .' + f.exts.join(' .'))), h('td', {}, cell(f.decode)), h('td', {}, cell(f.encode)))))))));
}

for (const el of document.querySelectorAll('[data-alter]')) mount(el);
