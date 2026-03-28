import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { useTranslation } from '../i18n/useTranslation';
import { login, register } from '../lib/api';

export function LoginPage() {
  const { t } = useTranslation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await login(form.email, form.password);
      // Store token in memory (backend may also set httpOnly cookie)
      if (res.token) {
        localStorage.setItem('auth_token', res.token);
        localStorage.setItem('auth_user', JSON.stringify(res.user));
      }
      window.location.href = '/dashboard';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '64px 16px' }}>
      <div style={{ width: '100%', maxWidth: '400px' }}>
        <h1 style={{ marginBottom: '24px', textAlign: 'center' }}>{t('auth.login_title')}</h1>
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '24px' }}>
          {error && (
            <div style={{ padding: '10px 14px', background: 'var(--color-error-bg, #fee2e2)', color: 'var(--color-error, #dc2626)', borderRadius: '6px', fontSize: '14px', marginBottom: '16px' }}>
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Input
              label={t('auth.email')}
              type="email"
              required
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
            />
            <Input
              label={t('auth.password')}
              type="password"
              required
              value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
            />
            <Button type="submit" disabled={loading}>
              {loading ? t('auth.loading') ?? 'Loading...' : t('auth.submit')}
            </Button>
            <div style={{ textAlign: 'center', fontSize: '13px' }}>
              <span className="text-muted">{t('auth.forgot_password')}</span>
            </div>
          </form>
          <hr style={{ border: 'none', borderTop: '1px solid var(--color-border)', margin: '20px 0' }} />
          <div style={{ textAlign: 'center', fontSize: '14px' }}>
            <span className="text-muted">{t('auth.no_account')} </span>
            <Link to="/auth/register">{t('nav.register')}</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { t } = useTranslation();
  const [form, setForm] = useState({ email: '', password: '', confirmPassword: '' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirmPassword) {
      setError(t('auth.passwords_mismatch') ?? 'Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      const res = await register(form.email, form.password);
      if (res.token) {
        localStorage.setItem('auth_token', res.token);
        localStorage.setItem('auth_user', JSON.stringify(res.user));
      }
      window.location.href = '/dashboard';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '64px 16px' }}>
      <div style={{ width: '100%', maxWidth: '400px' }}>
        <h1 style={{ marginBottom: '24px', textAlign: 'center' }}>{t('auth.register_title')}</h1>
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '24px' }}>
          {error && (
            <div style={{ padding: '10px 14px', background: 'var(--color-error-bg, #fee2e2)', color: 'var(--color-error, #dc2626)', borderRadius: '6px', fontSize: '14px', marginBottom: '16px' }}>
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Input
              label={t('auth.email')}
              type="email"
              required
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
            />
            <Input
              label={t('auth.password')}
              type="password"
              required
              value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
            />
            <Input
              label={t('auth.confirm_password')}
              type="password"
              required
              value={form.confirmPassword}
              onChange={e => setForm(f => ({ ...f, confirmPassword: e.target.value }))}
            />
            <Button type="submit" disabled={loading}>
              {loading ? t('auth.loading') ?? 'Loading...' : t('nav.register')}
            </Button>
          </form>
          <hr style={{ border: 'none', borderTop: '1px solid var(--color-border)', margin: '20px 0' }} />
          <div style={{ textAlign: 'center', fontSize: '14px' }}>
            <span className="text-muted">{t('auth.has_account')} </span>
            <Link to="/auth/login">{t('nav.login')}</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
