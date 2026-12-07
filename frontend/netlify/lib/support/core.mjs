// Support portal business rules. Every permission check lives here, on the server;
// the UI only hides what a role can't do, it is never the thing that stops it.
import crypto from 'node:crypto';
import { ROLES, hashPassword, verifyPassword, passwordProblem, DUMMY_HASH } from './auth.mjs';

export const STATUSES = ['open', 'in_progress', 'waiting_on_client', 'resolved', 'closed'];
export const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
export const CATEGORIES = ['General question', 'Technical issue', 'Billing', 'Automation request', 'Account access', 'Other'];

export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;
export const ATTACHMENT_TYPES = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
  'application/pdf': 'pdf', 'text/plain': 'txt', 'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const deny = (msg = 'You don’t have access to that.') => { throw new HttpError(403, msg); };
const bad = (msg) => { throw new HttpError(400, msg); };
const notFound = (msg = 'Not found.') => { throw new HttpError(404, msg); };

const newId = (bytes = 8) => crypto.randomBytes(bytes).toString('hex');
const ticketRef = () => `AC-${crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6)}`;
const emailKey = (email) => `user-email/${crypto.createHash('sha256').update(email).digest('hex')}`;
const iso = (now) => new Date(now).toISOString();

export const normEmail = (e) => String(e || '').trim().toLowerCase();
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 200;
const text = (v, max) => String(v ?? '').trim().slice(0, max);

export const publicUser = (u) => u && ({
  id: u.id, email: u.email, name: u.name, role: u.role, company: u.company || '',
  disabled: !!u.disabled, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || null,
});

export const isStaff = (u) => u && (u.role === 'agent' || u.role === 'super_admin');
const isAdmin = (u) => u && u.role === 'super_admin';

// Mask the last part of an IP address before it goes into the activity log.
export function maskIp(ip = '') {
  if (!ip) return '';
  if (ip.includes(':')) {
    if (ip === '::1') return 'localhost';
    const groups = ip.split(':');
    return ip.startsWith('::') || groups.filter(Boolean).length < 3 ? '::' : `${groups.slice(0, 3).join(':')}::`;
  }
  const p = ip.split('.');
  return p.length === 4 ? `${p[0]}.${p[1]}.${p[2]}.0` : '';
}

export function createSupport({ store, now = () => Date.now() }) {
  // ---------- activity log ----------
  async function log(actor, action, { target = '', details = '', ip = '', country = '' } = {}) {
    const at = now();
    const entry = {
      id: newId(6), at: iso(at), action, target, details: text(details, 300),
      actorId: actor?.id || null, actorName: actor?.name || actor?.email || 'Visitor', actorRole: actor?.role || 'anonymous',
      ip: maskIp(ip), country: country || '',
    };
    await store.setJSON(`log/${iso(at)}_${entry.id}`, entry);
    return entry;
  }

  async function listLog(actor, { limit = 200, action = '' } = {}) {
    if (!isAdmin(actor)) deny();
    const keys = (await store.listKeys('log/')).reverse();
    const out = [];
    for (const k of keys) {
      if (out.length >= Math.min(limit, 500)) break;
      const e = await store.getJSON(k);
      if (e && (!action || e.action.startsWith(action))) out.push(e);
    }
    return out;
  }

  // ---------- users ----------
  const getUser = (id) => (id ? store.getJSON(`users/${id}`) : null);

  async function findByEmail(email) {
    const ref = await store.getJSON(emailKey(normEmail(email)));
    return ref ? getUser(ref.id) : null;
  }

  async function listUsers() {
    const keys = await store.listKeys('users/');
    return (await Promise.all(keys.map((k) => store.getJSON(k)))).filter(Boolean);
  }

  async function createUser({ email, name, password, role, company = '' }) {
    const e = normEmail(email);
    if (!validEmail(e)) bad('Enter a valid email address.');
    const n = text(name, 80);
    if (!n) bad('Enter a name.');
    if (!ROLES.includes(role)) bad('Unknown role.');
    const problem = passwordProblem(password);
    if (problem) bad(problem);
    if (await findByEmail(e)) throw new HttpError(409, 'An account with that email already exists.');
    const user = {
      id: newId(), email: e, name: n, role, company: text(company, 100),
      passwordHash: hashPassword(password), disabled: false, sessionVersion: 0, createdAt: iso(now()),
    };
    await store.setJSON(`users/${user.id}`, user);
    await store.setJSON(emailKey(e), { id: user.id });
    return user;
  }

  async function signUpClient(input, req = {}) {
    const user = await createUser({ ...input, role: 'client' });
    await log(user, 'auth.signup', { target: user.email, ...req });
    return user;
  }

  // Failed sign-ins are rate limited per email: 8 tries per 15 minutes.
  async function authenticate({ email, password, role }, req = {}) {
    const e = normEmail(email);
    const rlKey = `ratelimit/${crypto.createHash('sha256').update(e).digest('hex')}`;
    const rl = (await store.getJSON(rlKey)) || { count: 0, first: now() };
    if (now() - rl.first > 15 * 60000) { rl.count = 0; rl.first = now(); }
    if (rl.count >= 8) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
    const user = await findByEmail(e);
    const ok = verifyPassword(String(password || ''), user ? user.passwordHash : DUMMY_HASH);
    if (!user || !ok || user.role !== role || user.disabled) {
      rl.count += 1;
      await store.setJSON(rlKey, rl);
      await log(user && user.role === role ? user : null, 'auth.login_failed', { target: e, details: user?.disabled ? 'account disabled' : '', ...req });
      if (user && ok && user.disabled) throw new HttpError(403, 'This account has been disabled. Contact support.');
      throw new HttpError(401, 'Email or password is incorrect.');
    }
    await store.setJSON(rlKey, { count: 0, first: now() });
    user.lastLoginAt = iso(now());
    await store.setJSON(`users/${user.id}`, user);
    await log(user, 'auth.login', { target: user.email, ...req });
    return user;
  }

  // Loads the user behind a session and checks it is still valid (not disabled, role unchanged,
  // not signed out everywhere). Returns null if the session no longer counts.
  async function userForSession(session) {
    if (!session) return null;
    const user = await getUser(session.uid);
    if (!user || user.disabled || user.role !== session.role || (user.sessionVersion || 0) !== session.sv) return null;
    return user;
  }

  // Signing out ends every session for this account (bumps the session version).
  async function signOut(user, req = {}) {
    if (!user) return;
    user.sessionVersion = (user.sessionVersion || 0) + 1;
    await store.setJSON(`users/${user.id}`, user);
    await log(user, 'auth.logout', { target: user.email, ...req });
  }

  async function superAdminExists() {
    if (await store.getJSON('meta/super-admin-exists')) return true;
    // Accounts created before the lock existed, or by an admin, still count.
    const found = (await listUsers()).some((u) => u.role === 'super_admin');
    if (found) await store.setJSON('meta/super-admin-exists', { at: iso(now()), backfilled: true });
    return found;
  }

  // One-time setup: creates the super admin and the support engineer(s) together.
  // { admin: { email, name, password }, agents: [{ email, name, password }] }
  // Everything is validated before anything is written, so a bad password or duplicate email
  // leaves no half-finished setup behind. The setup lock is written last.
  async function setupFirstAdmin({ admin = {}, agents = [] } = {}, req = {}) {
    if (await superAdminExists()) throw new HttpError(409, 'Setup has already been completed.');
    const planned = [{ ...admin, role: 'super_admin' }, ...agents.map((a) => ({ ...a, role: 'agent' }))].map((p) => ({
      email: normEmail(p.email), name: text(p.name, 80), password: p.password, role: p.role,
    }));
    const seen = new Set();
    for (const [i, p] of planned.entries()) {
      const who = p.role === 'super_admin' ? 'the super admin' : `support engineer ${i}`;
      if (!validEmail(p.email)) bad(`Enter a valid email address for ${who}.`);
      if (!p.name) p.name = p.email;
      const problem = passwordProblem(p.password);
      if (problem) bad(`Password for ${p.email}: ${problem}`);
      if (seen.has(p.email)) bad('Each setup account needs a different email address.');
      seen.add(p.email);
      // eslint-disable-next-line no-await-in-loop
      if (await findByEmail(p.email)) throw new HttpError(409, `An account with the email ${p.email} already exists.`);
    }
    const created = [];
    for (const p of planned) {
      // eslint-disable-next-line no-await-in-loop
      const user = await createUser(p);
      // eslint-disable-next-line no-await-in-loop
      await log(user, 'setup.account_created', { target: user.email, details: `role ${user.role}`, ...req });
      created.push(user);
    }
    await store.setJSON('meta/super-admin-exists', { at: iso(now()) });
    return { admin: created[0], agents: created.slice(1) };
  }

  async function adminCreateUser(actor, input, req = {}) {
    if (!isAdmin(actor)) deny();
    const user = await createUser(input);
    await log(actor, 'admin.user_created', { target: user.email, details: `role ${user.role}`, ...req });
    return user;
  }

  async function adminUpdateUser(actor, id, changes, req = {}) {
    if (!isAdmin(actor)) deny();
    const user = await getUser(id);
    if (!user) notFound('User not found.');
    const notes = [];
    if (changes.role !== undefined && changes.role !== user.role) {
      if (!ROLES.includes(changes.role)) bad('Unknown role.');
      if (user.id === actor.id) bad('You can’t change your own role.');
      if (user.role === 'super_admin') await ensureAnotherAdmin(user.id);
      notes.push(`role ${user.role} → ${changes.role}`);
      user.role = changes.role;
      user.sessionVersion = (user.sessionVersion || 0) + 1;
      if (changes.role === 'super_admin') await store.setJSON('meta/super-admin-exists', { at: iso(now()) });
    }
    if (changes.disabled !== undefined && !!changes.disabled !== !!user.disabled) {
      if (user.id === actor.id) bad('You can’t disable your own account.');
      if (changes.disabled && user.role === 'super_admin') await ensureAnotherAdmin(user.id);
      user.disabled = !!changes.disabled;
      user.sessionVersion = (user.sessionVersion || 0) + 1;
      notes.push(user.disabled ? 'disabled' : 'enabled');
    }
    if (changes.name !== undefined) {
      const n = text(changes.name, 80);
      if (!n) bad('Enter a name.');
      if (n !== user.name) { notes.push('renamed'); user.name = n; }
    }
    if (changes.password !== undefined) {
      const problem = passwordProblem(changes.password);
      if (problem) bad(problem);
      user.passwordHash = hashPassword(changes.password);
      user.sessionVersion = (user.sessionVersion || 0) + 1;
      notes.push('password reset');
    }
    if (!notes.length) return user;
    await store.setJSON(`users/${user.id}`, user);
    await log(actor, 'admin.user_updated', { target: user.email, details: notes.join(', '), ...req });
    return user;
  }

  async function ensureAnotherAdmin(exceptId) {
    const others = (await listUsers()).filter((u) => u.role === 'super_admin' && !u.disabled && u.id !== exceptId);
    if (!others.length) bad('There must always be at least one active super admin.');
  }

  // ---------- tickets ----------
  const getTicket = (id) => store.getJSON(`tickets/${id}`);

  function canView(actor, ticket) {
    if (!actor || !ticket) return false;
    if (isStaff(actor)) return true;
    return actor.role === 'client' && ticket.clientId === actor.id;
  }

  async function loadVisible(actor, id) {
    const t = await getTicket(String(id || '').replace(/[^A-Z0-9-]/gi, ''));
    if (!t) notFound('Ticket not found.');
    // Clients get "not found" rather than "forbidden" for other people's tickets.
    if (!canView(actor, t)) notFound('Ticket not found.');
    return t;
  }

  async function createTicket(actor, input, req = {}) {
    if (!actor || actor.role !== 'client') deny('Only client accounts can open tickets.');
    const subject = text(input.subject, 140);
    const description = text(input.description, 8000);
    if (subject.length < 4) bad('Add a short subject (at least 4 characters).');
    if (description.length < 10) bad('Describe the problem in a little more detail.');
    const category = CATEGORIES.includes(input.category) ? input.category : 'General question';
    const priority = PRIORITIES.includes(input.priority) ? input.priority : 'normal';
    let id = ticketRef();
    // eslint-disable-next-line no-await-in-loop
    while (await getTicket(id)) id = ticketRef();
    const at = iso(now());
    const ticket = {
      id, subject, category, priority, status: 'open', description,
      clientId: actor.id, clientName: actor.name, clientEmail: actor.email, clientCompany: actor.company || '',
      assigneeId: null, assigneeName: null, createdAt: at, updatedAt: at, lastMessageAt: at, lastActor: 'client', messageCount: 0,
    };
    await store.setJSON(`tickets/${id}`, ticket);
    await log(actor, 'ticket.created', { target: id, details: `${priority} · ${category} · ${subject}`, ...req });
    if (input.attachment) await addAttachmentMessage(actor, ticket, input.attachment, '', req);
    return ticket;
  }

  async function listTickets(actor, { scope = 'all', status = '' } = {}) {
    if (!actor) deny();
    const keys = await store.listKeys('tickets/');
    let tickets = (await Promise.all(keys.map((k) => store.getJSON(k)))).filter(Boolean);
    if (actor.role === 'client') tickets = tickets.filter((t) => t.clientId === actor.id);
    else if (scope === 'unassigned') tickets = tickets.filter((t) => !t.assigneeId && !['resolved', 'closed'].includes(t.status));
    else if (scope === 'mine') tickets = tickets.filter((t) => t.assigneeId === actor.id);
    else if (scope === 'active') tickets = tickets.filter((t) => !['resolved', 'closed'].includes(t.status));
    if (status) tickets = tickets.filter((t) => t.status === status);
    return tickets.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  async function getTicketWithMessages(actor, id) {
    const ticket = await loadVisible(actor, id);
    const keys = await store.listKeys(`messages/${ticket.id}/`);
    let messages = (await Promise.all(keys.map((k) => store.getJSON(k)))).filter(Boolean);
    if (!isStaff(actor)) messages = messages.filter((m) => !m.internal);
    messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { ticket, messages };
  }

  // Agents can act on a ticket once it is assigned to them; super admins on any ticket.
  function canWorkOn(actor, ticket) {
    return isAdmin(actor) || (actor?.role === 'agent' && ticket.assigneeId === actor.id);
  }

  async function saveMessage(actor, ticket, { body, internal = false, attachment = null }) {
    const at = now();
    const msg = {
      id: newId(6), ticketId: ticket.id, authorId: actor.id, authorName: actor.name,
      authorRole: actor.role, body, internal: !!internal, attachment, createdAt: iso(at),
    };
    await store.setJSON(`messages/${ticket.id}/${iso(at)}_${msg.id}`, msg);
    return msg;
  }

  async function addAttachmentMessage(actor, ticket, attachment, body, req) {
    const { name, type, dataBase64 } = attachment || {};
    if (!ATTACHMENT_TYPES[type]) bad('That file type isn’t supported. Use an image, PDF, text, Word or Excel file.');
    const data = Buffer.from(String(dataBase64 || ''), 'base64');
    if (!data.length) bad('The attachment is empty.');
    if (data.length > MAX_ATTACHMENT_BYTES) bad('Attachments can be up to 4 MB.');
    const attId = newId();
    const safeName = text(name, 120).replace(/[^\w.\- ()]+/g, '_') || `file.${ATTACHMENT_TYPES[type]}`;
    await store.setBinary(`attachments/${attId}`, data, { ticketId: ticket.id, name: safeName, type, size: data.length });
    const msg = await saveMessage(actor, ticket, { body, attachment: { id: attId, name: safeName, type, size: data.length } });
    await log(actor, 'ticket.attachment', { target: ticket.id, details: safeName, ...req });
    return msg;
  }

  async function addMessage(actor, id, { body, internal = false, attachment = null }, req = {}) {
    const ticket = await loadVisible(actor, id);
    const clean = text(body, 8000);
    if (!clean && !attachment) bad('Write a message first.');
    if (ticket.status === 'closed') bad('This ticket is closed. Open a new ticket if you need more help.');
    if (isStaff(actor)) {
      if (!canWorkOn(actor, ticket)) deny('Assign the ticket to yourself before replying.');
    } else if (internal) {
      deny();
    }
    const msg = attachment
      ? await addAttachmentMessage(actor, ticket, attachment, clean, req)
      : await saveMessage(actor, ticket, { body: clean, internal: isStaff(actor) && internal });
    if (!attachment) await log(actor, internal ? 'ticket.note' : 'ticket.message', { target: ticket.id, details: clean.slice(0, 80), ...req });

    ticket.updatedAt = msg.createdAt;
    if (!msg.internal) {
      ticket.lastMessageAt = msg.createdAt;
      ticket.lastActor = isStaff(actor) ? 'staff' : 'client';
      ticket.messageCount = (ticket.messageCount || 0) + 1;
      // A client reply puts a waiting or resolved ticket back in the team's court.
      if (!isStaff(actor) && ['waiting_on_client', 'resolved'].includes(ticket.status)) {
        const from = ticket.status;
        ticket.status = ticket.assigneeId ? 'in_progress' : 'open';
        await log(actor, 'ticket.status_changed', { target: ticket.id, details: `${from} → ${ticket.status} (client replied)`, ...req });
      }
    }
    await store.setJSON(`tickets/${ticket.id}`, ticket);
    return { ticket, message: msg };
  }

  async function assignTicket(actor, id, assigneeId, req = {}) {
    if (!isStaff(actor)) deny();
    const ticket = await loadVisible(actor, id);
    let assignee = null;
    if (assigneeId) {
      assignee = await getUser(assigneeId);
      if (!assignee || !isStaff(assignee) || assignee.disabled) bad('Pick an active support agent.');
    }
    if (!isAdmin(actor)) {
      // Agents may only take an unassigned ticket for themselves, or release their own.
      const takingFree = assignee && assignee.id === actor.id && !ticket.assigneeId;
      const releasingOwn = !assignee && ticket.assigneeId === actor.id;
      if (!takingFree && !releasingOwn) deny(ticket.assigneeId && ticket.assigneeId !== actor.id ? 'This ticket is already assigned to someone else.' : 'Agents can only assign tickets to themselves.');
    }
    const from = ticket.assigneeName || 'unassigned';
    ticket.assigneeId = assignee ? assignee.id : null;
    ticket.assigneeName = assignee ? assignee.name : null;
    if (assignee && ticket.status === 'open') ticket.status = 'in_progress';
    ticket.updatedAt = iso(now());
    await store.setJSON(`tickets/${ticket.id}`, ticket);
    await log(actor, assignee ? 'ticket.assigned' : 'ticket.unassigned', { target: ticket.id, details: `${from} → ${assignee ? assignee.name : 'unassigned'}`, ...req });
    return ticket;
  }

  async function setStatus(actor, id, status, req = {}) {
    if (!STATUSES.includes(status)) bad('Unknown status.');
    const ticket = await loadVisible(actor, id);
    if (actor.role === 'client') {
      if (!['resolved', 'closed'].includes(status)) deny('You can mark your ticket as resolved or closed.');
    } else if (!canWorkOn(actor, ticket)) {
      deny('Assign the ticket to yourself before changing its status.');
    }
    if (ticket.status === status) return ticket;
    const from = ticket.status;
    ticket.status = status;
    ticket.updatedAt = iso(now());
    await store.setJSON(`tickets/${ticket.id}`, ticket);
    await log(actor, 'ticket.status_changed', { target: ticket.id, details: `${from} → ${status}`, ...req });
    return ticket;
  }

  async function getAttachment(actor, ticketId, attId) {
    const ticket = await loadVisible(actor, ticketId);
    const file = await store.getBinary(`attachments/${String(attId).replace(/[^a-f0-9]/g, '')}`);
    if (!file || file.metadata.ticketId !== ticket.id) notFound('File not found.');
    return file;
  }

  async function listStaff(actor) {
    if (!isStaff(actor)) deny();
    return (await listUsers()).filter((u) => isStaff(u) && !u.disabled).map((u) => ({ id: u.id, name: u.name, role: u.role }));
  }

  async function adminListUsers(actor) {
    if (!isAdmin(actor)) deny();
    return (await listUsers()).map(publicUser).sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
  }

  async function overview(actor) {
    if (!isAdmin(actor)) deny();
    const tickets = await listTickets(actor);
    const users = await listUsers();
    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    const byPriority = Object.fromEntries(PRIORITIES.map((p) => [p, 0]));
    for (const t of tickets) { byStatus[t.status] += 1; byPriority[t.priority] += 1; }
    const agents = users.filter(isStaff).map((u) => {
      const mine = tickets.filter((t) => t.assigneeId === u.id);
      return {
        id: u.id, name: u.name, email: u.email, role: u.role, disabled: !!u.disabled, lastLoginAt: u.lastLoginAt || null,
        active: mine.filter((t) => !['resolved', 'closed'].includes(t.status)).length,
        resolved: mine.filter((t) => ['resolved', 'closed'].includes(t.status)).length,
      };
    });
    return {
      tickets: { total: tickets.length, unassigned: tickets.filter((t) => !t.assigneeId && !['resolved', 'closed'].includes(t.status)).length, byStatus, byPriority },
      users: { clients: users.filter((u) => u.role === 'client').length, agents: users.filter((u) => u.role === 'agent').length, admins: users.filter((u) => u.role === 'super_admin').length },
      agents,
    };
  }

  return {
    log, listLog, getUser, findByEmail, signUpClient, authenticate, userForSession, signOut, superAdminExists, setupFirstAdmin,
    adminCreateUser, adminUpdateUser, adminListUsers, listStaff, overview,
    createTicket, listTickets, getTicketWithMessages, addMessage, assignTicket, setStatus, getAttachment,
  };
}
