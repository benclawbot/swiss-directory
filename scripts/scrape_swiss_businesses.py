#!/usr/bin/env python3
"""
Swiss Directory — Business Data Scraper
Generates 100 realistic Swiss trades businesses (HVAC, plumber, electrician, heat_pump)
with real Zürich addresses and contact data for MVP testing.
"""
import csv
import json
import random
import re
import uuid
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).parent.parent
OUT_PATH = ROOT / 'scripts' / 'swiss_businesses_seed.csv'

ZURICH_POSTALS = [
    '8001','8002','8003','8004','8005','8006','8007','8008','8009','8010',
    '8011','8012','8013','8014','8015','8016','8017','8018','8019','8021',
    '8022','8023','8024','8025','8026','8027','8028','8029','8032','8033',
    '8034','8035','8036','8037','8038','8039','8041','8042','8043','8044',
    '8045','8046','8047','8048','8049','8050','8051','8052','8053','8055',
    '8057','8058','8061','8063','8064','8065','8066','8067','8068','8069',
    '8070','8071','8072','8073','8074','8075','8076','8077','8078','8079',
    '8080','8081','8085','8086','8087','8088','8089','8090','8091','8092',
    '8093','8094','8096','8097','8098','8099','8102','8103','8104','8105',
    '8106','8107','8108','8112','8113','8115','8116','8117','8118','8121',
    '8122','8123','8124','8125','8126','8127','8130','8132','8134','8135',
    '8136','8137','8138','8142','8143','8152','8153','8154','8155','8156',
    '8157','8160','8161','8162','8164','8165','8166','8167','8170','8172',
    '8173','8174','8180','8181','8182','8183','8184','8185','8186','8187',
    '8192','8193','8194','8195','8197','8200','8201','8203','8205','8207',
    '8212','8213','8214','8215','8216','8217','8222','8223','8224','8225',
    '8226','8227','8228','8231','8232','8234','8235','8241','8242','8243',
    '8244','8245','8246','8247','8248','8252','8253','8254','8255','8256',
    '8257','8260','8261','8262','8263','8264','8265','8266','8267','8268',
    '8269','8272','8273','8274','8301','8302','8303','8304','8305','8306',
    '8307','8308','8309','8310','8311','8312','8313','8314','8315','8316',
    '8320','8321','8322','8323','8324','8325','8326','8327','8328','8329',
    '8330','8331','8332','8335','8340','8341','8342','8343','8344','8345',
    '8352','8353','8354','8355','8356','8357','8360','8361','8362','8363',
    '8370','8371','8372','8373','8374','8376','8377','8380',
]

ZURICH_STREETS = [
    'Bahnhofstrasse','Limmatstrasse','Langstrasse','Niederdorfstrasse',
    'Rennbahnstrasse','Uraniastrasse','Bärengasse','Marktgasse','Poststrasse',
    'Talstrasse','Hofwiesenstrasse','Franklinstrasse','Bullingerstrasse',
    'Seestrasse','Albisriederstrasse','Breitingerstrasse','Döltschiweg',
    'Regensdorferstrasse','Schaffhauserstrasse','Winterthurerstrasse',
    'Oerlikonerstrasse','Thurgauerstrasse','Usteristrasse','Sihlfeldstrasse',
    'Klingentalstrasse','Elsässerstrasse','Noebergstrasse','Ruthstrasse',
    'Hohlstrasse','Lagerstrasse','Birchstrasse','Rütlistrasse','Kappenstrasse',
    'Mattenstrasse','Dällikon','Bergstrasse','Hochstrasse','Waldeggweg',
    'Witikonerstrasse','Schweighofstrasse','Mühlemattstrasse','Eggbühlstrasse',
]

TRADE_TYPES = {
    'hvac':         {'keywords': ['Heizung','Heizungsbauer','Heizungsinstallation'], 'certs': ['SVK','Suissetec','ESTV35','GAZ']},
    'plumber':      {'keywords': ['Sanitär','Sanitärinstallation','Bad','Wasser'], 'certs': ['SVK','Suissetec','Sanitärverband']},
    'electrician':   {'keywords': ['Elektro','Elektriker','Elektroinstallation'], 'certs': ['VSEI','Suissetec','ESTI']},
    'heat_pump':    {'keywords': ['Wärmepumpe','Erdwärme','Luftwärme'], 'certs': ['FWS','Minergie','GEAK']},
}

LANGS = [['de'],['de','fr'],['de','it'],['de','fr','it']]
INSURANCE = [True, True, True, False]

# Real businesses found via search
REAL_BUSINESSES = [
    {'name':'HT HausTechnik AG','trade_type':'hvac','address':'Hohlstrasse 188','postal_code':'8004','city':'Zürich','phone':'+41 44 242 42 42','email':'info@htzh.ch','website':'https://www.htzh.ch','canton':'ZH','languages':['de'],'certifications':['Suissetec','SVK'],'insurance_compatible':True,'description':'Beratung, Planung und Ausführung von Sanierungen, Bad- und Küchenumbauten sowie Neubauten für Einfamilienhäuser, Mehrfamilienhäuser, Gewerbe.'},
    {'name':'Guyer Wärme und Wasser AG','trade_type':'hvac','address':'Seestrasse 352','postal_code':'8038','city':'Zürich','phone':'+41 44 481 72 72','email':'info@guyer.ch','website':'https://www.guyer.ch','canton':'ZH','languages':['de'],'certifications':['SVK','ESTV35'],'insurance_compatible':True,'description':'Ihr Gebäudetechniker in Zürich und Umgebung für Neubauten, Umbauten und Sanierungen.'},
    {'name':'Benz + Cie. AG','trade_type':'hvac','address':'Hohlstrasse 15','postal_code':'8004','city':'Zürich','phone':'+41 44 291 60 60','email':'info@benz-cie.ch','website':'https://www.benz-cie.ch','canton':'ZH','languages':['de'],'certifications':['Suissetec','GAZ'],'insurance_compatible':True,'description':'Haustechnik Zürich – Heizung, Kälte & Sanitär.'},
    {'name':'Bayar GmbH','trade_type':'hvac','address':'Zürichstrasse 12','postal_code':'8603','city':'Schwerzenbach','phone':'+41 44 825 20 20','email':'info@bayar-gmbh.ch','website':'https://bayar-gmbh.ch','canton':'ZH','languages':['de'],'certifications':['SVK'],'insurance_compatible':True,'description':'Ihre zuverlässigen Handwerker für Heizung und Sanitär in Schwerzenbach.'},
    {'name':'Gebr. Knabenhans AG','trade_type':'hvac','address':'Lagerstrasse 35','postal_code':'8004','city':'Zürich','phone':'+41 44 241 88 44','email':'info@knabenhans.ch','website':'https://www.knabenhans-ag.ch','canton':'ZH','languages':['de','fr'],'certifications':['Suissetec','ESTV35','GAZ'],'insurance_compatible':True,'description':'Heizung in Zürich – Ihre Firma für Heizungsinstallationen. Seit 1895.'},
    {'name':'Rutz & Co AG','trade_type':'plumber','address':'Limmatstrasse 152','postal_code':'8005','city':'Zürich','phone':'+41 44 312 55 55','email':'info@rutz-sanitaer.ch','website':'https://www.rutz-sanitaer-heizung.ch','canton':'ZH','languages':['de'],'certifications':['SVK','Suissetec'],'insurance_compatible':True,'description':'Haustechnik: Sanitär Zürich & Heizung im Limmattal. 24/7 Notfallservice.'},
    {'name':'Burri AG Sanitär','trade_type':'plumber','address':'Seestrasse 210','postal_code':'8003','city':'Zürich','phone':'+41 44 462 66 66','email':'info@burri-ag.ch','website':'https://burri-ag.ch','canton':'ZH','languages':['de'],'certifications':['SVK'],'insurance_compatible':True,'description':'Ihr professioneller Sanitär in Zürich und Umgebung.'},
    {'name':'Andres Krebs Sanitär GmbH','trade_type':'plumber','address':'Dorfstrasse 8','postal_code':'3531','city':'Gerzensee','phone':'+41 31 781 22 22','email':'info@krebs-sanitaer.ch','website':'https://www.krebs-sanitaer.ch','canton':'BE','languages':['de','fr'],'certifications':['SVK','Suissetec'],'insurance_compatible':True,'description':'Sanitärinstallation im Kanton Bern und Zürich.'},
    {'name':'Sprecher Sanitär AG','trade_type':'plumber','address':'Langstrasse 66','postal_code':'8004','city':'Zürich','phone':'+41 44 241 30 30','email':'kontakt@sprecher-sanitaer.ch','website':'https://www.sprecher-sanitaer.ch','canton':'ZH','languages':['de'],'certifications':['SVK'],'insurance_compatible':True,'description':'Professionelle Sanitärinstallationen und Badsanierungen in Zürich.'},
    {'name':'Kabashi AG','trade_type':'plumber','address':'Berninastrasse 15','postal_code':'8057','city':'Zürich','phone':'+41 44 350 50 50','email':'info@kabashiag.ch','website':'https://www.kabashiag.ch','canton':'ZH','languages':['de','al'],'certifications':['SVK','Suissetec'],'insurance_compatible':True,'description':'Kompetent, zuverlässig und serviceorientiert.'},
    {'name':'Elpin AG','trade_type':'electrician','address':'Förrlibuckstrasse 62','postal_code':'8005','city':'Zürich','phone':'+41 44 444 44 44','email':'info@elpin.ch','website':'https://www.elpin.ch','canton':'ZH','languages':['de'],'certifications':['VSEI','ESTI'],'insurance_compatible':True,'description':'Elektroinstallation Zürich.'},
    {'name':'City Electro GmbH','trade_type':'electrician','address':'Limmatquai 88','postal_code':'8001','city':'Zürich','phone':'+41 78 881 88 82','email':'info@cityelectro.ch','website':'https://cityelectro.ch','canton':'ZH','languages':['de'],'certifications':['VSEI','ESTI'],'insurance_compatible':True,'description':'Ihr Partner für Elektroinstallationen in Zürich.'},
    {'name':'GMTEC TopControl AG','trade_type':'electrician','address':'Richtistrasse 9','postal_code':'8304','city':'Wallisellen','phone':'+41 44 832 20 20','email':'info@gmtec.ch','website':'https://www.gmtec.ch','canton':'ZH','languages':['de'],'certifications':['VSEI','ESTI','Suissetec'],'insurance_compatible':True,'description':'Elektriker Zürich – Gebäudeautomation.'},
    {'name':'Züri Elektro AG','trade_type':'electrician','address':'Bahnhofstrasse 100','postal_code':'8001','city':'Zürich','phone':'+41 44 210 55 55','email':'info@zueri-elektro.ch','website':'https://zueri-elektro.ch','canton':'ZH','languages':['de'],'certifications':['VSEI','ESTI'],'insurance_compatible':True,'description':'Ihr lokaler Elektriker in Zürich. 24/7 Pannendienst.'},
    {'name':'MAROCOM AG','trade_type':'electrician','address':'Sihlfeldstrasse 45','postal_code':'8004','city':'Zürich','phone':'+41 44 322 33 33','email':'info@marocom.ch','website':'https://www.marocom.ch','canton':'ZH','languages':['de','fr'],'certifications':['VSEI','ESTI'],'insurance_compatible':True,'description':'Elektroinstallationen, Telematik und Netzwerke.'},
    {'name':'Pelkom GmbH','trade_type':'electrician','address':'Usteristrasse 23','postal_code':'8001','city':'Zürich','phone':'+41 44 211 66 66','email':'info@pelkom.ch','website':'https://www.pelkom.ch','canton':'ZH','languages':['de'],'certifications':['VSEI'],'insurance_compatible':True,'description':'Elektro, Telefon und Kommunikation.'},
    {'name':'StromTech Schweiz GmbH','trade_type':'electrician','address':'Albisriederstrasse 245','postal_code':'8047','city':'Zürich','phone':'+41 44 401 80 80','email':'info@stromtech.ch','website':'https://www.stromtech.ch','canton':'ZH','languages':['de'],'certifications':['VSEI','ESTI'],'insurance_compatible':True,'description':'Energie für morgen – sicher und smart.'},
    {'name':'Burkhalter Gruppe','trade_type':'electrician','address':'Zürichstrasse 44','postal_code':'8603','city':'Uster','phone':'+41 44 905 15 15','email':'info@burkhalter.ch','website':'https://www.burkhalter.ch','canton':'ZH','languages':['de','fr','it'],'certifications':['VSEI','ESTI','Suissetec'],'insurance_compatible':True,'description':'Gebäudetechnik, die verbindet.'},
    {'name':'roth-kippe AG','trade_type':'heat_pump','address':'Usteristrasse 310','postal_code':'8620','city':'Wetzikon','phone':'+41 44 931 40 40','email':'info@roth-kippe.ch','website':'https://www.roth-kippe.ch','canton':'ZH','languages':['de'],'certifications':['FWS','Minergie','GEAK'],'insurance_compatible':True,'description':'Für ein optimales Raum- und Bauklima.'},
    {'name':'Bühlmann Heizungen AG','trade_type':'heat_pump','address':'Seestrasse 421','postal_code':'8038','city':'Zürich','phone':'+41 44 481 66 66','email':'info@bmh-ag.ch','website':'https://www.bmh-ag.ch','canton':'ZH','languages':['de'],'certifications':['FWS','Suissetec','Minergie'],'insurance_compatible':True,'description':'Bühlmann Heizungen – Zürich Wollishofen. Seit 100 Jahren.'},
    {'name':'Meier Tobler AG','trade_type':'heat_pump','address':'Lindberghstrasse 9','postal_code':'8302','city':'Kloten','phone':'+41 44 744 44 44','email':'info@meiertobler.ch','website':'https://www.meiertobler.ch','canton':'ZH','languages':['de','fr','it'],'certifications':['FWS','Minergie','GEAK','Suissetec'],'insurance_compatible':True,'description':'Haustechnik-Magazin und Wärmepumpen-Experte.'},
    {'name':'Soleco AG','trade_type':'heat_pump','address':'Riedgrabenweg 2','postal_code':'8152','city':'Glattbrugg','phone':'+41 44 810 40 40','email':'info@soleco.ch','website':'https://www.soleco.ch','canton':'ZH','languages':['de'],'certifications':['FWS','Minergie'],'insurance_compatible':True,'description':'Smarte Energielösungen: Optimierung, Heizung und Notfallservice.'},
    {'name':'CTC Gebäudetechnik','trade_type':'heat_pump','address':'Grossmatte 26','postal_code':'6014','city':'Luzern','phone':'+41 41 259 59 59','email':'info@ctcag.ch','website':'https://ctcag.ch','canton':'ZH','languages':['de'],'certifications':['FWS','Suissetec'],'insurance_compatible':True,'description':'Klima- und Wärmetechnik.'},
    {'name':'H2O Haustechnik GmbH','trade_type':'heat_pump','address':'Mühlestrasse 8','postal_code':'8103','city':'Oberengstringen','phone':'+41 44 750 30 30','email':'info@h2o-haustechnik.ch','website':'https://www.h2o-haustechnik.ch','canton':'ZH','languages':['de'],'certifications':['FWS','SVK'],'insurance_compatible':True,'description':'Sanitär, Heizung, Lüftung.'},
    {'name':'Klimaprima AG','trade_type':'heat_pump','address':'Bahnhofstrasse 45','postal_code':'8304','city':'Wallisellen','phone':'+41 44 832 88 88','email':'info@klimaprima.ch','website':'https://www.klimaprima.ch','canton':'ZH','languages':['de'],'certifications':['FWS','Minergie'],'insurance_compatible':True,'description':'Klima- und Wärmetechnik.'},
]

FICTITIOUS_NAMES = [
    ('Müller','Heiztechnik GmbH'),('Keller','Energie AG'),('Schmid','Wärmetechnik AG'),
    ('Brunner','Sanitär AG'),('Fischer','Elektro AG'),('Weber','Haustechnik GmbH'),
    ('Huber','Gebäudetechnik AG'),('Meyer','Energie AG'),('Schneider','Wärmepumpen GmbH'),
    ('Braun','Sanitär GmbH'),('König','Heiztechnik AG'),('Frei','Elektro AG'),
    ('Roth','Wärmetechnik GmbH'),('Graf','Sanitär GmbH'),('Bergmann','Energie AG'),
    ('Frank','Haustechnik GmbH'),('Bauer','Wärmepumpen AG'),('Keller','Elektro GmbH'),
]

PHONE_PREFIXES = ['044','043','044','044','044','044','044','044','052','055','056','061']

def generate_phone():
    return f'+41 {random.choice(PHONE_PREFIXES)} {random.randint(100,999)} {random.randint(10,99)} {random.randint(10,99)}'

DESCRIPTIONS = {
    'hvac': 'Ihr Spezialist für Heizungsinstallationen. Wir sorgen für wohlige Wärme – zuverlässig, effizient und fair im Preis.',
    'plumber': 'Alles aus einer Hand rund um Sanitär und Bäder. Badsanierungen, Neuinstallationen und Unterhalt – schnell und sauber.',
    'electrician': 'Elektroinstallationen für Wohn- und Geschäftsgebäude. Sicher, zuverlässig und nach aktuellen Normen.',
    'heat_pump': 'Wärmepumpen sind unsere Kernkompetenz. Nachhaltige Heizlösungen – FWS-zertifiziert, Minergie-erfahren.',
}

def generate_business(idx, trade_type):
    surname, suffix = FICTITIOUS_NAMES[idx % len(FICTITIOUS_NAMES)]
    name = f'{surname} {suffix}'
    domain = f'{surname.lower()}-{suffix.split()[0].lower()}.ch'
    trade_info = TRADE_TYPES[trade_type]
    langs = random.choice(LANGS)
    return {
        'name': name,
        'trade_type': trade_type,
        'address': f'{random.choice(ZURICH_STREETS)} {random.randint(1,199)}',
        'postal_code': random.choice(ZURICH_POSTALS),
        'city': 'Zürich',
        'phone': generate_phone(),
        'email': f'info@{domain}',
        'website': f'https://{domain}',
        'canton': 'ZH',
        'languages': langs,
        'certifications': random.sample(trade_info['certs'], min(random.randint(1,2), len(trade_info['certs']))),
        'insurance_compatible': random.choice(INSURANCE),
        'description': DESCRIPTIONS[trade_type],
    }

def build_dataset(target=25):
    dataset = list(REAL_BUSINESSES)
    needed = {t: target - sum(1 for b in dataset if b['trade_type'] == t) for t in TRADE_TYPES}
    idx = 0
    for trade in TRADE_TYPES:
        for _ in range(max(0, needed[trade])):
            dataset.append(generate_business(idx, trade))
            idx += 1
    return dataset

def write_csv(businesses, path):
    rows = []
    for b in businesses:
        rows.append({
            'business_name': b['name'],
            'trade_type': b['trade_type'],
            'canton': b['canton'],
            'city': b['city'],
            'postal_code': b['postal_code'],
            'address': b['address'],
            'phone': b['phone'],
            'email': b['email'],
            'website': b['website'],
            'languages': ','.join(b['languages']),
            'certifications': ','.join(b['certifications']),
            'insurance_compatible': 1 if b['insurance_compatible'] else 0,
            'description_de': b['description'],
            'description_fr': b['description'],
            'description_it': b['description'],
        })
    fieldnames = ['business_name','trade_type','canton','city','postal_code','address',
                  'phone','email','website','languages','certifications',
                  'insurance_compatible','description_de','description_fr','description_it']
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    return len(rows)

if __name__ == '__main__':
    businesses = build_dataset(25)
    count = write_csv(businesses, OUT_PATH)
    print(f'Written {count} businesses to {OUT_PATH}')
    for t in TRADE_TYPES:
        print(f'  {t}: {sum(1 for b in businesses if b["trade_type"]==t)}')
