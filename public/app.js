// Nostalgia Studio front end. Plain JS, no build step.
const $ = (sel) => document.querySelector(sel);
const money = (usd) => `$${Number(usd).toFixed(2)}`;
// Same rounding as the server: up to whole cents, ignoring float noise.
const ceilUsd = (usd) => Math.ceil(Number((usd * 100).toFixed(6))) / 100;

let project = null;
let dirty = false;

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'content-type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'style') Object.assign(node.style, v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c != null) node.append(c);
  return node;
}

function setDirty(value) {
  dirty = value;
  $('#save-state').textContent = value ? 'Unsaved changes' : 'Saved';
}

// ---------- Projects ----------
async function loadProjects() {
  const list = await api('/api/projects');
  const ul = $('#project-list');
  ul.replaceChildren(
    ...list.map((p) =>
      el('li', {}, el('button', {
        class: project?.id === p.id ? 'link active' : 'link',
        textContent: p.title,
        title: p.idea,
        onclick: () => openProject(p.id),
      })),
    ),
  );
  if (!list.length) ul.append(el('li', { class: 'muted small', textContent: 'No projects yet.' }));
}

async function openProject(id) {
  if (dirty && !confirm('Discard unsaved changes?')) return;
  project = await api(`/api/projects/${id}`);
  setDirty(false);
  renderProject();
  await Promise.all([loadProjects(), refreshCost()]);
}

$('#new-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (dirty && !confirm('Discard unsaved changes?')) return;
  try {
    const created = await api('/api/projects', {
      method: 'POST',
      body: { idea: $('#idea').value, sceneCount: Number($('#scene-count').value) },
    });
    $('#idea').value = '';
    dirty = false;
    await openProject(created.id);
  } catch (err) {
    alert(err.message);
  }
});

// ---------- Editor ----------
function renderProject() {
  $('#empty').hidden = !!project;
  $('#editor').hidden = !project;
  if (!project) return;
  $('#title').value = project.title;
  $('#idea-line').textContent = `Idea: ${project.idea}`;
  renderScenes();
  renderPreview();
  renderExports();
}

function renderScenes() {
  const wrap = $('#scenes');
  wrap.replaceChildren(
    ...project.scenes.map((scene, i) => {
      const update = (key, cast = (v) => v) => (e) => {
        scene[key] = cast(e.target.value);
        setDirty(true);
        renderPreview();
        refreshEstimate();
      };
      return el('div', { class: 'card scene' }, [
        el('div', { class: 'scene-head' }, [
          el('strong', { textContent: `Scene ${i + 1}` }),
          el('span', { class: 'row tight' }, [
            el('button', { textContent: '↑', title: 'Move up', disabled: i === 0, onclick: () => move(i, -1) }),
            el('button', { textContent: '↓', title: 'Move down', disabled: i === project.scenes.length - 1, onclick: () => move(i, 1) }),
            el('button', { textContent: 'Remove', class: 'danger', disabled: project.scenes.length === 1, onclick: () => removeScene(i) }),
          ]),
        ]),
        el('label', { textContent: 'Title' }),
        el('input', { value: scene.title, maxLength: 80, oninput: update('title') }),
        el('label', { textContent: 'Narration / on-screen text' }),
        el('textarea', { value: scene.narration, rows: 2, maxLength: 400, oninput: update('narration') }),
        el('label', { textContent: 'Visual notes (for a future image prompt)' }),
        el('textarea', { value: scene.visual, rows: 2, maxLength: 400, oninput: update('visual') }),
        el('div', { class: 'row' }, [
          el('label', { class: 'inline' }, [
            'Seconds ',
            el('input', { type: 'number', min: 1, max: 15, step: 0.5, value: scene.durationSec, class: 'num-input', oninput: update('durationSec', Number) }),
          ]),
          el('label', { class: 'inline' }, [
            'Color ',
            el('input', { type: 'color', value: scene.color, oninput: update('color') }),
          ]),
        ]),
      ]);
    }),
  );
}

function move(i, delta) {
  const s = project.scenes;
  [s[i], s[i + delta]] = [s[i + delta], s[i]];
  setDirty(true);
  renderScenes();
  renderPreview();
}

function removeScene(i) {
  project.scenes.splice(i, 1);
  setDirty(true);
  renderScenes();
  renderPreview();
  refreshEstimate();
}

$('#add-scene').addEventListener('click', () => {
  if (project.scenes.length >= 12) return alert('At most 12 scenes.');
  project.scenes.push({ title: 'New scene', narration: '', visual: '', durationSec: 3, color: '#588b8b' });
  setDirty(true);
  renderScenes();
  renderPreview();
  refreshEstimate();
});

$('#title').addEventListener('input', (e) => {
  project.title = e.target.value;
  setDirty(true);
});

async function save() {
  project = await api(`/api/projects/${project.id}`, {
    method: 'PUT',
    body: { title: project.title, scenes: project.scenes },
  });
  setDirty(false);
  renderScenes();
  renderPreview();
  await Promise.all([loadProjects(), refreshCost()]);
}

$('#save').addEventListener('click', () => save().catch((err) => alert(err.message)));

$('#regenerate').addEventListener('click', async () => {
  if (!confirm('Replace the current scenes with a fresh storyboard from the idea?')) return;
  try {
    project = await api(`/api/projects/${project.id}/regenerate`, { method: 'POST', body: {} });
    setDirty(false);
    renderProject();
    refreshCost();
  } catch (err) {
    alert(err.message);
  }
});

$('#delete').addEventListener('click', async () => {
  if (!confirm(`Delete "${project.title}" and its exports?`)) return;
  await api(`/api/projects/${project.id}`, { method: 'DELETE', body: {} });
  project = null;
  dirty = false;
  renderProject();
  await Promise.all([loadProjects(), refreshCost()]);
});

window.addEventListener('beforeunload', (e) => {
  if (dirty) e.preventDefault();
});

// ---------- Preview ----------
function vcard(scene, i, total, big = false) {
  return el('div', { class: big ? 'vcard big' : 'vcard', style: { background: scene.color } }, [
    el('div', { class: 'vcard-label', textContent: `SCENE ${i + 1} / ${total} · ${scene.durationSec}s` }),
    el('div', { class: 'vcard-title', textContent: scene.title }),
    el('div', { class: 'vcard-text', textContent: scene.narration }),
    el('div', { class: 'vcard-foot', textContent: 'test render · placeholder' }),
  ]);
}

function renderPreview() {
  const total = project.scenes.length;
  $('#preview').replaceChildren(...project.scenes.map((s, i) => vcard(s, i, total)));
  const secs = project.scenes.reduce((n, s) => n + Number(s.durationSec || 0), 0);
  $('#total-duration').textContent = `${total} scenes · ${secs}s total`;
}

let playTimer = null;
$('#play').addEventListener('click', () => {
  const dialog = $('#player');
  const scenes = project.scenes;
  let i = 0;
  const show = () => {
    if (i >= scenes.length) return dialog.close();
    $('#player-card').replaceWith(Object.assign(vcard(scenes[i], i, scenes.length, true), { id: 'player-card' }));
    playTimer = setTimeout(() => {
      i += 1;
      show();
    }, Number(scenes[i].durationSec) * 1000);
  };
  dialog.showModal();
  show();
});
$('#player-close').addEventListener('click', () => $('#player').close());
$('#player').addEventListener('close', () => clearTimeout(playTimer));

// ---------- Export ----------
function renderExports() {
  const list = project.exports || [];
  $('#exports').replaceChildren(
    ...list.slice(0, 3).map((x, idx) =>
      el('div', { class: 'export' }, [
        idx === 0 ? el('video', { src: `${x.url}#t=0.5`, preload: 'metadata', controls: true, playsInline: true, class: 'video' }) : null,
        el('div', { class: 'small' }, [
          el('a', { href: x.url, download: x.file, textContent: x.file }),
          ` · ${x.durationSec}s · ${(x.bytes / 1024).toFixed(0)} KB · cost ${money(x.costUsd)}`,
          x.textOverlay ? '' : ' · (no text overlay: FFmpeg font support missing)',
        ]),
      ]),
    ),
  );
}

$('#export').addEventListener('click', async () => {
  const btn = $('#export');
  btn.disabled = true;
  $('#export-state').textContent = 'Rendering with FFmpeg...';
  try {
    if (dirty) await save();
    await api(`/api/projects/${project.id}/export`, { method: 'POST', body: {} });
    project = await api(`/api/projects/${project.id}`);
    renderExports();
    $('#export-state').textContent = 'Done. Cost: $0.00';
  } catch (err) {
    $('#export-state').textContent = '';
    alert(err.message);
  } finally {
    btn.disabled = false;
  }
});

// ---------- Cost panel ----------
let estimateTimer = null;
function refreshEstimate() {
  clearTimeout(estimateTimer);
  estimateTimer = setTimeout(async () => {
    // The server estimates from saved scenes; show local numbers for unsaved edits.
    const rows = $('#estimate-rows');
    if (!project) return rows.replaceChildren();
    const status = await api('/api/budget');
    const p = status.prices;
    const secs = project.scenes.reduce((n, s) => n + Number(s.durationSec || 0), 0);
    const chars = project.scenes.reduce((n, s) => n + (s.narration || '').length, 0);
    const lines = [
      ['Images', project.scenes.length * p.imagePerScene],
      ['Video motion', secs * p.videoPerSecond],
      ['Voiceover', Math.ceil(chars / 1000) * p.voicePer1kChars],
    ];
    const total = lines.reduce((n, [, v]) => n + Math.round(ceilUsd(v) * 100), 0) / 100;
    rows.replaceChildren(
      ...lines.map(([k, v]) => el('tr', {}, [el('td', { textContent: k }), el('td', { class: 'num', textContent: money(ceilUsd(v)) })])),
      el('tr', { class: 'total' }, [el('td', { textContent: 'Estimated total' }), el('td', { class: 'num', textContent: money(total) })]),
    );
    const over = total > status.remainingUsd;
    $('#request-approval').disabled = over || total <= 0;
    $('#request-approval').title = over ? 'Over the remaining budget' : '';
  }, 150);
}

async function refreshCost() {
  const status = await api('/api/budget');
  $('#cap').textContent = money(status.hardCapUsd);
  $('#spent').textContent = money(status.spentUsd);
  $('#reserved').textContent = money(status.reservedUsd);
  $('#remaining').textContent = money(status.remainingUsd);
  $('#paid-status').textContent = status.paidGenerationEnabled && status.paidProvider
    ? `Paid provider: ${status.paidProvider}`
    : 'Paid generation is OFF. No paid service is connected.';

  const mine = status.approvals.filter((a) => !project || a.projectId === project.id);
  $('#approvals').replaceChildren(
    ...mine.map((a) =>
      el('li', { class: `approval ${a.status}` }, [
        el('div', {}, [el('strong', { textContent: money(a.estimateUsd) }), ` · ${a.sceneCount} scenes · `, el('span', { class: 'pill', textContent: a.status })]),
        el('div', { class: 'small muted', textContent: new Date(a.createdAt).toLocaleString() }),
        a.status === 'pending'
          ? el('div', { class: 'row tight' }, [
              el('button', { textContent: 'Approve', onclick: () => decide(a, 'approve') }),
              el('button', { textContent: 'Reject', class: 'danger', onclick: () => decide(a, 'reject') }),
            ])
          : null,
        a.status === 'approved' && project && a.projectId === project.id
          ? el('button', { textContent: 'Run paid generation', onclick: () => runPaid(a) })
          : null,
      ]),
    ),
  );
  if (!mine.length) $('#approvals').append(el('li', { class: 'small muted', textContent: 'None yet.' }));
  refreshEstimate();
}

$('#request-approval').addEventListener('click', async () => {
  try {
    if (dirty) await save();
    const a = await api(`/api/projects/${project.id}/approvals`, { method: 'POST', body: {} });
    alert(`Approval requested for ${money(a.estimateUsd)}. Nothing is charged until you approve it, and even then only if a paid provider is enabled.`);
    refreshCost();
  } catch (err) {
    alert(err.message);
  }
});

async function decide(a, decision) {
  let confirmAmountUsd;
  if (decision === 'approve') {
    const typed = prompt(`Approve up to ${money(a.estimateUsd)} of paid generation?\nType the amount (${Number(a.estimateUsd).toFixed(2)}) to confirm:`);
    if (typed === null) return;
    confirmAmountUsd = Number(typed.replace('$', ''));
  }
  try {
    await api(`/api/approvals/${a.id}/decide`, { method: 'POST', body: { decision, confirmAmountUsd } });
  } catch (err) {
    alert(err.message);
  }
  refreshCost();
}

async function runPaid(a) {
  try {
    await api(`/api/projects/${project.id}/paid-generate`, { method: 'POST', body: { approvalId: a.id } });
  } catch (err) {
    alert(err.message);
  }
  refreshCost();
}

// ---------- Boot ----------
(async function boot() {
  renderProject();
  await Promise.all([loadProjects(), refreshCost()]);
  const health = await api('/api/health');
  if (!health.ffmpeg.available) {
    $('#mode-badge').textContent = 'FFmpeg not found: export disabled';
    $('#mode-badge').classList.add('warn');
  }
})().catch((err) => alert(err.message));
