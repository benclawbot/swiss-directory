import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Star, ShieldCheck, TrendingUp } from 'lucide-react';
import { SearchBar } from '../components/search/SearchBar';
import { ListingCard } from '../components/search/ListingCard';
import { useTranslation } from '../i18n/useTranslation';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

const FEATURED_TRADES = [
  { key: 'hvac', label_de: 'Heizungsbauer', label_fr: 'Chauffagistes', label_it: 'Riscaldamento', count: 124 },
  { key: 'plumber', label_de: 'Sanitär', label_fr: 'Plomberie', label_it: 'Idraulica', count: 98 },
  { key: 'electrician', label_de: 'Elektriker', label_fr: 'Électriciens', label_it: 'Elettricisti', count: 87 },
  { key: 'heat_pump', label_de: 'Wärmepumpe', label_fr: 'Pompes à chaleur', label_it: 'Pompe di calore', count: 56 },
];

export function HomePage() {
  const { t, lang } = useTranslation();
  const navigate = useNavigate();

  const { data: featuredData } = useQuery({
    queryKey: ['listings', 'featured'],
    queryFn: () => api.searchListings({ canton: 'ZH', page_size: 6 }),
  });

  const getTradeLabel = (trade: typeof FEATURED_TRADES[0]) => {
    if (lang === 'fr') return trade.label_fr;
    if (lang === 'it') return trade.label_it;
    return trade.label_de;
  };

  return (
    <div>
      {/* Hero */}
      <section style={{
        background: 'var(--color-surface)',
        borderBottom: '1px solid var(--color-border)',
        padding: '64px 0 48px',
      }}>
        <div className="container" style={{ maxWidth: '680px' }}>
          <h1 style={{ marginBottom: '12px' }}>{t('home.hero_title')}</h1>
          <p style={{ fontSize: '17px', color: 'var(--color-text-muted)', marginBottom: '28px', lineHeight: 1.6 }}>
            {t('home.hero_subtitle')}
          </p>
          <SearchBar />
        </div>
      </section>

      {/* Featured trades */}
      <section style={{ padding: '48px 0' }}>
        <div className="container">
          <div style={{ marginBottom: '28px' }}>
            <h2 style={{ marginBottom: '6px' }}>{t('home.featured_title')}</h2>
            <p className="text-muted">{t('home.featured_subtitle')}</p>
          </div>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
            gap: '12px',
            marginBottom: '40px',
          }}>
            {FEATURED_TRADES.map(trade => (
              <button
                key={trade.key}
                onClick={() => navigate(`/search?trade_type=${trade.key}&canton=ZH`)}
                style={{
                  padding: '16px',
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'border-color var(--transition)',
                }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-primary)'; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; }}
              >
                <div style={{ fontWeight: 600, fontSize: '15px', color: 'var(--color-text)', marginBottom: '4px' }}>
                  {getTradeLabel(trade)}
                </div>
                <div className="text-small text-muted">{trade.count} Betriebe</div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Featured listings */}
      {featuredData?.items && featuredData.items.length > 0 && (
        <section style={{ padding: '0 0 64px' }}>
          <div className="container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2>Top-Betriebe</h2>
              <Link to="/search" style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '14px', color: 'var(--color-primary)' }}>
                Alle anzeigen <ArrowRight size={14} />
              </Link>
            </div>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
              gap: '16px',
            }}>
              {featuredData.items.map(listing => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Trust signals */}
      <section style={{
        background: 'var(--color-surface)',
        borderTop: '1px solid var(--color-border)',
        borderBottom: '1px solid var(--color-border)',
        padding: '40px 0',
      }}>
        <div className="container">
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '32px',
          }}>
            {[
              { icon: <ShieldCheck size={24} color="var(--color-success)" />, title: 'Verifizierte Betriebe', desc: 'Alle Betriebe werden manuell geprüft.' },
              { icon: <Star size={24} color="var(--color-warning)" />, title: 'Echte Bewertungen', desc: 'Nur verifizierte Kunden können bewerten.' },
              { icon: <TrendingUp size={24} color="var(--color-primary)" />, title: 'Transparente Preise', desc: 'Alle Preise sind klar und ohne versteckte Kosten.' },
            ].map((item, i) => (
              <div key={i} style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                <div style={{ flexShrink: 0, marginTop: '2px' }}>{item.icon}</div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '15px', marginBottom: '4px' }}>{item.title}</div>
                  <div className="text-small text-muted">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
