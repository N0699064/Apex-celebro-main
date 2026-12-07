// HTTP layer for the support portal: one handler for every /api/support/* route.
// Runs as a Netlify Function in production and under scripts/support-dev-server.mjs locally.
import {
  COOKIE_NAME, PORTAL_ROLE, parseCookies, createSessionToken, readSessionToken, sessionCookie, clearCookie, safeEqual,
} from './auth.mjs';
import { createSupport, HttpError, publicUser, STATUSES, PRIORITIES, CATEGORIES } from './core.mjs';
import { recordPageView, visitorStats } from './analytics.mjs';
import { notifyNewTicket, notifyClientReply } from './notify.mjs';
import { setupAccounts } from './setup-config.mjs';

const PREFIXES = ['/api/support', '/.netlify/functions/support-api'];
const MAX_BODY = 6 * 1024 * 1024;

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});

function routePath(url) {
  let p = url.pathname;
  for (const pre of PREFIXES) if (p === pre || p.startsWith(`${pre}/`)) { p = p.slice(pre.length); break; }
  return (p.replace(/\/+$/, '') || '/').split('/').filter(Boolean);
}

async function readJson(req) {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX_BODY) throw new HttpError(413, 'That request is too large.');
  const raw = await req.text();
  if (raw.length > MAX_BODY) throw new HttpError(413, 'That request is too large.');
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw new HttpError(400, 'Invalid JSON.'); }
}

// Mutating requests must come from the site's own JavaScript: a custom header (which a
// cross-site form can't send) and, when the browser sends one, a same-origin Origin header.
function checkCsrf(req, url) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
  if (req.headers.get('x-apex-support') !== '1') throw new HttpError(403, 'Missing request header.');
  const origin = req.headers.get('origin');
  const allowed = [url.origin, req.headers.get('x-forwarded-host') && `https://${req.headers.get('x-forwarded-host')}`].filter(Boolean);
  if (origin && !allowed.includes(origin)) throw new HttpError(403, 'Cross-site request blocked.');
}

export function createHandler({ store, env = process.env, now = () => Date.now() }) {
  const support = createSupport({ store, now });
  const secret = env.SUPPORT_SESSION_SECRET;

  return async function handle(req, context = {}) {
    const url = new URL(req.url);
    const parts = routePath(url);
    const method = req.method.toUpperCase();
    const secure = url.protocol === 'https:';
    const reqInfo = { ip: context.ip || '', country: context.geo?.country?.code || '' };
    const route = (m, ...segs) => method === m && segs.length === parts.length && segs.every((s, i) => s === '*' || s === parts[i]);

    try {
      checkCsrf(req, url);

      if (route('GET', 'config')) {
        return json(200, {
          configured: !!secret, setupRequired: !!secret && !(await support.superAdminExists()),
          statuses: STATUSES, priorities: PRIORITIES, categories: CATEGORIES,
          setupAccounts: setupAccounts(env),
        });
      }

      if (route('POST', 'track')) {
        if (!secret) return new Response(null, { status: 204 });
        const body = await readJson(req);
        await recordPageView(store, {
          ip: reqInfo.ip, country: reqInfo.country, secret, now: now(),
          userAgent: req.headers.get('user-agent') || '', acceptLanguage: req.headers.get('accept-language') || '',
          webdriver: !!body.wd, path: body.path,
        });
        return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
      }

      if (!secret || secret.length < 32) {
        return json(503, { error: 'The support portal isn’t configured yet (missing SUPPORT_SESSION_SECRET).' });
      }

      const session = readSessionToken(parseCookies(req.headers.get('cookie') || '')[COOKIE_NAME], secret, now());
      const me = await support.userForSession(session);
      const signIn = (user, status = 200) => {
        const { token, maxAge } = createSessionToken(user, secret, now());
        return json(status, { user: publicUser(user) }, { 'set-cookie': sessionCookie(token, maxAge, secure) });
      };

      // ----- auth -----
      if (route('GET', 'auth', 'me')) return json(200, { user: publicUser(me) || null });
      if (route('POST', 'auth', 'signup')) {
        const b = await readJson(req);
        return signIn(await support.signUpClient({ email: b.email, name: b.name, password: b.password, company: b.company }, reqInfo), 201);
      }
      if (route('POST', 'auth', 'login')) {
        const b = await readJson(req);
        const role = PORTAL_ROLE[b.portal];
        if (!role) throw new HttpError(400, 'Unknown sign-in page.');
        return signIn(await support.authenticate({ email: b.email, password: b.password, role }, reqInfo));
      }
      if (route('POST', 'auth', 'logout')) {
        await support.signOut(me, reqInfo);
        return json(200, { ok: true }, { 'set-cookie': clearCookie(secure) });
      }
      if (route('POST', 'setup')) {
        const b = await readJson(req);
        if (!env.SUPPORT_SETUP_TOKEN || env.SUPPORT_SETUP_TOKEN.length < 16) throw new HttpError(403, 'Setup is turned off. Set SUPPORT_SETUP_TOKEN to create the first super admin.');
        if (!safeEqual(b.token || '', env.SUPPORT_SETUP_TOKEN)) {
          await support.log(null, 'setup.failed', { details: 'wrong setup token', ...reqInfo });
          throw new HttpError(403, 'That setup token is wrong.');
        }
        const defaults = setupAccounts(env);
        const out = await support.setupFirstAdmin({
          admin: { email: b.admin?.email || defaults.admin.email, name: b.admin?.name || defaults.admin.name, password: b.admin?.password },
          // Agents that aren't sent get the configured email but no password, so setup refuses
          // rather than silently creating the super admin alone.
          agents: (Array.isArray(b.agents) ? b.agents : defaults.agents.map(() => ({}))).map((a, i) => ({ email: a.email || defaults.agents[i]?.email, name: a.name || defaults.agents[i]?.name, password: a.password })),
        }, reqInfo);
        return signIn(out.admin, 201);
      }

      if (!me) throw new HttpError(401, 'Please sign in.');

      // ----- tickets -----
      if (route('GET', 'tickets')) {
        return json(200, { tickets: await support.listTickets(me, { scope: url.searchParams.get('scope') || 'all', status: url.searchParams.get('status') || '' }) });
      }
      if (route('POST', 'tickets')) {
        const ticket = await support.createTicket(me, await readJson(req), reqInfo);
        await notifyNewTicket(env, ticket, support);
        return json(201, { ticket });
      }
      if (route('GET', 'tickets', '*')) return json(200, await support.getTicketWithMessages(me, parts[1]));
      if (route('POST', 'tickets', '*', 'messages')) {
        const b = await readJson(req);
        const out = await support.addMessage(me, parts[1], { body: b.body, internal: !!b.internal, attachment: b.attachment || null }, reqInfo);
        if (me.role !== 'client' && !out.message.internal) await notifyClientReply(env, out.ticket, support);
        return json(201, out);
      }
      if (route('POST', 'tickets', '*', 'assign')) {
        const b = await readJson(req);
        return json(200, { ticket: await support.assignTicket(me, parts[1], b.assigneeId || null, reqInfo) });
      }
      if (route('POST', 'tickets', '*', 'status')) {
        const b = await readJson(req);
        return json(200, { ticket: await support.setStatus(me, parts[1], b.status, reqInfo) });
      }
      if (route('GET', 'tickets', '*', 'attachments', '*')) {
        const file = await support.getAttachment(me, parts[1], parts[3]);
        return new Response(file.data, {
          status: 200,
          headers: {
            'content-type': file.metadata.type, 'content-length': String(file.data.length), 'cache-control': 'private, no-store',
            'content-disposition': `attachment; filename="${file.metadata.name}"`, 'x-content-type-options': 'nosniff',
            'content-security-policy': "default-src 'none'; sandbox",
          },
        });
      }
      if (route('GET', 'staff')) return json(200, { staff: await support.listStaff(me) });

      // ----- super admin -----
      if (parts[0] === 'admin' && me.role !== 'super_admin') throw new HttpError(403, 'Super admins only.');
      if (route('GET', 'admin', 'overview')) return json(200, await support.overview(me));
      if (route('GET', 'admin', 'analytics')) return json(200, await visitorStats(store, { days: url.searchParams.get('days') || 30, now: now() }));
      if (route('GET', 'admin', 'activity')) {
        return json(200, { entries: await support.listLog(me, { limit: Number(url.searchParams.get('limit')) || 200, action: url.searchParams.get('action') || '' }) });
      }
      if (route('GET', 'admin', 'users')) return json(200, { users: await support.adminListUsers(me) });
      if (route('POST', 'admin', 'users')) {
        const b = await readJson(req);
        return json(201, { user: publicUser(await support.adminCreateUser(me, { email: b.email, name: b.name, password: b.password, role: b.role, company: b.company }, reqInfo)) });
      }
      if (route('PATCH', 'admin', 'users', '*')) {
        const b = await readJson(req);
        const changes = {};
        for (const k of ['role', 'disabled', 'name', 'password']) if (b[k] !== undefined) changes[k] = b[k];
        return json(200, { user: publicUser(await support.adminUpdateUser(me, parts[2], changes, reqInfo)) });
      }

      return json(404, { error: 'Not found.' });
    } catch (err) {
      if (err instanceof HttpError) return json(err.status, { error: err.message });
      console.error('support api error:', err?.message || err);
      return json(500, { error: 'Something went wrong. Please try again.' });
    }
  };
}
