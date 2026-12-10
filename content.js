// Pulse content script — runs only on app.slack.com.
// Reads the signed-in workspace session, proxies Slack Web API calls for the
// extension, and syncs the member directory. The token never leaves this page.
(() => {
  // A fresh instance takes over on every injection (e.g. after the extension is
  // reloaded); older orphaned instances stop answering.
  const ME = Math.random().toString(36).slice(2);
  window.__pulseActive = ME;
  const live = () => window.__pulseActive === ME && !!chrome.runtime?.id;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ------------------------------------------------------------ session
  function readConfig() {
    try { return JSON.parse(localStorage.getItem('localConfig_v2') || 'null'); }
    catch { return null; }
  }

  function scanToken() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const v = localStorage.getItem(localStorage.key(i)) || '';
        const m = v.match(/xoxc-[a-zA-Z0-9-]{20,}/);
        if (m) return m[0];
      }
    } catch { /* ignore */ }
    return null;
  }

  function session() {
    const cfg = readConfig();
    const teams = cfg?.teams || {};
    const ids = Object.keys(teams);
    const m = location.pathname.match(/\/client\/([A-Z0-9]+)/);
    const id = m && teams[m[1]] ? m[1]
      : cfg?.lastActiveTeamId && teams[cfg.lastActiveTeamId] ? cfg.lastActiveTeamId
      : ids[0];
    const t = id ? teams[id] : null;
    const token = t?.token || scanToken();
    if (!token) return null;
    return {
      teamId: id || (m ? m[1] : 'default'),
      teamName: t?.name || t?.domain || 'Slack',
      domain: t?.domain,
      url: t?.url || (t?.domain ? `https://${t.domain}.slack.com/` : null),
      enterpriseId: t?.enterprise_id || null,
      userId: t?.user_id,
      token,
    };
  }

  // ------------------------------------------------------------ api
  let goodBase = null;
  async function call(method, params) {
    if (location.hostname !== 'app.slack.com') throw new Error('no_session: not on app.slack.com');
    const s = session();
    if (!s) throw new Error('no_session');
    const bases = goodBase ? [goodBase] : [s.url, 'https://app.slack.com/'].filter(Boolean);
    let lastErr;
    for (const base of bases) {
      try {
        const fd = new FormData();
        fd.append('token', s.token);
        for (const [k, v] of Object.entries(params || {})) {
          if (v === undefined || v === null || v === '') continue;
          fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
        }
        const res = await fetch(`${base.replace(/\/?$/, '/')}api/${method}`, { method: 'POST', body: fd, credentials: 'include' });
        let data = null;
        try { data = await res.json(); } catch { /* non-JSON */ }
        if (!data && res.status === 404 && bases.length > 1) { lastErr = new Error('http_404'); continue; }
        goodBase = base;
        return { status: res.status, retryAfter: Number(res.headers.get('retry-after')) || 0, data };
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('network_error');
  }

  // ------------------------------------------------------------ member sync
  function human(m) {
    return m && !m.deleted && !m.is_bot && !m.is_app_user && m.id !== 'USLACKBOT' && !m.is_workflow_bot;
  }

  function slim(m, s) {
    const p = m.profile || {};
    const real = (p.real_name || m.real_name || '').trim();
    const parts = real.split(/\s+/).filter(Boolean);
    const first = (p.first_name || '').trim() || parts[0] || (p.display_name || '').trim() || m.name || '';
    const last = (p.last_name || '').trim() || (parts.length > 1 ? parts.slice(1).join(' ') : '');
    return {
      id: m.id,
      username: m.name || '',
      first, last,
      real: real || [first, last].filter(Boolean).join(' '),
      display: (p.display_name || '').trim(),
      title: (p.title || '').trim(),
      email: p.email || '',
      avatar: p.image_72 || p.image_48 || '',
      tz: m.tz || '',
      tzOffset: m.tz_offset ?? 0,
      guest: !!(m.is_restricted || m.is_ultra_restricted),
      admin: !!(m.is_admin || m.is_owner || m.is_primary_owner),
      owner: !!(m.is_owner || m.is_primary_owner),
      invited: !!m.is_invited_user,
      external: !!(m.is_stranger || (s && !s.enterpriseId && m.team_id && m.team_id !== s.teamId)),
    };
  }

  let job = {};
  async function setJob(patch) {
    job = { ...job, ...patch, updatedAt: Date.now() };
    await chrome.storage.local.set({ loadJob: job });
  }

  async function apiWithRetry(method, params) {
    for (let a = 0; a < 7; a++) {
      const r = await call(method, params);
      if (r.status === 429 || r.data?.error === 'ratelimited') {
        const secs = r.retryAfter || Math.min(60, 5 * (a + 1));
        await setJob({ note: `Slack rate limit, waiting ${secs}s` });
        await sleep(secs * 1000 + 300);
        continue;
      }
      if (!r.data) throw new Error(`HTTP ${r.status}`);
      if (!r.data.ok) throw new Error(r.data.error || 'unknown_error');
      return r.data;
    }
    throw new Error('ratelimited');
  }

  async function viaUsersList(s, push) {
    let cursor = '';
    do {
      const d = await apiWithRetry('users.list', {
        limit: 200, cursor, team_id: s.enterpriseId ? s.teamId : undefined,
      });
      push(d.members || []);
      cursor = d.response_metadata?.next_cursor || '';
      await setJob({ note: '' });
      if (cursor) await sleep(800);
    } while (cursor);
  }

  async function viaEdge(s, push) {
    let marker = '';
    for (let page = 0; page < 500; page++) {
      const res = await fetch(`https://edgeapi.slack.com/cache/${s.enterpriseId || s.teamId}/users/list?_x_app_name=client`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          token: s.token, count: 100, present_first: false,
          filter: 'everyone AND NOT bots AND NOT apps',
          ...(marker ? { marker } : {}),
        }),
      });
      if (res.status === 429) { await sleep(8000); page--; continue; }
      const d = await res.json().catch(() => null);
      if (!d?.ok) throw new Error(`directory: ${d?.error || `HTTP ${res.status}`}`);
      push(d.results || []);
      marker = d.next_marker || '';
      if (!marker) break;
      await sleep(500);
    }
  }

  let syncing = null;
  function syncMembers() {
    if (syncing) return syncing;
    syncing = (async () => {
      const s = session();
      if (!s) throw new Error('No signed-in Slack session found in this tab');
      job = {};
      await setJob({ status: 'loading', count: 0, startedAt: Date.now(), teamId: s.teamId, note: '' });

      const byId = new Map();
      let self = null;
      const push = members => {
        for (const m of members) {
          if (!m?.id) continue;
          if (m.id === s.userId) { self = slim(m, s); continue; }
          if (human(m)) byId.set(m.id, slim(m, s));
        }
        setJob({ count: byId.size });
      };

      let warning = null;
      try {
        await viaUsersList(s, push);
      } catch (e1) {
        // users.list is restricted on some workspaces: fall back to Slack's member directory.
        const partialCount = byId.size;
        await setJob({ note: 'Trying member directory…' });
        try {
          await viaEdge(s, push);
        } catch (e2) {
          if (!byId.size) throw new Error(`${e1.message} (directory fallback: ${e2.message})`);
          warning = `Partial sync (${partialCount} loaded): ${e1.message}`;
        }
      }

      const users = [...byId.values()];
      await chrome.storage.local.set({
        [`users:${s.teamId}`]: { v: 2, fetchedAt: Date.now(), users, self, partial: !!warning },
      });
      await setJob({ status: 'done', count: users.length, warning, note: '', at: Date.now() });
    })()
      .catch(e => setJob({ status: 'error', error: String(e?.message || e), note: '' }))
      .finally(() => { syncing = null; });
    return syncing;
  }

  // ------------------------------------------------------------ messaging
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!live() || sender.id !== chrome.runtime.id) return;
    if (msg?.type === 'PULSE_PING') {
      const s = session();
      sendResponse({
        ok: true,
        proto: 3,
        url: location.href,
        syncing: !!syncing,
        session: s ? { teamId: s.teamId, teamName: s.teamName, domain: s.domain, userId: s.userId } : null,
      });
      return;
    }
    if (msg?.type === 'PULSE_API') {
      call(msg.method, msg.params).then(sendResponse, e => sendResponse({ error: String(e?.message || e) }));
      return true;
    }
    if (msg?.type === 'PULSE_SYNC') {
      syncMembers();
      sendResponse({ ok: true });
    }
  });
})();
