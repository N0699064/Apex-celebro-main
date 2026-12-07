// Which accounts the one-time setup creates. Override with env vars if they ever change:
//   SUPPORT_ADMIN_EMAIL    super admin email      (default below)
//   SUPPORT_AGENT_EMAILS   support engineer emails, comma-separated (default below)
// Emails only: passwords are never stored in config. The person running setup types them.
export const DEFAULT_ADMIN_EMAIL = 'ceo@apexcerebro.co.uk';
export const DEFAULT_AGENT_EMAILS = 'jeff4conrad@hotmail.com';

const email = (e) => String(e || '').trim().toLowerCase();

export function setupAccounts(env = process.env) {
  const adminEmail = email(env.SUPPORT_ADMIN_EMAIL) || DEFAULT_ADMIN_EMAIL;
  const agents = String(env.SUPPORT_AGENT_EMAILS || DEFAULT_AGENT_EMAILS)
    .split(',').map(email).filter(Boolean).filter((e) => e !== adminEmail);
  return {
    admin: { email: adminEmail, name: 'Super admin', role: 'super_admin' },
    agents: [...new Set(agents)].map((e) => ({ email: e, name: 'Support engineer', role: 'agent' })),
  };
}
