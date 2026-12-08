import React, { Suspense, lazy } from 'react';
import './App.css';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './components/apex/Home';
import ServicesPage from './components/apex/ServicesPage';
import ServiceDetail from './components/apex/ServiceDetail';
import AboutPage from './components/apex/AboutPage';
import ContactPage from './components/apex/ContactPage';
import FAQPage from './components/apex/FAQPage';
import PrivacyPage from './components/apex/PrivacyPage';
import TermsPage from './components/apex/TermsPage';
import VisitorTracker from './components/support/VisitorTracker';

// The support portal is loaded on demand so it doesn't slow down the marketing pages.
const SupportHome = lazy(() => import('./components/support/SupportHome'));
const ClientPortal = lazy(() => import('./components/support/ClientPortal'));
const AgentPortal = lazy(() => import('./components/support/AgentPortal'));
const AdminPortal = lazy(() => import('./components/support/AdminPortal'));
const SetupPage = lazy(() => import('./components/support/SetupPage'));

function App() {
  return (
    <div className="antialiased text-ink bg-white">
      <Router>
        <VisitorTracker />
        <Suspense fallback={<div className="min-h-screen bg-ink" />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/services/:id" element={<ServiceDetail />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/faq" element={<FAQPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/support" element={<SupportHome />} />
          <Route path="/support/client/*" element={<ClientPortal />} />
          <Route path="/support/agent/*" element={<AgentPortal />} />
          <Route path="/support/admin/*" element={<AdminPortal />} />
          <Route path="/support/setup" element={<SetupPage />} />
        </Routes>
        </Suspense>
      </Router>
    </div>
  );
}

export default App;
