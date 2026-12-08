// Support portal API (tickets, staff, super admin dashboard, visitor counting).
// Reached at /api/support/* through the rewrite in public/_redirects and netlify.toml.
//
// Env vars (Netlify > Site configuration > Environment variables):
//   SUPPORT_SESSION_SECRET  required, 32+ random characters; signs sign-in sessions
//   SUPPORT_SETUP_TOKEN     only while creating the first super admin at /support/setup
//   SUPPORT_NOTIFY_FROM, SUPPORT_NOTIFY_TO, SUPPORT_SITE_URL  optional email alerts (uses RESEND_API_KEY)
import { getSupportStore } from '../lib/support/store.mjs';
import { createHandler } from '../lib/support/router.mjs';

const handlers = new Map();

// The hostname can come from the URL or, behind Netlify's proxy, the forwarded-host header.
function requestHostname(req) {
  const fwd = req.headers.get('x-forwarded-host');
  if (fwd) return fwd.split(',')[0].trim();
  try { return new URL(req.url).hostname; } catch { return ''; }
}

export default async (req, context) => {
  const host = requestHostname(req);
  if (!handlers.has(host)) handlers.set(host, createHandler({ store: await getSupportStore(process.env, host), env: process.env }));
  return handlers.get(host)(req, context);
};
