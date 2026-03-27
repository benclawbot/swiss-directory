import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import { LanguageSwitcher } from '../common/LanguageSwitcher';
import { Button } from '../ui/Button';

export function Header() {
  const { t } = useTranslation();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header style={{
      position: 'sticky',
      top: 0,
      zIndex: 100,
      height: 'var(--header-height)',
      background: 'var(--color-surface)',
      borderBottom: '1px solid var(--color-border)',
      display: 'flex',
      alignItems: 'center',
    }}>
      <div className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
        {/* Logo */}
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none' }}>
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
            <rect width="28" height="28" rx="6" fill="var(--color-primary)" />
            <path d="M7 14h14M14 7v14" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span style={{ fontWeight: 700, fontSize: '18px', color: 'var(--color-text)' }}>SwissTrades</span>
        </Link>

        {/* Desktop Nav */}
        <nav style={{ display: 'flex', alignItems: 'center', gap: '24px' }} className="desktop-nav">
          <Link to="/search" style={{ fontSize: '15px', color: 'var(--color-text-muted)', textDecoration: 'none' }}>{t('nav.search')}</Link>
          <Link to="/pricing" style={{ fontSize: '15px', color: 'var(--color-text-muted)', textDecoration: 'none' }}>{t('nav.pricing')}</Link>
          <Link to="/dashboard" style={{ fontSize: '15px', color: 'var(--color-text-muted)', textDecoration: 'none' }}>{t('nav.dashboard')}</Link>
        </nav>

        {/* Right side */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <LanguageSwitcher />
          <Link to="/auth/login" className="desktop-nav">
            <Button variant="secondary" size="sm">{t('nav.login')}</Button>
          </Link>
          <Link to="/auth/register" className="desktop-nav">
            <Button size="sm">{t('nav.register')}</Button>
          </Link>
          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileOpen(o => !o)}
            style={{ background: 'none', border: 'none', padding: '4px', display: 'none' }}
            className="mobile-menu-btn"
            aria-label="Menu"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div style={{
          position: 'absolute',
          top: 'var(--header-height)',
          left: 0,
          right: 0,
          background: 'var(--color-surface)',
          borderBottom: '1px solid var(--color-border)',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}>
          <Link to="/search" onClick={() => setMobileOpen(false)} style={{ fontSize: '15px', color: 'var(--color-text)' }}>{t('nav.search')}</Link>
          <Link to="/pricing" onClick={() => setMobileOpen(false)} style={{ fontSize: '15px', color: 'var(--color-text)' }}>{t('nav.pricing')}</Link>
          <Link to="/dashboard" onClick={() => setMobileOpen(false)} style={{ fontSize: '15px', color: 'var(--color-text)' }}>{t('nav.dashboard')}</Link>
          <hr style={{ border: 'none', borderTop: '1px solid var(--color-border)' }} />
          <Link to="/auth/login" onClick={() => setMobileOpen(false)} style={{ fontSize: '15px', color: 'var(--color-text)' }}>{t('nav.login')}</Link>
          <Link to="/auth/register" onClick={() => setMobileOpen(false)} style={{ fontSize: '15px', color: 'var(--color-text)' }}>{t('nav.register')}</Link>
        </div>
      )}

      <style>{`
        @media (max-width: 768px) {
          .desktop-nav { display: none !important; }
          .mobile-menu-btn { display: flex !important; }
        }
      `}</style>
    </header>
  );
}
