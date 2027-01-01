export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ic = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const I = {
  calendar: ic('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 2.5V6M16 2.5V6"/>'),
  todo: ic('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 9h8M8 12.5h8M8 16h5"/>'),
  habits: ic('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'),
  timer: ic('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 2.5h5M12 2.5V6"/>'),
  review: ic('<path d="M5 20v-7M12 20V4M19 20v-10"/>'),
  tick: ic('<path d="m5 12.5 5 5 9-11"/>'), edit: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  left: ic('<path d="m15 5-7 7 7 7"/>'), right: ic('<path d="m9 5 7 7-7 7"/>'),
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
};
export const btn = (act, label, cls = '', data = {}) => `<button type="button" class="btn ${cls}" data-act="${act}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}>${esc(label)}</button>`;
export const fmt = (d, o) => d.toLocaleDateString(undefined, o);
export const time = t => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

let timer, run;
export const toast = (text, label = 'Close', fn, stay = false) => {
  const t = $('toast'); t.querySelector('span').textContent = text; t.querySelector('button').textContent = label; run = fn; t.hidden = false;
  clearTimeout(timer); if (!stay) timer = setTimeout(() => { t.hidden = true; }, 9000);
};
export const toastTap = () => { $('toast').hidden = true; run?.(); };

// One bottom sheet, reused by every form. submit() returns an error text to keep it open.
let submit;
export const sheet = (title, body, { ok = 'Save', cancel = 'Cancel', onOk, extra = '' } = {}) => {
  submit = onOk;
  $('form').innerHTML = `<h2 id="sheet-title">${esc(title)}</h2>${body}<p class="err" id="err" role="alert"></p>${extra}<div class="foot"><button type="button" class="btn q" data-act="close">${esc(cancel)}</button>${onOk ? `<button class="btn" id="ok">${esc(ok)}</button>` : ''}</div>`;
  if (!$('sheet').open) $('sheet').showModal();
  $('sheet').scrollTop = 0;
};
export const closeSheet = () => $('sheet').close();
$('form').addEventListener('submit', e => { e.preventDefault(); const r = submit?.(); if (typeof r === 'string') $('err').textContent = r; else if (r !== false) closeSheet(); });
export const field = (label, id, attrs = '', value = '') => `<label>${esc(label)}<input id="${id}" ${attrs} value="${esc(value)}"></label>`;
export const select = (label, id, options, value) => `<label>${esc(label)}<select id="${id}">${options.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
