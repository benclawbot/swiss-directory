import { ShieldCheck, Star, Users, Globe } from 'lucide-react';

export function AboutPage() {
  return (
    <div style={{ padding: '48px 0 80px' }}>
      <div className="container" style={{ maxWidth: '720px' }}>
        {/* Hero */}
        <div style={{ marginBottom: '48px' }}>
          <h1 style={{ marginBottom: '16px' }}>Über SwissTrades</h1>
          <p style={{ fontSize: '18px', color: 'var(--color-text-muted)', lineHeight: 1.7 }}>
            SwissTrades ist die führende Plattform für geprüfte Handwerksbetriebe in der Schweiz.
            Wir verbinden Hausbesitzer mit vertrauenswürdigen Fachleuten — schnell, transparent und kostenlos.
          </p>
        </div>

        {/* Mission */}
        <section style={{ marginBottom: '48px' }}>
          <h2 style={{ marginBottom: '16px', fontSize: '22px' }}>Unsere Mission</h2>
          <p style={{ color: 'var(--color-text-muted)', lineHeight: 1.7, marginBottom: '16px' }}>
            Schweizer Hausbesitzer stehen vor einem bekannten Problem: Wie findet man einen zuverlässigen
            Heizungsbauer, Elektriker oder Sanitär? Bewertungsportale sind unübersichtlich, Empfehlungen
            veraltet. SwissTrades löst dieses Problem mit einem klaren Versprechen:
          </p>
          <p style={{ fontWeight: 600, color: 'var(--color-text)', fontSize: '16px' }}>
            Jeder Betrieb auf SwissTrades ist manuell geprüft, premiumsouveran bewertet und
            vollständig transparent dargestellt.
          </p>
        </section>

        {/* Values */}
        <section style={{ marginBottom: '48px' }}>
          <h2 style={{ marginBottom: '24px', fontSize: '22px' }}>Unsere Werte</h2>
          <div style={{ display: 'grid', gap: '16px' }}>
            {[
              {
                icon: <ShieldCheck size={22} color="var(--color-success)" />,
                title: 'Verifizierung',
                desc: 'Jeder Betrieb wird manuell auf Existenz, Qualifikation und Kundenzufriedenheit geprüft, bevor er gelistet wird.',
              },
              {
                icon: <Star size={22} color="var(--color-warning)" />,
                title: 'Transparenz',
                desc: 'Echte Kundenbewertungen, keine gefälschten Testimonials. Nur verifizierte Auftraggeber können Bewertungen abgeben.',
              },
              {
                icon: <Users size={22} color="var(--color-primary)" />,
                title: 'Community',
                desc: 'SwissTrades gehört den Handwerkern und Hausbesitzern — nicht einem Konzern. Wir arbeiten für beide Seiten.',
              },
              {
                icon: <Globe size={22} color="var(--color-text-muted)" />,
                title: 'Schweizweit',
                desc: 'Von Zürich bis Genf, von Basel bis Lugano — wir decken alle 26 Kantone ab.',
              },
            ].map((item, i) => (
              <div key={i} style={{
                display: 'flex', gap: '16px', alignItems: 'flex-start',
                padding: '20px', background: 'var(--color-surface)',
                border: '1px solid var(--color-border)', borderRadius: 'var(--radius)',
              }}>
                <div style={{ flexShrink: 0, marginTop: '2px' }}>{item.icon}</div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '15px', marginBottom: '6px' }}>{item.title}</div>
                  <div className="text-small text-muted" style={{ lineHeight: 1.6 }}>{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Numbers */}
        <section style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-lg)',
          padding: '32px',
          marginBottom: '48px',
        }}>
          <h2 style={{ marginBottom: '24px', fontSize: '22px' }}>SwissTrades in Zahlen</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '24px', textAlign: 'center' }}>
            {[
              { value: '2\'400+', label: 'Geprüfte Betriebe' },
              { value: '12\'000+', label: 'Kundenbewertungen' },
              { value: '26', label: 'Kantone abgedeckt' },
            ].map((stat, i) => (
              <div key={i}>
                <div style={{ fontSize: '28px', fontWeight: 700, color: 'var(--color-primary)', marginBottom: '4px' }}>{stat.value}</div>
                <div className="text-small text-muted">{stat.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Team */}
        <section>
          <h2 style={{ marginBottom: '16px', fontSize: '22px' }}>Unser Team</h2>
          <p style={{ color: 'var(--color-text-muted)', lineHeight: 1.7 }}>
            SwissTrades wurde 2024 von einem Team aus Softwareingenieuren und Bauwesen-Experten in Zürich gegründet.
            Wir kennen die Herausforderungen beim Bauen und Renovieren aus erster Hand — und wir glauben,
            dass Technologie die Antwort sein kann.
          </p>
        </section>
      </div>
    </div>
  );
}
