export function PrivacyPage() {
  return (
    <div style={{ padding: '48px 0 80px' }}>
      <div className="container" style={{ maxWidth: '720px' }}>
        <h1 style={{ marginBottom: '8px' }}>Datenschutzerklärung</h1>
        <p className="text-muted" style={{ marginBottom: '40px' }}>Stand: 1. Januar 2025</p>

        {[
          {
            title: '1. Verantwortliche Stelle',
            content: `Verantwortlich für die Verarbeitung Ihrer personenbezogenen Daten ist:
SwissTrades GmbH
Bahnhofstrasse 42
8001 Zürich
E-Mail: datenschutz@swisstrades.ch`
          },
          {
            title: '2. Erhobene Daten',
            content: `Wir erheben folgende Kategorien personenbezogener Daten:

• Kontaktdaten: Name, E-Mail-Adresse, Telefonnummer (falls angegeben)
• Standortdaten: Kanton, Stadt (für die Suche nach Betrieben in der Nähe)
• Nutzungsdaten: Suchanfragen, aufgerufene Betriebsprofile, Bewertungen
• Kommunikationsdaten: Nachrichten, die Sie über die Plattform senden
• Zahlungsdaten: Bei Premium-Abonnements (abgewickelt über einen externen Zahlungsanbieter)`
          },
          {
            title: '3. Zweck der Verarbeitung',
            content: `Wir verarbeiten Ihre Daten für folgende Zwecke:
• Bereitstellung und Betrieb der Plattform
• Vermittlung von Kontakten zwischen Betrieben und Endkunden
• Versand von Lead-Benachrichtigungen an Betriebe
• Veröffentlichung und Anzeige von Kundenbewertungen
• Abrechnung von Premium-Abonnements
• Kundensupport und Kommunikation
• Verbesserung unserer Dienste`
          },
          {
            title: '4. Rechtsgrundlage',
            content: `Die Verarbeitung Ihrer Daten erfolgt auf Basis von:
• Art. 6 Abs. 1 lit. b DSGVO (Vertragserfüllung)
• Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an der Plattformfunktionalität)
• Art. 6 Abs. 1 lit. a DSGVO (Einwilligung, z.B. für Marketing)`
          },
          {
            title: '5. Weitergabe an Dritte',
            content: `Ihre Daten werden in folgenden Fällen an Dritte weitergegeben:
• An den jeweiligen Betrieb, wenn Sie eine Anfrage (Lead) senden
• An unseren Hosting-Provider (Cloudflare) für den Betrieb der Infrastruktur
• An E-Mail-Versanddienstleister für den Versand von Benachrichtigungen
• An Zahlungsanbieter für die Abwicklung von Abonnements
• An Behörden, wenn gesetzlich vorgeschrieben`
          },
          {
            title: '6. Cookies und Tracking',
            content: `Wir verwenden Cookies für:
• Funktionale Cookies: Sprachpräferenz, Anmeldestatus (notwendig)
• Analyse-Cookies: Anonymisierte Nutzungsstatistiken (mit Ihrer Einwilligung)
• Marketing-Cookies: Nicht verwendet

Sie können Ihre Cookie-Einstellungen jederzeit über unser Consent-Banner anpassen.`
          },
          {
            title: '7. Speicherdauer',
            content: `Wir speichern Ihre Daten:
• Accountdaten: Bis zur Löschung Ihres Kontos
• Leads und Nachrichten: 2 Jahre nach Abschluss des Vorgangs
• Bewertungen: Unbegrenzt (sofern nicht persönlich löschbar auf Anfrage)
• Analysedaten: 26 Monate (anonymisiert)`
          },
          {
            title: '8. Ihre Rechte',
            content: `Sie haben das Recht auf:
• Auskunft über Ihre gespeicherten Daten
• Berichtigung unrichtiger Daten
• Löschung Ihrer Daten («Recht auf Vergessenwerden»)
• Einschränkung der Verarbeitung
• Datenübertragbarkeit
• Widerspruch gegen die Verarbeitung
• Beschwerde bei einer Datenschutzaufsichtsbehörde

Um Ihre Rechte auszuüben, kontaktieren Sie uns unter datenschutz@swisstrades.ch.`
          },
          {
            title: '9. Datensicherheit',
            content: `Wir setzen angemessene technische und organisatorische Maßnahmen ein, um Ihre Daten vor unbefugtem Zugriff, Verlust oder Missbrauch zu schützen. Dazu gehören TLS-Verschlüsselung, Zugriffskontrollen und regelmäßige Sicherheitsüberprüfungen.`
          },
          {
            title: '10. Änderungen',
            content: `Wir behalten uns das Recht vor, diese Datenschutzerklärung bei Bedarf zu aktualisieren. Wesentliche Änderungen werden per E-Mail oder durch Bekanntmachung auf der Plattform mitgeteilt.`
          },
        ].map((section, i) => (
          <section key={i} style={{ marginBottom: '32px' }}>
            <h2 style={{ fontSize: '18px', marginBottom: '10px', fontWeight: 600 }}>{section.title}</h2>
            <p style={{ color: 'var(--color-text-muted)', lineHeight: 1.75, whiteSpace: 'pre-line' }}>{section.content}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
