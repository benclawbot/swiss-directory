import { useState } from 'react';
import { X, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';

const TRADE_OPTIONS = ['hvac', 'plumber', 'electrician', 'heat_pump', 'other'];
const CERT_OPTIONS = ['suissetec', 'ESTV35'];
const LANG_OPTIONS = ['DE', 'FR', 'IT'];

const TRADE_LABELS: Record<string, Record<string, string>> = {
  de: { hvac: 'Heizungsbauer', plumber: 'Sanitär', electrician: 'Elektriker', heat_pump: 'Wärmepumpe', other: 'Handwerk' },
  fr: { hvac: 'Chauffagiste', plumber: 'Plombier', electrician: 'Électricien', heat_pump: 'Pompe à chaleur', other: 'Artisanat' },
  it: { hvac: 'Riscaldamento', plumber: 'Idraulico', electrician: 'Elettricista', heat_pump: 'Pompa di calore', other: 'Artigianato' },
};

interface FilterState {
  trade_type: string[];
  language: string[];
  certifications: string[];
  tier: string;
}

interface FilterPanelProps {
  onFilter: (filters: FilterState) => void;
}

export function FilterPanel({ onFilter }: FilterPanelProps) {
  const { t, lang } = useTranslation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>({
    trade_type: [],
    language: [],
    certifications: [],
    tier: '',
  });

  const labels = TRADE_LABELS[lang] ?? TRADE_LABELS['de'];

  const toggle = (key: 'trade_type' | 'language' | 'certifications', value: string) => {
    setFilters(prev => {
      const current = prev[key] as string[];
      const next = current.includes(value) ? current.filter(v => v !== value) : [...current, value];
      const updated = { ...prev, [key]: next };
      onFilter(updated);
      return updated;
    });
  };

  const setTier = (tier: string) => {
    const next = filters.tier === tier ? '' : tier;
    setFilters(prev => ({ ...prev, tier: next }));
    onFilter({ ...filters, tier: next });
  };

  const FilterContent = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <div className="text-label text-muted" style={{ marginBottom: '8px' }}>Gewerbe</div>
        {TRADE_OPTIONS.map(trade => (
          <label key={trade} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer', fontSize: '14px' }}>
            <input
              type="checkbox"
              checked={filters.trade_type.includes(trade)}
              onChange={() => toggle('trade_type', trade)}
              style={{ accentColor: 'var(--color-primary)' }}
            />
            {labels[trade]}
          </label>
        ))}
      </div>

      <div>
        <div className="text-label text-muted" style={{ marginBottom: '8px' }}>{t('search.filter_language')}</div>
        {LANG_OPTIONS.map(langOpt => (
          <label key={langOpt} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer', fontSize: '14px' }}>
            <input
              type="checkbox"
              checked={filters.language.includes(langOpt)}
              onChange={() => toggle('language', langOpt)}
              style={{ accentColor: 'var(--color-primary)' }}
            />
            {langOpt}
          </label>
        ))}
      </div>

      <div>
        <div className="text-label text-muted" style={{ marginBottom: '8px' }}>{t('search.filter_certification')}</div>
        {CERT_OPTIONS.map(cert => (
          <label key={cert} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer', fontSize: '14px' }}>
            <input
              type="checkbox"
              checked={filters.certifications.includes(cert)}
              onChange={() => toggle('certifications', cert)}
              style={{ accentColor: 'var(--color-primary)' }}
            />
            {cert}
          </label>
        ))}
      </div>

      <div>
        <div className="text-label text-muted" style={{ marginBottom: '8px' }}>{t('search.filter_tier')}</div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {['free', 'premium'].map(tier => (
            <button
              key={tier}
              onClick={() => setTier(tier)}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: `1px solid ${filters.tier === tier ? 'var(--color-primary)' : 'var(--color-border)'}`,
                background: filters.tier === tier ? '#eff6ff' : 'transparent',
                fontSize: '13px',
                cursor: 'pointer',
                color: 'var(--color-text)',
              }}
            >
              {tier === 'free' ? t('search.free') : t('search.premium')}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside style={{ width: '240px', flexShrink: 0 }} className="filter-desktop">
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '20px', position: 'sticky', top: 'calc(var(--header-height) + 16px)' }}>
          <div style={{ fontWeight: 600, fontSize: '15px', marginBottom: '16px' }}>{t('search.filter')}</div>
          <FilterContent />
        </div>
      </aside>

      {/* Mobile trigger */}
      <button
        onClick={() => setMobileOpen(true)}
        style={{
          display: 'none',
          alignItems: 'center',
          gap: '6px',
          padding: '8px 16px',
          border: '1px solid var(--color-border)',
          borderRadius: '8px',
          background: 'var(--color-surface)',
          fontSize: '14px',
          cursor: 'pointer',
        }}
        className="filter-mobile-trigger"
      >
        <SlidersHorizontal size={15} />
        {t('search.filter')}
      </button>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 200,
          background: 'rgba(0,0,0,0.4)',
        }}
          onClick={() => setMobileOpen(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              bottom: 0,
              width: '300px',
              background: 'var(--color-surface)',
              padding: '20px',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ fontWeight: 600, fontSize: '16px' }}>{t('search.filter')}</div>
              <button onClick={() => setMobileOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}>
                <X size={20} />
              </button>
            </div>
            <FilterContent />
          </div>
        </div>
      )}

      <style>{`
        @media (max-width: 1024px) {
          .filter-desktop { display: none !important; }
          .filter-mobile-trigger { display: flex !important; }
        }
      `}</style>
    </>
  );
}
