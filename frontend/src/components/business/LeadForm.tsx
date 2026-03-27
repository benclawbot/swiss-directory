import React, { useState } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { Input, Textarea, Select } from '../ui/Input';
import { Button } from '../ui/Button';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';

interface LeadFormProps {
  listingId: string;
}

export function LeadForm({ listingId }: LeadFormProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    customer_name: '',
    customer_email: '',
    customer_phone: '',
    project_type: '',
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [consentContact, setConsentContact] = useState(false);
  const [consentMarketing, setConsentMarketing] = useState(false);

  const mutation = useMutation({
    mutationFn: (data: typeof form) =>
      api.submitLead({
        ...data,
        listing_id: listingId,
        consent_contact: consentContact,
        consent_marketing: consentMarketing,
      }),
    onSuccess: () => setSubmitted(true),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentContact) return;
    mutation.mutate(form);
  };

  if (submitted) {
    return (
      <div style={{
        padding: '20px',
        background: '#ecfdf5',
        border: '1px solid #a7f3d0',
        borderRadius: '8px',
        color: 'var(--color-success)',
        fontSize: '15px',
      }}>
        ✅ {t('lead.success')}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <Input
        label={t('lead.name')}
        required
        value={form.customer_name}
        onChange={e => setForm(f => ({ ...f, customer_name: e.target.value }))}
      />
      <Input
        label={t('lead.email')}
        type="email"
        required
        value={form.customer_email}
        onChange={e => setForm(f => ({ ...f, customer_email: e.target.value }))}
      />
      <Input
        label={t('lead.phone')}
        type="tel"
        value={form.customer_phone}
        onChange={e => setForm(f => ({ ...f, customer_phone: e.target.value }))}
      />
      <Select
        label={t('lead.project_type')}
        required
        value={form.project_type}
        onChange={e => setForm(f => ({ ...f, project_type: e.target.value }))}
      >
        <option value="">—</option>
        <option value="new_installation">{t('lead.project_types.new_installation')}</option>
        <option value="repair">{t('lead.project_types.repair')}</option>
        <option value="maintenance">{t('lead.project_types.maintenance')}</option>
        <option value="consultation">{t('lead.project_types.consultation')}</option>
      </Select>
      <Textarea
        label={t('lead.message')}
        required
        minLength={10}
        value={form.message}
        onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
      />

      {/* nDSG Consent */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', fontSize: '13px' }}>
          <input
            type="checkbox"
            required
            checked={consentContact}
            onChange={e => setConsentContact(e.target.checked)}
            style={{ marginTop: '2px', accentColor: 'var(--color-primary)' }}
          />
          <span>{t('lead.consent_contact')}</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', fontSize: '13px' }}>
          <input
            type="checkbox"
            checked={consentMarketing}
            onChange={e => setConsentMarketing(e.target.checked)}
            style={{ marginTop: '2px', accentColor: 'var(--color-primary)' }}
          />
          <span>{t('lead.consent_marketing')}</span>
        </label>
      </div>

      <Button type="submit" loading={mutation.isPending}>
        {t('lead.submit')}
      </Button>
      {mutation.isError && (
        <span style={{ fontSize: '13px', color: 'var(--color-error)' }}>
          {t('common.error')}
        </span>
      )}
    </form>
  );
}
