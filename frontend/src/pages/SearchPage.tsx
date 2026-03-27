import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ListingCard } from '../components/search/ListingCard';
import { FilterPanel } from '../components/search/FilterPanel';
import { useTranslation } from '../i18n/useTranslation';
import { Spinner } from '../components/ui/Button';

export function SearchPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const q = searchParams.get('q') || '';
  const canton = searchParams.get('canton') || 'ZH';
  const tradeType = searchParams.get('trade_type') || '';

  const [filters, setFilters] = useState({
    trade_type: tradeType ? [tradeType] : [],
    language: [] as string[],
    certifications: [] as string[],
    tier: '',
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['search', q, canton, filters],
    queryFn: () => api.searchListings({
      q: q || undefined,
      canton,
      trade_type: filters.trade_type.join(',') || undefined,
      language: filters.language.join(',') || undefined,
      certifications: filters.certifications.join(',') || undefined,
      tier: filters.tier || undefined,
      page_size: 20,
    } as Parameters<typeof api.searchListings>[0]),
  });

  const handleFilter = (newFilters: typeof filters) => setFilters(newFilters);

  return (
    <div style={{ padding: '32px 0 64px' }}>
      <div className="container">
        {/* Results count */}
        <div style={{ marginBottom: '24px' }}>
          {data && (
            <p className="text-muted">
              {t('search.results').replace('{{count}}', String(data.total))}
              {q && <> für <strong>"{q}"</strong></>}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: '32px', alignItems: 'flex-start' }}>
          <FilterPanel onFilter={handleFilter} />

          {/* Results grid */}
          <div style={{ flex: 1, minWidth: 0 }}>
            {isLoading && (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '48px' }}>
                <Spinner size={24} />
              </div>
            )}

            {isError && (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--color-error)' }}>
                {t('common.error')}
              </div>
            )}

            {!isLoading && data?.items.length === 0 && (
              <div style={{ padding: '48px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                {t('search.no_results')}
              </div>
            )}

            {!isLoading && data?.items && (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '16px',
              }}>
                {data.items.map(listing => (
                  <ListingCard key={listing.id} listing={listing} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
