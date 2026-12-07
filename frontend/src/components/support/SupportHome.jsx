import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LifeBuoy, MessagesSquare, Clock, ShieldCheck, ArrowRight, Headset, KeyRound, Mail } from 'lucide-react';
import { PortalShell, cardCls } from './ui';

const steps = [
  { icon: LifeBuoy, t: 'Open a ticket', d: 'Tell us what’s wrong, how urgent it is, and attach a screenshot if it helps.' },
  { icon: Headset, t: 'A specialist picks it up', d: 'Your ticket goes straight to our support queue and an agent takes ownership.' },
  { icon: MessagesSquare, t: 'Talk it through', d: 'Reply back and forth in one thread and see the status change as we work on it.' },
];

const SupportHome = () => {
  const navigate = useNavigate();
  return (
    <PortalShell eyebrow="Support centre" title="How can we help?" subtitle="Clients can raise a ticket and follow it from start to finish. Our team replies within one business day.">
      <div className="max-w-5xl mx-auto -mt-2 space-y-10" data-testid="support-home">
        <div className={`relative ${cardCls} glossy-border feature-card p-8 sm:p-10 shadow-[0_24px_60px_rgba(0,0,255,0.14)]`}>
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-center">
            <div className="lg:col-span-3">
              <span className="text-brand-600 font-bold tracking-[0.18em] text-xs uppercase">For clients</span>
              <h2 className="font-display font-bold text-ink text-3xl lg:text-4xl mt-3 leading-tight">Raise and track a support ticket</h2>
              <p className="text-ink/60 mt-3 leading-relaxed">Sign in or create a free client account to open tickets, see their status and chat with the person handling your request.</p>
              <div className="mt-7 flex flex-col sm:flex-row gap-3">
                <button onClick={() => navigate('/support/client')} className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold text-[15px] px-7 py-3.5 transition-all duration-300 group" data-testid="support-client-cta">
                  Go to client support <ArrowRight size={17} className="transition-transform group-hover:translate-x-1 duration-300" />
                </button>
                <a href="mailto:ceo@apexcerebro.co.uk" className="inline-flex items-center justify-center gap-2 rounded-full border border-brand-600/50 text-brand-600 hover:bg-brand-600 hover:text-white font-bold text-[15px] px-7 py-3.5 transition-all duration-300"><Mail size={16} /> Email us instead</a>
              </div>
            </div>
            <ul className="lg:col-span-2 space-y-4">
              {[[Clock, 'Reply within one business day'], [ShieldCheck, 'Your tickets are private to you'], [MessagesSquare, 'One thread per request, no lost emails']].map(([I, t]) => (
                <li key={t} className="flex items-center gap-3"><span className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center flex-shrink-0"><I size={19} /></span><span className="font-semibold text-ink">{t}</span></li>
              ))}
            </ul>
          </div>
        </div>

        <div>
          <div className="text-center mb-8">
            <span className="text-brand-600 font-bold tracking-[0.18em] text-xs uppercase">How it works</span>
            <h2 className="font-display font-bold text-ink text-3xl mt-3">From ticket to fixed</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {steps.map((s, i) => {
              const I = s.icon;
              return (
                <div key={s.t} className={`${cardCls} p-7`}>
                  <div className="flex items-center justify-between"><span className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center"><I size={22} /></span><span className="font-display font-bold text-4xl text-ink/10">0{i + 1}</span></div>
                  <h3 className="font-display font-bold text-ink text-xl mt-5">{s.t}</h3>
                  <p className="text-ink/60 text-[15px] leading-relaxed mt-2">{s.d}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 text-sm text-ink/50 pt-2">
          <span className="flex items-center gap-2"><KeyRound size={15} /> Staff sign-in:</span>
          <div className="flex gap-2">
            <button onClick={() => navigate('/support/agent')} className="rounded-full border border-black/10 px-4 py-2 font-semibold text-ink/70 hover:border-ink hover:text-ink transition-colors" data-testid="support-agent-link">Support team</button>
            <button onClick={() => navigate('/support/admin')} className="rounded-full border border-black/10 px-4 py-2 font-semibold text-ink/70 hover:border-ink hover:text-ink transition-colors" data-testid="support-admin-link">Super admin</button>
          </div>
        </div>
      </div>
    </PortalShell>
  );
};

export default SupportHome;
