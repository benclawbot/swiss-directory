import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search as SearchIcon } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';

export function SearchBar({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const [trade, setTrade] = useState('');
  const [canton, setCanton] = useState('ZH');
  const navigate = useNavigate();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/search?q=${encodeURIComponent(trade)}&canton=${canton}`);
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '8px', width: '100%' }}>
      <div style={{ flex: 1, position: 'relative' }}>
        <SearchIcon
          size={16}
          style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', pointerEvents: 'none' }}
        />
        <input
          type="text"
          value={trade}
          onChange={e => setTrade(e.target.value)}
          placeholder={t('search.placeholder')}
          style={{
            width: '100%',
            height: compact ? '40px' : '48px',
            paddingLeft: '36px',
            paddingRight: '12px',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            background: 'var(--color-surface)',
            fontSize: '15px',
            fontFamily: 'inherit',
            color: 'var(--color-text)',
            outline: 'none',
          }}
          onFocus={e => { e.currentTarget.style.borderColor = 'var(--color-primary)'; }}
          onBlur={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; }}
        />
      </div>
      {!compact && (
        <select
          value={canton}
          onChange={e => setCanton(e.target.value)}
          style={{
            height: compact ? '40px' : '48px',
            padding: '0 12px',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            background: 'var(--color-surface)',
            fontSize: '15px',
            fontFamily: 'inherit',
            color: 'var(--color-text)',
            outline: 'none',
            minWidth: '100px',
          }}
        >
          <option value="ZH">Zürich</option>
          <option value="BE">Bern</option>
          <option value="GE">Genf</option>
          <option value="BS">Basel</option>
          <option value="VD">Waadt</option>
        </select>
      )}
      <button
        type="submit"
        style={{
          height: compact ? '40px' : '48px',
          padding: '0 20px',
          background: 'var(--color-primary)',
          color: '#fff',
          border: 'none',
          borderRadius: '8px',
          fontSize: '15px',
          fontWeight: 500,
          fontFamily: 'inherit',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          transition: 'background var(--transition)',
        }}
        onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-primary-hover)'; }}
        onMouseLeave={e => { e.currentTarget.style.background = 'var(--color-primary)'; }}
      >
        {t('search.submit')}
      </button>
    </form>
  );
}
