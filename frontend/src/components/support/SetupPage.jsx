import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, ArrowRight } from 'lucide-react';
import { Input } from '../ui/input';
import { api } from './api';
import { PortalShell, Field, ErrorNote, Spinner, NotConfigured, useSession, cardCls, inputCls, primaryBtn } from './ui';

// One-time page to create the first super admin. Needs SUPPORT_SETUP_TOKEN set on the server
// and stops working as soon as a super admin exists.
const SetupPage = () => {
  const navigate = useNavigate();
  const session = useSession();
  const [form, setForm] = useState({ token: '', name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { await api('/setup', { method: 'POST', body: form }); navigate('/support/admin'); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  let body;
  if (session.loading) body = <Spinner />;
  else if (!session.config?.configured) body = <NotConfigured error={session.error} />;
  else if (!session.config.setupRequired) body = <div className={`${cardCls} max-w-lg mx-auto p-8 text-center`}><h2 className="font-display font-bold text-ink text-2xl">Setup is complete</h2><p className="text-ink/60 mt-3">A super admin already exists. Sign in at the super admin page.</p><button onClick={() => navigate('/support/admin')} className={`${primaryBtn} mt-6`}>Super admin sign-in <ArrowRight size={16} /></button></div>;
  else {
    body = (
      <form onSubmit={submit} className={`${cardCls} max-w-lg mx-auto p-7 sm:p-10 space-y-5`} noValidate>
        <h2 className="font-display font-bold text-ink text-2xl">Create the first super admin</h2>
        <p className="text-ink/60 text-[15px]">Enter the setup token you saved as <code className="text-brand-600">SUPPORT_SETUP_TOKEN</code> in Netlify. This page turns itself off once done.</p>
        <Field label="Setup token" required><Input type="password" autoComplete="off" value={form.token} onChange={set('token')} className={inputCls} /></Field>
        <Field label="Your name" required><Input value={form.name} onChange={set('name')} className={inputCls} /></Field>
        <Field label="Email" required><Input type="email" value={form.email} onChange={set('email')} className={inputCls} /></Field>
        <Field label="Password" required hint="At least 10 characters, with letters and numbers."><Input type="password" autoComplete="new-password" value={form.password} onChange={set('password')} className={inputCls} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" disabled={busy} className={`${primaryBtn} w-full py-3.5`}>{busy && <Loader2 size={16} className="animate-spin" />} Create super admin</button>
      </form>
    );
  }
  return <PortalShell eyebrow="First-time setup" title="Support portal setup" compact>{body}</PortalShell>;
};

export default SetupPage;
