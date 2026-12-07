import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Inbox } from 'lucide-react';
import { StatusBadge, PriorityBadge, fmtAgo } from './ui';

// Ticket table on desktop, stacked cards on mobile.
const TicketList = ({ tickets, basePath, showClient, showAssignee, empty = 'No tickets here yet.' }) => {
  const navigate = useNavigate();
  if (!tickets.length) {
    return (
      <div className="py-16 text-center" data-testid="ticket-list-empty">
        <span className="w-14 h-14 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto"><Inbox size={24} /></span>
        <p className="text-ink/55 mt-4">{empty}</p>
      </div>
    );
  }
  const open = (t) => navigate(`${basePath}/tickets/${t.id}`);
  return (
    <div data-testid="ticket-list">
      <table className="hidden md:table w-full text-left">
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-ink/40 border-b border-black/8">
            <th className="font-bold py-3 pl-6 pr-3">Ticket</th>
            {showClient && <th className="font-bold py-3 px-3">Client</th>}
            <th className="font-bold py-3 px-3">Priority</th>
            <th className="font-bold py-3 px-3">Status</th>
            {showAssignee && <th className="font-bold py-3 px-3">Assigned</th>}
            <th className="font-bold py-3 px-3">Updated</th>
            <th className="py-3 pr-6"></th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((t) => (
            <tr key={t.id} onClick={() => open(t)} className="border-b border-black/5 last:border-0 hover:bg-brand-50/40 cursor-pointer transition-colors">
              <td className="py-4 pl-6 pr-3 max-w-[340px]">
                <span className="font-mono text-[12px] font-bold text-brand-600">{t.id}</span>
                <span className="block font-bold text-ink text-[15px] truncate">{t.subject}</span>
                <span className="block text-ink/45 text-[12px]">{t.category}{t.lastActor === 'client' && t.messageCount > 0 && !['resolved', 'closed'].includes(t.status) ? ' · client replied' : ''}</span>
              </td>
              {showClient && <td className="py-4 px-3 text-sm"><span className="font-semibold text-ink">{t.clientName}</span><span className="block text-ink/45 text-[12px]">{t.clientCompany || t.clientEmail}</span></td>}
              <td className="py-4 px-3"><PriorityBadge priority={t.priority} /></td>
              <td className="py-4 px-3"><StatusBadge status={t.status} /></td>
              {showAssignee && <td className="py-4 px-3 text-sm text-ink/70">{t.assigneeName || <span className="text-ink/35">Unassigned</span>}</td>}
              <td className="py-4 px-3 text-sm text-ink/55 whitespace-nowrap">{fmtAgo(t.updatedAt)}</td>
              <td className="py-4 pr-6 text-ink/30"><ChevronRight size={18} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="md:hidden divide-y divide-black/5">
        {tickets.map((t) => (
          <li key={t.id}>
            <button onClick={() => open(t)} className="w-full text-left px-5 py-4 hover:bg-brand-50/40 transition-colors">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[12px] font-bold text-brand-600">{t.id}</span>
                <StatusBadge status={t.status} />
              </div>
              <span className="block font-bold text-ink text-[15px] mt-1.5">{t.subject}</span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[12px] text-ink/50">
                <PriorityBadge priority={t.priority} />
                {showClient && <span>{t.clientName}</span>}
                {showAssignee && <span>{t.assigneeName || 'Unassigned'}</span>}
                <span>{fmtAgo(t.updatedAt)}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default TicketList;
