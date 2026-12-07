// Privacy-friendly visitor counting (no cookies, no third-party service).
//
// A visitor is identified by a hash of (daily rotating salt + IP + user agent), so the same
// person counts once per day and cannot be followed across days. Raw IPs are never stored.
// Bots are filtered out three ways: the beacon is only sent by the site's own JavaScript
// (most crawlers never run it), the browser reports navigator.webdriver for automation,
// and the server rejects known bot / crawler / headless / tool user agents.
import crypto from 'node:crypto';

const BOT_UA = /bot\b|bot\/|crawl|spider|slurp|scrap|fetch|preview|monitor|uptime|pingdom|lighthouse|headless|phantom|puppeteer|playwright|selenium|webdriver|chrome-lighthouse|gtmetrix|python|curl|wget|httpclient|okhttp|axios|node-fetch|go-http|java\/|libwww|ruby|perl|php\/|postman|insomnia|facebookexternalhit|embedly|quora link|whatsapp|telegram|discord|slack|skype|vkshare|w3c_validator|bingpreview|yandex|baidu|duckduckgo|semrush|ahrefs|mj12|dotbot|petal|bytespider|gptbot|claude|anthropic|perplexity|ccbot|cohere|amazonbot|applebot|google-inspectiontool|googleother|adsbot|mediapartners|feedfetcher|validator|archive\.org|ia_archiver/i;

// Paths of staff pages are not counted, so admins watching the dashboard don't inflate it.
const EXCLUDED_PATHS = /^\/support\/(agent|admin|setup)(\/|$)/;

export function botReason({ userAgent = '', acceptLanguage = '', webdriver = false, path = '' }) {
  if (!userAgent || userAgent.length < 20) return 'no-user-agent';
  if (BOT_UA.test(userAgent)) return 'bot-user-agent';
  if (!/mozilla\/5\.0/i.test(userAgent)) return 'non-browser';
  if (webdriver) return 'automation';
  if (!acceptLanguage) return 'no-accept-language';
  if (EXCLUDED_PATHS.test(path)) return 'staff-page';
  return null;
}

export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

export function visitorHash({ ip = '', userAgent = '', day, secret }) {
  const salt = crypto.createHmac('sha256', secret || 'no-secret').update(`visitor:${day}`).digest();
  return crypto.createHash('sha256').update(salt).update(`${ip}|${userAgent}`).digest('hex').slice(0, 16);
}

export function cleanPath(p) {
  if (typeof p !== 'string' || !p.startsWith('/')) return '/';
  return p.split(/[?#]/)[0].slice(0, 120).replace(/\/+$/, '') || '/';
}

// Key layout: pv/<day>/<visitor>/<ts>_<rand>_<country>_<path>. Counting needs only the key list.
export function pageViewKey({ day, visitor, now, country, path }) {
  const cc = /^[A-Z]{2}$/.test(country || '') ? country : 'XX';
  return `pv/${day}/${visitor}/${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}_${cc}_${Buffer.from(path).toString('base64url')}`;
}

export function parsePageViewKey(key) {
  const [, day, visitor, rest] = key.split('/');
  if (!rest) return null;
  const [ts, , country, p] = rest.split('_');
  let pathName = '/';
  try { pathName = Buffer.from(p || '', 'base64url').toString() || '/'; } catch { /* keep default */ }
  return { day, visitor, at: parseInt(ts, 36), country, path: pathName };
}

export async function recordPageView(store, { ip, userAgent, acceptLanguage, webdriver, path, country, secret, now = Date.now() }) {
  const cleaned = cleanPath(path);
  const day = dayOf(now);
  const reason = botReason({ userAgent, acceptLanguage, webdriver, path: cleaned });
  if (reason) {
    if (reason !== 'staff-page') {
      // Approximate daily count of filtered bot hits (read-modify-write; good enough for a stat).
      const k = `botcount/${day}`;
      const cur = (await store.getJSON(k)) || { total: 0, reasons: {} };
      cur.total += 1;
      cur.reasons[reason] = (cur.reasons[reason] || 0) + 1;
      await store.setJSON(k, cur);
    }
    return { counted: false, reason };
  }
  const visitor = visitorHash({ ip, userAgent, day, secret });
  await store.setJSON(pageViewKey({ day, visitor, now, country, path: cleaned }), { r: 1 });
  return { counted: true };
}

export async function visitorStats(store, { days = 30, now = Date.now() } = {}) {
  const n = Math.min(Math.max(Number(days) || 30, 1), 90);
  const series = [];
  const pages = {};
  const countries = {};
  let bots = 0;
  for (let i = n - 1; i >= 0; i -= 1) {
    const day = dayOf(now - i * 86400000);
    const keys = await store.listKeys(`pv/${day}/`);
    const visitors = new Set();
    for (const k of keys) {
      const v = parsePageViewKey(k);
      if (!v) continue;
      visitors.add(v.visitor);
      pages[v.path] = (pages[v.path] || 0) + 1;
      if (v.country && v.country !== 'XX') countries[v.country] = (countries[v.country] || 0) + 1;
    }
    const bc = await store.getJSON(`botcount/${day}`);
    bots += bc?.total || 0;
    series.push({ date: day, visitors: visitors.size, pageViews: keys.length, bots: bc?.total || 0 });
  }
  const top = (obj, limit) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name, count]) => ({ name, count }));
  const today = series[series.length - 1];
  return {
    days: n,
    series,
    totals: {
      visitors: series.reduce((s, d) => s + d.visitors, 0),
      pageViews: series.reduce((s, d) => s + d.pageViews, 0),
      botsFiltered: bots,
      todayVisitors: today?.visitors || 0,
      todayPageViews: today?.pageViews || 0,
    },
    topPages: top(pages, 8),
    topCountries: top(countries, 8),
  };
}
