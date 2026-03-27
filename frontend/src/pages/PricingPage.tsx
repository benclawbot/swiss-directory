import { useTranslation } from '../i18n/useTranslation';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Check } from 'lucide-react';

const PLANS = [
  {
    key: 'free',
    name: 'Free',
    price: 0,
    features: [
      '1 Foto',
      'Bewertungen',
      'Grundlegende Sucheinträge',
    ],
  },
  {
    key: 'premium',
    name: 'Premium',
    price: 39.9,
    features: [
      '10 Fotos',
      'Bewertungen',
      'Lead-Formular',
      'Prioritäre Platzierung',
      'Alle Zertifikate',
    ],
    highlighted: true,
  },
  {
    key: 'leads',
    name: 'Lead Pack',
    price: 250,
    per: '5 Leads',
    features: [
      '5 Leads pro Kauf',
      'Direkte Kundenanfragen',
      'Kein Abo',
    ],
  },
];

export function PricingPage() {
  const { t } = useTranslation();

  return (
    <div style={{ padding: '48px 0 80px' }}>
      <div className="container" style={{ maxWidth: '900px' }}>
        <div style={{ textAlign: 'center', marginBottom: '48px' }}>
          <h1>{t('pricing.title')}</h1>
          <p className="text-muted" style={{ marginTop: '8px', fontSize: '17px' }}>{t('pricing.subtitle')}</p>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '16px',
        }}>
          {PLANS.map(plan => (
            <Card
              key={plan.key}
              premium={plan.highlighted}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                ...(plan.highlighted ? { borderTop: '2px solid var(--color-primary)' } : {}),
              }}
            >
              {plan.highlighted && (
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Beliebt
                </div>
              )}
              <div>
                <div style={{ fontWeight: 700, fontSize: '22px', marginBottom: '4px' }}>{plan.name}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px' }}>
                  <span style={{ fontWeight: 700, fontSize: '28px' }}>CHF {plan.price}</span>
                  {plan.price > 0 && <span className="text-muted text-small">{plan.per ? '' : t('pricing.monthly')}</span>}
                  {plan.per && <span className="text-muted text-small"> / {plan.per}</span>}
                </div>
              </div>
              <hr style={{ border: 'none', borderTop: '1px solid var(--color-border)' }} />
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {plan.features.map((f, i) => (
                  <li key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px' }}>
                    <Check size={15} color="var(--color-success)" />
                    {f}
                  </li>
                ))}
              </ul>
              <Button
                variant={plan.highlighted ? 'primary' : 'secondary'}
                style={{ marginTop: 'auto', width: '100%', justifyContent: 'center' }}
              >
                {t('pricing.cta')}
              </Button>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
