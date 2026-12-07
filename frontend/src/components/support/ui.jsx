import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, LogOut, Loader2, AlertCircle } from 'lucide-react';
import Navbar from '../apex/Navbar';
import Footer from '../apex/Footer';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { api } from './api';

export const inputCls = 'h-12 rounded-xl border-black/12 bg-white text-ink placeholder:text-ink/35 focus-visible:ring-brand-600 focus-visible:ring-2';
export const selectCls = 'h-12 w-full rounded-xl border border-black/12 bg-white px-3.5 text-[15px] text-ink focus:outline-none focus:ring-2 focus:ring-brand-600';
export const textareaCls = 'w-full rounded-xl border border-black/12 bg-white px-4 py-3 text-[15px] text-ink placeholder:text-ink/35 focus:outline-none focus:ring-2 focus:ring-brand-600 resize-y';
export const cardCls = 'bg-white rounded-[24px] border border-black/8 shadow-[0_20px_50px_rgba(2,16,72,0.06)]';
export const primaryBtn = 'inline-flex items-center justify-center gap-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold text-[14px] px-6 py-3 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed group';
export const secondaryBtn = 'inline-flex items-center justify-center gap-2 rounded-full border border-brand-600/50 text-brand-600 hover:bg-brand-600 hover:text-white font-bold text-[14px] px-5 py-2.5 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed';
export const ghostBtn = 'inline-flex items-center justify-center gap-2 rounded-full border border-black/10 text-ink/75 hover:border-ink hover:text-ink font-semibold text-[13px] px-4 py-2 transition-colors disabled:opacity-50';

export const ROLE_LABEL = { client: 'Client', agent: 'Support agent', super_admin: 'Super admin' };
export const STATUS_LABEL = { open: 'Open', in_progress: 'In progress', waiting_on_client: 'Waiting on client', resolved: 'Resolved', closed: 'Closed' };
const STATUS_STYLE = {
  open: 'bg-brand-50 text-brand-700 border-brand-200',
  in_progress: 'bg-amber-50 text-amber-700 border-amber-200',
  waiting_on_client: 'bg-violet-50 text-violet-700 border-violet-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
};
const PRIORITY_STYLE = {
  low: 'text-ink/50', normal: 'text-ink/70', high: 'text-orange-600', urgent: 'text-red-600',
};
const PRIORITY_DOT = { low: 'bg-ink/25', normal: 'bg-brand-400', high: 'bg-orange-500', urgent: 'bg-red-600' };

export const StatusBadge = ({ status }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px] font-bold ${STATUS_STYLE[status] || STATUS_STYLE.closed}`}>
    {STATUS_LABEL[status] || status}
  </span>
);

export const PriorityBadge = ({ priority }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-bold uppercase tracking-wider ${PRIORITY_STYLE[priority] || ''}`}>
    <span className={`w-1.5 h-1.5 rounded-full ${PRIORITY_DOT[priority] || 'bg-ink/25'}`}></span>{priority}
  </span>
);

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const fmtAgo = (iso) => {
  if (!iso) return '—';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export const ErrorNote = ({ children }) => (children ? (
  <p className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700" role="alert">
    <AlertCircle size={16} className="mt-0.5 flex-shrink-0" /> <span>{children}</span>
  </p>
) : null);

export const Spinner = ({ label = 'Loading…' }) => (
  <div className="flex items-center justify-center gap-2 py-16 text-ink/50 text-sm"><Loader2 size={18} className="animate-spin" /> {label}</div>
);

export const Field = ({ label, required, children, hint }) => (
  <div className="space-y-2">
    <Label className="text-ink font-semibold">{label} {required && <span className="text-brand-600">*</span>}</Label>
    {children}
    {hint && <p className="text-xs text-ink/45">{hint}</p>}
  </div>
);

// Loads the signed-in user once. `role` is the account type this page needs.
export function useSession() {
  const [state, setState] = useState({ loading: true, user: null, config: null, error: '' });
  const refresh = useCallback(async () => {
    try {
      const [config, me] = await Promise.all([api('/config'), api('/auth/me').catch((e) => (e.status === 503 ? { user: null } : Promise.reject(e)))]);
      setState({ loading: false, user: me.user, config, error: '' });
    } catch (e) {
      setState({ loading: false, user: null, config: null, error: e.message });
    }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  return { ...state, refresh, setUser: (user) => setState((s) => ({ ...s, user })) };
}

// Page frame shared by every support screen: site navbar, dark hero band, light content area, footer.
export const PortalShell = ({ eyebrow, title, subtitle, user, onSignOut, actions, children, compact }) => {
  useEffect(() => { window.scrollTo(0, 0); }, []);
  return (
    <div className="bg-white min-h-screen flex flex-col">
      <Navbar />
      <section className={`relative bg-ink overflow-hidden ${compact ? 'pt-28 pb-14 lg:pt-32 lg:pb-16' : 'pt-32 pb-20 lg:pt-40 lg:pb-24'}`}>
        <div className="absolute -top-40 right-1/4 w-[700px] h-[700px] rounded-full bg-brand-600/20 blur-[140px] pointer-events-none"></div>
        <div className="absolute inset-0 opacity-[0.10] pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.35) 1px, transparent 0)', backgroundSize: '42px 42px' }}></div>
        <div className="container mx-auto px-6 relative z-10">
          <div className={`flex flex-col ${user ? 'lg:flex-row lg:items-end lg:justify-between' : 'items-center text-center'} gap-6`}>
            <div className={user ? '' : 'max-w-3xl'}>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-4 py-1.5 mb-5">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-400"></span>
                <span className="text-white/85 text-[11px] font-semibold tracking-[0.22em] uppercase">{eyebrow}</span>
              </div>
              <h1 className={`font-display font-bold text-white leading-tight ${compact ? 'text-3xl lg:text-5xl' : 'text-4xl lg:text-6xl'}`}>{title}</h1>
              {subtitle && <p className="text-white/65 text-lg mt-4 max-w-2xl leading-relaxed mx-auto lg:mx-0">{subtitle}</p>}
            </div>
            {user && (
              <div className="flex flex-wrap items-center gap-3">
                {actions}
                <div className="flex items-center gap-3 rounded-full bg-white/10 border border-white/15 pl-2 pr-2 py-1.5">
                  <span className="w-9 h-9 rounded-full bg-brand-600 text-white font-bold text-sm flex items-center justify-center">{(user.name || '?').slice(0, 1).toUpperCase()}</span>
                  <span className="pr-1">
                    <span className="block text-white text-sm font-bold leading-tight">{user.name}</span>
                    <span className="block text-white/55 text-[11px] uppercase tracking-wider">{ROLE_LABEL[user.role]}</span>
                  </span>
                  <button onClick={onSignOut} className="w-9 h-9 rounded-full bg-white/10 hover:bg-white hover:text-ink text-white flex items-center justify-center transition-colors" aria-label="Sign out" title="Sign out" data-testid="support-signout">
                    <LogOut size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
      <section className="bg-[#F4F6FB] flex-grow py-10 lg:py-14">
        <div className="container mx-auto px-4 sm:px-6">{children}</div>
      </section>
      <Footer />
    </div>
  );
};

// Sign-in (and, for clients, sign-up) card used by each of the three portals.
export const AuthPanel = ({ portal, allowSignup, onSignedIn, title, blurb }) => {
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ email: '', password: '', name: '', company: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const out = mode === 'signup'
        ? await api('/auth/signup', { method: 'POST', body: form })
        : await api('/auth/login', { method: 'POST', body: { email: form.email, password: form.password, portal } });
      onSignedIn(out.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${cardCls} max-w-lg mx-auto p-7 sm:p-10`} data-testid={`auth-panel-${portal}`}>
      <h2 className="font-display font-bold text-ink text-2xl">{mode === 'signup' ? 'Create your client account' : title}</h2>
      <p className="text-ink/60 mt-2 leading-relaxed text-[15px]">{mode === 'signup' ? 'Raise tickets and talk to our support team in one place.' : blurb}</p>
      {allowSignup && (
        <div className="mt-6 grid grid-cols-2 gap-1 rounded-full bg-[#F4F6FB] p-1">
          {['signin', 'signup'].map((m) => (
            <button key={m} type="button" onClick={() => { setMode(m); setError(''); }} className={`rounded-full py-2.5 text-sm font-bold transition-colors ${mode === m ? 'bg-white text-ink shadow-sm' : 'text-ink/50 hover:text-ink'}`}>
              {m === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={submit} className="mt-7 space-y-5" noValidate>
        {mode === 'signup' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="Your name" required><Input value={form.name} onChange={set('name')} autoComplete="name" placeholder="Jane Smith" className={inputCls} /></Field>
            <Field label="Business"><Input value={form.company} onChange={set('company')} autoComplete="organization" placeholder="Acme Ltd" className={inputCls} /></Field>
          </div>
        )}
        <Field label="Email" required><Input type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@yourbusiness.com" className={inputCls} data-testid="auth-email" /></Field>
        <Field label="Password" required hint={mode === 'signup' ? 'At least 10 characters, with letters and numbers.' : undefined}>
          <Input type="password" value={form.password} onChange={set('password')} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} className={inputCls} data-testid="auth-password" />
        </Field>
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" disabled={busy} className={`${primaryBtn} w-full py-3.5 text-[15px]`} data-testid="auth-submit">
          {busy ? <Loader2 size={17} className="animate-spin" /> : null}
          {mode === 'signup' ? 'Create account' : 'Sign in'}
          {!busy && <ArrowRight size={17} className="transition-transform group-hover:translate-x-1 duration-300" />}
        </button>
      </form>
    </div>
  );
};

export function useSignOut(session) {
  const navigate = useNavigate();
  return async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch (_) { /* already signed out */ }
    session.setUser(null);
    navigate('/support');
  };
}

// Shown when a signed-in account opens another role's portal.
export const WrongPortal = ({ user, onSignOut }) => {
  const navigate = useNavigate();
  const home = { client: '/support/client', agent: '/support/agent', super_admin: '/support/admin' }[user.role];
  return (
    <div className={`${cardCls} max-w-lg mx-auto p-8 sm:p-10 text-center`}>
      <h2 className="font-display font-bold text-ink text-2xl">You’re signed in as a {ROLE_LABEL[user.role].toLowerCase()}</h2>
      <p className="text-ink/60 mt-3">This area is for a different kind of account. Go to your own portal, or sign out to use another account.</p>
      <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
        <button onClick={() => navigate(home)} className={primaryBtn}>Go to my portal <ArrowRight size={16} /></button>
        <button onClick={onSignOut} className={secondaryBtn}>Sign out</button>
      </div>
    </div>
  );
};

export const NotConfigured = ({ error }) => (
  <div className={`${cardCls} max-w-lg mx-auto p-8 text-center`}>
    <h2 className="font-display font-bold text-ink text-2xl">Support is being set up</h2>
    <p className="text-ink/60 mt-3">{error || 'The support service isn’t available right now.'} In the meantime, email <a href="mailto:ceo@apexcerebro.co.uk" className="text-brand-600 font-semibold">ceo@apexcerebro.co.uk</a>.</p>
  </div>
);
