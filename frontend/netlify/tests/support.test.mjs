// Permission and visitor-counting tests for the support portal. Run: npm run test:support
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore } from '../lib/support/store.mjs';
import { createHandler } from '../lib/support/router.mjs';
import { botReason } from '../lib/support/analytics.mjs';
import { supportStoreName } from '../lib/support/store.mjs';
import { setupAccounts } from '../lib/support/setup-config.mjs';

const SECRET = 'x'.repeat(40);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const PASS = 'correct-horse-42';

function harness(env = {}) {
  const store = createMemoryStore();
  const handle = createHandler({ store, env: { SUPPORT_SESSION_SECRET: SECRET, SUPPORT_SETUP_TOKEN: 'setup-token-123456789', ...env } });
  const call = async (method, path, { body, cookie, headers = {} } = {}) => {
    const res = await handle(new Request(`https://apex.test/api/support${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-apex-support': '1', 'user-agent': UA, 'accept-language': 'en-GB', ...(cookie ? { cookie } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    }), { ip: '203.0.113.9', geo: { country: { code: 'GB' } } });
    const setCookie = res.headers.get('set-cookie');
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, cookie: setCookie ? setCookie.split(';')[0] : null };
  };
  return { store, call };
}

async function world() {
  const h = harness();
  const admin = await h.call('POST', '/setup', { body: { token: 'setup-token-123456789', admin: { email: 'boss@apex.test', name: 'Boss', password: PASS }, agents: [] } });
  assert.equal(admin.status, 201);
  const mk = async (email, name) => {
    const r = await h.call('POST', '/admin/users', { cookie: admin.cookie, body: { email, name, password: PASS, role: 'agent' } });
    assert.equal(r.status, 201);
    return (await h.call('POST', '/auth/login', { body: { email, password: PASS, portal: 'agent' } }));
  };
  const agentA = await mk('a@apex.test', 'Agent A');
  const agentB = await mk('b@apex.test', 'Agent B');
  const alice = await h.call('POST', '/auth/signup', { body: { email: 'alice@client.test', name: 'Alice', password: PASS } });
  const bob = await h.call('POST', '/auth/signup', { body: { email: 'bob@client.test', name: 'Bob', password: PASS } });
  const t = await h.call('POST', '/tickets', { cookie: alice.cookie, body: { subject: 'Invoice bot broken', category: 'Technical issue', priority: 'high', description: 'It stopped sending invoices this morning.' } });
  assert.equal(t.status, 201);
  return { ...h, admin, agentA, agentB, alice, bob, ticketId: t.body.ticket.id };
}

test('setup token is required and setup only works once', async () => {
  const h = harness();
  const body = (email) => ({ token: 'setup-token-123456789', admin: { email, name: 'X', password: PASS }, agents: [] });
  assert.equal((await h.call('POST', '/setup', { body: { ...body('x@y.test'), token: 'wrong' } })).status, 403);
  assert.equal((await h.call('POST', '/setup', { body: body('x@y.test') })).status, 201);
  assert.equal((await h.call('POST', '/setup', { body: body('z@y.test') })).status, 409);
});

test('one setup run creates the super admin and support engineer with the configured emails', async () => {
  const h = harness();
  const cfg = await h.call('GET', '/config');
  assert.equal(cfg.body.setupAccounts.admin.email, 'ceo@apexcerebro.co.uk');
  assert.deepEqual(cfg.body.setupAccounts.agents.map((a) => a.email), ['jeff4conrad@hotmail.com']);

  const res = await h.call('POST', '/setup', {
    body: {
      token: 'setup-token-123456789',
      admin: { password: PASS },
      agents: [{ password: 'agent-password-77' }],
    },
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, 'ceo@apexcerebro.co.uk');
  assert.equal(res.body.user.role, 'super_admin');
  assert.equal((await h.call('POST', '/auth/login', { body: { email: 'CEO@apexcerebro.co.uk', password: PASS, portal: 'admin' } })).status, 200);
  const agent = await h.call('POST', '/auth/login', { body: { email: 'jeff4conrad@hotmail.com', password: 'agent-password-77', portal: 'agent' } });
  assert.equal(agent.status, 200);
  assert.equal(agent.body.user.role, 'agent');
  // Locked after first use, even with the right token.
  assert.equal((await h.call('POST', '/setup', { body: { token: 'setup-token-123456789', admin: { email: 'other@x.test', password: PASS } } })).status, 409);
});

test('setup env overrides change the default emails', async () => {
  const h = harness({ SUPPORT_ADMIN_EMAIL: 'owner@example.com', SUPPORT_AGENT_EMAILS: 'eng1@example.com, eng2@example.com' });
  const cfg = await h.call('GET', '/config');
  assert.equal(cfg.body.setupAccounts.admin.email, 'owner@example.com');
  assert.deepEqual(cfg.body.setupAccounts.agents.map((a) => a.email), ['eng1@example.com', 'eng2@example.com']);
  assert.equal(setupAccounts({}).admin.email, 'ceo@apexcerebro.co.uk');
});

test('a bad agent password leaves no accounts and setup unlocked', async () => {
  const h = harness();
  const res = await h.call('POST', '/setup', { body: { token: 'setup-token-123456789', admin: { password: PASS }, agents: [{ password: 'short' }] } });
  assert.equal(res.status, 400);
  assert.equal((await h.call('GET', '/config')).body.setupRequired, true);
  assert.equal((await h.call('POST', '/auth/login', { body: { email: 'ceo@apexcerebro.co.uk', password: PASS, portal: 'admin' } })).status, 401);
  // Omitting the agent list entirely must not skip the configured support engineer.
  const res2 = await h.call('POST', '/setup', { body: { token: 'setup-token-123456789', admin: { password: PASS } } });
  assert.equal(res2.status, 400);
  assert.equal((await h.call('GET', '/config')).body.setupRequired, true);
});

test('deploy previews and branch deploys use a separate blobs store from production (by hostname)', () => {
  assert.equal(supportStoreName({}, 'apexcerebro.co.uk'), 'apex-support');
  assert.equal(supportStoreName({}, 'deft-selkie-2c3639.netlify.app'), 'apex-support');
  assert.equal(supportStoreName({}, 'main--deft-selkie-2c3639.netlify.app'), 'apex-support');
  assert.equal(supportStoreName({}, ''), 'apex-support');
  assert.equal(supportStoreName({}, 'deploy-preview-1--deft-selkie-2c3639.netlify.app'), 'apex-support-deploy-preview');
  assert.equal(supportStoreName({}, 'feature-x--deft-selkie-2c3639.netlify.app'), 'apex-support-branch-deploy');
  assert.equal(supportStoreName({ SUPPORT_STORE_NAME: 'custom' }, 'deploy-preview-1--x.netlify.app'), 'custom');
});

test('each sign-in page only accepts its own role', async () => {
  const w = await world();
  assert.equal((await w.call('POST', '/auth/login', { body: { email: 'alice@client.test', password: PASS, portal: 'agent' } })).status, 401);
  assert.equal((await w.call('POST', '/auth/login', { body: { email: 'a@apex.test', password: PASS, portal: 'admin' } })).status, 401);
  assert.equal((await w.call('POST', '/auth/login', { body: { email: 'boss@apex.test', password: PASS, portal: 'client' } })).status, 401);
  assert.equal((await w.call('POST', '/auth/login', { body: { email: 'a@apex.test', password: PASS, portal: 'agent' } })).status, 200);
});

test('clients only see their own tickets', async () => {
  const w = await world();
  assert.equal((await w.call('GET', '/tickets', { cookie: w.alice.cookie })).body.tickets.length, 1);
  assert.equal((await w.call('GET', '/tickets', { cookie: w.bob.cookie })).body.tickets.length, 0);
  assert.equal((await w.call('GET', `/tickets/${w.ticketId}`, { cookie: w.bob.cookie })).status, 404);
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/messages`, { cookie: w.bob.cookie, body: { body: 'hi' } })).status, 404);
});

test('clients cannot assign, set working statuses, or reach admin routes', async () => {
  const w = await world();
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/assign`, { cookie: w.alice.cookie, body: { assigneeId: null } })).status, 403);
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/status`, { cookie: w.alice.cookie, body: { status: 'in_progress' } })).status, 403);
  for (const p of ['/admin/overview', '/admin/users', '/admin/activity', '/admin/analytics', '/staff']) {
    assert.equal((await w.call('GET', p, { cookie: w.alice.cookie })).status, 403, p);
  }
  assert.equal((await w.call('GET', '/admin/overview')).status, 401);
});

test('agents assign to themselves only, and must own a ticket to reply or change status', async () => {
  const w = await world();
  const { body: { staff } } = await w.call('GET', '/staff', { cookie: w.agentA.cookie });
  const b = staff.find((s) => s.name === 'Agent B');
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/messages`, { cookie: w.agentA.cookie, body: { body: 'hello' } })).status, 403);
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/status`, { cookie: w.agentA.cookie, body: { status: 'resolved' } })).status, 403);
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/assign`, { cookie: w.agentA.cookie, body: { assigneeId: b.id } })).status, 403);
  const me = (await w.call('GET', '/auth/me', { cookie: w.agentA.cookie })).body.user;
  const took = await w.call('POST', `/tickets/${w.ticketId}/assign`, { cookie: w.agentA.cookie, body: { assigneeId: me.id } });
  assert.equal(took.status, 200);
  assert.equal(took.body.ticket.status, 'in_progress');
  // Agent B can't steal it, reply, or change it.
  const bMe = (await w.call('GET', '/auth/me', { cookie: w.agentB.cookie })).body.user;
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/assign`, { cookie: w.agentB.cookie, body: { assigneeId: bMe.id } })).status, 403);
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/messages`, { cookie: w.agentB.cookie, body: { body: 'mine now' } })).status, 403);
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/messages`, { cookie: w.agentA.cookie, body: { body: 'Looking now' } })).status, 201);
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/status`, { cookie: w.agentA.cookie, body: { status: 'waiting_on_client' } })).status, 200);
  assert.equal((await w.call('GET', '/admin/overview', { cookie: w.agentA.cookie })).status, 403);
});

test('internal notes are hidden from clients', async () => {
  const w = await world();
  const me = (await w.call('GET', '/auth/me', { cookie: w.agentA.cookie })).body.user;
  await w.call('POST', `/tickets/${w.ticketId}/assign`, { cookie: w.agentA.cookie, body: { assigneeId: me.id } });
  await w.call('POST', `/tickets/${w.ticketId}/messages`, { cookie: w.agentA.cookie, body: { body: 'secret note', internal: true } });
  await w.call('POST', `/tickets/${w.ticketId}/messages`, { cookie: w.agentA.cookie, body: { body: 'public reply' } });
  const client = await w.call('GET', `/tickets/${w.ticketId}`, { cookie: w.alice.cookie });
  assert.deepEqual(client.body.messages.map((m) => m.body), ['public reply']);
  const staff = await w.call('GET', `/tickets/${w.ticketId}`, { cookie: w.agentA.cookie });
  assert.equal(staff.body.messages.length, 2);
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/messages`, { cookie: w.alice.cookie, body: { body: 'x', internal: true } })).status, 403);
});

test('super admin can reassign, manage accounts, and disabling ends sessions', async () => {
  const w = await world();
  const { body: { staff } } = await w.call('GET', '/staff', { cookie: w.admin.cookie });
  const b = staff.find((s) => s.name === 'Agent B');
  assert.equal((await w.call('POST', `/tickets/${w.ticketId}/assign`, { cookie: w.admin.cookie, body: { assigneeId: b.id } })).body.ticket.assigneeName, 'Agent B');
  assert.equal((await w.call('PATCH', `/admin/users/${b.id}`, { cookie: w.admin.cookie, body: { disabled: true } })).status, 200);
  assert.equal((await w.call('GET', '/tickets', { cookie: w.agentB.cookie })).status, 401);
  assert.equal((await w.call('POST', '/auth/login', { body: { email: 'b@apex.test', password: PASS, portal: 'agent' } })).status, 403);
  const self = (await w.call('GET', '/auth/me', { cookie: w.admin.cookie })).body.user;
  assert.equal((await w.call('PATCH', `/admin/users/${self.id}`, { cookie: w.admin.cookie, body: { disabled: true } })).status, 400);
  const log = await w.call('GET', '/admin/activity', { cookie: w.admin.cookie });
  const actions = log.body.entries.map((e) => e.action);
  for (const a of ['auth.signup', 'auth.login', 'ticket.created', 'ticket.assigned', 'admin.user_created', 'admin.user_updated']) assert.ok(actions.includes(a), a);
  assert.ok(log.body.entries.every((e) => !e.ip || e.ip.endsWith('.0')), 'IPs are masked');
});

test('requests without the app header are refused (CSRF)', async () => {
  const w = await world();
  const r = await w.call('POST', '/tickets', { cookie: w.alice.cookie, headers: { 'x-apex-support': '' }, body: { subject: 'abcd', description: 'abcdefghijkl' } });
  assert.equal(r.status, 403);
  const r2 = await w.call('POST', '/tickets', { cookie: w.alice.cookie, headers: { origin: 'https://evil.test' }, body: { subject: 'abcd', description: 'abcdefghijkl' } });
  assert.equal(r2.status, 403);
});

test('visitor counting filters bots and counts unique humans per day', async () => {
  const w = await world();
  await w.call('POST', '/track', { body: { path: '/' } });
  await w.call('POST', '/track', { body: { path: '/services' } });
  await w.call('POST', '/track', { body: { path: '/' }, headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' } });
  await w.call('POST', '/track', { body: { path: '/', wd: true } });
  await w.call('POST', '/track', { body: { path: '/support/admin' } });
  const stats = await w.call('GET', '/admin/analytics?days=7', { cookie: w.admin.cookie });
  assert.equal(stats.body.totals.pageViews, 2);
  assert.equal(stats.body.totals.visitors, 1);
  assert.equal(stats.body.totals.botsFiltered, 2);
  assert.equal(botReason({ userAgent: 'curl/8.4.0 (x86_64-pc-linux-gnu) libcurl', acceptLanguage: 'en' }), 'bot-user-agent');
  assert.equal(botReason({ userAgent: UA.replace('Chrome', 'HeadlessChrome'), acceptLanguage: 'en' }), 'bot-user-agent');
  assert.equal(botReason({ userAgent: UA, acceptLanguage: 'en-GB' }), null);
});
