import {
  REGIONS, US_ZONES, DEFAULT_SETTINGS, DEFAULT_AUDIENCE, STARTER_TEMPLATES, VARIABLES, DEMO_USER,
  classify, presetGroups, excludedReason, isSlackUrl, isSlackClient, renderMessage, mrkdwnToHtml, wall, fmtClock, inWindow,
  isWeekend, nextLocalTime, toCSV, escapeHtml, todayKey, seededRandom, hashStr, timeAgo, fmtDuration, fmtIn, DAYS_SHORT,
} from './lib/shared.js';
import { ensureContent, slackApi } from './lib/api.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const local = chrome.storage.local;
const bg = msg => chrome.runtime.sendMessage(msg);
const PRESENCE_TTL = 10 * 60 * 1000;
const SYNC_STALL_MS = 90 * 1000;
const RESYNC_AFTER_MS = 12 * 3600 * 1000;

const S = {
  tab: null, session: null, teamId: null,
  data: null,              // { users, self, fetchedAt, partial }
  settings: { ...DEFAULT_SETTINGS },
  audience: { ...DEFAULT_AUDIENCE },
  templates: [], tplId: '',
  history: {}, daily: { count: 0 },
  run: null, loadJob: null,
  presence: {},            // { [uid]: { p, t } }
  search: '', onlineOnly: false,
  listLimit: 120, sampleIdx: 0, spinSeed: 1,
  scanning: false, view: 'compose',
};

const DEMO = { ...DEMO_USER, zone: classify(DEMO_USER.tz).key, c: classify(DEMO_USER.tz) };

// ============================================================ boot
init().catch(err => { console.error(err); showBlocked('error', err?.message); });

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  S.tab = tab;
  if (!tab?.url || !isSlackUrl(tab.url)) return showBlocked('outside');
  if (!isSlackClient(tab.url)) return showBlocked('client');
  const ping = await ensureContent(tab.id);
  if (ping?.stale) return showBlocked('stale');
  if (!ping?.session) return showBlocked('signin');

  S.session = ping.session;
  S.teamId = ping.session.teamId;
  await loadState();

  $('#app').hidden = false;
  bind();
  renderAll();
  const active = S.run && ['running', 'paused'].includes(S.run.status);
  switchView(active ? 'send' : S.data?.users?.length ? 'compose' : 'audience');
  chrome.storage.onChanged.addListener(onStorage);
  setInterval(tick, 1000);

  // Sync on first open for this workspace, or when the cache is old.
  const stale = !S.data || S.data.v !== 2 || Date.now() - (S.data.fetchedAt || 0) > RESYNC_AFTER_MS;
  if (stale && !syncLoading() && !ping.syncing) sync(true);
}

function normalizeData(d) {
  if (!d?.users) return d || null;
  for (const u of d.users) { u.c = classify(u.tz); u.zone = u.c.key; }
  return d;
}

async function loadState() {
  const uKey = `users:${S.teamId}`, hKey = `history:${S.teamId}`;
  const got = await local.get(['settings', 'audience', 'templates', 'tplId', 'draft', 'daily', 'run', 'loadJob', uKey, hKey]);
  S.settings = { ...DEFAULT_SETTINGS, ...(got.settings || {}) };
  const aud = got.audience || {};
  S.audience = { ...DEFAULT_AUDIENCE, ...aud };
  if (!aud.keys && Array.isArray(aud.zones)) S.audience.keys = aud.zones.map(z => `US-${z}`); // migrate v1
  delete S.audience.zones;
  S.templates = got.templates || STARTER_TEMPLATES.map(t => ({ ...t }));
  if (!got.templates) await local.set({ templates: S.templates });
  S.tplId = got.tplId ?? S.templates[0]?.id ?? '';
  S.draft = got.draft ?? S.templates.find(t => t.id === S.tplId)?.text ?? '';
  S.daily = got.daily?.date === todayKey() ? got.daily : { date: todayKey(), count: 0 };
  S.run = got.run || null;
  S.loadJob = got.loadJob || null;
  S.data = normalizeData(got[uKey]);
  S.history = got[hKey] || {};
  try {
    const ses = await chrome.storage.session.get('presence');
    S.presence = ses.presence?.[S.teamId] || {};
  } catch { S.presence = {}; }
}

function onStorage(changes, area) {
  if (area !== 'local') return;
  if (changes.run) { S.run = changes.run.newValue || null; renderRun(); renderHeader(); renderSummary(); }
  if (changes[`users:${S.teamId}`]) {
    S.data = normalizeData(changes[`users:${S.teamId}`].newValue);
    renderAudience(); renderPreview(); renderSummary();
  }
  if (changes.loadJob) {
    const prev = S.loadJob?.status;
    S.loadJob = changes.loadJob.newValue;
    renderSync();
    if (prev === 'loading' && S.loadJob?.status === 'done') {
      S.loadJob.warning ? toast(S.loadJob.warning, 'bad') : toast(`Synced ${S.loadJob.count.toLocaleString()} members`, 'ok');
    }
    if (prev === 'loading' && S.loadJob?.status === 'error') toast(S.loadJob.error || 'Sync failed', 'bad');
  }
  if (changes[`history:${S.teamId}`]) {
    S.history = changes[`history:${S.teamId}`].newValue || {};
    renderZones(); renderList(); renderSummary(); renderSettingsMeta();
  }
  if (changes.daily) { const d = changes.daily.newValue; S.daily = d?.date === todayKey() ? d : { count: 0 }; renderSummary(); }
}

// ============================================================ blocked screen
async function showBlocked(kind, extra) {
  const COPY = {
    outside: {
      title: 'Pulse is locked here',
      text: 'For safety, Pulse only runs inside the Slack web app. Switch to a Slack tab on app.slack.com to compose and send.',
      btn: 'Open Slack', act: () => chrome.tabs.create({ url: 'https://app.slack.com/client' }),
    },
    client: {
      title: 'Open your workspace',
      text: "You're on slack.com, but not inside a workspace. Open the Slack web client to continue.",
      btn: 'Open Slack app', act: () => chrome.tabs.update(S.tab.id, { url: 'https://app.slack.com/client' }),
    },
    stale: {
      title: 'Reload your Slack tab',
      text: 'Pulse was updated, but this Slack tab is still running the previous version. Reload the tab once so the new version can connect.',
      btn: 'Reload Slack tab', act: () => { chrome.tabs.reload(S.tab.id); window.close(); },
    },
    signin: {
      title: 'Sign in to Slack',
      text: "We couldn't find a signed-in Slack session in this tab. Sign in (or reload the tab), then reopen Pulse.",
      btn: 'Reload tab', act: () => { chrome.tabs.reload(S.tab.id); window.close(); },
    },
    error: {
      title: 'Something went wrong',
      text: extra || 'Reload the Slack tab and try again.',
      btn: 'Reload tab', act: () => { if (S.tab) chrome.tabs.reload(S.tab.id); window.close(); },
    },
  }[kind];
  $('#app').hidden = true;
  $('#blocked').hidden = false;
  $('#blockedTitle').textContent = COPY.title;
  $('#blockedText').textContent = COPY.text;
  $('#blockedBtn span').textContent = COPY.btn;
  $('#blockedBtn').onclick = COPY.act;

  const { run } = await local.get('run');
  if (run && ['running', 'paused'].includes(run.status)) {
    const c = run.counts || {};
    $('#blockedRun').hidden = false;
    $('#blockedRun').textContent = run.status === 'running'
      ? `Campaign running in your Slack tab · ${run.index}/${run.recipients.length} processed · ${(c.sent || 0) + (c.scheduled || 0)} delivered`
      : `Campaign paused · ${run.index}/${run.recipients.length} processed`;
  }
}

// ============================================================ derived data
const allUsers = () => S.data?.users || [];
const keySet = () => new Set(S.audience.keys || []);
const deselected = () => new Set(S.audience.deselected?.[S.teamId] || []);
const presenceOf = id => {
  const p = S.presence[id];
  return p && Date.now() - p.t < PRESENCE_TTL ? p.p : null;
};

/** True when this person must not be messaged again (duplicate protection). */
function alreadyMessaged(u) {
  const ts = S.history[u.id];
  if (!ts) return false;
  if (S.settings.neverTwice) return true;
  const d = +S.settings.skipRecentDays;
  return d > 0 && Date.now() - ts < d * 864e5;
}

/** Everyone not excluded by role/title rules, regardless of zone selection. */
const pool = () => allUsers().filter(u => !excludedReason(u, S.settings));
const excludedUsers = () => allUsers().filter(u => excludedReason(u, S.settings));

function baseAudience() {
  const keys = keySet();
  return pool().filter(u => keys.has(u.zone));
}

function recipients() {
  const des = deselected();
  return baseAudience().filter(u => !des.has(u.id) && !alreadyMessaged(u));
}

function visibleList() {
  const q = S.search.trim().toLowerCase();
  let l = baseAudience();
  if (S.settings.hideRecent) l = l.filter(u => !alreadyMessaged(u));
  if (S.onlineOnly) l = l.filter(u => presenceOf(u.id) === 'active');
  if (q) l = l.filter(u => `${u.real} ${u.display} ${u.title} ${u.username} ${u.email} ${u.c.name} ${u.tz}`.toLowerCase().includes(q));
  return l.sort((a, b) => (a.c.order - b.c.order) || a.c.name.localeCompare(b.c.name) || a.real.localeCompare(b.real));
}

/** Groups (zones / countries) shown for a region, with member counts. */
function groupsFor(region) {
  const counts = new Map(), reps = new Map();
  for (const u of pool()) {
    counts.set(u.zone, (counts.get(u.zone) || 0) + 1);
    if (!reps.has(u.zone)) reps.set(u.zone, u.c);
  }
  if (region !== 'OT') return presetGroups(region).map(g => ({ ...g, count: counts.get(g.key) || 0 }));
  return [...reps.values()]
    .filter(c => c.region === 'OT')
    .map(c => ({ ...c, count: counts.get(c.key) || 0 }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function selectedGroups() {
  const keys = keySet();
  return REGIONS.flatMap(r => groupsFor(r.id)).filter(g => keys.has(g.key) && g.count > 0);
}

function sampleUser() {
  const list = recipients().length ? recipients() : allUsers();
  if (!list.length) return DEMO;
  return list[S.sampleIdx % list.length];
}

// ============================================================ persistence
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const saveSettings = debounce(() => local.set({ settings: S.settings }), 150);
const saveAudience = () => local.set({ audience: S.audience });
const saveDraft = debounce(() => local.set({ draft: $('#msg').value }), 300);
const savePresence = debounce(async () => {
  try {
    const ses = await chrome.storage.session.get('presence');
    await chrome.storage.session.set({ presence: { ...(ses.presence || {}), [S.teamId]: S.presence } });
  } catch { /* ignore */ }
}, 400);

// ============================================================ binding
function bind() {
  $$('.tab').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));

  // settings inputs (shared across views)
  $$('[data-setting]').forEach(el => {
    el.addEventListener('change', () => {
      const k = el.dataset.setting;
      let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
      if (el.type === 'number') {
        const min = Number(el.min || 0), max = Number(el.max || Infinity);
        v = Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
        el.value = v;
      }
      S.settings[k] = v;
      if (k === 'delayMin' && S.settings.delayMax < v) S.settings.delayMax = v;
      if (k === 'delayMax' && S.settings.delayMin > v) S.settings.delayMin = v;
      saveSettings();
      renderSettingsInputs(); renderSettingsMeta();
      renderAudience(); renderSend(); renderPreview();
    });
  });

  // ---- compose
  $('#msg').value = S.draft;
  $('#msg').addEventListener('input', () => { saveDraft(); renderPreview(); renderCount(); markTemplateDirty(); });
  $('#tplSelect').addEventListener('change', e => {
    S.tplId = e.target.value;
    local.set({ tplId: S.tplId });
    const t = S.templates.find(x => x.id === S.tplId);
    if (t) { $('#msg').value = t.text; saveDraft(); renderPreview(); renderCount(); }
    renderTemplates();
  });
  $('#tplNew').addEventListener('click', async () => {
    const text = $('#msg').value.trim();
    if (!text) return toast('Write a message first', 'bad');
    const name = await modal({ title: 'Save as template', body: 'Give this template a short name.', input: 'e.g. Monday kickoff', okText: 'Save' });
    if (!name) return;
    const t = { id: `tpl-${Date.now()}`, name: name.trim().slice(0, 40), text };
    S.templates.push(t); S.tplId = t.id;
    await local.set({ templates: S.templates, tplId: S.tplId });
    renderTemplates(); toast('Template saved', 'ok');
  });
  $('#tplSave').addEventListener('click', async () => {
    const t = S.templates.find(x => x.id === S.tplId);
    if (!t) return $('#tplNew').click();
    t.text = $('#msg').value;
    await local.set({ templates: S.templates });
    renderTemplates(); toast(`Updated “${t.name}”`, 'ok');
  });
  $('#tplDelete').addEventListener('click', async () => {
    const t = S.templates.find(x => x.id === S.tplId);
    if (!t) return toast('Select a template to delete', 'bad');
    if (!(await modal({ title: 'Delete template?', body: `“${escapeHtml(t.name)}” will be removed.`, okText: 'Delete' }))) return;
    S.templates = S.templates.filter(x => x.id !== t.id); S.tplId = '';
    await local.set({ templates: S.templates, tplId: '' });
    renderTemplates(); toast('Template deleted');
  });
  $$('.fbtn[data-wrap]').forEach(b => b.addEventListener('click', () => wrapSelection($('#msg'), b.dataset.wrap)));
  $$('.fbtn[data-insert]').forEach(b => b.addEventListener('click', () => insertAtCursor($('#msg'), b.dataset.insert)));
  $('#varChips').innerHTML = VARIABLES.map(([k, label]) => `<button class="chip" data-var="${k}" title="${escapeHtml(label)}">${k}</button>`).join('');
  $('#varChips').addEventListener('click', e => {
    const b = e.target.closest('[data-var]');
    if (b) insertAtCursor($('#msg'), `{${b.dataset.var}}`);
  });
  $('#previewShuffle').addEventListener('click', () => { S.sampleIdx++; S.spinSeed++; renderPreview(); });
  $('#testSend').addEventListener('click', testSend);

  // ---- audience
  $('#syncBtn').addEventListener('click', () => sync(false));
  $('#emptySync').addEventListener('click', () => sync(false));
  $('#regionSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-region]');
    if (!b) return;
    S.audience.region = b.dataset.region;
    saveAudience(); renderZones();
  });
  $('#zoneGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-zone]');
    if (!b) return;
    const keys = keySet();
    const z = b.dataset.zone;
    if (z === 'ALL') {
      const groupKeys = groupsFor(S.audience.region).map(g => g.key);
      const allOn = groupKeys.length && groupKeys.every(k => keys.has(k));
      groupKeys.forEach(k => allOn ? keys.delete(k) : keys.add(k));
    } else {
      keys.has(z) ? keys.delete(z) : keys.add(z);
    }
    S.audience.keys = [...keys];
    saveAudience(); S.listLimit = 120;
    renderAudience(); renderSend(); renderPreview();
  });
  $('#zoneSummary').addEventListener('click', e => {
    if (!e.target.closest('#clearZones')) return;
    S.audience.keys = [];
    saveAudience(); renderAudience(); renderSend(); renderPreview();
  });
  $('#search').addEventListener('input', debounce(e => { S.search = e.target.value; S.listLimit = 120; renderList(); }, 120));
  $('#onlineFilter').addEventListener('change', e => {
    S.onlineOnly = e.target.checked;
    if (S.onlineOnly && !Object.keys(S.presence).length) toast('Tip: press “Check online” to load presence');
    renderList();
  });
  $('#userList').addEventListener('change', e => {
    const row = e.target.closest('[data-id]');
    if (!row) return;
    const id = row.dataset.id;
    const des = deselected();
    e.target.checked ? des.delete(id) : des.add(id);
    setDeselected(des);
    row.classList.toggle('off', !e.target.checked);
    renderCounts();
  });
  $('#userList').addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
  $('#selAll').addEventListener('click', () => {
    const des = deselected();
    visibleList().forEach(u => des.delete(u.id));
    setDeselected(des); renderList();
  });
  $('#selNone').addEventListener('click', () => {
    const des = deselected();
    visibleList().forEach(u => des.add(u.id));
    setDeselected(des); renderList();
  });
  $('#listMore').addEventListener('click', () => { S.listLimit += 200; renderList(); });
  $('#scanBtn').addEventListener('click', scanPresence);
  $('#exportAud').addEventListener('click', exportAudience);

  // ---- send
  $$('#modeSeg button').forEach(b => b.addEventListener('click', () => {
    S.settings.mode = b.dataset.mode; saveSettings(); renderSend(); renderPreview();
  }));
  $('#startBtn').addEventListener('click', start);
  $('#pauseBtn').addEventListener('click', () => cmd({ type: 'PULSE_PAUSE' }));
  $('#resumeBtn').addEventListener('click', () => cmd({ type: 'PULSE_RESUME', tabId: S.tab.id }));
  $('#stopBtn').addEventListener('click', async () => {
    if (await modal({ title: 'Stop campaign?', body: 'Remaining recipients will not be messaged. Already scheduled messages stay scheduled in Slack.', okText: 'Stop' })) {
      cmd({ type: 'PULSE_STOP' });
    }
  });
  $('#clearBtn').addEventListener('click', () => cmd({ type: 'PULSE_CLEAR' }));
  $('#exportBtn').addEventListener('click', exportResults);

  // ---- settings
  $('#clearHistory').addEventListener('click', async () => {
    const n = Object.keys(S.history).length;
    if (!n) return toast('Sent list is already empty');
    if (!(await modal({ title: 'Clear sent list?', body: `${n} people will become eligible to be messaged <b>again</b>. Consider exporting it first.`, okText: 'Clear' }))) return;
    await local.remove(`history:${S.teamId}`); toast('Sent list cleared', 'ok');
  });
  $('#exportHistory').addEventListener('click', () => {
    const byId = new Map(allUsers().map(u => [u.id, u]));
    const rows = [['User ID', 'Name', 'Last messaged']];
    Object.entries(S.history).sort((a, b) => b[1] - a[1])
      .forEach(([id, ts]) => rows.push([id, byId.get(id)?.real || '', new Date(ts).toISOString()]));
    if (rows.length === 1) return toast('Sent list is empty');
    download(`pulse-sent-list-${todayKey()}.csv`, toCSV(rows));
  });
  $('#importHistory').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ids = [...new Set((await file.text()).match(/\b[UW][A-Z0-9]{6,}\b/g) || [])];
    if (!ids.length) return toast('No Slack user IDs found in that file', 'bad');
    const key = `history:${S.teamId}`;
    const h = (await local.get(key))[key] || {};
    let added = 0;
    ids.forEach(id => { if (!h[id]) { h[id] = Date.now(); added++; } });
    await local.set({ [key]: h });
    toast(`Imported ${added} new (${ids.length - added} already listed)`, 'ok');
  });
  $('#clearCache').addEventListener('click', async () => {
    await local.remove([`users:${S.teamId}`, 'loadJob']); S.data = null; S.loadJob = null; renderAll(); toast('Member cache cleared');
  });
  $('#resetSettings').addEventListener('click', async () => {
    if (!(await modal({ title: 'Reset settings?', body: 'All pacing, hours and toggles return to defaults. Your sent list is kept.', okText: 'Reset' }))) return;
    S.settings = { ...DEFAULT_SETTINGS }; await local.set({ settings: S.settings }); renderAll(); toast('Settings reset', 'ok');
  });
}

function setDeselected(set) {
  S.audience.deselected = { ...(S.audience.deselected || {}), [S.teamId]: [...set] };
  saveAudience();
  renderCounts();
}

async function cmd(msg) {
  const r = await bg(msg);
  if (!r?.ok) toast(r?.error || 'Something went wrong', 'bad');
  return r;
}

// ============================================================ views
function switchView(v) {
  S.view = v;
  $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  $$('.view').forEach(s => s.classList.toggle('active', s.id === `view-${v}`));
  const active = $(`.tab[data-view="${v}"]`);
  const ink = $('#tabInk');
  ink.style.width = `${active.offsetWidth}px`;
  ink.style.transform = `translateX(${active.offsetLeft - 4}px)`;
  $('main').scrollTop = 0;
  if (v === 'send') renderSend();
}

function renderAll() {
  renderHeader();
  renderTemplates(); renderPreview(); renderCount();
  renderAudience();
  renderSend();
  renderSettingsInputs(); renderSettingsMeta();
}

function renderHeader() {
  $('#wsName').textContent = S.session?.teamName ? `${S.session.teamName} · Timezone DMs` : 'Timezone DMs';
  const pill = $('#statusPill');
  const r = S.run;
  pill.className = 'pill';
  let text = 'Ready';
  if (r?.status === 'running') { pill.classList.add('running'); text = `${r.dryRun ? 'Dry run' : 'Sending'} ${r.index}/${r.recipients.length}`; }
  else if (r?.status === 'paused') { pill.classList.add('paused'); text = 'Paused'; }
  else if (r?.status === 'done') text = 'Completed';
  $('#statusText').textContent = text;
}

// ------------------------------------------------------------ compose
function renderTemplates() {
  const sel = $('#tplSelect');
  sel.innerHTML = `<option value="">✎ Custom message</option>` +
    S.templates.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('');
  sel.value = S.templates.some(t => t.id === S.tplId) ? S.tplId : '';
  markTemplateDirty();
}

function markTemplateDirty() {
  const t = S.templates.find(x => x.id === S.tplId);
  $('#tplSave').style.color = t && t.text !== $('#msg').value ? '#c4b5fd' : '';
}

function renderCount() {
  $('#charCount').textContent = `${$('#msg').value.length.toLocaleString()} chars`;
}

function previewAt(u) {
  if (S.settings.mode !== 'schedule') return new Date();
  const ms = nextLocalTime(u.tz, u.tzOffset, S.settings.scheduleTime, S.settings.skipWeekends);
  return ms ? new Date(ms) : new Date();
}

function renderPreview() {
  const u = sampleUser();
  const at = previewAt(u);
  const out = renderMessage($('#msg').value, u, { sender: S.data?.self, at, rnd: seededRandom(hashStr(u.id) + S.spinSeed) });
  let html = out.trim() ? mrkdwnToHtml(out) : '<span class="ph">Your message preview appears here…</span>';
  html = html.replace(/\{([a-zA-Z]+)(?::[^{}]*)?\}/g, '<span class="unk" title="Unknown variable">{$1}</span>');
  $('#previewBody').innerHTML = html;
  $('#previewName').textContent = u === DEMO ? 'Jordan (sample)' : (u.real || u.first);
  const w = wall(u.tz, u.tzOffset, at);
  $('#previewMeta').textContent = `${zoneTag(u.c)} · ${S.settings.mode === 'schedule' ? DAYS_SHORT[w.getUTCDay()] + ' ' : ''}${fmtClock(w)}`;
  const self = S.data?.self;
  $('#previewSender').textContent = self ? (self.display || self.real || 'You') : 'You';
  const av = $('#previewAvatar');
  if (self?.avatar) { av.style.backgroundImage = `url("${self.avatar}")`; av.textContent = ''; }
  else { av.style.backgroundImage = ''; av.textContent = initials(self || { first: 'Y' }); }
  $('#previewTime').textContent = fmtClock(wall(Intl.DateTimeFormat().resolvedOptions().timeZone, 0, at));
}

function insertAtCursor(ta, text) {
  ta.focus();
  ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
  ta.dispatchEvent(new Event('input'));
}

function wrapSelection(ta, mark) {
  ta.focus();
  const s = ta.selectionStart, e = ta.selectionEnd;
  const sel = ta.value.slice(s, e) || 'text';
  ta.setRangeText(`${mark}${sel}${mark}`, s, e, 'select');
  ta.setSelectionRange(s + mark.length, s + mark.length + sel.length);
  ta.dispatchEvent(new Event('input'));
}

async function testSend() {
  const text = $('#msg').value;
  if (!text.trim()) return toast('Write a message first', 'bad');
  const btn = $('#testSend');
  btn.disabled = true;
  const u = sampleUser();
  const sample = { id: u.id, first: u.first, last: u.last, real: u.real, display: u.display, title: u.title, tz: u.tz, tzOffset: u.tzOffset };
  const r = await bg({ type: 'PULSE_TEST', tabId: S.tab.id, text, sample, sender: S.data?.self || null });
  btn.disabled = false;
  r?.ok ? toast('Test sent to your own DMs ✓', 'ok') : toast(r?.error || 'Test failed', 'bad');
}

// ------------------------------------------------------------ sync
function syncLoading() {
  const j = S.loadJob;
  return j?.status === 'loading' && Date.now() - (j.updatedAt || j.startedAt || 0) < SYNC_STALL_MS;
}

async function sync(quiet) {
  if (syncLoading()) return;
  S.loadJob = { status: 'loading', count: 0, updatedAt: Date.now() };
  renderSync();
  const ping = await ensureContent(S.tab.id);
  if (ping?.stale) return showBlocked('stale');
  if (!ping?.session) {
    S.loadJob = { status: 'error', error: 'Slack session not found. Reload the Slack tab and try again.' };
    renderSync();
    return quiet || toast(S.loadJob.error, 'bad');
  }
  try {
    const r = await chrome.tabs.sendMessage(S.tab.id, { type: 'PULSE_SYNC' });
    if (!r?.ok) throw new Error(r?.error || 'no response');
  } catch (e) {
    console.warn('Pulse sync message failed:', e);
    S.loadJob = { status: 'error', error: 'Could not reach the Slack tab. Press F5 in the Slack tab, then Sync again.' };
    renderSync();
    if (!quiet) toast(S.loadJob.error, 'bad');
  }
}

function renderSync() {
  const j = S.loadJob, btn = $('#syncBtn');
  const loading = syncLoading();
  btn.classList.toggle('spin', loading);
  btn.disabled = loading;
  $('#emptySync').disabled = loading;
  $('#syncBtn span').textContent = loading ? 'Syncing' : S.data ? 'Sync' : 'Sync now';
  let meta;
  if (loading) meta = `Loading members… ${(j.count || 0).toLocaleString()}${j.note ? ` · ${j.note}` : ''}`;
  else if (j?.status === 'loading') meta = 'Sync stalled. Press Sync to retry.';
  else if (j?.status === 'error' && !S.data) meta = `Sync failed: ${j.error}`;
  else if (S.data) {
    const n = { US: 0, CA: 0, OT: 0 };
    allUsers().forEach(u => { n[u.c.region]++; });
    meta = `${allUsers().length.toLocaleString()} members · US ${n.US} · Canada ${n.CA} · Other ${n.OT} · ${timeAgo(S.data.fetchedAt)} ago${S.data.partial ? ' · partial' : ''}`;
    if (j?.status === 'error') meta = `Last sync failed (${j.error}). ${meta}`;
  } else meta = 'Not synced yet';
  $('#syncMeta').textContent = meta;
  $('#syncMeta').title = meta;
}

// ------------------------------------------------------------ audience
function renderAudience() {
  renderSync();
  const has = !!S.data?.users;
  $('#emptyUsers').hidden = has;
  $$('#regionSeg, #zoneGrid, #zoneSummary, #view-audience .filters, #view-audience .search, #view-audience .list-head, #userList')
    .forEach(el => { el.hidden = !has; });
  if (!has) { $('#listMore').hidden = true; renderCounts(); return; }
  renderZones();
  renderList();
}

function zoneTag(c) {
  if (!c) return '';
  return c.region === 'CA' ? `CA·${c.tag}` : c.tag;
}

const REGION_ICON = {
  US: '<span class="cc">US</span>',
  CA: '<span class="cc ca">CA</span>',
  OT: '<svg class="i"><use href="#i-globe"/></svg>',
};

function renderZones() {
  if (!S.data?.users) return;
  const keys = keySet();
  const region = S.audience.region || 'US';
  const recips = recipients();

  // Region switcher with "selected people" badges.
  const perRegion = { US: 0, CA: 0, OT: 0 };
  recips.forEach(u => { perRegion[u.c.region]++; });
  const totals = { US: 0, CA: 0, OT: 0 };
  pool().forEach(u => { totals[u.c.region]++; });
  $('#regionSeg').innerHTML = REGIONS.map(r => `<button class="rbtn ${r.id === region ? 'active' : ''}" data-region="${r.id}" title="${r.name}: ${totals[r.id]} members">
      ${REGION_ICON[r.id]}${r.short}<em class="${perRegion[r.id] ? 'on' : ''}">${perRegion[r.id] || totals[r.id]}</em></button>`).join('');

  const groups = groupsFor(region);
  const grid = $('#zoneGrid');
  grid.classList.toggle('scroll', groups.length > 11);
  if (region === 'OT' && !groups.length) {
    grid.innerHTML = '<div class="zone-empty">No members outside the US and Canada.</div>';
  } else {
    const allOn = groups.length && groups.every(g => keys.has(g.key));
    grid.innerHTML = groups.map(g => {
      const on = keys.has(g.key);
      const w = wall(g.iana, 0);
      const work = inWindow(w, S.settings.workStart, S.settings.workEnd) && !(S.settings.skipWeekends && isWeekend(w));
      const top = escapeHtml(g.tag);
      return `<button class="zone ${on ? 'on' : ''}" data-zone="${escapeHtml(g.key)}" style="--c:${g.hue}" title="${escapeHtml(g.label)}">
        <span class="zt">${top}</span><span class="zn">${escapeHtml(g.name)}</span>
        <span class="zc" data-zclock="${escapeHtml(g.iana)}">${fmtClock(w)}</span>
        <span class="zk">${g.count}</span>
        <i class="zw ${work ? 'yes' : 'no'}" title="${work ? 'Inside' : 'Outside'} local work hours"></i>
      </button>`;
    }).join('') + `<button class="zone all ${allOn ? 'on' : ''}" data-zone="ALL" style="--c:#e879f9">
        <span class="zt">${allOn ? 'Clear' : 'Select all'}</span><span class="zn">${region === 'OT' ? `${groups.length} countries` : REGIONS.find(r => r.id === region).name}</span></button>`;
  }

  // Selection summary across all regions.
  const sel = selectedGroups();
  const by = { US: 0, CA: 0, OT: 0 };
  sel.forEach(g => { by[g.region]++; });
  const parts = [];
  if (by.US) parts.push(`US <b>${by.US}</b> zone${by.US > 1 ? 's' : ''}`);
  if (by.CA) parts.push(`Canada <b>${by.CA}</b> zone${by.CA > 1 ? 's' : ''}`);
  if (by.OT) parts.push(`<b>${by.OT}</b> countr${by.OT > 1 ? 'ies' : 'y'}`);
  const blocked = baseAudience().filter(alreadyMessaged).length;
  const keysNow = keySet();
  const roleOut = excludedUsers().filter(u => keysNow.has(u.zone));
  const why = {};
  roleOut.forEach(u => { const r = excludedReason(u, S.settings).replace(/ “.*/, ''); why[r] = (why[r] || 0) + 1; });
  const whyText = Object.entries(why).map(([k, v]) => `${v} × ${k}`).join(', ');
  $('#zoneSummary').innerHTML = (parts.length ? parts.join(' · ') : 'No zones selected')
    + (roleOut.length ? ` · <span class="x" title="${escapeHtml(whyText)}">${roleOut.length} excluded</span>` : '')
    + (blocked ? ` · <span class="x" title="Duplicate protection">${blocked} already sent</span>` : '')
    + (parts.length ? '<button class="link" id="clearZones">Clear</button>' : '');
}

function renderList() {
  if (!S.data?.users) { renderCounts(); return; }
  const list = visibleList();
  const des = deselected();
  const shown = list.slice(0, S.listLimit);
  $('#userList').innerHTML = shown.length
    ? shown.map(u => rowHtml(u, des)).join('')
    : `<div class="no-match">${keySet().size ? 'No members match these filters.' : 'Pick a timezone above to build your audience.'}</div>`;
  $('#listMore').hidden = list.length <= S.listLimit;
  $('#listMore').textContent = `Show more (${(list.length - S.listLimit).toLocaleString()} more)`;
  renderCounts();
}

function rowHtml(u, des) {
  const done = alreadyMessaged(u);
  const on = !des.has(u.id) && !done;
  const pres = presenceOf(u.id);
  const sent = S.history[u.id];
  const meta = [u.title, u.username && `@${u.username}`].filter(Boolean).join(' · ');
  return `<label class="urow ${on ? '' : 'off'} ${done ? 'done' : ''}" data-id="${u.id}" ${done ? 'title="Already messaged. Duplicate protection is on."' : ''}>
    <input type="checkbox" ${on ? 'checked' : ''} ${done ? 'disabled' : ''}>
    <span class="ck"><svg class="i"><use href="#i-check"/></svg></span>
    <span class="av" style="--c:${u.c.hue}">${escapeHtml(initials(u))}${u.avatar ? `<img src="${escapeHtml(u.avatar)}" alt="" loading="lazy">` : ''}<i class="pres ${pres || ''}"></i></span>
    <span class="who">
      <span class="nm"><span>${escapeHtml(u.real || u.first)}</span>${u.owner ? '<span class="tag admin">Owner</span>' : u.admin ? '<span class="tag admin">Admin</span>' : ''}${u.guest ? '<span class="tag guest">Guest</span>' : ''}${sent ? `<span class="tag sent" title="Last messaged ${new Date(sent).toLocaleString()}">Sent ${timeAgo(sent)}</span>` : ''}</span>
      <span class="meta">${escapeHtml(meta) || '&nbsp;'}</span>
    </span>
    <span class="lt"><span class="clock" data-tz="${escapeHtml(u.tz)}" data-off="${u.tzOffset}">${fmtClock(wall(u.tz, u.tzOffset))}</span><br><span class="ztag" style="--c:${u.c.hue}" title="${escapeHtml(u.c.label)}">${escapeHtml(zoneTag(u.c))}</span></span>
  </label>`;
}

function renderCounts() {
  const n = recipients().length;
  $('#selCount').textContent = `${n.toLocaleString()} selected`;
  $('#tabCount').textContent = n > 999 ? `${Math.floor(n / 1000)}k` : n;
  renderSummary();
  if (S.view === 'compose') renderPreview();
}

async function scanPresence() {
  if (S.scanning) { S.scanning = false; return; }
  const targets = visibleList().slice(0, Math.min(S.listLimit, 150)).filter(u => !presenceOf(u.id));
  if (!targets.length) return toast('Presence is up to date');
  S.scanning = true;
  const label = $('#scanBtn span');
  let done = 0, i = 0;
  const update = () => { label.textContent = S.scanning ? `Checking ${done}/${targets.length} · stop` : 'Check online'; };
  update();
  const worker = async () => {
    while (S.scanning && i < targets.length) {
      const u = targets[i++];
      try {
        const r = await slackApi(S.tab.id, 'users.getPresence', { user: u.id });
        S.presence[u.id] = { p: r.presence, t: Date.now() };
        const dot = $(`.urow[data-id="${u.id}"] .pres`);
        if (dot) dot.className = `pres ${r.presence}`;
      } catch (e) {
        if (/no_tab|invalid_auth|not_authed/.test(e.message)) { S.scanning = false; toast('Lost connection to Slack', 'bad'); }
      }
      done++; update();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  S.scanning = false; update(); savePresence();
  const online = targets.filter(u => presenceOf(u.id) === 'active').length;
  toast(`${online} of ${targets.length} online right now`, 'ok');
  if (S.onlineOnly) renderList();
}

function exportAudience() {
  const rows = [['User ID', 'First name', 'Last name', 'Full name', 'Title', 'Email', 'Region', 'Zone / country', 'Timezone', 'Local time', 'Selected', 'Already messaged']];
  const des = deselected();
  visibleList().forEach(u => rows.push([u.id, u.first, u.last, u.real, u.title, u.email, u.c.region, u.c.label, u.tz,
    fmtClock(wall(u.tz, u.tzOffset)), des.has(u.id) || alreadyMessaged(u) ? 'no' : 'yes', S.history[u.id] ? 'yes' : 'no']));
  download(`pulse-audience-${todayKey()}.csv`, toCSV(rows));
}

// ------------------------------------------------------------ send
function renderSend() {
  const sched = S.settings.mode === 'schedule';
  $('#modeSeg').classList.toggle('sched', sched);
  $$('#modeSeg button').forEach(b => b.classList.toggle('active', b.dataset.mode === S.settings.mode));
  $('#nowOpts').hidden = sched;
  $('#schedOpts').hidden = !sched;
  $('#workWindowLabel').textContent = `${hm12(S.settings.workStart)} – ${hm12(S.settings.workEnd)} their time${S.settings.skipWeekends ? ', weekdays' : ''}`;
  const n = Object.keys(S.history).length;
  $('#dupLabel').textContent = S.settings.neverTwice
    ? `${n.toLocaleString()} people on your sent list are skipped${S.settings.checkSlackHistory ? ', and Slack DM history is checked' : ''}`
    : `Off: people can be messaged again after ${S.settings.skipRecentDays} days`;
  renderZoneNow();
  renderSummary();
  renderRun();
}

function renderZoneNow() {
  const groups = selectedGroups();
  const shown = groups.slice(0, 10);
  const more = groups.length > shown.length ? `<div class="zn-item"><span>+${groups.length - shown.length} more selected</span></div>` : '';
  if (S.settings.mode === 'schedule') {
    $('#timeline').innerHTML = shown.map(g => {
      const ms = nextLocalTime(g.iana, 0, S.settings.scheduleTime, S.settings.skipWeekends);
      return `<div class="zn-item" style="--c:${g.hue}" title="${escapeHtml(g.label)}"><b>${escapeHtml(zoneTag(g))}</b><span>${ms ? DAYS_SHORT[wall(g.iana, 0, new Date(ms)).getUTCDay()] + ' ' + hm12(S.settings.scheduleTime) : '—'}</span><i class="yes">${ms ? fmtIn(ms - Date.now()) : ''}</i></div>`;
    }).join('') + more;
    return;
  }
  $('#zoneNow').innerHTML = S.settings.workHoursOnly ? shown.map(g => {
    const w = wall(g.iana, 0);
    const ok = inWindow(w, S.settings.workStart, S.settings.workEnd) && !(S.settings.skipWeekends && isWeekend(w));
    return `<div class="zn-item" style="--c:${g.hue}" title="${escapeHtml(g.label)}"><b>${escapeHtml(zoneTag(g))}</b><span>${fmtClock(w)}</span><i class="${ok ? 'yes' : 'no'}">${ok ? 'sending' : 'skipped'}</i></div>`;
  }).join('') + more : '';
}

function renderSummary() {
  if (!$('#sumRecipients')) return;
  const list = recipients();
  const n = list.length;
  const s = S.settings;
  const sched = s.mode === 'schedule';
  let eligible = n;
  if (!sched && s.workHoursOnly) {
    eligible = list.filter(u => {
      const w = wall(u.tz, u.tzOffset);
      return inWindow(w, s.workStart, s.workEnd) && !(s.skipWeekends && isWeekend(w));
    }).length;
  }
  const avg = (s.delayMin + s.delayMax) / 2;
  const eta = sched || s.dryRun ? n * 2.5 : eligible * avg + (n - eligible) * 0.2;
  const left = Math.max(0, s.dailyCap - (S.daily?.count || 0));
  $('#sumRecipients').textContent = n.toLocaleString();
  $('#sumEta').textContent = n ? `≈${fmtDuration(eta)}` : '—';
  $('#sumDaily').textContent = left.toLocaleString();

  const warns = [];
  const dup = S.data ? baseAudience().filter(alreadyMessaged).length : 0;
  if (dup) warns.push(`${dup} already-messaged ${dup > 1 ? 'people are' : 'person is'} excluded (duplicate protection).`);
  if (!sched && s.workHoursOnly && eligible < n) warns.push(`${n - eligible} recipient(s) are outside work hours right now and will be skipped. Tip: use “Their local time” to reach everyone.`);
  if (!s.dryRun && Math.min(n, eligible) > left) warns.push(`Daily cap: only ${left} more DM(s) can go out today.`);
  $('#sumWarn').hidden = !warns.length;
  $('#sumWarn').innerHTML = warns.map(escapeHtml).join('<br>');
  const active = S.run && ['running', 'paused'].includes(S.run.status);
  $('#startBtn').disabled = !n || active;
  $('#startBtn span').textContent = s.dryRun ? 'Start dry run' : sched ? `Schedule ${n.toLocaleString()} DMs` : `Send to ${n.toLocaleString()} people`;
}

async function start() {
  const text = $('#msg').value.trim();
  if (!text) { toast('Write a message first', 'bad'); return switchView('compose'); }
  const list = recipients();
  if (!list.length) { toast('No recipients selected', 'bad'); return switchView('audience'); }

  // Re-check the guard right before starting.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || !isSlackClient(tab.url)) return showBlocked('outside');

  const s = S.settings;
  const sched = s.mode === 'schedule';
  const rules = sched
    ? [`Delivered at <b>${hm12(s.scheduleTime)}</b> in each person's timezone${s.scheduleJitter ? ` (±${s.scheduleJitter} min spread)` : ''}`, s.skipWeekends && 'Weekends roll to Monday']
    : [s.onlyOnline && 'Only people who are <b>online</b>', s.workHoursOnly && `Only within <b>${hm12(s.workStart)}–${hm12(s.workEnd)}</b> their time`, s.skipDnd && 'Skip people in Do Not Disturb', `${s.delayMin}–${s.delayMax}s random delay between DMs`];
  rules.push(s.neverTwice ? '<b>Never twice</b>: anyone already messaged is skipped' : `People messaged in the last ${s.skipRecentDays} days are skipped`);
  if (s.checkSlackHistory) rules.push('Skips anyone you already DMed in Slack');
  const never = [s.excludeAdmins && 'admins & owners', s.excludeInvited && 'pending invites', s.excludeGuests && 'guests', s.excludeExternal && 'external people', String(s.excludeTitles || '').trim() && 'listed job titles'].filter(Boolean);
  if (never.length) rules.push(`Never messages: <b>${escapeHtml(never.join(', '))}</b>`);
  const ok = await modal({
    title: s.dryRun ? `Dry run for ${list.length} people?` : sched ? `Schedule ${list.length} DMs?` : `Send ${list.length} DMs?`,
    body: `${s.dryRun ? 'Nothing will be sent. Pulse goes through every step and logs what would happen.' : 'Messages are sent from your Slack account.'}<ul>${rules.filter(Boolean).map(r => `<li>${r}</li>`).join('')}</ul>`,
    okText: s.dryRun ? 'Start dry run' : 'Start',
  });
  if (!ok) return;

  const pick = u => ({
    id: u.id, first: u.first, last: u.last, real: u.real, display: u.display, title: u.title,
    tz: u.tz, tzOffset: u.tzOffset, zone: u.zone, tag: zoneTag(u.c), hue: u.c.hue, username: u.username,
    guest: u.guest, admin: u.admin, owner: u.owner, invited: u.invited, external: u.external,
  });
  const r = await cmd({
    type: 'PULSE_START', tabId: tab.id, teamId: S.teamId, teamName: S.session.teamName,
    recipients: list.map(pick), text, mode: s.mode, sender: S.data?.self || null,
  });
  if (r?.ok) toast(s.dryRun ? 'Dry run started' : 'Campaign started 🚀', 'ok');
}

function renderRun() {
  const r = S.run;
  const panel = $('#runPanel');
  const active = r && ['running', 'paused'].includes(r.status);
  $('#sendConfig').hidden = !!active;
  if (!r) { panel.hidden = true; return; }
  panel.hidden = false;
  panel.className = `run ${r.status}`;
  const total = r.recipients.length;
  const pct = total ? Math.round((r.index / total) * 100) : 0;
  const c = r.counts || {};
  const titles = { running: r.dryRun ? 'Dry run in progress' : r.mode === 'schedule' ? 'Scheduling' : 'Sending', paused: 'Paused', done: 'Completed', stopped: 'Stopped' };
  $('#runTitle').textContent = titles[r.status] || r.status;
  $('#runSub').textContent = `${r.index.toLocaleString()} of ${total.toLocaleString()} · ${r.teamName || ''} · started ${new Date(r.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  $('#runPct').textContent = `${pct}%`;
  $('#runBar').style.width = `${pct}%`;
  $('#cSent').textContent = (c.sent || 0) + (c.scheduled || 0) + (c.dry || 0);
  $('#cSkipped').textContent = c.skipped || 0;
  $('#cFailed').textContent = c.failed || 0;
  $('#runReason').hidden = !(r.status === 'paused' && r.pauseReason);
  $('#runReason').textContent = r.pauseReason || '';
  $('#pauseBtn').hidden = r.status !== 'running';
  $('#resumeBtn').hidden = r.status !== 'paused';
  $('#stopBtn').hidden = !active;
  $('#clearBtn').hidden = !!active;
  renderNext();

  const LABEL = { sent: 'Sent', scheduled: 'Scheduled', skipped: 'Skipped', failed: 'Failed', dry: 'Dry run' };
  const items = r.results.slice(-80).reverse().map(x => `<div class="lg ${x.status}"><i></i>
      <div class="lg-main"><b>${escapeHtml(x.name)} <span class="ztag" style="--c:${x.hue || '#a78bfa'}">${escapeHtml(x.tag || '')}</span></b><span>${LABEL[x.status] || x.status} · ${escapeHtml(x.reason)}</span></div>
      <time>${new Date(x.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></div>`);
  if (r.current && r.status === 'running') {
    items.unshift(`<div class="lg now"><i></i><div class="lg-main"><b>${escapeHtml(r.current.name)}</b><span>Working…</span></div><time>now</time></div>`);
  }
  $('#runLog').innerHTML = items.join('') || '<div class="no-match">Activity will appear here.</div>';
}

function renderNext() {
  const r = S.run;
  const el = $('#runNext');
  if (!el) return;
  if (r?.status === 'running' && r.nextAt && r.nextAt > Date.now() && !r.current) {
    el.textContent = `next in ${Math.ceil((r.nextAt - Date.now()) / 1000)}s`;
  } else if (r?.status === 'done' && r.finishedAt) {
    el.textContent = `took ${fmtDuration((r.finishedAt - r.startedAt) / 1000)}`;
  } else el.textContent = '';
}

function exportResults() {
  const r = S.run;
  if (!r?.results?.length) return toast('No results yet');
  const rows = [['Time', 'User ID', 'Name', 'Zone', 'Their local time', 'Status', 'Detail']];
  r.results.forEach(x => rows.push([new Date(x.t).toISOString(), x.id, x.name, x.tag || x.zone, x.local, x.status, x.reason]));
  download(`pulse-results-${todayKey()}.csv`, toCSV(rows));
}

// ------------------------------------------------------------ settings
function renderSettingsInputs() {
  $$('[data-setting]').forEach(el => {
    const v = S.settings[el.dataset.setting];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (document.activeElement !== el) el.value = v ?? '';
  });
  $('#recentRow').hidden = !!S.settings.neverTwice;
}

function renderSettingsMeta() {
  const n = Object.keys(S.history || {}).length;
  $('#historyCount').textContent = n ? `(${n.toLocaleString()} people)` : '(empty)';
  if (S.data?.users) {
    const ex = excludedUsers();
    const byTitle = ex.filter(u => /^Title/.test(excludedReason(u, S.settings))).length;
    $('#excludedCount').textContent = `${ex.length.toLocaleString()} member(s) currently excluded${byTitle ? ` · ${byTitle} by job title` : ''}`;
  }
}

// ============================================================ ticking clocks
let tickN = 0;
function tick() {
  renderNext();
  if (S.loadJob?.status === 'loading' && !syncLoading()) renderSync(); // surface stalls
  if (++tickN % 15 !== 0) return;
  $$('[data-zclock]').forEach(el => { el.textContent = fmtClock(wall(el.dataset.zclock, 0)); });
  $$('.clock[data-tz]').forEach(el => { el.textContent = fmtClock(wall(el.dataset.tz, +el.dataset.off)); });
  if (S.view === 'send') renderZoneNow();
}

// ============================================================ ui helpers
function initials(u) {
  const a = (u.first || u.real || '?')[0] || '?';
  const b = (u.last || '')[0] || '';
  return (a + b).toUpperCase();
}

function hm12(hm) {
  const [h, m] = String(hm || '0:0').split(':').map(Number);
  return `${(h % 12) || 12}:${String(m || 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

let toastTimer;
function toast(msg, kind = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.title = msg;
  t.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, 3200);
}

function modal({ title, body = '', input = null, okText = 'Confirm' }) {
  return new Promise(resolve => {
    const m = $('#modal'), inp = $('#modalInput');
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = body;
    $('#modalOk').textContent = okText;
    inp.hidden = input === null;
    inp.value = '';
    inp.placeholder = input || '';
    m.hidden = false;
    (input !== null ? inp : $('#modalOk')).focus();
    const close = val => {
      m.hidden = true;
      $('#modalOk').onclick = $('#modalCancel').onclick = m.onclick = inp.onkeydown = null;
      resolve(val);
    };
    $('#modalOk').onclick = () => close(input !== null ? (inp.value.trim() || null) : true);
    $('#modalCancel').onclick = () => close(null);
    m.onclick = e => { if (e.target === m) close(null); };
    inp.onkeydown = e => { if (e.key === 'Enter') $('#modalOk').click(); if (e.key === 'Escape') close(null); };
  });
}
