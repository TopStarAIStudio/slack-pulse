// Shared helpers used by the popup and the background service worker.

// ================================================================ regions & zones
export const REGIONS = [
  { id: 'US', name: 'United States', short: 'US', flag: '🇺🇸' },
  { id: 'CA', name: 'Canada', short: 'Canada', flag: '🇨🇦' },
  { id: 'OT', name: 'Other countries', short: 'Other', flag: '🌍' },
];

export const US_ZONES = [
  { id: 'ET', name: 'Eastern',  iana: 'America/New_York',    hue: '#8b7bff' },
  { id: 'CT', name: 'Central',  iana: 'America/Chicago',     hue: '#4cc9f0' },
  { id: 'MT', name: 'Mountain', iana: 'America/Denver',      hue: '#34d399' },
  { id: 'AZ', name: 'Arizona',  iana: 'America/Phoenix',     hue: '#fbbf24' },
  { id: 'PT', name: 'Pacific',  iana: 'America/Los_Angeles', hue: '#fb7185' },
  { id: 'AK', name: 'Alaska',   iana: 'America/Anchorage',   hue: '#c084fc' },
  { id: 'HI', name: 'Hawaii',   iana: 'Pacific/Honolulu',    hue: '#fb923c' },
];

export const CA_ZONES = [
  { id: 'NT', name: 'Newfoundland', iana: 'America/St_Johns',  hue: '#f472b6' },
  { id: 'AT', name: 'Atlantic',     iana: 'America/Halifax',   hue: '#60a5fa' },
  { id: 'ET', name: 'Eastern',      iana: 'America/Toronto',   hue: '#8b7bff' },
  { id: 'CT', name: 'Central',      iana: 'America/Winnipeg',  hue: '#4cc9f0' },
  { id: 'SK', name: 'Saskatchewan', iana: 'America/Regina',    hue: '#a3e635' },
  { id: 'MT', name: 'Mountain',     iana: 'America/Edmonton',  hue: '#34d399' },
  { id: 'PT', name: 'Pacific',      iana: 'America/Vancouver', hue: '#fb7185' },
];

const US_TZ = {
  'America/New_York': 'ET', 'America/Detroit': 'ET', 'America/Fort_Wayne': 'ET', 'America/Indianapolis': 'ET',
  'America/Louisville': 'ET', 'US/Eastern': 'ET', 'US/Michigan': 'ET', 'US/East-Indiana': 'ET', 'EST5EDT': 'ET', 'EST': 'ET',
  'America/Chicago': 'CT', 'America/Menominee': 'CT', 'America/Indiana/Knox': 'CT', 'America/Indiana/Tell_City': 'CT',
  'America/Knox_IN': 'CT', 'US/Central': 'CT', 'US/Indiana-Starke': 'CT', 'CST6CDT': 'CT',
  'America/Denver': 'MT', 'America/Boise': 'MT', 'America/Shiprock': 'MT', 'US/Mountain': 'MT', 'MST7MDT': 'MT', 'Navajo': 'MT',
  'America/Phoenix': 'AZ', 'US/Arizona': 'AZ', 'MST': 'AZ',
  'America/Los_Angeles': 'PT', 'US/Pacific': 'PT', 'PST8PDT': 'PT',
  'America/Anchorage': 'AK', 'America/Juneau': 'AK', 'America/Sitka': 'AK', 'America/Yakutat': 'AK',
  'America/Nome': 'AK', 'America/Metlakatla': 'AK', 'US/Alaska': 'AK',
  'Pacific/Honolulu': 'HI', 'America/Adak': 'HI', 'America/Atka': 'HI', 'US/Hawaii': 'HI', 'US/Aleutian': 'HI',
  'HST': 'HI', 'Pacific/Johnston': 'HI',
};

const CA_TZ = {
  'America/St_Johns': 'NT', 'Canada/Newfoundland': 'NT',
  'America/Halifax': 'AT', 'America/Glace_Bay': 'AT', 'America/Moncton': 'AT', 'America/Goose_Bay': 'AT', 'Canada/Atlantic': 'AT',
  'America/Toronto': 'ET', 'America/Montreal': 'ET', 'America/Nipigon': 'ET', 'America/Thunder_Bay': 'ET',
  'America/Iqaluit': 'ET', 'America/Pangnirtung': 'ET', 'America/Atikokan': 'ET', 'America/Coral_Harbour': 'ET', 'Canada/Eastern': 'ET',
  'America/Winnipeg': 'CT', 'America/Rainy_River': 'CT', 'America/Rankin_Inlet': 'CT', 'America/Resolute': 'CT', 'Canada/Central': 'CT',
  'America/Regina': 'SK', 'America/Swift_Current': 'SK', 'Canada/Saskatchewan': 'SK',
  'America/Edmonton': 'MT', 'America/Yellowknife': 'MT', 'America/Cambridge_Bay': 'MT', 'America/Inuvik': 'MT',
  'America/Creston': 'MT', 'America/Dawson_Creek': 'MT', 'America/Fort_Nelson': 'MT', 'America/Whitehorse': 'MT',
  'America/Dawson': 'MT', 'Canada/Mountain': 'MT', 'Canada/Yukon': 'MT',
  'America/Vancouver': 'PT', 'Canada/Pacific': 'PT',
};

// IANA zone → ISO country for everything outside the US and Canada.
const TZ_COUNTRY = {};
`MX:America/Mexico_City,America/Cancun,America/Merida,America/Monterrey,America/Matamoros,America/Chihuahua,America/Ciudad_Juarez,America/Ojinaga,America/Mazatlan,America/Bahia_Banderas,America/Hermosillo,America/Tijuana,America/Ensenada,Mexico/General,Mexico/BajaNorte
|BR:America/Sao_Paulo,America/Bahia,America/Fortaleza,America/Recife,America/Belem,America/Maceio,America/Araguaina,America/Manaus,America/Cuiaba,America/Campo_Grande,America/Porto_Velho,America/Boa_Vista,America/Rio_Branco,America/Eirunepe,America/Noronha,America/Santarem,Brazil/East
|CL:America/Santiago,America/Punta_Arenas,Pacific/Easter|CO:America/Bogota|PE:America/Lima|VE:America/Caracas|EC:America/Guayaquil,Pacific/Galapagos
|UY:America/Montevideo|PY:America/Asuncion|BO:America/La_Paz|CR:America/Costa_Rica|PA:America/Panama|GT:America/Guatemala|SV:America/El_Salvador
|HN:America/Tegucigalpa|NI:America/Managua|BZ:America/Belize|DO:America/Santo_Domingo|PR:America/Puerto_Rico|JM:America/Jamaica|CU:America/Havana
|TT:America/Port_of_Spain|BS:America/Nassau|BB:America/Barbados|HT:America/Port-au-Prince|GL:America/Nuuk,America/Godthab|BM:Atlantic/Bermuda
|GB:Europe/London,Europe/Belfast,Europe/Guernsey,Europe/Jersey,Europe/Isle_of_Man,GB|IE:Europe/Dublin,Eire|PT:Europe/Lisbon,Atlantic/Azores,Atlantic/Madeira,Portugal
|ES:Europe/Madrid,Atlantic/Canary,Africa/Ceuta|FR:Europe/Paris|BE:Europe/Brussels|NL:Europe/Amsterdam|LU:Europe/Luxembourg|DE:Europe/Berlin,Europe/Busingen
|CH:Europe/Zurich|AT:Europe/Vienna|IT:Europe/Rome|MT:Europe/Malta|DK:Europe/Copenhagen|NO:Europe/Oslo|SE:Europe/Stockholm|FI:Europe/Helsinki
|PL:Europe/Warsaw,Poland|CZ:Europe/Prague|SK:Europe/Bratislava|HU:Europe/Budapest|RO:Europe/Bucharest|BG:Europe/Sofia|GR:Europe/Athens
|HR:Europe/Zagreb|SI:Europe/Ljubljana|RS:Europe/Belgrade|BA:Europe/Sarajevo|ME:Europe/Podgorica|MK:Europe/Skopje|AL:Europe/Tirane|MD:Europe/Chisinau
|UA:Europe/Kiev,Europe/Kyiv,Europe/Uzhgorod,Europe/Zaporozhye,Europe/Simferopol|BY:Europe/Minsk|LT:Europe/Vilnius|LV:Europe/Riga|EE:Europe/Tallinn
|IS:Atlantic/Reykjavik,Iceland|TR:Europe/Istanbul,Asia/Istanbul,Turkey|CY:Asia/Nicosia,Europe/Nicosia,Asia/Famagusta
|RU:Europe/Moscow,Europe/Kaliningrad,Europe/Samara,Europe/Volgograd,Europe/Saratov,Europe/Ulyanovsk,Europe/Astrakhan,Europe/Kirov,Asia/Yekaterinburg,Asia/Omsk,Asia/Novosibirsk,Asia/Barnaul,Asia/Tomsk,Asia/Novokuznetsk,Asia/Krasnoyarsk,Asia/Irkutsk,Asia/Chita,Asia/Yakutsk,Asia/Vladivostok,Asia/Sakhalin,Asia/Magadan,Asia/Kamchatka,W-SU
|IL:Asia/Jerusalem,Asia/Tel_Aviv,Israel|PS:Asia/Gaza,Asia/Hebron|AE:Asia/Dubai|SA:Asia/Riyadh|QA:Asia/Qatar|KW:Asia/Kuwait|BH:Asia/Bahrain|OM:Asia/Muscat
|JO:Asia/Amman|LB:Asia/Beirut|SY:Asia/Damascus|IR:Asia/Tehran,Iran|IQ:Asia/Baghdad|GE:Asia/Tbilisi|AM:Asia/Yerevan|AZ:Asia/Baku
|PK:Asia/Karachi|IN:Asia/Kolkata,Asia/Calcutta|LK:Asia/Colombo|NP:Asia/Kathmandu,Asia/Katmandu|BD:Asia/Dhaka,Asia/Dacca|MM:Asia/Yangon,Asia/Rangoon
|AF:Asia/Kabul|KZ:Asia/Almaty,Asia/Qostanay,Asia/Aqtobe,Asia/Aqtau,Asia/Atyrau,Asia/Oral,Asia/Qyzylorda|UZ:Asia/Tashkent,Asia/Samarkand|KG:Asia/Bishkek
|TH:Asia/Bangkok|VN:Asia/Ho_Chi_Minh,Asia/Saigon|KH:Asia/Phnom_Penh|LA:Asia/Vientiane|MY:Asia/Kuala_Lumpur,Asia/Kuching|SG:Asia/Singapore,Singapore
|ID:Asia/Jakarta,Asia/Makassar,Asia/Jayapura,Asia/Pontianak|PH:Asia/Manila|CN:Asia/Shanghai,Asia/Chongqing,Asia/Chungking,Asia/Harbin,Asia/Urumqi,PRC
|HK:Asia/Hong_Kong,Hongkong|MO:Asia/Macau|TW:Asia/Taipei,ROC|KR:Asia/Seoul,ROK|JP:Asia/Tokyo,Japan|MN:Asia/Ulaanbaatar
|NZ:Pacific/Auckland,Pacific/Chatham,NZ|FJ:Pacific/Fiji|GU:Pacific/Guam|PG:Pacific/Port_Moresby
|ZA:Africa/Johannesburg|NG:Africa/Lagos|KE:Africa/Nairobi|EG:Africa/Cairo,Egypt|MA:Africa/Casablanca|GH:Africa/Accra|ET:Africa/Addis_Ababa
|TZ:Africa/Dar_es_Salaam|UG:Africa/Kampala|RW:Africa/Kigali|TN:Africa/Tunis|DZ:Africa/Algiers|SN:Africa/Dakar|CI:Africa/Abidjan|CM:Africa/Douala
|ZW:Africa/Harare|ZM:Africa/Lusaka|MZ:Africa/Maputo|AO:Africa/Luanda|MU:Indian/Mauritius|MV:Indian/Maldives`
  .replace(/\s+/g, '').split('|').forEach(chunk => {
    const [cc, list] = chunk.split(':');
    list.split(',').forEach(z => { TZ_COUNTRY[z] = cc; });
  });

function countryOf(tz) {
  if (TZ_COUNTRY[tz]) return TZ_COUNTRY[tz];
  if (tz.startsWith('America/Argentina/') || tz === 'America/Buenos_Aires') return 'AR';
  if (tz.startsWith('Australia/')) return 'AU';
  if (/^(Etc\/|UTC$|GMT|UCT$|Universal$|Zulu$|Greenwich$)/.test(tz)) return 'UTC';
  return null;
}

let regionNames;
function countryName(cc) {
  if (cc === 'UTC') return 'UTC / GMT';
  try {
    regionNames ||= new Intl.DisplayNames(['en'], { type: 'region' });
    return regionNames.of(cc) || cc;
  } catch { return cc; }
}

export function flagOf(cc) {
  if (!/^[A-Z]{2}$/.test(cc || '')) return '🌐';
  return String.fromCodePoint(...[...cc].map(c => 0x1f1e6 + c.charCodeAt(0) - 65));
}

const PALETTE = ['#8b7bff', '#4cc9f0', '#34d399', '#fbbf24', '#fb7185', '#c084fc', '#fb923c', '#60a5fa', '#a3e635', '#f472b6', '#2dd4bf', '#e879f9'];
const memo = new Map();

/**
 * Classify an IANA timezone into a selectable group:
 *   US zones  → key "US-ET" …    Canada zones → key "CA-PT" …
 *   others    → key "C-GB" (by country) or "TZ-<iana>" when the country is unknown.
 */
export function classify(tz) {
  tz = tz || '';
  if (memo.has(tz)) return memo.get(tz);
  let r;
  const us = US_TZ[tz] || (tz.startsWith('America/Indiana/') || tz.startsWith('America/Kentucky/') ? 'ET'
    : tz.startsWith('America/North_Dakota/') ? 'CT' : null);
  const ca = CA_TZ[tz];
  if (us) {
    const i = US_ZONES.findIndex(z => z.id === us), z = US_ZONES[i];
    r = { key: `US-${us}`, region: 'US', code: us, name: z.name, label: `US ${z.name}`, tag: us, flag: '🇺🇸', hue: z.hue, iana: z.iana, order: i };
  } else if (ca) {
    const i = CA_ZONES.findIndex(z => z.id === ca), z = CA_ZONES[i];
    r = { key: `CA-${ca}`, region: 'CA', code: ca, name: z.name, label: `Canada ${z.name}`, tag: ca, flag: '🇨🇦', hue: z.hue, iana: z.iana, order: 20 + i };
  } else if (!tz) {
    r = { key: 'X-none', region: 'OT', code: '—', name: 'No timezone', label: 'No timezone set', tag: '—', flag: '🏳️', hue: '#94a3b8', iana: 'UTC', order: 999 };
  } else {
    const cc = countryOf(tz);
    if (cc) {
      const name = countryName(cc);
      r = { key: `C-${cc}`, region: 'OT', code: cc, name, label: name, tag: cc, flag: cc === 'UTC' ? '🌐' : flagOf(cc), hue: PALETTE[hashStr(cc) % PALETTE.length], iana: tz, order: 100 };
    } else {
      const city = tz.split('/').pop().replace(/_/g, ' ');
      r = { key: `TZ-${tz}`, region: 'OT', code: city.slice(0, 3).toUpperCase(), name: city, label: `${city} (${tz})`, tag: city.slice(0, 3).toUpperCase(), flag: '🌐', hue: PALETTE[hashStr(tz) % PALETTE.length], iana: tz, order: 100 };
    }
  }
  memo.set(tz, r);
  return r;
}

/** Preset groups for a fixed region (US / CA). */
export function presetGroups(region) {
  const list = region === 'US' ? US_ZONES : region === 'CA' ? CA_ZONES : [];
  return list.map(z => classify(z.iana));
}

// ================================================================ time
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Offset (minutes east of UTC) of `tz` at `date`. Falls back to Slack's tz_offset (seconds). */
export function tzOffsetMin(tz, date = new Date(), fallbackSec = 0) {
  try {
    if (!tz) throw 0;
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const p = {};
    for (const x of dtf.formatToParts(date)) p[x.type] = x.value;
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return Math.round((asUTC - Math.floor(date.getTime() / 1000) * 1000) / 60000);
  } catch {
    return Math.round((fallbackSec || 0) / 60);
  }
}

/** A Date whose UTC fields equal the wall-clock time in `tz`. */
export function wall(tz, fallbackSec, date = new Date()) {
  return new Date(date.getTime() + tzOffsetMin(tz, date, fallbackSec) * 60000);
}

export function fmtClock(w) {
  let h = w.getUTCHours();
  const m = w.getUTCMinutes();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
}

export function parseHM(s) {
  const [h, m] = String(s || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function inWindow(w, start, end) {
  const mins = w.getUTCHours() * 60 + w.getUTCMinutes();
  const a = parseHM(start), b = parseHM(end);
  return a <= b ? mins >= a && mins < b : mins >= a || mins < b;
}

export function isWeekend(w) {
  const d = w.getUTCDay();
  return d === 0 || d === 6;
}

/** Next UTC ms when it is `hm` (HH:MM) local time in `tz`, at least 90s from now. */
export function nextLocalTime(tz, fallbackSec, hm, skipWeekends, now = Date.now()) {
  const off = tzOffsetMin(tz, new Date(now), fallbackSec);
  const w = new Date(now + off * 60000);
  const t = parseHM(hm);
  for (let d = 0; d < 10; d++) {
    const wallTarget = Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate() + d, Math.floor(t / 60), t % 60);
    let utc = wallTarget - off * 60000;
    utc = wallTarget - tzOffsetMin(tz, new Date(utc), fallbackSec) * 60000; // DST-correct
    if (utc < now + 90_000) continue;
    const dow = new Date(wallTarget).getUTCDay();
    if (skipWeekends && (dow === 0 || dow === 6)) continue;
    return utc;
  }
  return null;
}

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function timeAgo(ts) {
  const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

export function fmtDuration(sec) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return `${sec}s`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function fmtIn(ms) {
  const sec = Math.max(0, ms / 1000);
  if (sec < 3600) return `in ${fmtDuration(sec)}`;
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  if (h < 48) return `in ${h}h ${m}m`;
  return `in ${Math.round(h / 24)} days`;
}

// ================================================================ exclusions
const titleRxCache = new Map();
function titleRegexes(list) {
  if (titleRxCache.has(list)) return titleRxCache.get(list);
  const rx = String(list || '').split(',').map(k => k.trim()).filter(Boolean).map(k => ({
    k,
    re: new RegExp(`(^|[^a-z0-9])${k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i'),
  }));
  titleRxCache.set(list, rx);
  return rx;
}

/** Why this person must never be messaged under the current settings, or null. */
export function excludedReason(u, s) {
  if (s.excludeAdmins && (u.admin || u.owner)) return u.owner ? 'Workspace owner' : 'Workspace admin';
  if (s.excludeInvited && u.invited) return 'Pending invitation';
  if (s.excludeExternal && u.external) return 'External (Slack Connect) user';
  if (s.excludeGuests && u.guest) return 'Guest account';
  if (u.title) {
    const hit = titleRegexes(s.excludeTitles).find(x => x.re.test(u.title));
    if (hit) return `Title matches “${hit.k}”`;
  }
  return null;
}

// ================================================================ templating
export const DEMO_USER = {
  id: 'UDEMO', username: 'jordan', first: 'Jordan', last: 'Rivera', real: 'Jordan Rivera', display: 'jordan',
  title: 'Product Designer', email: '', avatar: '', tz: 'America/Chicago', tzOffset: -21600, guest: false,
};

export const VARIABLES = [
  ['firstName', 'First name'],
  ['lastName', 'Last name'],
  ['fullName', 'Full name'],
  ['displayName', 'Display name'],
  ['title', 'Job title'],
  ['greeting', 'Good morning/afternoon/evening'],
  ['localTime', 'Their local time'],
  ['dayOfWeek', 'Their weekday'],
  ['zone', 'Their timezone name'],
  ['country', 'Their country'],
  ['city', 'Their timezone city'],
  ['myFirstName', 'Your first name'],
];

export function userVars(u, { at = new Date(), sender } = {}) {
  const w = wall(u.tz, u.tzOffset, at);
  const h = w.getUTCHours();
  const c = classify(u.tz);
  const greeting = h >= 4 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening';
  return {
    firstName: u.first,
    lastName: u.last,
    fullName: [u.first, u.last].filter(Boolean).join(' ') || u.real,
    displayName: u.display || u.first,
    title: u.title,
    greeting,
    localTime: fmtClock(w),
    dayOfWeek: DAYS[w.getUTCDay()],
    zone: c.region === 'OT' ? (c.key.startsWith('C-') ? `${c.name} time` : '') : `${c.name} Time`,
    country: c.region === 'US' ? 'the US' : c.region === 'CA' ? 'Canada' : c.key.startsWith('C-') && c.code !== 'UTC' ? c.name : '',
    city: u.tz ? u.tz.split('/').pop().replace(/_/g, ' ') : '',
    myFirstName: sender?.first || '',
    myFullName: sender ? [sender.first, sender.last].filter(Boolean).join(' ') : '',
  };
}

/** Spintax: {Hi|Hey|Hello} → one option. Supports nesting. */
export function spin(text, rnd = Math.random) {
  let prev, guard = 0;
  do {
    prev = text;
    text = text.replace(/\{([^{}]*\|[^{}]*)\}/g, (_, g) => {
      const o = g.split('|');
      return o[Math.floor(rnd() * o.length)];
    });
  } while (text !== prev && ++guard < 10);
  return text;
}

/** Render {variables}, {variable:fallback} and {spin|tax}. */
export function renderMessage(tpl, u, opts = {}) {
  const v = userVars(u, opts);
  const lower = Object.fromEntries(Object.entries(v).map(([k, x]) => [k.toLowerCase(), x]));
  const out = String(tpl || '').replace(/\{\s*([a-zA-Z]+)\s*(?::([^{}|]*))?\}/g, (m, k, fb) => {
    const key = k.toLowerCase();
    if (!(key in lower)) return m;
    const val = String(lower[key] || '').trim();
    return val || (fb ?? '').trim();
  });
  return spin(out, opts.rnd || Math.random);
}

export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ================================================================ html
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const EMOJI = {
  wave: '👋', smile: '😄', slightly_smiling_face: '🙂', blush: '😊', grin: '😁', joy: '😂', wink: '😉',
  rocket: '🚀', tada: '🎉', sparkles: '✨', fire: '🔥', coffee: '☕', sunny: '☀️', pray: '🙏', raised_hands: '🙌',
  '+1': '👍', thumbsup: '👍', heart: '❤️', eyes: '👀', white_check_mark: '✅', star: '⭐', star2: '🌟',
  calendar: '📅', point_right: '👉', handshake: '🤝', bulb: '💡', muscle: '💪', clap: '👏', partying_face: '🥳',
  zap: '⚡', gift: '🎁', memo: '📝', bell: '🔔', earth_americas: '🌎', sunrise: '🌅', crescent_moon: '🌙',
};

/** Light Slack mrkdwn → HTML for the preview bubble. */
export function mrkdwnToHtml(t) {
  let s = escapeHtml(t);
  s = s.replace(/```([\s\S]*?)```/g, '<pre>$1</pre>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/(^|[\s(>])\*([^*\n]+)\*(?=[\s).,!?:;<]|$)/g, '$1<b>$2</b>')
    .replace(/(^|[\s(>])_([^_\n]+)_(?=[\s).,!?:;<]|$)/g, '$1<i>$2</i>')
    .replace(/(^|[\s(>])~([^~\n]+)~(?=[\s).,!?:;<]|$)/g, '$1<s>$2</s>')
    .replace(/^&gt; ?(.*)$/gm, '<q>$1</q>')
    .replace(/&lt;(https?:\/\/[^|&\s]+)\|([^&]+)&gt;/g, '<a>$2</a>')
    .replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a>$2</a>')
    .replace(/:([a-z0-9_+\-]+):/g, (m, k) => EMOJI[k] || m)
    .replace(/\n/g, '<br>');
  return s;
}

export function toCSV(rows) {
  return rows.map(r => r.map(c => {
    const s = String(c ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');
}

// ================================================================ url guard
export function isSlackUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'slack.com' || u.hostname.endsWith('.slack.com'));
  } catch { return false; }
}

export function isSlackClient(url) {
  try { return new URL(url).hostname === 'app.slack.com'; } catch { return false; }
}

// ================================================================ defaults
export const DEFAULT_SETTINGS = {
  mode: 'now',              // 'now' | 'schedule'
  onlyOnline: true,
  workHoursOnly: true,
  skipDnd: true,
  skipWeekends: true,
  workStart: '09:00',
  workEnd: '17:30',
  scheduleTime: '09:30',
  scheduleJitter: 20,       // minutes of random spread for scheduled sends
  delayMin: 8,
  delayMax: 20,
  dailyCap: 150,
  neverTwice: true,         // never DM the same person twice
  checkSlackHistory: true,  // also skip anyone you already DMed / scheduled in Slack
  skipRecentDays: 7,        // only used when neverTwice is off
  excludeGuests: true,
  excludeAdmins: true,      // workspace admins, owners, primary owner
  excludeInvited: true,     // pending invitations (not joined yet)
  excludeExternal: true,    // Slack Connect / other-org users
  excludeTitles: 'CEO, Founder, Co-Founder, President, HR, Human Resources, Recruiter, IT Admin',
  hideRecent: false,
  dryRun: false,
};

export const DEFAULT_AUDIENCE = {
  keys: US_ZONES.map(z => `US-${z.id}`),
  region: 'US',
  deselected: {},           // { [teamId]: [userId, ...] }
};

export const STARTER_TEMPLATES = [
  {
    id: 'tpl-checkin',
    name: 'Friendly check-in',
    text: '{greeting}, {firstName:there}! :wave:\n\nHope your {dayOfWeek} is going well. Do you have a few minutes to chat this week? I\'d love to get your take on something.\n\nThanks!\n{myFirstName}',
  },
  {
    id: 'tpl-intro',
    name: 'Quick intro',
    text: '{Hi|Hey|Hello} {firstName:there}, {myFirstName} here :sparkles:\n\nI timed this for {localTime} your time so it doesn\'t land at a weird hour. Would love to connect when you have a moment!',
  },
  {
    id: 'tpl-invite',
    name: 'Event invite',
    text: '{greeting} {firstName}! :tada:\n\nWe\'re hosting a short session next week and I think it\'d be right up your alley as a *{title:teammate}*. Want me to send over the details?',
  },
];
