// Support portal API (tickets, staff, super admin dashboard, visitor counting).
// Reached at /api/support/* through the rewrite in public/_redirects and netlify.toml.
//
// Env vars (Netlify > Site configuration > Environment variables):
//   SUPPORT_SESSION_SECRET  required, 32+ random characters; signs sign-in sessions
//   SUPPORT_SETUP_TOKEN     only while creating the first super admin at /support/setup
//   SUPPORT_NOTIFY_FROM, SUPPORT_NOTIFY_TO, SUPPORT_SITE_URL  optional email alerts (uses RESEND_API_KEY)
import { getSupportStore } from '../lib/support/store.mjs';
import { createHandler } from '../lib/support/router.mjs';

let handler;

export default async (req, context) => {
  if (!handler) handler = createHandler({ store: await getSupportStore(), env: process.env });
  return handler(req, context);
};
