import { useState } from 'react';
import { StarRating } from '../common/StarRating';
import { Star } from 'lucide-react';
import { Input, Textarea } from '../ui/Input';
import { Button } from '../ui/Button';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useI18n } from '../../i18n/context';
import type { Review } from '../../lib/api';

interface ReviewWidgetProps {
  listingId: string;
  reviews: Review[];
  averageRating: number | null;
  reviewCount: number;
}

function formatDate(dateStr: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === 'de' ? 'de-CH' : lang === 'fr' ? 'fr-CH' : 'it-CH', {
    year: 'numeric', month: 'long', day: 'numeric',
  }).format(new Date(dateStr));
}

export function ReviewWidget({ listingId, reviews, averageRating, reviewCount }: ReviewWidgetProps) {
  const { t, lang } = useI18n();
  const [showForm, setShowForm] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);
  const [form, setForm] = useState({ reviewer_name: '', rating: 0, text: '' });
  const [consentPublish, setConsentPublish] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const mutation = useMutation({
    mutationFn: (data: typeof form) =>
      api.submitReview({ ...data, listing_id: listingId, consent_publish: consentPublish }),
    onSuccess: () => { setSubmitted(true); setShowForm(false); },
  });

  if (submitted) {
    return (
      <div style={{ padding: '16px', background: '#ecfdf5', borderRadius: '8px', border: '1px solid #a7f3d0', color: 'var(--color-success)', fontSize: '14px' }}>
        ✅ {t('review.success')}
      </div>
    );
  }

  return (
    <div>
      {/* Aggregate */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
        {averageRating != null && (
          <>
            <span style={{ fontSize: '28px', fontWeight: 700, lineHeight: 1 }}>{averageRating.toFixed(1)}</span>
            <StarRating rating={averageRating} size={16} />
            <span className="text-muted text-small">({reviewCount} {t('home.rating_count').replace('{{count}}', '')})</span>
          </>
        )}
      </div>

      {/* Review list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '20px' }}>
        {reviews.map(review => (
          <div key={review.id} style={{ borderTop: '1px solid var(--color-border)', paddingTop: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontWeight: 600, fontSize: '14px' }}>{review.reviewer_name}</span>
                {review.verified && (
                  <span style={{ fontSize: '11px', padding: '1px 6px', background: '#ecfdf5', color: 'var(--color-success)', borderRadius: '4px', border: '1px solid #a7f3d0' }}>
                    {t('review.verified')}
                  </span>
                )}
              </div>
              <span className="text-small text-muted">{formatDate(review.created_at, lang)}</span>
            </div>
            <StarRating rating={review.rating} size={13} />
            <p style={{ marginTop: '8px', fontSize: '14px', lineHeight: 1.6, color: 'var(--color-text)' }}>{review.text}</p>
            {review.response_text && (
              <div style={{ marginTop: '8px', paddingLeft: '12px', borderLeft: '2px solid var(--color-border)', fontSize: '13px', color: 'var(--color-text-muted)' }}>
                <div style={{ fontWeight: 500, marginBottom: '2px' }}>{t('review.response')}</div>
                {review.response_text}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Write review */}
      {!showForm && (
        <Button variant="secondary" size="sm" onClick={() => setShowForm(true)}>
          {t('listing.write_review')}
        </Button>
      )}

      {showForm && (
        <form
          onSubmit={e => { e.preventDefault(); if (!consentPublish) return; mutation.mutate(form); }}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}
        >
          <div>
            <div className="text-label text-muted" style={{ marginBottom: '6px' }}>{t('review.rating')}</div>
            <div style={{ display: 'flex', gap: '4px' }}>
              {[1, 2, 3, 4, 5].map(r => (
                <button
                  key={r}
                  type="button"
                  onMouseEnter={() => setHoverRating(r)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setForm(f => ({ ...f, rating: r }))}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px' }}
                >
                  <Star
                    size={22}
                    fill={(hoverRating || form.rating) >= r ? '#f59e0b' : 'none'}
                    stroke={(hoverRating || form.rating) >= r ? '#f59e0b' : '#cbd5e1'}
                  />
                </button>
              ))}
            </div>
          </div>
          <Input
            label={t('review.name')}
            value={form.reviewer_name}
            onChange={e => setForm(f => ({ ...f, reviewer_name: e.target.value }))}
          />
          <Textarea
            label={t('review.text')}
            required
            minLength={50}
            value={form.text}
            onChange={e => setForm(f => ({ ...f, text: e.target.value }))}
          />

          {/* nDSG Consent */}
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', fontSize: '13px', padding: '8px 12px', background: '#f8fafc', borderRadius: '6px', border: '1px solid var(--color-border)' }}>
            <input
              type="checkbox"
              required
              checked={consentPublish}
              onChange={e => setConsentPublish(e.target.checked)}
              style={{ marginTop: '2px', accentColor: 'var(--color-primary)' }}
            />
            <span>{t('review.consent_publish')}</span>
          </label>

          <div style={{ display: 'flex', gap: '8px' }}>
            <Button type="submit" loading={mutation.isPending}>{t('review.submit')}</Button>
            <Button variant="secondary" onClick={() => setShowForm(false)}>Abbrechen</Button>
          </div>
          {mutation.isError && <span style={{ fontSize: '13px', color: 'var(--color-error)' }}>{t('common.error')}</span>}
        </form>
      )}
    </div>
  );
}
