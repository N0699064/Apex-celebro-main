// Optional email notifications through Resend (already used by the meeting-prep function).
// Only runs when RESEND_API_KEY, SUPPORT_NOTIFY_FROM and a recipient are set. Failures never
// break a request. Each attempt is written to the activity log as email.sent / email.failed /
// email.skipped so the super admin can see whether alerts went out.
const SITE = (env) => (env.SUPPORT_SITE_URL || 'https://apexcerebro.co.uk').replace(/\/$/, '');

async function send(env, { to, subject, text }) {
  if (!env.RESEND_API_KEY || !env.SUPPORT_NOTIFY_FROM) return { status: 'skipped', reason: 'email not configured' };
  try {
    const { Resend } = await import('resend');
    const resend = new Resend(env.RESEND_API_KEY);
    const { error } = await resend.emails.send({ from: env.SUPPORT_NOTIFY_FROM, to: String(to).split(',').map((s) => s.trim()).filter(Boolean), subject, text });
    if (error) return { status: 'failed', reason: String(error.name || error.message || 'resend error').slice(0, 120) };
    return { status: 'sent' };
  } catch (err) {
    return { status: 'failed', reason: String(err?.name || 'error').slice(0, 120) };
  }
}

const recipients = (to) => String(to || '').split(',').map((s) => s.trim()).filter(Boolean).join(', ');

async function attempt(env, opts, support, kind, target) {
  const result = opts.to ? await send(env, opts) : { status: 'skipped', reason: 'no recipient configured' };
  if (support?.log) {
    await support.log(null, `email.${result.status}`, { target, details: `${kind}${result.reason ? ` · ${result.reason}` : ''}${opts.to ? ` · to ${recipients(opts.to)}` : ''}` }).catch(() => {});
  }
  return result.status === 'sent';
}

export function notifyNewTicket(env, ticket, support) {
  return attempt(env, {
    to: env.SUPPORT_NOTIFY_TO,
    subject: `[${ticket.id}] New ${ticket.priority} ticket: ${ticket.subject}`,
    text: `${ticket.clientName} (${ticket.clientEmail}) opened a ticket.\n\nCategory: ${ticket.category}\nPriority: ${ticket.priority}\n\n${ticket.description}\n\nOpen the queue: ${SITE(env)}/support/agent`,
  }, support, 'new ticket', ticket.id);
}

export function notifyClientReply(env, ticket, support) {
  return attempt(env, {
    to: ticket.clientEmail,
    subject: `[${ticket.id}] New reply on your support ticket`,
    text: `Hi ${ticket.clientName},\n\nOur support team has replied to your ticket "${ticket.subject}".\n\nRead and reply here: ${SITE(env)}/support/client/tickets/${ticket.id}\n\nAPEX CEREBRO Support`,
  }, support, 'reply to client', ticket.id);
}
