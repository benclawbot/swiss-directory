import React from 'react';
import { useTranslation } from '../i18n/useTranslation';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';

const STATUS_LABELS: Record<string, string> = {
  pending: 'Offen',
  sent: 'Gesendet',
  converted: 'Konvertiert',
  closed: 'Geschlossen',
};

const STATUS_STYLES: Record<string, React.CSSProperties> = {
  pending: { background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' },
  sent: { background: '#eff6ff', color: '#1e40af', border: '1px solid #bfdbfe' },
  converted: { background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0' },
  closed: { background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0' },
};

export function DashboardPage() {
  const { t } = useTranslation();

  // Placeholder stats — real data comes from API
  const stats = [
    { label: t('dashboard.views'), value: '247', sublabel: t('dashboard.this_month') },
    { label: t('dashboard.leads'), value: '12', sublabel: t('dashboard.this_month') },
    { label: t('dashboard.rating'), value: '4.8', sublabel: `23 ${t('home.rating_count').replace('{{count}}', '')}` },
  ];

  const leads = [
    { id: '1', name: 'Peter Meier', project_type: 'Heizungsersatz', date: '2026-03-25', status: 'pending', consent_contact: true, consent_marketing: false },
    { id: '2', name: 'Anna Müller', project_type: 'Wartung', date: '2026-03-22', status: 'sent', consent_contact: true, consent_marketing: true },
    { id: '3', name: 'Thomas Keller', project_type: 'Beratung', date: '2026-03-18', status: 'converted', consent_contact: true, consent_marketing: false },
  ];

  return (
    <div style={{ padding: '32px 0 64px' }}>
      <div className="container">
        <h1 style={{ marginBottom: '32px' }}>{t('nav.dashboard')}</h1>

        {/* Stats row */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '16px',
          marginBottom: '40px',
        }}>
          {stats.map(stat => (
            <Card key={stat.label} style={{ textAlign: 'center', padding: '20px' }}>
              <div style={{ fontSize: '28px', fontWeight: 700, marginBottom: '4px' }}>{stat.value}</div>
              <div style={{ fontSize: '14px', fontWeight: 500, marginBottom: '2px' }}>{stat.label}</div>
              <div className="text-small text-muted">{stat.sublabel}</div>
            </Card>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '32px' }}>
          {/* Recent leads */}
          <div>
            <h2 style={{ marginBottom: '16px' }}>{t('dashboard.recent_leads')}</h2>
            <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid var(--color-border)' }}>
                    {['Name', 'Projekt', 'Datum', 'Status', 'Einwilligung'].map(h => (
                      <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: '13px', fontWeight: 500, color: 'var(--color-text-muted)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead, i) => (
                    <tr key={lead.id} style={{ borderBottom: i < leads.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                      <td style={{ padding: '12px 14px', fontSize: '14px' }}>{lead.name}</td>
                      <td style={{ padding: '12px 14px', fontSize: '14px', color: 'var(--color-text-muted)' }}>{lead.project_type}</td>
                      <td style={{ padding: '12px 14px', fontSize: '14px', color: 'var(--color-text-muted)' }}>{lead.date}</td>
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{ ...STATUS_STYLES[lead.status], display: 'inline-block', padding: '2px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: 500 }}>
                          {STATUS_LABELS[lead.status]}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        {lead.consent_contact ? (
                          <span title="Kontakt-Einwilligung" style={{ fontSize: '12px', color: 'var(--color-success)', display: 'flex', alignItems: 'center', gap: '3px' }}>✓ {t('dashboard.consent_contact_short')}</span>
                        ) : (
                          <span style={{ fontSize: '12px', color: 'var(--color-error)' }}>✗ {t('dashboard.consent_contact_short')}</span>
                        )}
                        {lead.consent_marketing && (
                          <span title="Marketing-Einwilligung" style={{ fontSize: '12px', color: '#8b5cf6', display: 'flex', alignItems: 'center', gap: '3px' }}>✓ {t('dashboard.consent_marketing_short')}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Subscription */}
          <div>
            <h2 style={{ marginBottom: '16px' }}>{t('dashboard.subscription')}</h2>
            <Card>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <span style={{ fontWeight: 600 }}>Premium</span>
                <Badge variant="premium">CHF 39.90/Monat</Badge>
              </div>
              <p className="text-small text-muted" style={{ marginBottom: '12px' }}>
                Nächste Rechnung: 27. April 2026
              </p>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
