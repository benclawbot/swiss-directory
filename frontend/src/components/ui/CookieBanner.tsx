import { useState, useEffect } from 'react';
import { Button } from './Button';

const CONSENT_KEY = 'cookie_consent';

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem(CONSENT_KEY);
    if (!consent) {
      // Small delay so it doesn't flash on page load
      const timer = setTimeout(() => setVisible(true), 800);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleConsent = async (accepted: boolean) => {
    localStorage.setItem(CONSENT_KEY, accepted ? 'accepted' : 'denied');
    setVisible(false);

    try {
      await fetch('/api/v1/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent: accepted ? 'accepted' : 'denied', timestamp: new Date().toISOString() }),
      });
    } catch {
      // Non-critical, swallow errors
    }
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie-Einwilligung"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 999,
        background: 'var(--color-surface)',
        borderTop: '1px solid var(--color-border)',
        boxShadow: '0 -4px 24px rgba(0,0,0,0.1)',
        padding: '20px 24px',
      }}
    >
      <div className="container" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px',
        flexWrap: 'wrap',
      }}>
        <div style={{ flex: 1, minWidth: '260px' }}>
          <div style={{ fontWeight: 600, fontSize: '15px', marginBottom: '4px' }}>
            Wir verwenden Cookies
          </div>
          <p className="text-small text-muted" style={{ lineHeight: 1.5 }}>
            Wir nutzen Cookies, um die Funktionalität der Website zu gewährleisten und
            anonymisierte Nutzungsstatistiken zu erstellen. Keine Marketing-Cookies.
            {' '}
            <a href="/privacy" style={{ color: 'var(--color-primary)', textDecoration: 'underline' }}>
              Mehr erfahren
            </a>
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexShrink: 0 }}>
          <Button variant="secondary" size="sm" onClick={() => handleConsent(false)}>
            Ablehnen
          </Button>
          <Button size="sm" onClick={() => handleConsent(true)}>
            Annehmen
          </Button>
        </div>
      </div>
    </div>
  );
}
