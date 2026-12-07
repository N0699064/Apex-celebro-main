// Creates a super admin account from the command line (prompts for the password; nothing is
// stored in code or shell history).
//
//   Local file store:  npm run support:create-admin -- --email you@example.com --name "Your Name"
//   Live Netlify site: SUPPORT_STORE=netlify NETLIFY_SITE_ID=<site id> NETLIFY_AUTH_TOKEN=<token> \
//                        npm run support:create-admin -- --email ... --name ...
// The easier way on the live site is the /support/setup page (see netlify/SUPPORT.md).
import path from 'node:path';
import readline from 'node:readline';
import { createFileStore, createNetlifyStore } from '../netlify/lib/support/store.mjs';
import { createSupport } from '../netlify/lib/support/core.mjs';

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : ''; };

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

const email = arg('email');
const name = arg('name');
if (!email || !name) { console.error('Usage: npm run support:create-admin -- --email you@example.com --name "Your Name"'); process.exit(1); }

const store = process.env.SUPPORT_STORE === 'netlify'
  ? await createNetlifyStore({ siteID: process.env.NETLIFY_SITE_ID, token: process.env.NETLIFY_AUTH_TOKEN })
  : createFileStore(process.env.SUPPORT_STORE_DIR || path.resolve('.support-data'));
const support = createSupport({ store });

const password = process.env.SUPPORT_ADMIN_PASSWORD || await askHidden('Password (10+ characters, letters and numbers): ');
try {
  const user = await support.adminCreateUser({ role: 'super_admin', id: 'cli', name: 'Command line' }, { email, name, password, role: 'super_admin' });
  console.log(`Super admin created for ${user.email}.`);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
