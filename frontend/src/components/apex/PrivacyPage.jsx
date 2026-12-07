import React, { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const LegalShell = ({ title, updated, children }) => {
  const navigate = useNavigate();
  useEffect(() => { window.scrollTo(0, 0); }, []);
  return (
    <div className="min-h-screen bg-white">
      <div className="border-b border-black/8">
        <div className="container mx-auto px-6 py-5 flex items-center justify-between">
          <button onClick={() => navigate('/')} className="flex items-center gap-2.5 select-none">
            <img src="/apex-mark-dark.png" alt="APEX CEREBRO" className="h-[22px] w-auto" />
            <span className="font-display font-bold text-[17px] tracking-tight">APEX <span className="font-medium opacity-70">CEREBRO</span></span>
          </button>
          <button onClick={() => navigate('/')} className="flex items-center gap-2 text-ink/60 hover:text-brand-600 transition-colors font-medium text-sm">
            <ArrowLeft size={18} /> Back to home
          </button>
        </div>
      </div>
      <div className="container mx-auto px-6 max-w-3xl py-16">
        <h1 className="font-display font-bold text-4xl lg:text-5xl text-ink mb-3">{title}</h1>
        <p className="text-ink/50 mb-12">Last updated: {updated}</p>
        <div className="space-y-8 text-ink/70 leading-relaxed">{children}</div>
      </div>
    </div>
  );
};

const Section = ({ heading, children }) => (
  <section>
    <h2 className="font-display font-bold text-xl text-ink mb-3">{heading}</h2>
    {children}
  </section>
);

const PrivacyPage = () => (
  <LegalShell title="Privacy Policy" updated={new Date().toLocaleDateString()}>
    <p>APEX CEREBRO (“we”, “us”) respects your privacy. This policy explains what we collect through this website and how we use it.</p>
    <Section heading="Information we collect">
      <p>When you submit the consultation intake form, we collect the details you provide, such as your business name, website, decision-maker, the tasks you described, estimated hours lost, package interest, email, and phone number. We also collect basic, anonymous usage analytics.</p>
    </Section>
    <Section heading="How we use it">
      <p>We use your information solely to review your request, assess fit, and contact you about a potential engagement. We do not sell your data. We do not send unsolicited marketing without your consent.</p>
    </Section>
    <Section heading="Data retention & security">
      <p>We retain submissions only as long as needed to evaluate and follow up on your inquiry, and we apply reasonable safeguards to protect them. You may request deletion of your data at any time.</p>
    </Section>
    <Section heading="Support portal accounts and tickets">
      <p>If you use our support portal at /support, we store the details you give us when you create an account: your name, email address and, if you add it, your business name. Your password is stored only as a secure one-way hash, so we can’t read it. We also store the tickets you open, including the subject, category, priority, description, your messages with our support team, and any files you attach, so we can help you and keep a record of the conversation.</p>
      <p>We use this information only to provide support. Only you and our support team can see your tickets.</p>
    </Section>
    <Section heading="Visitor counting">
      <p>We count how many people visit our website using our own, privacy-friendly system. It doesn’t use cookies and doesn’t use any third-party analytics service. For each visit we record the page viewed, the date and time, and the country (from our hosting provider’s location data).</p>
      <p>To count unique visitors without identifying you, we create a scrambled code from your IP address, browser type and a secret that changes every day. We don’t store your IP address for visitor counting, and the code can’t be used to follow you from one day to the next. We automatically filter out bots and crawlers. If your browser sends a Do Not Track or Global Privacy Control signal, we don’t count your visit.</p>
    </Section>
    <Section heading="Activity logs">
      <p>For security and accountability, our support portal keeps a log of important actions, such as sign-ins, tickets being created or assigned, status changes and account changes. Each entry records the time, who did it, the action, a partly hidden IP address (the last part is removed) and the country.</p>
    </Section>
    <Section heading="How long we keep support data">
      <p>We keep support accounts, tickets and their attachments for as long as your account is active and for up to 24 months after it’s closed or the ticket is resolved, unless you ask us to delete them sooner. Visitor counts are kept for up to 13 months and activity log entries for up to 12 months.</p>
    </Section>
    <Section heading="Contact">
      <p>Questions about this policy? Email <a href="mailto:ceo@apexcerebro.co.uk" className="text-brand-600 font-semibold">ceo@apexcerebro.co.uk</a>.</p>
    </Section>
  </LegalShell>
);

export default PrivacyPage;
