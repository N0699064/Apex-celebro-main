// Optional email notifications through Resend (already used by the meeting-prep function).
// Only runs when RESEND_API_KEY and SUPPORT_NOTIFY_FROM are set; failures never break a request.
const SITE = (env) => (env.SUPPORT_SITE_URL || 'https://apexcerebro.co.uk').replace(/\/$/, '');

async function send(env, { to, subject, text }) {
  if (!env.RESEND_API_KEY || !env.SUPPORT_NOTIFY_FROM || !to) return false;
  try {
    const { Resend } = await import('resend');
    const resend = new Resend(env.RESEND_API_KEY);
    await resend.emails.send({ from: env.SUPPORT_NOTIFY_FROM, to: String(to).split(',').map((s) => s.trim()).filter(Boolean), subject, text });
    return true;
  } catch (err) {
    console.error('support notify failed:', err?.name || 'error');
    return false;
  }
}

export function notifyNewTicket(env, ticket) {
  return send(env, {
    to: env.SUPPORT_NOTIFY_TO,
    subject: `[${ticket.id}] New ${ticket.priority} ticket: ${ticket.subject}`,
    text: `${ticket.clientName} (${ticket.clientEmail}) opened a ticket.\n\nCategory: ${ticket.category}\nPriority: ${ticket.priority}\n\n${ticket.description}\n\nOpen the queue: ${SITE(env)}/support/agent`,
  });
}

export function notifyClientReply(env, ticket) {
  return send(env, {
    to: ticket.clientEmail,
    subject: `[${ticket.id}] New reply on your support ticket`,
    text: `Hi ${ticket.clientName},\n\nOur support team has replied to your ticket "${ticket.subject}".\n\nRead and reply here: ${SITE(env)}/support/client/tickets/${ticket.id}\n\nAPEX CEREBRO Support`,
  });
}
