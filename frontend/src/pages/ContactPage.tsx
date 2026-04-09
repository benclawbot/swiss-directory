import { useState } from 'react';
import { Mail, Phone, MapPin, Send } from 'lucide-react';
import { Button } from '../components/ui/Button';

export function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('sending');
    try {
      await fetch('/api/v1/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      setStatus('success');
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch {
      setStatus('error');
    }
  };

  return (
    <div style={{ padding: '48px 0 80px' }}>
      <div className="container" style={{ maxWidth: '720px' }}>
        <div style={{ marginBottom: '40px' }}>
          <h1 style={{ marginBottom: '12px' }}>Kontakt</h1>
          <p style={{ fontSize: '17px', color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
            Haben Sie Fragen, Feedback oder ein Anliegen? Wir freuen uns von Ihnen zu hören.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '40px', alignItems: 'start' }}>
          {/* Contact info */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {[
              { icon: <Mail size={18} />, label: 'E-Mail', value: 'kontakt@swisstrades.ch' },
              { icon: <Phone size={18} />, label: 'Telefon', value: '+41 44 123 45 67' },
              { icon: <MapPin size={18} />, label: 'Adresse', value: 'Bahnhofstrasse 42\n8001 Zürich' },
            ].map((item, i) => (
              <div key={i} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div style={{ color: 'var(--color-primary)', marginTop: '2px', flexShrink: 0 }}>{item.icon}</div>
                <div>
                  <div className="text-small text-muted" style={{ marginBottom: '2px' }}>{item.label}</div>
                  <div style={{ fontSize: '14px', whiteSpace: 'pre-line' }}>{item.value}</div>
                </div>
              </div>
            ))}

            <div style={{
              marginTop: '8px', padding: '16px',
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)',
            }}>
              <div className="text-small text-muted" style={{ marginBottom: '4px' }}>Öffnungszeiten</div>
              <div style={{ fontSize: '14px' }}>Mo–Fr: 09:00–18:00 Uhr</div>
            </div>
          </div>

          {/* Form */}
          <div>
            {status === 'success' ? (
              <div style={{
                padding: '24px', background: 'var(--color-surface)',
                border: '1px solid var(--color-border)', borderRadius: 'var(--radius)',
                textAlign: 'center',
              }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>✉️</div>
                <h3 style={{ marginBottom: '8px', fontSize: '18px' }}>Nachricht gesendet!</h3>
                <p className="text-muted" style={{ fontSize: '14px' }}>
                  Vielen Dank für Ihre Nachricht. Wir melden uns innerhalb von 1–2 Werktagen bei Ihnen.
                </p>
                <Button variant="secondary" size="sm" style={{ marginTop: '16px' }} onClick={() => setStatus('idle')}>
                  Neue Nachricht
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 500, marginBottom: '6px' }}>
                    Name *
                  </label>
                  <input
                    type="text" required
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    style={{
                      width: '100%', padding: '10px 12px',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius)',
                      fontSize: '14px', background: 'var(--color-surface)',
                      color: 'var(--color-text)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 500, marginBottom: '6px' }}>
                    E-Mail *
                  </label>
                  <input
                    type="email" required
                    value={form.email}
                    onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                    style={{
                      width: '100%', padding: '10px 12px',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius)',
                      fontSize: '14px', background: 'var(--color-surface)',
                      color: 'var(--color-text)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 500, marginBottom: '6px' }}>
                    Betreff *
                  </label>
                  <input
                    type="text" required
                    value={form.subject}
                    onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                    style={{
                      width: '100%', padding: '10px 12px',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius)',
                      fontSize: '14px', background: 'var(--color-surface)',
                      color: 'var(--color-text)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 500, marginBottom: '6px' }}>
                    Nachricht *
                  </label>
                  <textarea
                    required rows={5}
                    value={form.message}
                    onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                    style={{
                      width: '100%', padding: '10px 12px',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius)',
                      fontSize: '14px', background: 'var(--color-surface)',
                      color: 'var(--color-text)', resize: 'vertical',
                    }}
                  />
                </div>
                {status === 'error' && (
                  <p style={{ color: 'var(--color-error)', fontSize: '13px' }}>
                    Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut.
                  </p>
                )}
                <Button type="submit" disabled={status === 'sending'} style={{ alignSelf: 'flex-start' }}>
                  <Send size={14} style={{ marginRight: '6px' }} />
                  {status === 'sending' ? 'Senden...' : 'Nachricht senden'}
                </Button>
              </form>
            )}
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 640px) {
          .contact-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
