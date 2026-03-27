import { Link } from 'react-router-dom';
import { Phone, Globe } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';
import { StarRating } from '../common/StarRating';
import type { Listing } from '../../lib/api';
import { useI18n } from '../../i18n/context';

const TRADE_LABELS: Record<string, Record<string, string>> = {
  de: { hvac: 'Heizungsbauer', plumber: 'Sanitär', electrician: 'Elektriker', heat_pump: 'Wärmepumpe', other: 'Handwerk' },
  fr: { hvac: 'Chauffagiste', plumber: 'Plombier', electrician: 'Électricien', heat_pump: 'Pompe à chaleur', other: 'Artisanat' },
  it: { hvac: 'Riscaldamento', plumber: 'Idraulico', electrician: 'Elettricista', heat_pump: 'Pompa di calore', other: 'Artigianato' },
};

interface ListingCardProps {
  listing: Listing;
}

export function ListingCard({ listing }: ListingCardProps) {
  const { lang } = useI18n();
  const tradeLabels = TRADE_LABELS[lang] || TRADE_LABELS.de;

  return (
    <Link to={`/business/${listing.id}`} style={{ textDecoration: 'none', display: 'block' }}>
      <Card premium={listing.tier === 'premium'}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-text)', marginBottom: '2px' }}>
              {listing.business_name}
            </h3>
            <p className="text-small text-muted">
              {tradeLabels[listing.trade_type] || listing.trade_type} — {listing.city}
            </p>
          </div>
          {listing.tier === 'premium' && (
            <Badge variant="premium">Premium</Badge>
          )}
        </div>

        {listing.average_rating != null && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
            <StarRating rating={listing.average_rating} />
            <span className="text-small text-muted">({listing.review_count})</span>
          </div>
        )}

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
          {listing.languages.map(lang => (
            <span key={lang} style={{
              fontSize: '12px',
              padding: '2px 6px',
              background: '#f1f5f9',
              borderRadius: '4px',
              color: 'var(--color-text-muted)',
            }}>
              {lang}
            </span>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          {listing.phone && (
            <a
              href={`tel:${listing.phone}`}
              onClick={e => e.stopPropagation()}
              style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px', color: 'var(--color-text-muted)', textDecoration: 'none' }}
            >
              <Phone size={13} />
              {listing.phone}
            </a>
          )}
          {listing.website && (
            <a
              href={listing.website}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px', color: 'var(--color-primary)', textDecoration: 'none' }}
            >
              <Globe size={13} />
              Web
            </a>
          )}
        </div>

        {listing.certifications && listing.certifications.length > 0 && (
          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '8px' }}>
            {listing.certifications.map(cert => (
              <Badge key={cert}>{cert}</Badge>
            ))}
          </div>
        )}
      </Card>
    </Link>
  );
}
