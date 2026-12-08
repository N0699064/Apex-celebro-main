import React, { useCallback, useEffect, useState } from 'react';
import { Routes, Route, useParams } from 'react-router-dom';
import { Inbox, UserCheck, Layers, Archive, RefreshCw } from 'lucide-react';
import { api } from './api';
import { PortalShell, AuthPanel, WrongPortal, NotConfigured, Spinner, ErrorNote, useSession, useSignOut, cardCls, ghostBtn } from './ui';
import TicketList from './TicketList';
import TicketThread from './TicketThread';

const BASE = '/support/agent';
const TABS = [
  { id: 'unassigned', label: 'New & unassigned', icon: Inbox, empty: 'The queue is clear. New tickets from clients appear here.' },
  { id: 'mine', label: 'Assigned to me', icon: UserCheck, empty: 'Nothing assigned to you. Pick a ticket from the queue.' },
  { id: 'active', label: 'All open', icon: Layers, empty: 'No open tickets.' },
  { id: 'all', label: 'Everything', icon: Archive, empty: 'No tickets yet.' },
];

const Queue = ({ user }) => {
  const [tab, setTab] = useState('unassigned');
  const [all, setAll] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api('/tickets?scope=all').then((r) => { setAll(r.tickets); setError(''); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  if (error && !all) return <ErrorNote>{error}</ErrorNote>;
  if (!all) return <Spinner label="Loading queue…" />;
  const closed = (t) => ['resolved', 'closed'].includes(t.status);
  const lists = {
    unassigned: all.filter((t) => !t.assigneeId && !closed(t)),
    mine: all.filter((t) => t.assigneeId === user.id && !closed(t)),
    active: all.filter((t) => !closed(t)),
    all,
  };
  const current = TABS.find((t) => t.id === tab);
  const urgent = lists.unassigned.filter((t) => ['urgent', 'high'].includes(t.priority)).length;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Waiting in queue', lists.unassigned.length, 'text-brand-600'],
          ['High / urgent in queue', urgent, urgent ? 'text-orange-600' : 'text-ink'],
          ['Assigned to me', lists.mine.length, 'text-ink'],
          ['Waiting on client', lists.mine.filter((t) => t.status === 'waiting_on_client').length, 'text-violet-700'],
        ].map(([l, v, c]) => (
          <div key={l} className={`${cardCls} p-5`}>
            <p className="text-ink/50 text-[12px] font-bold uppercase tracking-wider">{l}</p>
            <p className={`font-display font-bold text-3xl mt-2 ${c}`}>{v}</p>
          </div>
        ))}
      </div>
      <div className={cardCls} data-testid="agent-queue">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 sm:px-6 border-b border-black/8">
          <div className="flex gap-1 rounded-2xl lg:rounded-full bg-[#F4F6FB] p-1 overflow-x-auto no-scrollbar">
            {TABS.map((t) => {
              const I = t.icon;
              return (
                <button key={t.id} onClick={() => setTab(t.id)} className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition-colors ${tab === t.id ? 'bg-white text-ink shadow-sm' : 'text-ink/50 hover:text-ink'}`}>
                  <I size={15} /> {t.label} <span className={`rounded-full px-2 text-[11px] ${tab === t.id ? 'bg-brand-600 text-white' : 'bg-black/5'}`}>{lists[t.id].length}</span>
                </button>
              );
            })}
          </div>
          <button onClick={load} className={`${ghostBtn} w-fit`}><RefreshCw size={14} /> Refresh</button>
        </div>
        <TicketList tickets={lists[tab]} basePath={BASE} showClient showAssignee={tab !== 'mine'} empty={current.empty} />
      </div>
    </div>
  );
};

const AgentTicket = ({ user }) => <TicketThread ticketId={useParams().id} user={user} backTo={BASE} backLabel="Back to the queue" />;

const AgentPortal = () => {
  const session = useSession();
  const signOut = useSignOut(session);
  const { user, config, loading, error } = session;
  const shell = (children) => (
    <PortalShell eyebrow="Support team" title={user ? 'Support queue' : 'Support team sign-in'} subtitle={user ? 'Pick up new tickets, keep clients updated and close the loop.' : 'For APEX CEREBRO support agents. Accounts are created by a super admin.'} user={user} onSignOut={signOut} compact>
      {children}
    </PortalShell>
  );
  if (loading) return shell(<Spinner />);
  if (error || !config?.configured) return shell(<NotConfigured error={error} />);
  if (!user) return shell(<AuthPanel portal="agent" title="Sign in to the support queue" blurb="Use the support account your administrator set up for you." onSignedIn={session.setUser} />);
  if (user.role !== 'agent') return shell(<WrongPortal user={user} onSignOut={signOut} />);
  return shell(
    <Routes>
      <Route index element={<Queue user={user} />} />
      <Route path="tickets/:id" element={<AgentTicket user={user} />} />
    </Routes>,
  );
};

export default AgentPortal;
