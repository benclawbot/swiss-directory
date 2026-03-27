import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'premium' | 'verified';
}

export function Badge({ children, variant = 'default' }: BadgeProps) {
  const styles: Record<string, React.CSSProperties> = {
    default: { background: '#f1f5f9', color: 'var(--color-text-muted)', border: '1px solid var(--color-border)' },
    premium: { background: '#fffbeb', color: 'var(--color-warning)', border: '1px solid #fde68a' },
    verified: { background: '#ecfdf5', color: 'var(--color-success)', border: '1px solid #a7f3d0' },
  };

  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '2px 8px',
      borderRadius: '6px',
      fontSize: '12px',
      fontWeight: 500,
      gap: '4px',
      ...styles[variant],
    }}>
      {children}
    </span>
  );
}
