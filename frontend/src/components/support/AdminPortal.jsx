import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Routes, Route, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import {
  LayoutDashboard, Ticket, Users, ScrollText, Eye, UserRound, Bot, Inbox, Plus, Loader2, RefreshCw, Search, ShieldCheck,
} from 'lucide-react';
import { Input } from '../ui/input';
import { api } from './api';
import {
  PortalShell, AuthPanel, WrongPortal, NotConfigured, Spinner, ErrorNote, Field, useSession, useSignOut,
  cardCls, inputCls, selectCls, primaryBtn, ghostBtn, StatusBadge, fmtDate, fmtAgo, ROLE_LABEL, STATUS_LABEL,
} from './ui';
import TicketList from './TicketList';
import TicketThread from './TicketThread';

const BASE = '/support/admin';
const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tickets', label: 'All tickets', icon: Ticket },
  { id: 'team', label: 'Accounts', icon: Users },
  { id: 'activity', label: 'Activity log', icon: ScrollText },
];

const ACTION_LABEL = {
  'auth.signup': 'Client signed up', 'auth.login': 'Signed in', 'auth.login_failed': 'Failed sign-in', 'auth.logout': 'Signed out',
  'ticket.created': 'Ticket created', 'ticket.assigned': 'Ticket assigned', 'ticket.unassigned': 'Ticket released',
  'ticket.status_changed': 'Status changed', 'ticket.message': 'Message sent', 'ticket.note': 'Internal note', 'ticket.attachment': 'File attached',
  'admin.user_created': 'Account created', 'admin.user_updated': 'Account changed', 'setup.super_admin_created': 'First super admin created', 'setup.account_created': 'Setup account created', 'setup.failed': 'Failed setup attempt',
  'email.sent': 'Email alert sent', 'email.failed': 'Email alert failed', 'email.skipped': 'Email alert skipped',
};
const ACTION_TONE = (a) => (a.includes('failed') ? 'bg-red-50 text-red-700' : a.startsWith('admin') || a.startsWith('setup') ? 'bg-violet-50 text-violet-700' : a.startsWith('ticket') ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600');

const Stat = ({ icon: I, label, value, sub, tone = 'text-ink' }) => (
  <div className={`${cardCls} p-5`}>
    <div className="flex items-center justify-between">
      <p className="text-ink/50 text-[12px] font-bold uppercase tracking-wider">{label}</p>
      <span className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center"><I size={17} /></span>
    </div>
    <p className={`font-display font-bold text-3xl mt-2 ${tone}`}>{value}</p>
    {sub && <p className="text-ink/45 text-[12px] mt-1">{sub}</p>}
  </div>
);

const Panel = ({ title, action, children, className = '' }) => (
  <div className={`${cardCls} p-6 ${className}`}>
    <div className="flex items-center justify-between gap-3 mb-5">
      <h3 className="font-display font-bold text-ink text-lg">{title}</h3>
      {action}
    </div>
    {children}
  </div>
);

const ActivityRows = ({ entries, compact }) => (
  <div className="overflow-x-auto -mx-6">
    <table className="w-full text-left text-sm min-w-[640px]">
      <thead>
        <tr className="text-[11px] uppercase tracking-wider text-ink/40 border-b border-black/8">
          <th className="font-bold py-2.5 pl-6 pr-3">When</th><th className="font-bold py-2.5 px-3">Who</th><th className="font-bold py-2.5 px-3">What</th>
          <th className="font-bold py-2.5 px-3">Details</th>{!compact && <th className="font-bold py-2.5 px-3 pr-6">IP / region</th>}
        </tr>
      </thead>
      <tbody>
        {entries.map((e) => (
          <tr key={e.id} className="border-b border-black/5 last:border-0 align-top">
            <td className="py-3 pl-6 pr-3 whitespace-nowrap text-ink/55" title={e.at}>{compact ? fmtAgo(e.at) : fmtDate(e.at)}</td>
            <td className="py-3 px-3"><span className="font-semibold text-ink">{e.actorName}</span><span className="block text-[11px] text-ink/40 uppercase tracking-wider">{ROLE_LABEL[e.actorRole] || 'Visitor'}</span></td>
            <td className="py-3 px-3"><span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-bold ${ACTION_TONE(e.action)}`}>{ACTION_LABEL[e.action] || e.action}</span></td>
            <td className="py-3 px-3 text-ink/70 max-w-[360px]"><span className="font-mono text-[12px] text-brand-600 mr-1.5">{e.target}</span>{e.details}</td>
            {!compact && <td className="py-3 px-3 pr-6 whitespace-nowrap text-ink/50 font-mono text-[12px]">{e.ip || '—'}{e.country ? ` · ${e.country}` : ''}</td>}
          </tr>
        ))}
      </tbody>
    </table>
    {!entries.length && <p className="text-center text-ink/45 py-10">No activity yet.</p>}
  </div>
);

const Overview = ({ onTab }) => {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const [overview, analytics, activity] = await Promise.all([api('/admin/overview'), api(`/admin/analytics?days=${days}`), api('/admin/activity?limit=8')]);
      setData({ overview, analytics, activity: activity.entries });
      setError('');
    } catch (e) { setError(e.message); }
  }, [days]);
  useEffect(() => { load(); }, [load]);
  if (error && !data) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Spinner label="Loading dashboard…" />;
  const { overview: o, analytics: a, activity } = data;
  const chart = a.series.map((d) => ({ ...d, label: new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }));
  const maxPage = Math.max(1, ...a.topPages.map((p) => p.count));
  const open = o.tickets.total - o.tickets.byStatus.resolved - o.tickets.byStatus.closed;

  return (
    <div className="space-y-6" data-testid="admin-overview">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat icon={UserRound} label="Visitors today" value={a.totals.todayVisitors} sub={`${a.totals.todayPageViews} page views`} tone="text-brand-600" />
        <Stat icon={Eye} label={`Visitors · ${a.days} days`} value={a.totals.visitors.toLocaleString('en-GB')} sub={`${a.totals.pageViews.toLocaleString('en-GB')} page views`} />
        <Stat icon={Inbox} label="Open tickets" value={open} sub={`${o.tickets.unassigned} waiting for an agent`} tone={o.tickets.unassigned ? 'text-orange-600' : 'text-ink'} />
        <Stat icon={Users} label="Accounts" value={o.users.clients + o.users.agents + o.users.admins} sub={`${o.users.clients} clients · ${o.users.agents} agents · ${o.users.admins} admins`} />
      </div>

      <Panel
        title="Human visitors to the website"
        action={(
          <div className="flex gap-1 rounded-full bg-[#F4F6FB] p-1">
            {[7, 30, 90].map((d) => <button key={d} onClick={() => setDays(d)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-bold ${days === d ? 'bg-white text-ink shadow-sm' : 'text-ink/50 hover:text-ink'}`}>{d}d</button>)}
          </div>
        )}
      >
        <div className="h-[280px] -ml-3" data-testid="visitors-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gv" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0000FF" stopOpacity={0.28} /><stop offset="100%" stopColor="#0000FF" stopOpacity={0} /></linearGradient>
                <linearGradient id="gp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8080FF" stopOpacity={0.18} /><stop offset="100%" stopColor="#8080FF" stopOpacity={0} /></linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(2,16,72,0.06)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'rgba(2,16,72,0.45)' }} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'rgba(2,16,72,0.45)' }} tickLine={false} axisLine={false} width={36} />
              <Tooltip contentStyle={{ borderRadius: 14, border: '1px solid rgba(0,0,0,0.08)', boxShadow: '0 20px 50px rgba(2,16,72,0.12)', fontFamily: 'Manrope' }} />
              <Area type="monotone" dataKey="pageViews" name="Page views" stroke="#8080FF" strokeWidth={2} fill="url(#gp)" isAnimationActive={false} />
              <Area type="monotone" dataKey="visitors" name="Unique visitors" stroke="#0000FF" strokeWidth={2.5} fill="url(#gv)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-ink/55">
          <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-brand-600"></span> Unique visitors (per day)</span>
          <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-brand-300"></span> Page views</span>
          <span className="flex items-center gap-2"><Bot size={14} /> {a.totals.botsFiltered.toLocaleString('en-GB')} bot hits filtered out</span>
          <span className="flex items-center gap-2"><ShieldCheck size={14} /> No cookies, no third-party tracking</span>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel title="Top pages">
          <ul className="space-y-3">
            {a.topPages.map((p) => (
              <li key={p.name}>
                <div className="flex justify-between text-sm"><span className="font-semibold text-ink truncate pr-3">{p.name}</span><span className="text-ink/55">{p.count}</span></div>
                <div className="h-1.5 rounded-full bg-[#F4F6FB] mt-1.5"><div className="h-1.5 rounded-full bg-gradient-to-r from-brand-500 to-brand-700" style={{ width: `${(p.count / maxPage) * 100}%` }}></div></div>
              </li>
            ))}
            {!a.topPages.length && <p className="text-ink/45 text-sm">No visits recorded yet.</p>}
          </ul>
        </Panel>
        <Panel title="Visitors by country">
          <ul className="space-y-2.5">
            {a.topCountries.map((c) => <li key={c.name} className="flex justify-between text-sm"><span className="font-semibold text-ink">{c.name}</span><span className="text-ink/55">{c.count} views</span></li>)}
            {!a.topCountries.length && <p className="text-ink/45 text-sm">Country data appears once the site is live on Netlify.</p>}
          </ul>
        </Panel>
        <Panel title="Tickets by status">
          <ul className="space-y-2.5">
            {Object.entries(o.tickets.byStatus).map(([s, n]) => <li key={s} className="flex items-center justify-between text-sm"><StatusBadge status={s} /><span className="font-bold text-ink">{n}</span></li>)}
          </ul>
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <Panel title="Support team workload" className="xl:col-span-2">
          <ul className="divide-y divide-black/5">
            {o.agents.map((g) => (
              <li key={g.id} className="py-3 flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink truncate">{g.name} {g.disabled && <span className="text-[11px] text-red-600 font-bold uppercase ml-1">disabled</span>}</span>
                  <span className="block text-[12px] text-ink/45">{ROLE_LABEL[g.role]} · last sign-in {fmtAgo(g.lastLoginAt)}</span>
                </span>
                <span className="text-right text-sm whitespace-nowrap"><span className="font-bold text-ink">{g.active}</span> <span className="text-ink/45">active</span><span className="block text-[12px] text-ink/45">{g.resolved} resolved</span></span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Latest activity" className="xl:col-span-3" action={<button onClick={() => onTab('activity')} className={ghostBtn}>View all</button>}>
          <ActivityRows entries={activity} compact />
        </Panel>
      </div>
    </div>
  );
};

const AllTickets = () => {
  const [tickets, setTickets] = useState(null);
  const [staff, setStaff] = useState([]);
  const [error, setError] = useState('');
  const [f, setF] = useState({ q: '', status: '', assignee: '' });
  const load = useCallback(() => Promise.all([api('/tickets?scope=all'), api('/staff')]).then(([t, s]) => { setTickets(t.tickets); setStaff(s.staff); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const shown = useMemo(() => (tickets || []).filter((t) => (!f.status || t.status === f.status)
    && (!f.assignee || (f.assignee === 'none' ? !t.assigneeId : t.assigneeId === f.assignee))
    && (!f.q || `${t.id} ${t.subject} ${t.clientName} ${t.clientEmail} ${t.clientCompany}`.toLowerCase().includes(f.q.toLowerCase()))), [tickets, f]);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!tickets) return <Spinner />;
  return (
    <div className={cardCls}>
      <div className="grid grid-cols-1 md:grid-cols-[1fr_200px_200px_auto] gap-3 p-4 sm:p-6 border-b border-black/8">
        <div className="relative"><Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/35" /><Input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search by ticket, subject or client" className={`${inputCls} pl-10`} /></div>
        <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className={selectCls}><option value="">All statuses</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })} className={selectCls}><option value="">Anyone</option><option value="none">Unassigned</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <button onClick={load} className={`${ghostBtn} h-12`}><RefreshCw size={14} /> Refresh</button>
      </div>
      <TicketList tickets={shown} basePath={BASE} showClient showAssignee empty="No tickets match." />
    </div>
  );
};

const Accounts = ({ me }) => {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', role: 'agent', password: '' });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState('');
  const [roleFilter, setRoleFilter] = useState('staff');
  const load = useCallback(() => api('/admin/users').then((r) => setUsers(r.users)).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const update = async (u, changes) => {
    setError(''); setBusy(u.id);
    try { await api(`/admin/users/${u.id}`, { method: 'PATCH', body: changes }); await load(); } catch (e) { setError(e.message); } finally { setBusy(''); }
  };
  const resetPassword = (u) => {
    const password = window.prompt(`New password for ${u.name} (10+ characters, letters and numbers). Share it with them securely.`);
    if (password) update(u, { password });
  };
  const create = async (e) => {
    e.preventDefault(); setFormError(''); setBusy('new');
    try { await api('/admin/users', { method: 'POST', body: form }); setForm({ name: '', email: '', role: 'agent', password: '' }); await load(); } catch (err) { setFormError(err.message); } finally { setBusy(''); }
  };
  if (!users) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  const shown = users.filter((u) => (roleFilter === 'staff' ? u.role !== 'client' : roleFilter === 'client' ? u.role === 'client' : true));
  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div className={`${cardCls} xl:col-span-2`} data-testid="admin-accounts">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-6 border-b border-black/8">
          <h3 className="font-display font-bold text-ink text-lg">Accounts</h3>
          <div className="flex gap-1 rounded-full bg-[#F4F6FB] p-1">
            {[['staff', 'Support team'], ['client', 'Clients'], ['all', 'All']].map(([k, l]) => <button key={k} onClick={() => setRoleFilter(k)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-bold ${roleFilter === k ? 'bg-white text-ink shadow-sm' : 'text-ink/50 hover:text-ink'}`}>{l}</button>)}
          </div>
        </div>
        {error && <div className="px-6 pt-4"><ErrorNote>{error}</ErrorNote></div>}
        <ul className="divide-y divide-black/5">
          {shown.map((u) => (
            <li key={u.id} className="px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
              <div className="flex items-center gap-3 flex-grow min-w-0">
                <span className={`w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center font-bold text-sm ${u.disabled ? 'bg-slate-100 text-slate-400' : 'bg-brand-50 text-brand-600'}`}>{u.name.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0">
                  <p className="font-bold text-ink truncate">{u.name} {u.id === me.id && <span className="text-[11px] text-brand-600 font-bold uppercase ml-1">you</span>} {u.disabled && <span className="text-[11px] text-red-600 font-bold uppercase ml-1">disabled</span>}</p>
                  <p className="text-[13px] text-ink/50 truncate">{u.email}{u.company ? ` · ${u.company}` : ''} · last sign-in {fmtAgo(u.lastLoginAt)}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select value={u.role} disabled={u.id === me.id || busy === u.id} onChange={(e) => update(u, { role: e.target.value })} className={`${selectCls} h-10 w-auto text-sm`} aria-label={`Role for ${u.name}`}>
                  {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <button disabled={u.id === me.id || busy === u.id} onClick={() => update(u, { disabled: !u.disabled })} className={`${ghostBtn} ${u.disabled ? '' : 'hover:border-red-600 hover:text-red-600'}`}>{u.disabled ? 'Enable' : 'Disable'}</button>
                <button disabled={busy === u.id} onClick={() => resetPassword(u)} className={ghostBtn}>Reset password</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <form onSubmit={create} className={`${cardCls} p-6 space-y-5 h-fit`} noValidate>
        <div>
          <h3 className="font-display font-bold text-ink text-lg">Create a support account</h3>
          <p className="text-ink/55 text-sm mt-1">Agents sign in at /support/agent, admins at /support/admin. Share the password with them securely.</p>
        </div>
        <Field label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} /></Field>
        <Field label="Email" required><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} /></Field>
        <Field label="Role"><select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={selectCls}><option value="agent">Support agent</option><option value="super_admin">Super admin</option><option value="client">Client</option></select></Field>
        <Field label="Temporary password" required hint="At least 10 characters, with letters and numbers."><Input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputCls} /></Field>
        <ErrorNote>{formError}</ErrorNote>
        <button type="submit" disabled={busy === 'new'} className={`${primaryBtn} w-full`}>{busy === 'new' ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Create account</button>
      </form>
    </div>
  );
};

const Activity = () => {
  const [entries, setEntries] = useState(null);
  const [action, setAction] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => api(`/admin/activity?limit=300&action=${encodeURIComponent(action)}`).then((r) => setEntries(r.entries)).catch((e) => setError(e.message)), [action]);
  useEffect(() => { load(); }, [load]);
  return (
    <Panel
      title="Activity log"
      action={(
        <div className="flex gap-2">
          <select value={action} onChange={(e) => setAction(e.target.value)} className={`${selectCls} h-10 w-auto text-sm`}>
            <option value="">Everything</option><option value="auth">Sign-ins & sign-ups</option><option value="ticket">Ticket activity</option><option value="admin">Admin actions</option><option value="auth.login_failed">Failed sign-ins</option>
          </select>
          <button onClick={load} className={ghostBtn} aria-label="Refresh"><RefreshCw size={14} /></button>
        </div>
      )}
    >
      <div data-testid="admin-activity">{error ? <ErrorNote>{error}</ErrorNote> : entries ? <ActivityRows entries={entries} /> : <Spinner />}</div>
      <p className="text-[12px] text-ink/40 mt-4">IP addresses are stored with the last part removed. Region comes from Netlify’s location data.</p>
    </Panel>
  );
};

const Dashboard = ({ user }) => {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'overview';
  const setTab = (id) => setParams(id === 'overview' ? {} : { tab: id });
  return (
    <div className="space-y-6">
      <div className="flex gap-1 rounded-2xl sm:rounded-full bg-white border border-black/8 p-1.5 w-full sm:w-fit overflow-x-auto no-scrollbar shadow-[0_12px_30px_rgba(2,16,72,0.05)]">
        {TABS.map((t) => {
          const I = t.icon;
          return <button key={t.id} onClick={() => setTab(t.id)} className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold transition-colors ${tab === t.id ? 'bg-ink text-white' : 'text-ink/55 hover:text-ink'}`} data-testid={`admin-tab-${t.id}`}><I size={15} /> {t.label}</button>;
        })}
      </div>
      {tab === 'overview' && <Overview onTab={setTab} />}
      {tab === 'tickets' && <AllTickets />}
      {tab === 'team' && <Accounts me={user} />}
      {tab === 'activity' && <Activity />}
    </div>
  );
};

const AdminTicket = ({ user }) => <TicketThread ticketId={useParams().id} user={user} backTo={`${BASE}?tab=tickets`} backLabel="Back to all tickets" />;

const AdminPortal = () => {
  const session = useSession();
  const signOut = useSignOut(session);
  const navigate = useNavigate();
  const { user, config, loading, error } = session;
  const shell = (children) => (
    <PortalShell eyebrow="Super admin" title={user ? 'Support oversight' : 'Super admin sign-in'} subtitle={user ? 'Every ticket, every agent, site visitors and a full activity log.' : 'Restricted area. All sign-in attempts are logged.'} user={user} onSignOut={signOut} compact>
      {children}
    </PortalShell>
  );
  if (loading) return shell(<Spinner />);
  if (error || !config?.configured) return shell(<NotConfigured error={error} />);
  if (!user) {
    return shell(
      <>
        <AuthPanel portal="admin" title="Sign in as super admin" blurb="Use your super admin account." onSignedIn={session.setUser} />
        {config.setupRequired && <p className="text-center text-sm text-ink/55 mt-6">No super admin yet? <button onClick={() => navigate('/support/setup')} className="text-brand-600 font-bold">Run first-time setup</button></p>}
      </>,
    );
  }
  if (user.role !== 'super_admin') return shell(<WrongPortal user={user} onSignOut={signOut} />);
  return shell(
    <Routes>
      <Route index element={<Dashboard user={user} />} />
      <Route path="tickets/:id" element={<AdminTicket user={user} />} />
    </Routes>,
  );
};

export default AdminPortal;
