import { useParams, Link } from 'react-router-dom';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Phone, Globe, Mail, MapPin, ChevronRight } from 'lucide-react';
import DOMPurify from 'dompurify';
import { api } from '../lib/api';
import { ListingCard } from '../components/search/ListingCard';
import { LeadForm } from '../components/business/LeadForm';
import { ReviewWidget } from '../components/business/ReviewWidget';
import { Badge } from '../components/ui/Badge';
import { Spinner } from '../components/ui/Button';
import { ImageUpload } from '../components/ui/ImageUpload';
import { StarRating } from '../components/common/StarRating';
import { useI18n } from '../i18n/context';
import { useTranslation } from '../i18n/useTranslation';

const TRADE_LABELS: Record<string, Record<string, string>> = {
  de: { hvac: 'Heizungsbauer', plumber: 'Sanitär', electrician: 'Elektriker', heat_pump: 'Wärmepumpe', other: 'Handwerk' },
  fr: { hvac: 'Chauffagiste', plumber: 'Plombier', electrician: 'Électricien', heat_pump: 'Pompe à chaleur', other: 'Artisanat' },
  it: { hvac: 'Riscaldamento', plumber: 'Idraulico', electrician: 'Elettricista', heat_pump: 'Pompa di calore', other: 'Artigianato' },
};

export function BusinessPage() {
  const { id } = useParams<{ id: string }>();
  const { lang } = useI18n();
  const { t } = useTranslation();

  const { data: listing, isLoading: listingLoading } = useQuery({
    queryKey: ['listing', id],
    queryFn: () => api.getListing(id!),
    enabled: !!id,
  });

  const { data: reviewsData, isLoading: reviewsLoading } = useQuery({
    queryKey: ['reviews', id],
    queryFn: () => api.getReviews(id!),
    enabled: !!id,
  });

  const { data: relatedData } = useQuery({
    queryKey: ['related', id, listing?.trade_type],
    queryFn: () => api.searchListings({ trade_type: listing!.trade_type, canton: listing!.canton, page_size: 3 }),
    enabled: !!listing?.trade_type,
  });

  // Set og:image meta tags for listing detail pages
  useEffect(() => {
    if (!listing) return;
    const ogImage = listing.photos?.[0] || null;
    if (ogImage) {
      const existing = document.querySelector('meta[property="og:image"]');
      if (existing) existing.setAttribute('content', ogImage);
      else {
        const meta = document.createElement('meta');
        meta.setAttribute('property', 'og:image');
        meta.setAttribute('content', ogImage);
        document.head.appendChild(meta);
      }
      const existingTwitter = document.querySelector('meta[name="twitter:image"]');
      if (existingTwitter) existingTwitter.setAttribute('content', ogImage);
      else {
        const meta = document.createElement('meta');
        meta.setAttribute('name', 'twitter:image');
        meta.setAttribute('content', ogImage);
        document.head.appendChild(meta);
      }
    }
    return () => {
      document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]').forEach(el => {
        if (el.getAttribute('content')?.includes(ogImage)) el.remove();
      });
    };
  }, [listing]);

  if (listingLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '64px' }}>
        <Spinner size={24} />
      </div>
    );
  }

  if (!listing) {
    return (
      <div style={{ padding: '64px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
        Business not found.
      </div>
    );
  }

  const tradeLabels = TRADE_LABELS[lang] || TRADE_LABELS.de;
  const description = lang === 'fr' ? listing.description_fr : lang === 'it' ? listing.description_it : listing.description_de;

  const relatedListings = relatedData?.items.filter(l => l.id !== listing.id).slice(0, 3) || [];

  return (
    <div style={{ padding: '32px 0 64px' }}>
      <div className="container">
        {/* Breadcrumb */}
        <nav style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '24px', fontSize: '13px', color: 'var(--color-text-muted)' }}>
          <Link to="/" style={{ color: 'var(--color-text-muted)' }}>Startseite</Link>
          <ChevronRight size={12} />
          <Link to={`/search?canton=${listing.canton}`} style={{ color: 'var(--color-text-muted)' }}>{listing.canton}</Link>
          <ChevronRight size={12} />
          <span style={{ color: 'var(--color-text)' }}>{tradeLabels[listing.trade_type] || listing.trade_type}</span>
          <ChevronRight size={12} />
          <span style={{ color: 'var(--color-text)' }}>{listing.business_name}</span>
        </nav>

        {/* Schema.org — sanitized to prevent XSS from user-controlled fields */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: DOMPurify.sanitize(JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'HomeAndConstructionBusiness',
              name: DOMPurify.sanitize(listing.business_name),
              image: listing.photos[0] ? DOMPurify.sanitize(listing.photos[0]) : undefined,
              address: {
                '@type': 'PostalAddress',
                streetAddress: DOMPurify.sanitize(listing.address),
                addressLocality: DOMPurify.sanitize(listing.city),
                postalCode: DOMPurify.sanitize(listing.postal_code),
                addressCountry: 'CH',
              },
              telephone: listing.phone ? DOMPurify.sanitize(listing.phone) : undefined,
              url: listing.website ? DOMPurify.sanitize(listing.website) : undefined,
              aggregateRating: listing.average_rating != null ? {
                '@type': 'AggregateRating',
                ratingValue: listing.average_rating.toFixed(1),
                reviewCount: listing.review_count,
              } : undefined,
              priceRange: listing.tier === 'premium' ? '$$' : '$',
              areaServed: { '@type': 'State', name: DOMPurify.sanitize(`Kanton ${listing.canton}`) },
            })),
          }}
        />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '32px' }}>
          {/* Main */}
          <div>
            {/* Header */}
            <div style={{ marginBottom: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: '26px' }}>{listing.business_name}</h1>
                {listing.tier === 'premium' && <Badge variant="premium">Premium</Badge>}
                {listing.insurance_compatible && <Badge variant="verified">✓ SV-kompatibel</Badge>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="text-muted">{tradeLabels[listing.trade_type]}</span>
                <span className="text-muted">·</span>
                <MapPin size={14} className="text-muted" />
                <span className="text-muted">{listing.city}, {listing.canton}</span>
                {listing.average_rating != null && (
                  <>
                    <span className="text-muted">·</span>
                    <StarRating rating={listing.average_rating} size={13} />
                    <span className="text-muted text-small">({listing.review_count})</span>
                  </>
                )}
              </div>
            </div>

            {/* Photos */}
            {listing.photos.length > 0 && (
              <div style={{ marginBottom: '24px' }}>
                <div style={{ fontWeight: 600, marginBottom: '10px' }}>Fotos</div>
                <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '8px' }}>
                  {listing.photos.map((photo, i) => (
                    <img
                      key={i}
                      src={photo}
                      alt={`${listing.business_name} ${i + 1}`}
                      loading="lazy"
                      style={{
                        width: '200px',
                        height: '150px',
                        objectFit: 'cover',
                        borderRadius: '8px',
                        flexShrink: 0,
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Photo upload — shown when user has a session token */}
            {localStorage.getItem('token') && (
              <div style={{ marginBottom: '24px' }}>
                <div style={{ fontWeight: 600, marginBottom: '10px' }}>Foto hochladen</div>
                <ImageUpload
                  listingId={listing.id}
                  existingPhotos={listing.photos}
                  onUploadComplete={(key, url) => {
                    console.log('Photo uploaded:', key, url);
                  }}
                />
              </div>
            )}

            {/* Description */}
            {description && (
              <div style={{ marginBottom: '24px' }}>
                <h2 style={{ fontSize: '18px', marginBottom: '10px' }}>Beschreibung</h2>
                <p style={{ fontSize: '15px', lineHeight: 1.7, color: 'var(--color-text)' }}>{description}</p>
              </div>
            )}

            {/* Certifications */}
            {listing.certifications.length > 0 && (
              <div style={{ marginBottom: '24px' }}>
                <div style={{ fontWeight: 600, marginBottom: '8px' }}>Zertifikate</div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {listing.certifications.map(cert => (
                    <Badge key={cert}>{cert}</Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Languages */}
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontWeight: 600, marginBottom: '8px' }}>Sprachen</div>
              <div style={{ display: 'flex', gap: '8px' }}>
                {listing.languages.map(lang => (
                  <span key={lang} style={{ padding: '4px 10px', background: '#f1f5f9', borderRadius: '6px', fontSize: '14px' }}>{lang}</span>
                ))}
              </div>
            </div>

            {/* Map */}
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontWeight: 600, marginBottom: '10px' }}>Standort</div>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${listing.address}, ${listing.postal_code} ${listing.city}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: 'block' }}
              >
                <img
                  src={`https://maps.googleapis.com/maps/api/staticmap?center=${encodeURIComponent(`${listing.address}, ${listing.city}`)}&zoom=15&size=600x250&scale=2&markers=color:red%7C${encodeURIComponent(`${listing.address}, ${listing.city}`)}&key=YOUR_API_KEY`}
                  alt={`Map of ${listing.address}`}
                  style={{ width: '100%', height: '200px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--color-border)' }}
                  onError={e => { e.currentTarget.style.display = 'none'; }}
                />
              </a>
              <p className="text-small text-muted" style={{ marginTop: '6px' }}>{listing.address}, {listing.postal_code} {listing.city}</p>
            </div>

            {/* Reviews */}
            <div style={{ marginBottom: '24px' }}>
              <h2 style={{ fontSize: '18px', marginBottom: '16px' }}>{t('listing.reviews')}</h2>
              {reviewsLoading ? (
                <Spinner size={20} />
              ) : (
                <ReviewWidget
                  listingId={listing.id}
                  reviews={reviewsData?.items || []}
                  averageRating={listing.average_rating}
                  reviewCount={listing.review_count}
                />
              )}
            </div>

            {/* Related */}
            {relatedListings.length > 0 && (
              <div>
                <h2 style={{ fontSize: '18px', marginBottom: '16px' }}>{t('listing.related')}</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '16px' }}>
                  {relatedListings.map(l => (
                    <ListingCard key={l.id} listing={l} />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div>
            <div style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: '8px',
              padding: '20px',
              position: 'sticky',
              top: 'calc(var(--header-height) + 16px)',
            }}>
              <h3 style={{ fontSize: '16px', marginBottom: '16px' }}>{t('listing.contact')}</h3>

              {listing.phone && (
                <a
                  href={`tel:${listing.phone}`}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', fontSize: '15px', color: 'var(--color-text)', textDecoration: 'none' }}
                >
                  <Phone size={16} color="var(--color-primary)" />
                  {listing.phone}
                </a>
              )}

              {listing.email && (
                <a
                  href={`mailto:${listing.email}`}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', fontSize: '15px', color: 'var(--color-text)', textDecoration: 'none' }}
                >
                  <Mail size={16} color="var(--color-primary)" />
                  {listing.email}
                </a>
              )}

              {listing.website && (
                <a
                  href={listing.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', fontSize: '15px', color: 'var(--color-primary)', textDecoration: 'none' }}
                >
                  <Globe size={16} />
                  Website
                </a>
              )}

              <hr style={{ border: 'none', borderTop: '1px solid var(--color-border)', margin: '16px 0' }} />

              <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '12px' }}>{t('listing.send_lead')}</h4>
              <LeadForm listingId={listing.id} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
