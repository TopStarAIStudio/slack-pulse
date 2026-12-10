// Slack Web API bridge. All calls are proxied through the content script running
// inside the user's app.slack.com tab, so requests use the signed-in session and
// the session token never leaves the Slack page.

const sleep = ms => new Promise(r => setTimeout(r, ms));

const FATAL = ['invalid_auth', 'not_authed', 'account_inactive', 'token_revoked', 'token_expired', 'no_session', 'no_tab'];

export function isFatal(err) {
  const m = String(err?.message || err);
  return FATAL.some(f => m.includes(f));
}

export async function pingTab(tabId) {
  try { return await chrome.tabs.sendMessage(tabId, { type: 'PULSE_PING' }); }
  catch { return null; }
}

// Bump when the content-script message protocol changes.
export const PROTO = 3;

/**
 * Ping the content script; inject it if the tab has none (e.g. opened before install).
 * If an OLD version is still live in the tab, never inject next to it (two copies
 * could double-send). Report it as `stale` so the user reloads the tab instead.
 */
export async function ensureContent(tabId) {
  let r = await pingTab(tabId);
  if (r?.ok) return r.proto === PROTO ? r : { ...r, stale: true };
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  } catch {
    return null;
  }
  await sleep(120);
  r = await pingTab(tabId);
  if (r?.ok && r.proto !== PROTO) return { ...r, stale: true };
  return r;
}

export async function slackApi(tabId, method, params = {}, retries = 4) {
  let wait = 3000;
  for (let i = 0; i <= retries; i++) {
    let res;
    try {
      res = await chrome.tabs.sendMessage(tabId, { type: 'PULSE_API', method, params });
    } catch (e) {
      throw new Error(`no_tab: ${e.message}`);
    }
    if (!res) throw new Error('no_tab: Slack tab did not respond');
    if (res.error) {
      if (i < retries && /Failed to fetch|NetworkError|network/i.test(res.error)) {
        await sleep(wait); wait *= 2; continue;
      }
      throw new Error(res.error);
    }
    const d = res.data;
    if (res.status === 429 || d?.error === 'ratelimited') {
      await sleep((res.retryAfter ? res.retryAfter * 1000 : wait) + 250);
      wait = Math.min(wait * 2, 60000);
      continue;
    }
    if (!d) throw new Error(`http_${res.status}`);
    if (!d.ok) throw new Error(d.error || 'unknown_error');
    return d;
  }
  throw new Error('ratelimited');
}

const PRETTY = {
  ratelimited: 'Rate limited by Slack',
  cannot_dm_bot: 'Cannot DM a bot',
  user_disabled: 'User is deactivated',
  user_not_found: 'User not found',
  user_not_visible: 'User not visible to you',
  restricted_action: 'Workspace policy blocks this DM',
  msg_too_long: 'Message is too long',
  channel_not_found: 'DM channel not found',
  is_archived: 'Conversation archived',
  time_in_past: 'Schedule time is in the past',
  time_too_far: 'Schedule time too far ahead',
  invalid_time: 'Invalid schedule time',
  restricted_too_many: 'Too many scheduled messages',
  no_text: 'Message is empty',
  missing_scope: 'Session lacks permission for this action',
};

export function prettyError(code) {
  const c = String(code || '');
  return PRETTY[c] || c.replace(/^no_tab: /, '').replace(/_/g, ' ');
}
