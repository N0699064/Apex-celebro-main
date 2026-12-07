// One-time setup from the command line: creates the super admin and the support engineer
// account(s) together, the same as the /support/setup page. It asks for each password without
// showing it; nothing is stored in code or shell history. It refuses to run once setup is done.
//
//   Local file store:  npm run support:setup
//   Live Netlify site: SUPPORT_STORE=netlify NETLIFY_SITE_ID=<site id> NETLIFY_AUTH_TOKEN=<token> \
//                        CONTEXT=production npm run support:setup
// The easier way on the live site is the /support/setup page (see netlify/SUPPORT.md).
//
// Emails come from SUPPORT_ADMIN_EMAIL / SUPPORT_AGENT_EMAILS (defaults in
// netlify/lib/support/setup-config.mjs). Override with --admin-email / --agent-email.
import path from 'node:path';
import readline from 'node:readline';
import { createFileStore, createNetlifyStore } from '../netlify/lib/support/store.mjs';
import { createSupport } from '../netlify/lib/support/core.mjs';
import { setupAccounts } from '../netlify/lib/support/setup-config.mjs';

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : ''; };

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

async function askPassword(label) {
  for (;;) {
    const a = await askHidden(`Password for ${label} (10+ characters, letters and numbers): `);
    const b = await askHidden(`Confirm password for ${label}: `);
    if (a === b) return a;
    console.log('Those didn’t match. Try again.');
  }
}

const defaults = setupAccounts(process.env);
const adminEmail = arg('admin-email') || defaults.admin.email;
const agentEmails = arg('agent-email') ? [arg('agent-email')] : defaults.agents.map((a) => a.email);

const store = process.env.SUPPORT_STORE === 'netlify'
  ? await createNetlifyStore({ siteID: process.env.NETLIFY_SITE_ID, token: process.env.NETLIFY_AUTH_TOKEN })
  : createFileStore(process.env.SUPPORT_STORE_DIR || path.resolve('.support-data'));
const support = createSupport({ store });

if (await support.superAdminExists()) {
  console.error('Setup has already been completed. Manage accounts from the super admin portal instead.');
  process.exit(1);
}
console.log(`Super admin: ${adminEmail}`);
agentEmails.forEach((e) => console.log(`Support engineer: ${e}`));

const admin = { email: adminEmail, name: arg('admin-name') || defaults.admin.name, password: await askPassword(`super admin ${adminEmail}`) };
const agents = [];
for (const email of agentEmails) {
  const d = defaults.agents.find((a) => a.email === email);
  agents.push({ email, name: d?.name || email, password: await askPassword(`support engineer ${email}`) });
}
try {
  const out = await support.setupFirstAdmin({ admin, agents });
  console.log(`Created super admin ${out.admin.email} and support engineer${out.agents.length === 1 ? '' : 's'} ${out.agents.map((a) => a.email).join(', ')}. Setup is now locked.`);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
