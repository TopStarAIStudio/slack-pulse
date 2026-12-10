// Pulse background service worker — campaign engine.
import {
  DEFAULT_SETTINGS, DAYS_SHORT, isSlackClient, renderMessage, wall, inWindow, isWeekend, fmtClock,
  nextLocalTime, todayKey, excludedReason,
} from './lib/shared.js';
import { slackApi, ensureContent, isFatal, prettyError } from './lib/api.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const rand = (a, b) => Math.round(a + Math.random() * Math.max(0, b - a));
const L = chrome.storage.local;
const get = async k => (await L.get(k))[k];
const put = (k, v) => L.set({ [k]: v });
const ACTIVE = ['running', 'paused'];

// Serialize every read-modify-write of the run object.
let chain = Promise.resolve();
function updateRun(fn) {
  const p = chain.then(async () => {
    const run = await get('run');
    if (!run) return null;
    const next = await fn(run);
    if (next) await put('run', next);
    return next || run;
  });
  chain = p.catch(() => {});
  return p;
}

// Serialize writes to the sent-history map too.
let hchain = Promise.resolve();
function updateHistory(teamId, fn) {
  const key = `history:${teamId}`;
  const p = hchain.then(async () => {
    const h = (await get(key)) || {};
    fn(h);
    await put(key, h);
  });
  hchain = p.catch(() => {});
  return p;
}
const markHistory = (teamId, uid) => updateHistory(teamId, h => { h[uid] = Date.now(); });
const unmarkHistory = (teamId, uid, prev) => updateHistory(teamId, h => { if (prev) h[uid] = prev; else delete h[uid]; });

// ------------------------------------------------------------------ messaging
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg?.type?.startsWith('PULSE_') || sender.tab) return;
  handle(msg).then(
    r => sendResponse({ ok: true, ...(r || {}) }),
    e => sendResponse({ ok: false, error: prettyError(e?.message || String(e)) }),
  );
  return true;
});

async function handle(msg) {
  switch (msg.type) {
    case 'PULSE_START':
      return startRun(msg);
    case 'PULSE_PAUSE':
      await updateRun(r => r.status === 'running'
        ? { ...r, status: 'paused', pauseReason: 'Paused by you', nextAt: 0 } : null);
      disarm(); setBadge();
      return {};
    case 'PULSE_RESUME':
      return resumeRun(msg.tabId);
    case 'PULSE_STOP':
      await updateRun(r => ACTIVE.includes(r.status)
        ? { ...r, status: 'stopped', finishedAt: Date.now(), nextAt: 0, current: null } : null);
      disarm(); setBadge();
      return {};
    case 'PULSE_CLEAR': {
      const r = await get('run');
      if (r && ACTIVE.includes(r.status)) throw new Error('Stop the campaign first');
      await L.remove('run');
      setBadge();
      return {};
    }
    case 'PULSE_TEST':
      return testSend(msg);
  }
  throw new Error('Unknown command');
}

// ------------------------------------------------------------------ guards
async function assertSlackTab(tabId) {
  let tab;
  try { tab = await chrome.tabs.get(tabId); } catch { tab = null; }
  if (!tab?.url || !isSlackClient(tab.url)) {
    throw new Error('Blocked: Pulse only runs from an app.slack.com tab.');
  }
  const ping = await ensureContent(tabId);
  if (ping?.stale) throw new Error('Pulse was updated. Reload the Slack tab (F5) and try again.');
  if (!ping?.session) throw new Error('No signed-in Slack session found in this tab.');
  return ping.session;
}

/** Find a usable Slack tab for this run's workspace, or null (run will be blocked). */
async function resolveTab(run) {
  try {
    const t = await chrome.tabs.get(run.tabId);
    if (t?.url && isSlackClient(t.url)) {
      const p = await ensureContent(t.id);
      if (!p?.stale && p?.session?.teamId === run.teamId) return t.id;
    }
  } catch { /* tab closed */ }
  const tabs = await chrome.tabs.query({ url: 'https://app.slack.com/*' });
  for (const t of tabs) {
    const p = await ensureContent(t.id);
    if (!p?.stale && p?.session?.teamId === run.teamId) {
      await updateRun(r => ({ ...r, tabId: t.id }));
      return t.id;
    }
  }
  return null;
}

// ------------------------------------------------------------------ test send
async function testSend({ tabId, text, sample, sender }) {
  const ses = await assertSlackTab(tabId);
  const out = renderMessage(text, sample, { sender });
  if (!out.trim()) throw new Error('Message is empty');
  const open = await slackApi(tabId, 'conversations.open', { users: ses.userId });
  await slackApi(tabId, 'chat.postMessage', { channel: open.channel.id, text: out });
  return {};
}

// ------------------------------------------------------------------ campaign
async function startRun({ tabId, teamId, teamName, recipients, text, mode, sender }) {
  const cur = await get('run');
  if (cur && ACTIVE.includes(cur.status)) throw new Error('A campaign is already active. Stop it first.');
  const ses = await assertSlackTab(tabId);
  if (ses.teamId !== teamId) throw new Error('The Slack tab switched workspaces. Reopen Pulse.');
  if (!String(text || '').trim()) throw new Error('Message is empty');

  // Never queue the same person twice within a campaign.
  const seen = new Set();
  recipients = (recipients || []).filter(u => u?.id && u.id !== ses.userId && !seen.has(u.id) && seen.add(u.id));
  if (!recipients.length) throw new Error('No recipients selected');

  const settings = { ...DEFAULT_SETTINGS, ...((await get('settings')) || {}) };
  const run = {
    id: Date.now(),
    status: 'running',
    teamId, teamName, tabId, recipients, text, sender,
    selfId: ses.userId,
    mode: mode === 'schedule' ? 'schedule' : 'now',
    settings,
    dryRun: !!settings.dryRun,
    index: 0,
    counts: { sent: 0, scheduled: 0, skipped: 0, failed: 0, dry: 0 },
    results: [],
    startedAt: Date.now(),
    nextAt: 0,
    current: null,
    pauseReason: null,
  };
  await put('run', run);
  arm(); setBadge(run);
  runLoop();
  return {};
}

async function resumeRun(tabId) {
  const run = await get('run');
  if (!run || run.status !== 'paused') return {};
  if (tabId) {
    const ses = await assertSlackTab(tabId);
    if (ses.teamId !== run.teamId) throw new Error(`Open the "${run.teamName}" workspace to resume.`);
  }
  await updateRun(r => ({ ...r, status: 'running', pauseReason: null, nextAt: 0, ...(tabId ? { tabId } : {}) }));
  arm(); setBadge();
  runLoop();
  return {};
}

let looping = false;
async function runLoop() {
  if (looping) return;
  looping = true;
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  try {
    while (true) {
      const run = await get('run');
      if (!run || run.status !== 'running') break;
      if (run.index >= run.recipients.length) { await finish(); break; }

      const wait = (run.nextAt || 0) - Date.now();
      if (wait > 0) { await sleep(Math.min(wait, 1000)); continue; }

      const tabId = await resolveTab(run);
      if (!tabId) {
        await pause('Blocked: the Slack tab was closed or left app.slack.com. Open Slack and press Resume.');
        break;
      }

      const daily = await getDaily();
      if (!run.dryRun && daily.count >= run.settings.dailyCap) {
        await pause(`Daily cap of ${run.settings.dailyCap} reached. Resume tomorrow or raise the cap.`);
        break;
      }

      const u = run.recipients[run.index];
      await updateRun(r => r.id === run.id ? { ...r, current: { id: u.id, name: u.real || u.first } } : null);

      let out;
      try {
        out = await processOne(run, u, tabId);
      } catch (e) {
        if (isFatal(e)) {
          await pause(/no_tab/.test(e.message)
            ? 'Lost connection to the Slack tab. Reload Slack and press Resume.'
            : 'Your Slack session expired. Sign in again and press Resume.');
          break;
        }
        out = { status: 'failed', reason: prettyError(e.message) };
      }

      if (out.status === 'sent' || out.status === 'scheduled') await bumpDaily();

      const s = run.settings;
      const delay =
        out.status === 'skipped' ? (out.apiUsed ? 1300 : 120)
        : out.status === 'failed' ? 3000
        : out.status === 'dry' || run.mode === 'schedule' ? rand(1500, 3000)
        : rand(s.delayMin * 1000, s.delayMax * 1000);

      const updated = await updateRun(r => {
        if (r.id !== run.id) return null;
        return {
          ...r,
          index: r.index + 1,
          counts: { ...r.counts, [out.status]: (r.counts[out.status] || 0) + 1 },
          results: [...r.results, {
            t: Date.now(), id: u.id, name: u.real || u.first, zone: u.zone, tag: u.tag, hue: u.hue,
            status: out.status, reason: out.reason || '', local: out.local || '',
          }],
          current: null,
          nextAt: Date.now() + delay,
        };
      });
      setBadge(updated);
    }
  } finally {
    clearInterval(keepAlive);
    looping = false;
  }
}

async function processOne(run, u, tabId) {
  const s = run.settings;
  const now = new Date();

  // 0. Excluded roles (admins, owners, pending invites, external, guests, title keywords).
  const excluded = excludedReason(u, s);
  if (excluded) return { status: 'skipped', reason: `Excluded: ${excluded}` };

  // 1. Local sent list: never message the same person twice.
  const hist = (await get(`history:${run.teamId}`)) || {};
  const prev = hist[u.id];
  if (prev) {
    if (s.neverTwice) return { status: 'skipped', reason: 'Already messaged before (never twice)' };
    if (s.skipRecentDays > 0 && Date.now() - prev < s.skipRecentDays * 864e5) {
      return { status: 'skipped', reason: 'Already messaged recently' };
    }
  }

  const w = wall(u.tz, u.tzOffset, now);
  const local = fmtClock(w);
  let at = now;

  if (run.mode === 'now') {
    if (s.workHoursOnly && !inWindow(w, s.workStart, s.workEnd)) {
      return { status: 'skipped', reason: `Outside work hours (${local} local)`, local };
    }
    if (s.workHoursOnly && s.skipWeekends && isWeekend(w)) {
      return { status: 'skipped', reason: `It's the weekend for them`, local };
    }
    if (s.onlyOnline) {
      const p = await slackApi(tabId, 'users.getPresence', { user: u.id });
      if (p.presence !== 'active') return { status: 'skipped', reason: 'Not online right now', local, apiUsed: true };
    }
    if (s.skipDnd) {
      try {
        const d = await slackApi(tabId, 'dnd.info', { user: u.id });
        const ts = Date.now() / 1000;
        const inDnd = d.snooze_enabled || (d.dnd_enabled && d.next_dnd_start_ts <= ts && ts < d.next_dnd_end_ts);
        if (inDnd) return { status: 'skipped', reason: 'Do Not Disturb is on', local, apiUsed: true };
      } catch (e) {
        if (isFatal(e)) throw e;
      }
    }
  } else {
    const ms = nextLocalTime(u.tz, u.tzOffset, s.scheduleTime, s.skipWeekends);
    if (!ms) return { status: 'failed', reason: 'Could not compute delivery time' };
    at = new Date(ms + Math.floor(Math.random() * (s.scheduleJitter || 0) * 60000));
  }

  const text = renderMessage(run.text, u, { sender: run.sender, at });
  if (!text.trim()) return { status: 'failed', reason: 'Message rendered empty' };
  if (run.dryRun) return { status: 'dry', reason: text.replace(/\s+/g, ' ').slice(0, 140), local };

  const open = await slackApi(tabId, 'conversations.open', { users: u.id });
  const channel = open.channel?.id;
  if (!channel) return { status: 'failed', reason: 'Could not open DM' };

  // 2. Slack itself: skip anyone you already DMed or already scheduled a DM for.
  if (s.checkSlackHistory) {
    const dup = await alreadyInSlack(tabId, channel, run.selfId);
    if (dup) {
      await markHistory(run.teamId, u.id);
      return { status: 'skipped', reason: dup, local, apiUsed: true };
    }
  }

  // 3. Reserve before sending, so an interruption can never cause a second send.
  await markHistory(run.teamId, u.id);
  try {
    if (run.mode === 'schedule') {
      await slackApi(tabId, 'chat.scheduleMessage', { channel, text, post_at: Math.floor(at.getTime() / 1000) });
      const aw = wall(u.tz, u.tzOffset, at);
      return { status: 'scheduled', reason: `Delivers ${DAYS_SHORT[aw.getUTCDay()]} ${fmtClock(aw)} their time`, local };
    }
    await slackApi(tabId, 'chat.postMessage', { channel, text });
    return { status: 'sent', reason: `Delivered at ${local} their time`, local };
  } catch (e) {
    // A definite API error means nothing was sent, so release the reservation.
    if (!isFatal(e)) await unmarkHistory(run.teamId, u.id, prev);
    throw e;
  }
}

async function alreadyInSlack(tabId, channel, selfId) {
  try {
    const h = await slackApi(tabId, 'conversations.history', { channel, limit: 100 });
    if ((h.messages || []).some(m => m.user === selfId)) return 'You already DMed them in Slack';
  } catch (e) { if (isFatal(e)) throw e; }
  try {
    const sc = await slackApi(tabId, 'chat.scheduledMessages.list', { channel, limit: 20 });
    if ((sc.scheduled_messages || []).some(m => !m.channel_id || m.channel_id === channel)) return 'A DM to them is already scheduled';
  } catch (e) { if (isFatal(e)) throw e; }
  return null;
}

async function pause(reason) {
  await updateRun(r => ({ ...r, status: 'paused', pauseReason: reason, nextAt: 0, current: null }));
  disarm(); setBadge();
  notify('Campaign paused', reason);
}

async function finish() {
  const run = await updateRun(r => ({ ...r, status: 'done', finishedAt: Date.now(), current: null, nextAt: 0 }));
  disarm(); setBadge(run);
  const c = run?.counts || {};
  const delivered = run?.dryRun ? `${c.dry || 0} previewed (dry run)` : `${(c.sent || 0) + (c.scheduled || 0)} delivered`;
  notify('Campaign complete', `${delivered} · ${c.skipped || 0} skipped · ${c.failed || 0} failed`);
}

// ------------------------------------------------------------------ counters
async function getDaily() {
  const d = (await get('daily')) || {};
  return d.date === todayKey() ? d : { date: todayKey(), count: 0 };
}
async function bumpDaily() {
  const d = await getDaily();
  await put('daily', { date: d.date, count: d.count + 1 });
}

// ------------------------------------------------------------------ chrome glue
function arm() { chrome.alarms.create('pulse-watchdog', { periodInMinutes: 1 }); }
function disarm() { chrome.alarms.clear('pulse-watchdog'); }

chrome.alarms.onAlarm.addListener(async a => {
  if (a.name !== 'pulse-watchdog') return;
  const run = await get('run');
  if (run?.status === 'running') runLoop();
  else disarm();
});

chrome.runtime.onStartup.addListener(async () => {
  const run = await get('run');
  if (run?.status === 'running') {
    await put('run', { ...run, status: 'paused', pauseReason: 'Browser restarted. Press Resume to continue.', nextAt: 0, current: null });
  }
  setBadge();
});

chrome.runtime.onInstalled.addListener(async () => {
  const s = await get('settings');
  await put('settings', { ...DEFAULT_SETTINGS, ...(s || {}) });
  // A sync interrupted by an extension reload must not stay "loading" forever.
  const job = await get('loadJob');
  if (job?.status === 'loading') await put('loadJob', { ...job, status: 'error', error: 'Interrupted, press Sync again' });
  setBadge();
});

async function setBadge(run) {
  run = run || (await get('run'));
  if (!run) { chrome.action.setBadgeText({ text: '' }); return; }
  const c = run.counts || {};
  const done = (c.sent || 0) + (c.scheduled || 0) + (c.dry || 0);
  const map = {
    running: ['#8b5cf6', String(done)],
    paused: ['#f59e0b', 'II'],
    done: ['#10b981', '✓'],
    stopped: ['#64748b', '■'],
  };
  const [color, text] = map[run.status] || ['#64748b', ''];
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text });
}

function notify(title, message) {
  try {
    chrome.notifications.create('', { type: 'basic', iconUrl: 'icons/icon128.png', title: `Pulse · ${title}`, message, priority: 0 });
  } catch { /* notifications unavailable */ }
}
