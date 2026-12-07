import React, { useEffect, useRef, useState } from 'react';
import { Routes, Route, useNavigate, useParams, useLocation } from 'react-router-dom';
import { Plus, Paperclip, X, ArrowRight, Loader2, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Input } from '../ui/input';
import { api, readFileAsBase64 } from './api';
import {
  PortalShell, AuthPanel, WrongPortal, NotConfigured, Spinner, ErrorNote, Field, useSession, useSignOut,
  cardCls, inputCls, selectCls, textareaCls, primaryBtn, ghostBtn,
} from './ui';
import TicketList from './TicketList';
import TicketThread from './TicketThread';

const BASE = '/support/client';

const NewTicket = ({ config }) => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ subject: '', category: 'General question', priority: 'normal', description: '' });
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (file && file.size > 4 * 1024 * 1024) { setError('Attachments can be up to 4 MB.'); return; }
    setBusy(true);
    try {
      const body = { ...form };
      if (file) body.attachment = { name: file.name, type: file.type, dataBase64: await readFileAsBase64(file) };
      const { ticket } = await api('/tickets', { method: 'POST', body });
      navigate(`${BASE}/tickets/${ticket.id}`, { state: { created: true } });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <button onClick={() => navigate(BASE)} className="inline-flex items-center gap-2 text-sm font-semibold text-ink/60 hover:text-brand-600 transition-colors mb-6"><ArrowLeft size={16} /> Back to my tickets</button>
      <form onSubmit={submit} className={`${cardCls} p-7 sm:p-10 space-y-6`} noValidate data-testid="new-ticket-form">
        <div>
          <h2 className="font-display font-bold text-ink text-2xl">Open a new ticket</h2>
          <p className="text-ink/60 mt-2">Tell us what’s going on. The more detail you give, the faster we can help.</p>
        </div>
        <Field label="Subject" required><Input value={form.subject} onChange={set('subject')} placeholder="e.g. Invoice automation stopped sending" maxLength={140} className={inputCls} data-testid="ticket-subject" /></Field>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Field label="Category">
            <select value={form.category} onChange={set('category')} className={selectCls} data-testid="ticket-category">
              {(config?.categories || []).map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Priority">
            <select value={form.priority} onChange={set('priority')} className={selectCls} data-testid="ticket-priority">
              <option value="low">Low: whenever you can</option>
              <option value="normal">Normal</option>
              <option value="high">High: it’s slowing us down</option>
              <option value="urgent">Urgent: something has stopped working</option>
            </select>
          </Field>
        </div>
        <Field label="Description" required>
          <textarea rows={7} value={form.description} onChange={set('description')} placeholder="What happened, when it started, and anything you’ve already tried." className={textareaCls} data-testid="ticket-description" />
        </Field>
        <div className="space-y-2">
          <input ref={fileRef} type="file" className="hidden" accept="image/*,.pdf,.txt,.csv,.docx,.xlsx" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          {file ? (
            <div className="flex items-center gap-2 text-sm text-ink/70 bg-[#F4F6FB] rounded-xl px-3 py-2 w-fit max-w-full">
              <Paperclip size={15} /> <span className="truncate">{file.name}</span>
              <button type="button" onClick={() => { setFile(null); fileRef.current.value = ''; }} aria-label="Remove file" className="text-ink/40 hover:text-red-600"><X size={15} /></button>
            </div>
          ) : (
            <button type="button" onClick={() => fileRef.current?.click()} className={ghostBtn}><Paperclip size={15} /> Attach a screenshot or file (optional, 4 MB max)</button>
          )}
        </div>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end">
          <button type="submit" disabled={busy} className={`${primaryBtn} px-8 py-3.5 text-[15px]`} data-testid="ticket-submit">
            {busy && <Loader2 size={17} className="animate-spin" />} Submit ticket {!busy && <ArrowRight size={17} className="transition-transform group-hover:translate-x-1 duration-300" />}
          </button>
        </div>
      </form>
    </div>
  );
};

const MyTickets = () => {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('active');
  useEffect(() => { api('/tickets').then((r) => setTickets(r.tickets)).catch((e) => setError(e.message)); }, []);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!tickets) return <Spinner />;
  const active = tickets.filter((t) => !['resolved', 'closed'].includes(t.status));
  const shown = filter === 'active' ? active : tickets;
  return (
    <div className={cardCls}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 sm:px-8 border-b border-black/8">
        <div className="flex gap-1 rounded-full bg-[#F4F6FB] p-1 w-fit">
          {[['active', `Active (${active.length})`], ['all', `All (${tickets.length})`]].map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={`rounded-full px-4 py-2 text-sm font-bold transition-colors ${filter === k ? 'bg-white text-ink shadow-sm' : 'text-ink/50 hover:text-ink'}`}>{l}</button>
          ))}
        </div>
        <button onClick={() => navigate(`${BASE}/new`)} className={primaryBtn} data-testid="client-new-ticket"><Plus size={17} /> New ticket</button>
      </div>
      <TicketList tickets={shown} basePath={BASE} showAssignee empty={filter === 'active' ? 'You have no open tickets. Need help? Open a new ticket.' : 'You haven’t opened any tickets yet.'} />
    </div>
  );
};

const ClientTicket = ({ user }) => {
  const { id } = useParams();
  const created = useLocation().state?.created;
  return (
    <>
      {created && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl bg-emerald-50 border border-emerald-100 px-5 py-4 text-emerald-800 text-sm font-semibold">
          <CheckCircle2 size={18} /> Ticket received. Our support team has been notified and will reply here.
        </div>
      )}
      <TicketThread ticketId={id} user={user} backTo={BASE} backLabel="Back to my tickets" />
    </>
  );
};

const ClientPortal = () => {
  const session = useSession();
  const signOut = useSignOut(session);
  const { user, config, loading, error } = session;
  const shell = (children, extra = {}) => (
    <PortalShell eyebrow="Client support" title={user ? `Hi ${user.name.split(' ')[0]}, how can we help?` : 'Client support'} subtitle={user ? 'Open a ticket, follow its progress and chat with our team.' : 'Sign in to raise a ticket and follow its progress with our support team.'} user={user} onSignOut={signOut} compact {...extra}>
      {children}
    </PortalShell>
  );
  if (loading) return shell(<Spinner />);
  if (error || !config?.configured) return shell(<NotConfigured error={error} />);
  if (!user) return shell(<AuthPanel portal="client" allowSignup title="Sign in to client support" blurb="Use the email you registered with." onSignedIn={session.setUser} />);
  if (user.role !== 'client') return shell(<WrongPortal user={user} onSignOut={signOut} />);
  return shell(
    <Routes>
      <Route index element={<MyTickets />} />
      <Route path="new" element={<NewTicket config={config} />} />
      <Route path="tickets/:id" element={<ClientTicket user={user} />} />
    </Routes>,
  );
};

export default ClientPortal;
