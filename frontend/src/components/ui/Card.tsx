import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  premium?: boolean;
  onClick?: () => void;
}

export function Card({ children, premium, onClick, style }: CardProps) {
  return (
    <div
      onClick={onClick}
      style={{
        background: 'var(--color-surface)',
        border: `1px solid ${premium ? 'var(--color-warning)' : 'var(--color-border)'}`,
        borderRadius: '8px',
        padding: '16px',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'background var(--transition), border-color var(--transition)',
        ...(premium ? { borderLeft: '3px solid var(--color-premium)' } : {}),
        ...style,
      }}
      onMouseEnter={e => {
        if (onClick) (e.currentTarget as HTMLDivElement).style.background = '#f8fafc';
      }}
      onMouseLeave={e => {
        if (onClick) (e.currentTarget as HTMLDivElement).style.background = 'var(--color-surface)';
      }}
    >
      {children}
    </div>
  );
}
