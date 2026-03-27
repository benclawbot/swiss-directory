import React, { InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, id, style, ...props }: InputProps) {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {label && (
        <label htmlFor={inputId} className="text-label" style={{ color: 'var(--color-text-muted)' }}>
          {label}
        </label>
      )}
      <input
        id={inputId}
        style={{
          height: '48px',
          padding: '0 12px',
          border: `1px solid ${error ? 'var(--color-error)' : 'var(--color-border)'}`,
          borderRadius: '8px',
          background: 'var(--color-surface)',
          fontSize: '15px',
          fontFamily: 'inherit',
          color: 'var(--color-text)',
          outline: 'none',
          transition: 'border-color var(--transition)',
          width: '100%',
          ...style,
        }}
        onFocus={e => { e.currentTarget.style.borderColor = 'var(--color-primary)'; }}
        onBlur={e => { e.currentTarget.style.borderColor = error ? 'var(--color-error)' : 'var(--color-border)'; }}
        {...props}
      />
      {error && (
        <span style={{ fontSize: '13px', color: 'var(--color-error)' }}>{error}</span>
      )}
    </div>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ label, error, id, style, ...props }: TextareaProps) {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {label && (
        <label htmlFor={inputId} className="text-label" style={{ color: 'var(--color-text-muted)' }}>
          {label}
        </label>
      )}
      <textarea
        id={inputId}
        style={{
          padding: '10px 12px',
          border: `1px solid ${error ? 'var(--color-error)' : 'var(--color-border)'}`,
          borderRadius: '8px',
          background: 'var(--color-surface)',
          fontSize: '15px',
          fontFamily: 'inherit',
          color: 'var(--color-text)',
          outline: 'none',
          resize: 'vertical',
          minHeight: '100px',
          width: '100%',
          ...style,
        }}
        onFocus={e => { e.currentTarget.style.borderColor = 'var(--color-primary)'; }}
        onBlur={e => { e.currentTarget.style.borderColor = error ? 'var(--color-error)' : 'var(--color-border)'; }}
        {...props}
      />
      {error && (
        <span style={{ fontSize: '13px', color: 'var(--color-error)' }}>{error}</span>
      )}
    </div>
  );
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  children: React.ReactNode;
}

export function Select({ label, error, id, children, style, ...props }: SelectProps) {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {label && (
        <label htmlFor={inputId} className="text-label" style={{ color: 'var(--color-text-muted)' }}>
          {label}
        </label>
      )}
      <select
        id={inputId}
        style={{
          height: '48px',
          padding: '0 12px',
          border: `1px solid ${error ? 'var(--color-error)' : 'var(--color-border)'}`,
          borderRadius: '8px',
          background: 'var(--color-surface)',
          fontSize: '15px',
          fontFamily: 'inherit',
          color: 'var(--color-text)',
          outline: 'none',
          width: '100%',
          ...style,
        }}
        {...props}
      >
        {children}
      </select>
      {error && (
        <span style={{ fontSize: '13px', color: 'var(--color-error)' }}>{error}</span>
      )}
    </div>
  );
}
