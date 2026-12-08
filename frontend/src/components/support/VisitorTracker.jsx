import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// Sends one cookie-free page-view beacon per route change. Respects Do Not Track / Global
// Privacy Control. Bots are filtered on the server (see netlify/lib/support/analytics.mjs).
const VisitorTracker = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    if (process.env.NODE_ENV === 'test') return;
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1') return;
    const t = setTimeout(() => {
      fetch('/api/support/track', {
        method: 'POST',
        keepalive: true,
        credentials: 'omit',
        headers: { 'content-type': 'application/json', 'x-apex-support': '1' },
        body: JSON.stringify({ path: pathname, wd: !!navigator.webdriver }),
      }).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [pathname]);
  return null;
};

export default VisitorTracker;
