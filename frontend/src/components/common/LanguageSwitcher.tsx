import React from 'react';
import { useI18n } from '../../i18n/context';
import type { Lang } from '../../i18n/context';

const LANG_LABELS: Record<Lang, string> = { de: 'DE', fr: 'FR', it: 'IT' };

export function LanguageSwitcher() {
  const { lang, setLang } = useI18n();
  const langs: Lang[] = ['de', 'fr', 'it'];

  return (
    <div style={{ display: 'flex', gap: '2px', alignItems: 'center' }}>
      {langs.map((l, i) => (
        <React.Fragment key={l}>
          <button
            onClick={() => setLang(l)}
            style={{
              background: 'none',
              border: 'none',
              padding: '4px 6px',
              fontSize: '13px',
              fontWeight: lang === l ? 600 : 400,
              color: lang === l ? 'var(--color-text)' : 'var(--color-text-muted)',
              cursor: 'pointer',
              borderRadius: '4px',
              transition: 'color var(--transition)',
            }}
          >
            {LANG_LABELS[l]}
          </button>
          {i < langs.length - 1 && (
            <span style={{ color: 'var(--color-text-subtle)', fontSize: '13px' }}>|</span>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}
