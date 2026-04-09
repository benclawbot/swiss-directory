export function TermsPage() {
  return (
    <div style={{ padding: '48px 0 80px' }}>
      <div className="container" style={{ maxWidth: '720px' }}>
        <h1 style={{ marginBottom: '8px' }}>AGB</h1>
        <p className="text-muted" style={{ marginBottom: '40px' }}>Stand: 1. Januar 2025</p>

        {[
          {
            title: '1. Geltungsbereich',
            content: `Diese Allgemeinen Geschäftsbedingungen (AGB) gelten für die Nutzung der Plattform SwissTrades (nachfolgend «Plattform») durch Betriebe (Handwerksunternehmen) und Endkunden (Hausbesitzer, Immobilieneigentümer). Mit der Registrierung oder Nutzung der Plattform akzeptieren Sie diese AGB vollständig.`
          },
          {
            title: '2. Leistungsbeschreibung',
            content: `SwissTrades betreibt eine Online-Plattform, die Betriebe und Endkunden zusammenbringt. SwissTrades selbst erbringt keine Handwerksleistungen und ist nicht Vertragspartei von zwischen Betrieben und Endkunden abgeschlossenen Verträgen.`
          },
          {
            title: '3. Registrierung von Betrieben',
            content: `Die Aufnahme von Betrieben erfolgt nach manuellem Prüfverfahren. SwissTrades behält sich das Recht vor, Betriebe ohne Angabe von Gründen abzulehnen oder aufzunehmen. Die Angaben im Betriebsprofil müssen vollständig und wahrheitsgetreu sein. Falschangaben führen zur sofortigen Löschung.`
          },
          {
            title: '4. Bewertungen und Rezensionen',
            content: `Endkunden können nach einem abgeschlossenen Auftrag Bewertungen abgeben. Bewertungen müssen die tatsächliche Erfahrung widerspiegeln. Verboten sind gefälschte, beleidigende oder werbliche Inhalte. SwissTrades behält sich das Recht vor, Bewertungen zu moderieren und unzulässige Inhalte zu entfernen.`
          },
          {
            title: '5. Premium-Abonnements',
            content: `Premium-Abonnements werden monatlich abgerechnet und verlängern sich automatisch. Die Kündigung ist jederzeit zum Ende der laufenden Periode möglich. Rückerstattungen sind ausgeschlossen, sofern nicht gesetzlich vorgeschrieben.`
          },
          {
            title: '6. Lead-Weitergabe',
            content: `Anfragen (Leads), die über die Plattform eingehen, werden an den entsprechenden Betrieb per E-Mail weitergeleitet. SwissTrades übernimmt keine Garantie für die Qualität, Konversion oder das Ergebnis der weitergeleiteten Anfragen.`
          },
          {
            title: '7. Haftung',
            content: `SwissTrades haftet nur für Schäden, die durch grobe Fahrlässigkeit oder Vorsatz entstehen. Die Haftung für mittelbare Schäden, entgangenen Gewinn und Drittschäden ist ausgeschlossen, soweit gesetzlich zulässig.`
          },
          {
            title: '8. Datenschutz',
            content: `Die Erhebung und Verarbeitung personenbezogener Daten erfolgt gemäß unserer Datenschutzerklärung. Mit der Nutzung der Plattform stimmen Sie der Erhebung und Verwendung Ihrer Daten wie dort beschrieben zu.`
          },
          {
            title: '9. Geistiges Eigentum',
            content: `Alle Inhalte der Plattform, insbesondere Texte, Grafiken und Marken, sind Eigentum von SwissTrades und urheberrechtlich geschützt. Die Vervielfältigung ohne ausdrückliche Genehmigung ist untersagt.`
          },
          {
            title: '10. Änderung der AGB',
            content: `SwissTrades behält sich das Recht vor, diese AGB jederzeit zu ändern. Wesentliche Änderungen werden den Nutzern per E-Mail oder durch Bekanntmachung auf der Plattform mitgeteilt.`
          },
          {
            title: '11. Schlussbestimmungen',
            content: `Es gilt schweizerisches Recht. Gerichtsstand ist Zürich. Sollte eine Bestimmung dieser AGB unwirksam sein, bleibt die Wirksamkeit der übrigen Bestimmungen unberührt.`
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
