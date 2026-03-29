#!/usr/bin/env python3
"""
Swiss-Directory Seed Script
============================
Generates realistic seed data for the Swiss trades directory (D1).

SCHEMA TARGET: dev.db (local) — pre-migration-002 schema
  - reviews.business_id  (NOT listing_id — migration 002 not applied to dev.db)
  - leads.business_id    (NOT listing_id)

For production D1 (after migration 002): reviews/leads use listing_id.
If you need a production seed, change business_id → listing_id in the
generate_sql() function's reviews and leads INSERT statements.

Usage:
    # Generate SQL file:
    python3 scripts/seed.py > scripts/seed.sql

    # Run against local D1 dev database:
    npx wrangler d1 execute swiss-directory --local --file=scripts/seed.sql

    # Or pipe directly:
    python3 scripts/seed.py | npx wrangler d1 execute swiss-directory --local --stdin

Author: Felix (DB Architect)
Date: 2026-03-29
"""

import csv
import random
import sys
import uuid
from datetime import datetime, timedelta
from typing import List, Dict, Any

# ─────────────────────────────────────────────────────────────────
# SWISS DATA
# ─────────────────────────────────────────────────────────────────

CANTONS = {
    "ZH": ("Zürich", [
        ("8001", "Zürich"), ("8002", "Zürich"), ("8003", "Zürich"), ("8004", "Zürich"),
        ("8005", "Zürich"), ("8006", "Zürich"), ("8008", "Zürich"), ("8010", "Zürich"),
        ("8050", "Zürich"), ("8057", "Zürich"), ("8060", "Zürich"), ("8400", "Winterthur"),
        ("8301", "Kloten"), ("8130", "Adliswil"), ("8700", "Küsnacht"), ("8706", "Zollikon"),
        ("8125", "Wetzikon"), ("8610", "Uster"), ("8330", "Pfäffikon"), ("8340", "Hinwil"),
    ]),
    "GE": ("Genève", [
        ("1201", "Genève"), ("1202", "Genève"), ("1203", "Genève"), ("1204", "Genève"),
        ("1205", "Genève"), ("1206", "Genève"), ("1207", "Genève"), ("1208", "Genève"),
        ("1213", "Onex"), ("1227", "Carouge"), ("1234", "Veyrier"), ("1245", "Collonge-Bellerive"),
        ("1260", "Nyon"), ("1274", "Borex"), ("1299", "Vaud"), ("1196", "Gland"),
    ]),
    "BE": ("Bern", [
        ("3000", "Bern"), ("3001", "Bern"), ("3003", "Bern"), ("3004", "Bern"),
        ("3005", "Bern"), ("3006", "Bern"), ("3007", "Bern"), ("3010", "Bern"),
        ("3011", "Bern"), ("3012", "Bern"), ("3072", "Ostermundigen"), ("2502", "Biel/Bienne"),
        ("2503", "Biel/Bienne"), ("3400", "Burgdorf"), ("3550", "Langnau i.E."),
    ]),
    "LU": ("Luzern", [
        ("6003", "Luzern"), ("6004", "Luzern"), ("6005", "Luzern"), ("6006", "Luzern"),
        ("6010", "Kriens"), ("6020", "Emmen"), ("6030", "Ebikon"), ("6043", "Gisikon"),
        ("6203", "Sempach"), ("6210", "Sursee"), ("6340", "Baar"), ("6403", "Cham"),
        ("5630", "Muri"), ("5643", "Schenkon"),
    ]),
    "VS": ("Valais/Wallis", [
        ("1950", "Sion"), ("1951", "Sion"), ("3960", "Sierre"), ("3961", "Crans-Montana"),
        ("3970", "Crans-Montana"), ("3900", "Brig"), ("3901", "Ried b. Brig"), ("3920", "Zermatt"),
        ("3922", "Grächen"), ("1870", "Monthey"), ("1874", "St. Maurice"),
    ]),
    "VD": ("Vaud", [
        ("1000", "Lausanne"), ("1001", "Lausanne"), ("1002", "Lausanne"), ("1003", "Lausanne"),
        ("1004", "Lausanne"), ("1005", "Lausanne"), ("1006", "Lausanne"), ("1007", "Lausanne"),
        ("1800", "Vevey"), ("1801", "Vevey"), ("1802", "Corsier-sur-Vevey"), ("1803", "Montreux"),
        ("1804", "Villars-sur-Ollon"), ("1815", "Clarens"), ("1400", "Yverdon-les-Bains"),
        ("1401", "Yverdon-les-Bains"), ("1110", "Morges"), ("1170", "Aubonne"),
    ]),
    "TG": ("Thurgau", [
        ("8500", "Frauenfeld"), ("8501", "Frauenfeld"), ("8512", "Hefenhofen"), ("8536", "Hüttwilen"),
        ("8272", "Frauenfeld"), ("8280", "Kreuzlingen"), ("8285", "Kreuzlingen"), ("8590", "Amriswil"),
        ("9320", "Arbon"), ("8580", "Amriswil"), ("9542", "Münchwilen"),
    ]),
    "AG": ("Aargau", [
        ("5000", "Aarau"), ("5001", "Aarau"), ("5034", " Suhr"), ("5103", "Wildegg"),
        ("5200", "Brugg"), ("5210", "Windisch"), ("5400", "Baden"), ("5401", "Baden"),
        ("5430", "Wettingen"), ("5442", "Fislisbach"), ("5600", "Lenzburg"), ("5610", "Wohlen"),
        ("5620", "Bremgarten"), ("4800", "Zofingen"), ("4665", "Oftringen"),
    ]),
    "SG": ("St. Gallen", [
        ("9000", "St. Gallen"), ("9001", "St. Gallen"), ("9004", "St. Gallen"), ("9007", "St. Gallen"),
        ("9010", "St. Gallen"), ("9015", "St. Gallen"), ("9016", "St. Gallen"), ("9100", "Herisau"),
        ("9200", "Gossau"), ("9230", "Flawil"), ("9400", "Rorschach"), ("9500", "Wil"),
        ("9642", "Brunn-Ebnat-Kappel"), ("9630", "Toggenburg"),
    ]),
    "TI": ("Ticino", [
        ("6500", "Bellinzona"), ("6501", "Bellinzona"), ("6511", "Bellinzona"), ("6600", "Locarno"),
        ("6612", "Ascona"), ("6644", "Brissago"), ("6645", "Minusio"), ("6702", "Rivera"),
        ("6807", "Taverne"), ("6900", "Lugano"), ("6901", "Lugano"), ("6902", "Massagno"),
        ("6917", "Barbengo"), ("6979", "Lugano"), ("6830", "Chiasso"),
    ]),
    "BS": ("Basel-Stadt", [
        ("4001", "Basel"), ("4002", "Basel"), ("4003", "Basel"), ("4051", "Basel"),
        ("4052", "Basel"), ("4053", "Basel"), ("4054", "Basel"), ("4055", "Basel"),
        ("4056", "Basel"), ("4057", "Basel"), ("4058", "Basel"), ("4059", "Basel"),
    ]),
    "BL": ("Basel-Landschaft", [
        ("4104", "Binningen"), ("4105", "Biel-Benken"), ("4123", "Allschwil"), ("4125", "Schönenbuch"),
        ("4132", "Basel"), ("4200", "Binningen"), ("4410", "Liestal"), ("4411", "Seltisberg"),
        ("4492", "Zunzgen"), ("4500", "Solothurn"), ("4532", "Aesch"), ("4702", "Grenzach-Wyhlen"),
    ]),
}

TRADE_TYPES = [
    "plumber", "electrician", "HVAC", "heat_pump", "roofer", "painter",
    "carpenter", "bricklayer", "tiler", "flooring", "gardener", "landscaper",
    "cleaning", "locksmith", "glazier", "metalworker", "plasterer", "heating",
    "chimney_sweep", "demolition"
]

TRADE_LABELS = {
    "plumber": "Sanitär / Installation Sanitaire",
    "electrician": "Elektriker / Électricien",
    "HVAC": "Klima- und Lüftungstechnik / Climatisation",
    "heat_pump": "Wärmepumpen / Pompes à chaleur",
    "roofer": "Dachdecker / Couvreur",
    "painter": "Maler / Peintre",
    "carpenter": "Zimmermann / Charpentier",
    "bricklayer": "Maurer / Maçon",
    "tiler": "Plattenleger / Chapiste",
    "flooring": "Bodenleger / Solier",
    "gardener": "Gärtner / Jardinier",
    "landscaper": "Landschaftsgärtner / Paysagiste",
    "cleaning": "Gebäudereinigung / Nettoyage",
    "locksmith": "Schlosser / Serrurier",
    "glazier": "Glaser / Vitrier",
    "metalworker": "Metallbauer / Métallurgiste",
    "plasterer": "Gipser / Plâtrier",
    "heating": "Heizungsbauer / Chauffagiste",
    "chimney_sweep": "Kaminfeger / Ramoneur",
    "demolition": "Rückbau / Démolition",
}

CERTIFICATIONS = ["suissetec", "ESTV35", "EKBO", "Regiebau", "Swissolar", "FVB", "GVM"]

LANGUAGES = [["de"], ["de", "fr"], ["de", "it"], ["de", "fr", "it"], ["fr"], ["it"]]

SWISS_CITIES = [
    "Zürich", "Genève", "Basel", "Bern", "Lausanne", "Winterthur", "Luzern",
    "St. Gallen", "Lugano", "Biel/Bienne", "Thun", "Köniz", "La Chaux-de-Fonds",
    "Fribourg", "Schaffhausen", "Chur", "Vernier", "Neuchâtel", "Uster",
    "Sion", "Lancy", "Emmen", "Zug", "Kriens", "Rapperswil-Jona", "Dübendorf",
    "Dietikon", "Montreux", "Frauenfeld", "Wetzikon", "Baar", "Wohlen",
    "Kreuzlingen", "Bulle", "Carouge", "Veltheim", "Nyon", "Vevey", "Küsnacht",
    "Adliswil", "Horgen", "Bottmingen", "Allschwil", "Meyrin", "Widnau",
    "Brig", "Sion", "Crans-Montana", "Ascona", "Bellinzona"
]

STREET_NAMES = [
    "Bahnhofstrasse", "Hauptstrasse", "Industriestrasse", "Sonnenstrasse",
    "Bergstrasse", "Seestrasse", "Rosenweg", "Lindenweg", "Ahornweg",
    "Brunnenstrasse", "Gartenweg", "Poststrasse", "Schulstrasse", "Kirchweg",
    "Feldweg", "Oberdorfstrasse", "Unterdorfstrasse", "Rütistrasse",
    "Zentrumsstrasse", "Gewerbestrasse", "Riedmattstrasse", "Sagenstrasse",
    "Friedbachstrasse", "Waldeggstrasse", "Chemin des Vignes", "Rue du Lac",
    "Avenue du Temple", "Route de Lausanne", "Via ai Monti", "Piazza Grande",
]

PHONE_PREFIXES = ["+41 21", "+41 22", "+41 24", "+41 26", "+41 31", "+41 32",
                  "+41 33", "+41 34", "+41 41", "+41 43", "+41 44", "+41 52",
                  "+41 56", "+41 61", "+41 71", "+41 76", "+41 78", "+41 79",
                  "+41 91", "+41 93", "+41 44"]

# ─────────────────────────────────────────────────────────────────
# BUSINESS TEMPLATES — realistic Swiss trades businesses
# ─────────────────────────────────────────────────────────────────

BUSINESS_TEMPLATES = [
    # Plumber templates
    ("{city} Sanitär GmbH", "plumber", "Ihr zuverlässiger Partner für Sanitärinstallation, Reparaturen und Unterhalt in {canton_name}. Erfahrung mit Neuinstallationen und Renovationen."),
    ("Sanitär {city}", "plumber", "Fachbetrieb für Sanitär und Heizung. Notfall-Service, Boilerersatz, Badezimmer-Renovation."),
    ("{city} Rohrreinigung & Sanitär", "plumber", "Spezialist für Rohrreinigung, Kanal-TV und Sanitärreparaturen. 24/7 Pikettdienst."),
    ("BADER {city} – Bad & Sanitär", "plumber", "Komplett-Bäder aus einer Hand: Planung, Installation, Fliesen, Abdichtung. Showroom in {city}."),
    ("Müller Sanitär & Heizung", "plumber", "Traditionsunternehmen seit 1978. Boiler, Warmwasser, Sanitär, Heizung für Private und Gewerbe."),

    # Electrician templates
    ("{city} Elektro GmbH", "electrician", "Elektroinstallationen für Wohnbau und Gewerbe. KNX-Systeme, E-Check, Photovoltaik-Anschluss."),
    ("Elektro {city} AG", "electrician", "Ihr Elektriker für Neueinstallationen, Unterhalt und Störungsbehebung. Blitzschutz und Beleuchtung."),
    ("{city} Starkstrom & Hauselektrik", "electrician", "Spezialisiert auf Starkstrom, Drehstrom und komplexe Hauselektrik. Industriemontagen."),
    ("Elektro-Breitling {city}", "electrician", "Elektro für Private: Steckdosen, Beleuchtung, Internet, Smart Home. Faire Preise, prompte Einsatz."),
    ("{city} Elektro-Service 24", "electrician", "24-Stunden-Elektro-Notdienst. Sicherungskasten, Kurzschluss, Neuanschlüsse. Schnell vor Ort."),

    # HVAC
    ("KLIMA {city} GmbH", "HVAC", "Klimatisierung und Lüftung für Büros, Serverräume und Wohnungen. Wartungsverträge."),
    ("{city} Klima & Lüftung", "HVAC", "Planung und Einbau von Lüftungsanlagen. Raumluftqualität, CO2-Messung, Filterersatz."),

    # Heat pump
    ("Wärmepumpen {city} AG", "heat_pump", "Fachpartner für Wärmepumpen, Erdwärme und Luft-Wasser-Systeme. Förderberatung inklusive."),
    ("Energio {city} – Wärmepumpen", "heat_pump", "Wärmepumpen-Installation und Service. Erfahrung mit Sole/Wasser und Luft/Wasser-Systemen. ESTV-anerkannt."),
    ("HeizWerk {city}", "heat_pump", "Heizungs-Erneuerung mit Wärmepumpe. Alte Ölheizungen ersetzen. Beratung und Offerte."),

    # Roofer
    ("Dachprofi {city}", "roofer", "Dachdecker für Steil- und Flachdächer. Dachfenster, Dachisolation, Reparatur nach Sturm."),
    ("{city} Bedachungen AG", "roofer", "Dacheindeckungen, Dachsanierung, Flachdachabdichtung. Gerüstbau inklusive."),
    ("Ziegler-Dach {city}", "roofer", "Dachdecker mit 25 Jahren Erfahrung. Steildach, Blecharbeiten, Blitzschutz."),

    # Painter
    ("{city} Maler GmbH", "painter", "Innen- und Aussenanstrich, Tapezierarbeiten, Spritzarbeiten. Farbberatung inklusive."),
    ("Maler Schärer {city}", "painter", "Kreative Malerarbeiten für Wohnungen und Geschäftsräume. Gipsen, Lackieren, Fassadenanstrich."),
    ("FarbWerk {city}", "painter", "Fassadenmalerei, Mineralputz, Graffiti-Entfernung. Gerüstbau vorhanden."),

    # Carpenter
    ("Zimmerei {city} AG", "carpenter", "Holzbau, Dachstühle, Anbauten, Carports. CNC-gefräste Bauteile nach Mass."),
    ("Tischlerei {city}", "carpenter", "Möbel nach Mass, Innenausbau, Fenster, Türen. Schreinerarbeiten für Privatkunden."),
    ("Holzbau {city} GmbH", "carpenter", "Elementbau, Aufstockungen in Holz, Minergie-P-Konzepte. Nachhaltiges Bauen."),

    # Bricklayer
    ("Maurer {city} GmbH", "bricklayer", "Mauerwerksbau, Umbau, Anbauten, Fundamente. Klein- und Grossbaustellen."),
    ("{city} Bauunternehmung", "bricklayer", "Hoch- und Tiefbau. Rohbau, Beton, Maurer. Professionell und zuverlässig."),
    ("Bauer & Partner {city}", "bricklayer", "Maurerarbeiten, Beton, Stahlbeton. Renovation und Neubau. Offerte vor Ort."),

    # Tiler
    ("Plattenleger {city}", "tiler", "Boden- und Wandplatten für Bad, Küche, Terrasse. Naturstein und Feinsteinzeug."),
    ("{city} Platten & Fliesen", "tiler", "Verlegung von Platten und Fliesen. Zertifizierte Verlegetechnik, Trittschalldämmung."),
    ("Mega-Platten {city}", "tiler", "Spezialist für grossformatige Platten. Bäder, Balkone, Treppen. Bodenheizung-Einbau."),

    # Flooring
    ("BodenWelt {city}", "flooring", "Parkett, Laminat, Vinyl, Kork. Verlegung, Abschleifen, Versiegelung."),
    ("{city} Bodenbau GmbH", "flooring", "Böden für Wohnung und Gewerbe. Designbeläge, Gummi, Teppich. Fachgerechte Montage."),
    ("Parkett {city}", "flooring", "Parkettböden: Verlegung, Schleifen, Ölen, Versiegeln. Mehr als 15 Jahre Erfahrung."),

    # Gardener
    ("Garten {city} GmbH", "gardener", "Gartenunterhalt, Rasen, Hecke, Bepflanzung. Jährliche Pflegeverträge."),
    ("{city} Gartenbau & Pflege", "gardener", "Gartengestaltung nach Plan. Zäune, Pergolen, Teiche, Rabatten. Bepflanzung."),
    ("GrünWerk {city}", "gardener", "Gartenservice für Private und Unternehmen. Rasenmähen, Baumschnitt, Winterdienst."),

    # Landscaper
    ("Landschaftsgärtner {city}", "landscaper", "Gartengestaltung: Planung, Bepflanzung, Bewässerung, Beleuchtung. Von der Skizze zum Garten."),
    ("{city} Gartenarchitektur AG", "landscaper", "Professionelle Gartengestaltung. Schwimmteiche, Biotope, Stein gardens. Umgebungskonzepte."),
    ("NaturGarten {city}", "landscaper", "Naturnahe Gartengestaltung. Pflegeextensive Bepflanzung, Wildblumenwiesen, Hecken."),

    # Cleaning
    ("Reinigungsfirma {city}", "cleaning", "Unterhaltsreinigung für Büros und Wohnungen. Endreinigung bei Mieterwechsel."),
    ("{city} Cleaning Service", "cleaning", "Gebäudereinigung, Fensterputz, Baureinigung. Zuverlässig und pünktlich."),
    ("SAUBER {city} GmbH", "cleaning", "Reinigung von A bis Z. Privat, Gewerbe, Industrie. Spezialreinigungen auf Anfrage."),

    # Locksmith
    ("Schlosserei {city}", "locksmith", "Türöffnungen, Schlüsseldienst, Schliessanlagen. Notfall-Service 24/7."),
    ("{city} Sicherheitstechnik", "locksmith", "Schliessanlagen, Einbruchschutz, Safes, Tresore. Zutrittskontrolle für Unternehmen."),
    ("Aufsperrdienst {city}", "locksmith", "Pannendienst für verlorene oder abgebrochene Schlüssel. 24h-Service. Faire Preise."),

    # Glazier
    ("Glaserei {city} GmbH", "glazier", "Glasersatz, Spiegel, Duschen, Fenster. Sicherheitsglas und Isolierglas."),
    ("{city} Glas & Fenster", "glazier", "Fenster- und Türverglasung. Wintergärten, Fassadenelemente. Reparatur nach Einbruch."),

    # Metalworker
    ("Metallbau {city} AG", "metalworker", "Geländer, Tore, Zäune, Treppen in Stahl und Aluminium. Schweissen und Biegen."),
    ("{city} Stahl- & Metallbau", "metalworker", "Industriebau, Gerüstbau, Metallkonstruktionen. Schweisserei nach EN ISO 3834."),

    # Plasterer
    ("Gipser {city} GmbH", "plasterer", "Innen- und Aussenputz, Trockenbau, Abrieb. Neu und Renovation."),
    ("{city} Stuck & Gips", "plasterer", "Stuckaturen, Gipsplatten, Akustikdecken. Fassadenputz und Wärmedämmung."),
    ("ProGips {city}", "plasterer", "Gipserarbeiten für Wohnbau. Schnell, sauber, präzise. Offerte innert 48h."),

    # Heating
    ("Heizungsbau {city} AG", "heating", "Heizungsanlagen, Gas- und Ölheizungen, Fernwärme. Wartung und Service."),
    ("{city} Heizung & Sanitär", "heating", "Kombination aus Heizung und Sanitär. Ein Mann, alle Arbeiten. Kostengünstig."),
    ("ThermoWerk {city}", "heating", "Heizungs-Erneuerung, Wärmeverteilung, Thermostatventile. Energieberatung."),

    # Chimney sweep
    ("Kaminfeger {city}", "chimney_sweep", "Cheminée- und Kaminreinigung. Rauchfangkehrer, Feuerungskontrolle, Kehrgebühren."),
    ("{city} Rauchfangkehrer", "chimney_sweep", "Professionelle Kaminreinigung und Feuerstättenkontrolle. Jährliche Kehrungen."),

    # Demolition
    ("Rückbau {city} GmbH", "demolition", "Innenrückbau, selektiver Abbruch, Schadstoffsanierung. Containerdienst inklusive."),
    ("{city} Abbruch & Entsorgung", "demolition", "Abriss von Gebäuden, Entkernung, Aushub. Recyling von Bauschutt."),
]

# ─────────────────────────────────────────────────────────────────
# REVIEW TEMPLATES
# ─────────────────────────────────────────────────────────────────

REVIEW_TEMPLATES = [
    ("Sehr professionell und zuverlässig. Pünktlich, sauber und fair im Preis. Absolut empfehlenswert!", 5),
    ("Gute Arbeit, faire Offerte. Die Kommunikation könnte etwas besser sein, aber das Ergebnis stimmt.", 4),
    ("Kompetent und freundlich. Hat die Arbeit schnell erledigt. Würde ich wieder buchen.", 5),
    ("In Ordnung, aber etwas länger gedauert als geplant. Qualität war gut.", 4),
    ("Sehr zufrieden! Top-Qualität, saubere Arbeit und guter Preis. Gerne wieder.", 5),
    ("Pünktlich und zuverlässig. Die Arbeit wurde fachgerecht ausgeführt. Empfehlung!", 5),
    ("Mittelmässig. Preis war okay, aber bei der Feinarbeit gab es kleine Mängel.", 3),
    ("Absolut top! Sehr zu empfehlen. Hat alles sauber hinterlassen und funktioniert einwandfrei.", 5),
    ("Freundlicher Handwerker, Arbeit gut aber teurer als Offerte. Trotzdem zufrieden.", 4),
    ("Nicht schlecht aber etwas chaotisch. Würde beim nächsten Mal eine andere Firma nehmen.", 3),
    ("Schnell, günstig und sauber. Was will man mehr? Sehr zufrieden.", 5),
    ("Arbeit war gut, aber Terminverschiebungen waren mühsam. Insgesamt okay.", 3),
    ("Ausgezeichnet! Sehr erfahren, erklärt alles und macht erstklassige Arbeit. Wird weiterempfohlen.", 5),
    ("Preis-Leistung stimmt. Die Arbeit war professionell und termingerecht.", 4),
    ("Enttäuscht — первой muss nachgebessert werden. Nicht nochmal.", 2),
    ("Super Service! Die Anfrage wurde schnell bearbeitet und der Termin war innerhalb weniger Tage.", 5),
    ("Solide Arbeit zu einem vernünftigen Preis. Kleinere Kommunikationsprobleme.", 4),
    ("Empfehlung! Sehr flexibel und hilfsbereit auch bei kurzfristigen Änderungen.", 5),
    ("Durchschnittlich. Hätte schneller gehen können.", 3),
    ("Sehr gute Erfahrung gemacht. Werde wieder kommen.", 5),
]

REVIEWER_NAMES = [
    "Markus Weber", "Sandra Müller", "Thomas Berger", "Claudia Meier", "Reto Brunner",
    "Lena Zimmermann", "Daniel Keller", "Nadia Hoffmann", "Stefanie Steiner", "Alain Dupont",
    "Marie Dupont", "Pierre Dubois", "Sophie Müller", "Hans Zimmer", "Andrea Schmidt",
    "Christian Bauer", "Sabine Koch", "Patrick Müller", "Jennifer Fischer", "Marco Rossi",
    "Laura Bianchi", "Francesco Ricci", "Anna Petro", "Erik Johansson", "Ingrid Hansen",
    "David Schmidt", "Jessica Huber", "Martin Keller", "Katrin Brunner", "Ralph Meier",
    "Yvonne Keller", "Gianni Ferretti", "Caterina Greco", "Peter Baumann", "Nathalie Perrin",
    "François Lambert", "Catherine Martin", "Olivier Girard", "Sandrine Roy", "Mathieu Laurent",
    "Dominique Weber", "Sébastien Moulin", "Véronique Blanc", "Benoît Dupont", "Angélique Mercier",
    "Ursula Keller", "Beat Steiner", "Franz Müller", "Elisabeth Hoffmann", "Rudolf Wagner",
]

# ─────────────────────────────────────────────────────────────────
# UTILITY
# ─────────────────────────────────────────────────────────────────

def uid() -> str:
    """Generate a UUID v4 string."""
    return str(uuid.uuid4())

def past_date(days_ago: int, max_offset: int = 0) -> str:
    """Return ISO date string N days ago plus random offset."""
    d = datetime.now(tz=None) - timedelta(days=days_ago + random.randint(0, max_offset))
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")

def past_date_range(min_days: int, max_days: int) -> str:
    """Return ISO date string within range."""
    return past_date(random.randint(min_days, max_days))

def pick(lst: list) -> Any:
    return random.choice(lst)

def pick_canton() -> str:
    return pick(list(CANTONS.keys()))

def pick_city(canton: str) -> tuple:
    """Return (postal_code, city_name) for a canton."""
    return pick(CANTONS[canton][1])

def pick_phone() -> str:
    prefix = pick(PHONE_PREFIXES)
    suffix = f"{random.randint(100, 999)} {random.randint(100, 999)}"
    return f"{prefix} {suffix}"

def pick_certifications() -> str:
    certs = random.sample(CERTIFICATIONS, k=random.randint(0, 3))
    return str(certs)

def pick_languages() -> str:
    return str(pick(LANGUAGES))

def json_desc(de: str, fr: str = "", it: str = "") -> str:
    """Return JSON object for description with at least de."""
    if not fr:
        fr = de
    if not it:
        it = de
    import json
    return json.dumps({"de": de, "fr": fr, "it": it}, ensure_ascii=False)

# ─────────────────────────────────────────────────────────────────
# DATA GENERATION
# ─────────────────────────────────────────────────────────────────

def generate_users(num: int = 10) -> List[Dict]:
    """Generate seed users."""
    users = []
    first_names = ["Markus", "Sandra", "Thomas", "Claudia", "Reto", "Lena", "Daniel",
                   "Stefanie", "Alain", "Marie", "Pierre", "Sophie", "Hans", "Andrea",
                   "Christian", "Sabine", "Patrick", "Marco", "Laura", "Francesco"]
    last_names = ["Weber", "Müller", "Berger", "Meier", "Brunner", "Zimmermann", "Keller",
                  "Hoffmann", "Steiner", "Dupont", "Schmidt", "Bauer", "Koch", "Fischer",
                  "Rossi", "Bianchi", "Ricci", "Huber", "Baumann", "Dubois"]
    domains = ["webmail.ch", "bluewin.ch", "gmail.com", "outlook.com", "swisscom.ch",
               "hispeed.ch", "bluewin.ch", "sunrise.ch"]
    roles = ["business"] * 7 + ["user"] * 3
    random.shuffle(roles)

    for i in range(num):
        uid_val = uid()
        first = first_names[i % len(first_names)]
        last = last_names[i % len(last_names)]
        email = f"{first.lower()}.{last.lower()}{i}@{pick(domains)}"
        role = roles[i % len(roles)]
        tier = "premium" if role == "business" and i < 5 else "free"
        users.append({
            "id": uid_val,
            "email": email,
            "name": f"{first} {last}",
            "role": role,
            "tier": tier,
            "stripe_customer_id": None,
            "stripe_subscription_id": None,
            "stripe_price_id": None,
            "stripe_current_period_end": None,
            "lang": "de",
            "verified": 1,
            "password_hash": None,
            "created_at": past_date(365, 0),
            "updated_at": past_date(30, 0),
        })
    return users

def generate_listings(users: List[Dict], num: int = 55) -> List[Dict]:
    """Generate seed listings across cantons and trade types."""
    listings = []
    used_combinations = set()

    # Shuffle templates for variety
    templates = BUSINESS_TEMPLATES.copy()
    random.shuffle(templates)

    while len(listings) < num:
        template = templates[len(listings) % len(templates)]
        name_template, trade_type, desc_template = template

        canton = pick_canton()
        postal_code, city = pick_city(canton)
        canton_name = CANTONS[canton][0]
        street = f"{pick(STREET_NAMES)} {random.randint(1, 150)}"
        phone = pick_phone()

        # Email
        domain = f"{city.lower().replace(' ', '').replace('/', '')}.ch"
        email_name = name_template.split()[0].lower()
        email = f"info@{email_name}{random.randint(1, 99)}.{domain}"

        # Website
        website = f"https://www.{email_name}{random.randint(1, 99)}.ch"

        # Business name
        business_name = name_template.format(city=city, canton_name=canton_name)

        # Check uniqueness
        key = (business_name, canton)
        if key in used_combinations:
            continue
        used_combinations.add(key)

        # Description
        desc_de = desc_template.format(city=city, canton_name=canton_name)
        desc = json_desc(desc_de)

        # Owner
        business_users = [u for u in users if u["role"] == "business"]
        owner = pick(business_users)

        # Certifications
        certs = pick_certifications()

        # Languages
        langs = pick_languages()

        # Insurance
        insurance = random.choice([0, 1, 1, 1])

        # Tier (first 15 are premium)
        tier = "premium" if len(listings) < 15 else random.choice(["free", "free", "free", "premium"])

        # Status
        status = "active"

        created = past_date(random.randint(30, 300), 0)
        updated = past_date(random.randint(0, 30), 0)

        listings.append({
            "id": uid(),
            "owner_id": owner["id"],
            "business_name": business_name,
            "trade_type": trade_type,
            "canton": canton,
            "city": city,
            "postal_code": postal_code,
            "address": street,
            "phone": phone,
            "email": email,
            "website": website,
            "languages": langs,
            "certifications": certs,
            "insurance_compatible": insurance,
            "description": desc,
            "photo_keys": "[]",
            "tier": tier,
            "stripe_customer_id": None,
            "stripe_subscription_id": None,
            "stripe_price_id": None,
            "status": status,
            "created_at": created,
            "updated_at": updated,
            "deleted_at": None,
        })

    return listings

def generate_reviews(listings: List[Dict]) -> List[Dict]:
    """Generate 1-5 reviews per listing."""
    reviews = []
    for listing in listings:
        num_reviews = random.randint(1, 5)
        for j in range(num_reviews):
            text, rating = pick(REVIEW_TEMPLATES)
            # Slightly adjust rating to add variety
            if random.random() < 0.1:
                rating = max(1, rating - 1)
            elif random.random() < 0.1:
                rating = min(5, rating + 1)
            rating = min(5, max(1, rating))

            reviewer_name = pick(REVIEWER_NAMES)
            reviewer_email = f"{reviewer_name.split()[0].lower()}@example.com"

            verified = 1 if random.random() < 0.85 else 0
            verified_at = past_date(random.randint(1, 60), 0) if verified else None
            created = past_date(random.randint(1, 180), 0)

            reviews.append({
                "id": uid(),
                "listing_id": listing["id"],
                "reviewer_name": reviewer_name,
                "reviewer_email": reviewer_email,
                "rating": rating,
                "text": text,
                "response_text": None,
                "verified": verified,
                "verified_at": verified_at,
                "created_at": created,
                "updated_at": past_date(0, 0),
            })
    return reviews

# ─────────────────────────────────────────────────────────────────
# SQL GENERATION
# ─────────────────────────────────────────────────────────────────

def sql_escape(s: str) -> str:
    """Escape a string for SQL (simple — for seed data only)."""
    if s is None:
        return "NULL"
    return s.replace("'", "''")

def sql_json(s: str) -> str:
    """Format a JSON string value for SQL."""
    return f"'{sql_escape(s)}'"

def generate_sql(users: List[Dict], listings: List[Dict], reviews: List[Dict]) -> str:
    lines = []
    lines.append("-- ============================================================")
    lines.append("-- Swiss-Directory Seed Data")
    lines.append(f"-- Generated: {datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')}")
    lines.append(f"-- Listings: {len(listings)}")
    lines.append(f"-- Reviews: {len(reviews)}")
    lines.append(f"-- Users: {len(users)}")
    lines.append("-- ============================================================")
    lines.append("")
    lines.append("BEGIN TRANSACTION;")
    lines.append("")

    # Users
    lines.append("-- ─── USERS ───────────────────────────────────────────────")
    for u in users:
        lines.append(
            f"INSERT INTO users (id, email, name, role, stripe_customer_id, "
            f"stripe_subscription_id, stripe_price_id, stripe_current_period_end, "
            f"tier, lang, verified, created_at, updated_at) VALUES ("
            f"{sql_json(u['id'])}, "
            f"{sql_json(u['email'])}, "
            f"{sql_json(u['name'])}, "
            f"{sql_json(u['role'])}, "
            f"NULL, NULL, NULL, NULL, "
            f"{sql_json(u['tier'])}, "
            f"{sql_json(u['lang'])}, "
            f"{u['verified']}, "
            f"{sql_json(u['created_at'])}, "
            f"{sql_json(u['updated_at'])});"
        )
    lines.append("")

    # Listings
    lines.append("-- ─── LISTINGS ────────────────────────────────────────────")
    for l in listings:
        lines.append(
            f"INSERT INTO listings (id, owner_id, business_name, trade_type, canton, city, "
            f"postal_code, address, phone, email, website, languages, certifications, "
            f"insurance_compatible, description, photo_keys, tier, stripe_customer_id, "
            f"stripe_subscription_id, stripe_price_id, status, created_at, updated_at, deleted_at) VALUES ("
            f"{sql_json(l['id'])}, "
            f"{sql_json(l['owner_id'])}, "
            f"{sql_json(l['business_name'])}, "
            f"{sql_json(l['trade_type'])}, "
            f"{sql_json(l['canton'])}, "
            f"{sql_json(l['city'])}, "
            f"{sql_json(l['postal_code'])}, "
            f"{sql_json(l['address'])}, "
            f"{sql_json(l['phone'])}, "
            f"{sql_json(l['email'])}, "
            f"{sql_json(l['website'])}, "
            f"{sql_json(l['languages'])}, "
            f"{sql_json(l['certifications'])}, "
            f"{l['insurance_compatible']}, "
            f"{sql_json(l['description'])}, "
            f"'[]', "
            f"{sql_json(l['tier'])}, "
            f"NULL, NULL, NULL, "
            f"{sql_json(l['status'])}, "
            f"{sql_json(l['created_at'])}, "
            f"{sql_json(l['updated_at'])}, "
            f"NULL);"
        )
    lines.append("")

    # Reviews
    # Schema: dev.db uses business_id (pre-migration-002 schema)
    #         production D1 after migration 002 uses listing_id
    #         This seed script targets dev.db (local) — uses business_id
    lines.append("-- ─── REVIEWS ────────────────────────────────────────────")
    lines.append("-- NOTE: This seed targets dev.db (local) which uses business_id (pre-002 schema)")
    lines.append("--       Production D1 uses listing_id after migration 002")
    for r in reviews:
        lines.append(
            f"INSERT INTO reviews (id, business_id, reviewer_name, reviewer_email, rating, "
            f"text, response_text, verified, verified_at, created_at, updated_at) VALUES ("
            f"{sql_json(r['id'])}, "
            f"{sql_json(r['listing_id'])}, "
            f"{sql_json(r['reviewer_name'])}, "
            f"{sql_json(r['reviewer_email'])}, "
            f"{r['rating']}, "
            f"{sql_json(r['text'])}, "
            f"NULL, "
            f"{r['verified']}, "
            f"{sql_json(r['verified_at']) if r['verified_at'] else 'NULL'}, "
            f"{sql_json(r['created_at'])}, "
            f"{sql_json(r['updated_at'])});"
        )
    lines.append("")

    lines.append("COMMIT;")
    lines.append("")
    lines.append("-- Seed complete.")
    return "\n".join(lines)

# ─────────────────────────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────────────────────────

def main():
    random.seed(42)  # Reproducible data

    users = generate_users(10)
    listings = generate_listings(users, 55)
    reviews = generate_reviews(listings)

    # Canton distribution
    from collections import Counter
    canton_counts = Counter(l["canton"] for l in listings)
    trade_counts = Counter(l["trade_type"] for l in listings)

    stats = (
        f"Seed data: {len(users)} users, {len(listings)} listings, {len(reviews)} reviews | "
        f"Cantons: {sorted(canton_counts.keys())} | "
        f"Avg reviews/listing: {len(reviews)/len(listings):.1f}"
    )
    sys.stderr.write(stats + "\n")
    sys.stderr.flush()

    sql = generate_sql(users, listings, reviews)
    sys.stdout.write(sql)
    sys.stdout.flush()

if __name__ == "__main__":
    main()
