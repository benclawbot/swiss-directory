import { Link } from 'react-router-dom';
import { useTranslation } from '../../i18n/useTranslation';

export function Footer() {
  const { t } = useTranslation();

  return (
    <footer style={{
      borderTop: '1px solid var(--color-border)',
      background: 'var(--color-surface)',
      padding: '32px 0 24px',
      marginTop: 'auto',
    }}>
      <div className="container">
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: '24px',
          marginBottom: '32px',
        }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '16px', marginBottom: '12px', color: 'var(--color-text)' }}>
              SwissTrades
            </div>
            <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
              Geprüfte Handwerker in der Schweiz.
            </p>
          </div>
          <div>
            <div className="text-label text-muted" style={{ marginBottom: '8px' }}>Navigation</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <Link to="/search" style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>{t('nav.search')}</Link>
              <Link to="/pricing" style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>{t('nav.pricing')}</Link>
              <Link to="/dashboard" style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>{t('nav.dashboard')}</Link>
            </div>
          </div>
          <div>
            <div className="text-label text-muted" style={{ marginBottom: '8px' }}>Rechtliches</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '13px', color: 'var(--color-text-muted)', cursor: 'pointer' }}>{t('footer.privacy')}</span>
              <span style={{ fontSize: '13px', color: 'var(--color-text-muted)', cursor: 'pointer' }}>{t('footer.terms')}</span>
              <span style={{ fontSize: '13px', color: 'var(--color-text-muted)', cursor: 'pointer' }}>{t('footer.impressum')}</span>
            </div>
          </div>
        </div>
        <hr style={{ border: 'none', borderTop: '1px solid var(--color-border)', marginBottom: '16px' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span className="text-small text-muted">© {new Date().getFullYear()} SwissTrades.ch — {t('footer.rights')}</span>
        </div>
      </div>
    </footer>
  );
}
