import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, ArrowRight } from 'lucide-react';
import { Input } from '../ui/input';
import { api } from './api';
import { PortalShell, Field, ErrorNote, Spinner, NotConfigured, useSession, cardCls, inputCls, primaryBtn } from './ui';

// One-time page to create the first super admin and support engineer account(s). Needs SUPPORT_SETUP_TOKEN set on the server
// and stops working as soon as a super admin exists.
const SetupPage = () => {
  const navigate = useNavigate();
  const session = useSession();
  const accounts = session.config?.setupAccounts;
  const [token, setToken] = useState('');
  const [admin, setAdmin] = useState({ email: '', name: 'Super admin', password: '', confirm: '' });
  const [agents, setAgents] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const setAdminField = (k) => (e) => setAdmin((a) => ({ ...a, [k]: e.target.value }));
  const setAgentField = (i, k) => (e) => setAgents((cur) => cur.map((g, j) => (j === i ? { ...g, [k]: e.target.value } : g)));

  // Prefill the configured emails once the config arrives.
  useEffect(() => {
    if (!accounts) return;
    setAdmin((a) => ({ ...a, email: a.email || accounts.admin.email, name: a.name || accounts.admin.name }));
    setAgents((cur) => (cur.length ? cur : accounts.agents.map((g) => ({ email: g.email, name: g.name, password: '', confirm: '' }))));
  }, [accounts]);

  const submit = async (e) => {
    e.preventDefault(); setError('');
    if (admin.password !== admin.confirm) { setError('The super admin passwords don’t match.'); return; }
    for (const g of agents) if (g.password !== g.confirm) { setError(`The passwords for ${g.email} don’t match.`); return; }
    setBusy(true);
    try {
      await api('/setup', { method: 'POST', body: { token, admin: { email: admin.email, name: admin.name, password: admin.password }, agents: agents.map(({ email, name, password }) => ({ email, name, password })) } });
      navigate('/support/admin');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  let body;
  if (session.loading) body = <Spinner />;
  else if (!session.config?.configured) body = <NotConfigured error={session.error} />;
  else if (!session.config.setupRequired) body = <div className={`${cardCls} max-w-lg mx-auto p-8 text-center`}><h2 className="font-display font-bold text-ink text-2xl">Setup is complete</h2><p className="text-ink/60 mt-3">A super admin already exists. Sign in at the super admin page.</p><button onClick={() => navigate('/support/admin')} className={`${primaryBtn} mt-6`}>Super admin sign-in <ArrowRight size={16} /></button></div>;
  else {
    body = (
      <form onSubmit={submit} className={`${cardCls} max-w-3xl mx-auto p-7 sm:p-10 space-y-8`} noValidate data-testid="setup-form">
        <div>
          <h2 className="font-display font-bold text-ink text-2xl">Create the first accounts</h2>
          <p className="text-ink/60 text-[15px] mt-2">One setup run creates the super admin and the support engineer accounts below. Enter the setup token you saved as <code className="text-brand-600">SUPPORT_SETUP_TOKEN</code> in Netlify, then choose a password for each account. This page turns itself off once done.</p>
        </div>
        <Field label="Setup token" required><Input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} className={inputCls} data-testid="setup-token" /></Field>

        <fieldset className="rounded-[20px] border border-black/8 bg-[#F4F6FB]/60 p-5 sm:p-6 space-y-5" data-testid="setup-admin">
          <legend className="px-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Super admin</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="Name" required><Input value={admin.name} onChange={setAdminField('name')} className={inputCls} data-testid="setup-admin-name" /></Field>
            <Field label="Email" required><Input type="email" value={admin.email} onChange={setAdminField('email')} className={inputCls} data-testid="setup-admin-email" /></Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="Password" required hint="At least 10 characters, with letters and numbers."><Input type="password" autoComplete="new-password" value={admin.password} onChange={setAdminField('password')} className={inputCls} data-testid="setup-admin-password" /></Field>
            <Field label="Confirm password" required><Input type="password" autoComplete="new-password" value={admin.confirm} onChange={setAdminField('confirm')} className={inputCls} data-testid="setup-admin-confirm" /></Field>
          </div>
        </fieldset>

        {agents.map((g, i) => (
          <fieldset key={i} className="rounded-[20px] border border-black/8 bg-[#F4F6FB]/60 p-5 sm:p-6 space-y-5" data-testid={`setup-agent-${i}`}>
            <legend className="px-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Support engineer{agents.length > 1 ? ` ${i + 1}` : ''}</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label="Name" required><Input value={g.name} onChange={setAgentField(i, 'name')} className={inputCls} /></Field>
              <Field label="Email" required><Input type="email" value={g.email} onChange={setAgentField(i, 'email')} className={inputCls} data-testid={`setup-agent-${i}-email`} /></Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label="Password" required hint="At least 10 characters, with letters and numbers."><Input type="password" autoComplete="new-password" value={g.password} onChange={setAgentField(i, 'password')} className={inputCls} data-testid={`setup-agent-${i}-password`} /></Field>
              <Field label="Confirm password" required><Input type="password" autoComplete="new-password" value={g.confirm} onChange={setAgentField(i, 'confirm')} className={inputCls} /></Field>
            </div>
          </fieldset>
        ))}

        <ErrorNote>{error}</ErrorNote>
        <button type="submit" disabled={busy} className={`${primaryBtn} w-full py-3.5`} data-testid="setup-submit">{busy && <Loader2 size={16} className="animate-spin" />} Create accounts</button>
      </form>
    );
  }
  return <PortalShell eyebrow="First-time setup" title="Support portal setup" compact>{body}</PortalShell>;
};

export default SetupPage;
