import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Paperclip, Send, Lock, UserCheck, UserMinus, FileText, X, Loader2, CheckCircle2 } from 'lucide-react';
import { api, attachmentUrl, readFileAsBase64 } from './api';
import {
  cardCls, textareaCls, selectCls, primaryBtn, secondaryBtn, ghostBtn, StatusBadge, PriorityBadge, ErrorNote, Spinner,
  fmtDate, STATUS_LABEL, ROLE_LABEL,
} from './ui';

const STATUSES = ['open', 'in_progress', 'waiting_on_client', 'resolved', 'closed'];
const fmtSize = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

const Bubble = ({ m, mine, ticketId }) => {
  const staff = m.authorRole !== 'client';
  const tone = m.internal
    ? 'bg-amber-50 border border-amber-200 text-ink'
    : mine ? 'bg-brand-600 text-white' : 'bg-white border border-black/8 text-ink';
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`} data-testid="ticket-message">
      <div className="max-w-[88%] sm:max-w-[75%]">
        <div className={`flex items-center gap-2 mb-1.5 text-[12px] ${mine ? 'justify-end' : ''}`}>
          <span className="font-bold text-ink">{m.authorName}</span>
          <span className="text-ink/40">{staff ? ROLE_LABEL[m.authorRole] : 'Client'} · {fmtDate(m.createdAt)}</span>
        </div>
        <div className={`rounded-[18px] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap break-words shadow-[0_8px_24px_rgba(2,16,72,0.05)] ${tone}`}>
          {m.internal && <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 mb-1"><Lock size={12} /> Internal note, not visible to client</span>}
          {m.body}
          {m.attachment && (
            <a href={attachmentUrl(ticketId, m.attachment.id)} className={`mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${mine && !m.internal ? 'bg-white/15 hover:bg-white/25' : 'bg-[#F4F6FB] hover:bg-brand-50 text-ink'}`}>
              <FileText size={16} /> {m.attachment.name} <span className="opacity-60 font-normal">{fmtSize(m.attachment.size)}</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

const TicketThread = ({ ticketId, user, backTo, backLabel = 'Back to tickets' }) => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [staff, setStaff] = useState([]);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState('');
  const fileRef = useRef(null);
  const listRef = useRef(null);
  const isStaff = user.role !== 'client';
  const isAdmin = user.role === 'super_admin';

  const load = useCallback(async () => {
    try { setData(await api(`/tickets/${ticketId}`)); setError(''); } catch (e) { setError(e.message); }
  }, [ticketId]);

  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (isAdmin) api('/staff').then((r) => setStaff(r.staff)).catch(() => {}); }, [isAdmin]);
  const count = data?.messages?.length || 0;
  // Keep the newest message in view inside the conversation box (without scrolling the page).
  useEffect(() => { const el = listRef.current; if (el && count) el.scrollTop = el.scrollHeight; }, [count]);

  if (error && !data) return <div className={`${cardCls} p-8`}><ErrorNote>{error}</ErrorNote><button onClick={() => navigate(backTo)} className={`${ghostBtn} mt-5`}><ArrowLeft size={15} /> {backLabel}</button></div>;
  if (!data) return <Spinner label="Loading ticket…" />;

  const { ticket, messages } = data;
  const mineToWork = isAdmin || (user.role === 'agent' && ticket.assigneeId === user.id);
  const closed = ticket.status === 'closed';
  const canReply = !closed && (!isStaff || mineToWork);

  const act = async (name, fn) => {
    setActionError('');
    setBusy(name);
    try { await fn(); await load(); } catch (e) { setActionError(e.message); } finally { setBusy(''); }
  };

  const send = (e) => {
    e.preventDefault();
    if (!body.trim() && !file) return;
    act('send', async () => {
      const payload = { body, internal: isStaff && internal };
      if (file) payload.attachment = { name: file.name, type: file.type, dataBase64: await readFileAsBase64(file) };
      await api(`/tickets/${ticket.id}/messages`, { method: 'POST', body: payload });
      setBody(''); setFile(null); setInternal(false);
      if (fileRef.current) fileRef.current.value = '';
    });
  };
  const assign = (assigneeId) => act('assign', () => api(`/tickets/${ticket.id}/assign`, { method: 'POST', body: { assigneeId } }));
  const setStatus = (status) => act('status', () => api(`/tickets/${ticket.id}/status`, { method: 'POST', body: { status } }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" data-testid="ticket-thread">
      <div className="lg:col-span-8 space-y-6 min-w-0">
        <button onClick={() => navigate(backTo)} className="inline-flex items-center gap-2 text-sm font-semibold text-ink/60 hover:text-brand-600 transition-colors"><ArrowLeft size={16} /> {backLabel}</button>
        <div className={`${cardCls} p-6 sm:p-8`}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[13px] font-bold text-brand-600 bg-brand-50 rounded-lg px-2.5 py-1">{ticket.id}</span>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
          </div>
          <h2 className="font-display font-bold text-ink text-2xl sm:text-3xl mt-4 leading-tight break-words">{ticket.subject}</h2>
          <p className="text-ink/50 text-sm mt-2">{ticket.category} · opened {fmtDate(ticket.createdAt)} by {ticket.clientName}</p>
          <div className="mt-6 rounded-2xl bg-[#F4F6FB] p-5 text-[15px] text-ink/80 leading-relaxed whitespace-pre-wrap break-words">{ticket.description}</div>
        </div>

        <div className={`${cardCls} p-5 sm:p-8`}>
          <h3 className="font-display font-bold text-ink text-lg mb-5">Conversation</h3>
          <div ref={listRef} className="space-y-5 max-h-[560px] overflow-y-auto pr-1">
            {messages.length === 0 && <p className="text-ink/45 text-sm py-6 text-center">{isStaff ? 'No replies yet. Assign the ticket to yourself and reply to the client.' : 'No replies yet. Our support team will reply here, usually within one business day.'}</p>}
            {messages.map((m) => <Bubble key={m.id} m={m} mine={m.authorId === user.id} ticketId={ticket.id} />)}
          </div>

          {canReply ? (
            <form onSubmit={send} className="mt-6 pt-6 border-t border-black/8 space-y-3" data-testid="ticket-reply-form">
              <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder={isStaff ? (internal ? 'Write an internal note for the team…' : 'Reply to the client…') : 'Write a reply…'} className={`${textareaCls} ${internal ? 'bg-amber-50/60 border-amber-200' : ''}`} data-testid="ticket-reply-input" />
              {file && (
                <div className="flex items-center gap-2 text-sm text-ink/70 bg-[#F4F6FB] rounded-xl px-3 py-2 w-fit max-w-full">
                  <FileText size={15} /> <span className="truncate">{file.name}</span> <span className="text-ink/40">{fmtSize(file.size)}</span>
                  <button type="button" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ''; }} aria-label="Remove file" className="text-ink/40 hover:text-red-600"><X size={15} /></button>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <input ref={fileRef} type="file" className="hidden" accept="image/*,.pdf,.txt,.csv,.docx,.xlsx" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                  <button type="button" onClick={() => fileRef.current?.click()} className={ghostBtn}><Paperclip size={15} /> Attach</button>
                  {isStaff && (
                    <label className={`${ghostBtn} cursor-pointer ${internal ? 'border-amber-300 bg-amber-50 text-amber-800' : ''}`}>
                      <input type="checkbox" className="sr-only" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                      <Lock size={14} /> Internal note
                    </label>
                  )}
                </div>
                <button type="submit" disabled={busy === 'send' || (!body.trim() && !file)} className={primaryBtn} data-testid="ticket-reply-send">
                  {busy === 'send' ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Send
                </button>
              </div>
            </form>
          ) : (
            <p className="mt-6 pt-6 border-t border-black/8 text-sm text-ink/50">
              {closed ? 'This ticket is closed.' : 'Assign this ticket to yourself to reply to the client.'}
            </p>
          )}
          <div className="mt-3"><ErrorNote>{actionError}</ErrorNote></div>
        </div>
      </div>

      <aside className="lg:col-span-4 space-y-6">
        <div className={`${cardCls} p-6 lg:sticky lg:top-28`}>
          <h3 className="font-display font-bold text-ink text-lg">Details</h3>
          <dl className="mt-5 space-y-4 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-ink/50">Status</dt><dd><StatusBadge status={ticket.status} /></dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink/50">Priority</dt><dd><PriorityBadge priority={ticket.priority} /></dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink/50">Category</dt><dd className="font-semibold text-ink text-right">{ticket.category}</dd></div>
            {isStaff && <div className="flex justify-between gap-4"><dt className="text-ink/50">Client</dt><dd className="font-semibold text-ink text-right break-all">{ticket.clientName}<span className="block font-normal text-ink/50">{ticket.clientEmail}</span>{ticket.clientCompany && <span className="block font-normal text-ink/50">{ticket.clientCompany}</span>}</dd></div>}
            <div className="flex justify-between gap-4"><dt className="text-ink/50">Assigned to</dt><dd className="font-semibold text-ink text-right">{ticket.assigneeName || (isStaff ? 'Unassigned' : 'Our team')}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-ink/50">Last update</dt><dd className="text-ink text-right">{fmtDate(ticket.updatedAt)}</dd></div>
          </dl>

          {isStaff && (
            <div className="mt-6 pt-6 border-t border-black/8 space-y-4">
              {user.role === 'agent' && !ticket.assigneeId && (
                <button onClick={() => assign(user.id)} disabled={!!busy} className={`${primaryBtn} w-full`} data-testid="ticket-assign-me"><UserCheck size={16} /> Assign to me</button>
              )}
              {user.role === 'agent' && ticket.assigneeId === user.id && (
                <button onClick={() => assign(null)} disabled={!!busy} className={`${ghostBtn} w-full`}><UserMinus size={15} /> Release back to queue</button>
              )}
              {user.role === 'agent' && ticket.assigneeId && ticket.assigneeId !== user.id && (
                <p className="text-sm text-ink/55 bg-[#F4F6FB] rounded-xl px-4 py-3">Assigned to {ticket.assigneeName}. Ask a super admin to reassign it.</p>
              )}
              {isAdmin && (
                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-ink">Assign to</span>
                  <select value={ticket.assigneeId || ''} onChange={(e) => assign(e.target.value || null)} disabled={!!busy} className={selectCls} data-testid="ticket-assignee-select">
                    <option value="">Unassigned</option>
                    {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.role === 'super_admin' ? ' (admin)' : ''}</option>)}
                  </select>
                </label>
              )}
              <label className="block space-y-2">
                <span className="text-sm font-semibold text-ink">Status</span>
                <select value={ticket.status} onChange={(e) => setStatus(e.target.value)} disabled={!mineToWork || !!busy} className={selectCls} data-testid="ticket-status-select">
                  {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </label>
            </div>
          )}

          {!isStaff && !['resolved', 'closed'].includes(ticket.status) && (
            <div className="mt-6 pt-6 border-t border-black/8">
              <button onClick={() => setStatus('resolved')} disabled={!!busy} className={`${secondaryBtn} w-full`}><CheckCircle2 size={16} /> My issue is solved</button>
            </div>
          )}
          {!isStaff && ticket.status === 'resolved' && (
            <div className="mt-6 pt-6 border-t border-black/8 space-y-3">
              <p className="text-sm text-ink/60">Marked as resolved. Reply above if you still need help, or close the ticket.</p>
              <button onClick={() => setStatus('closed')} disabled={!!busy} className={`${ghostBtn} w-full`}>Close ticket</button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};

export default TicketThread;
