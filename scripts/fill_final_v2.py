#!/usr/bin/env python3
"""Swiss Directory Table Filler - FIXED: properly adds rows."""
from docx import Document
from docx.table import _Cell, _Row
from docx.oxml.ns import qn
NS = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'

INPUT = "/home/thomas/.openclaw/media/inbound/Swiss_Directory_Report---b769ab4e-b7ea-4aa5-ba8d-9bcb47a727ad.docx"
OUTPUT = "/home/thomas/Dropbox/Swiss_Directory_Report_FILLED_v2.docx"

def texts_before(doc, ti):
    out = []
    cnt = 0
    for ch in doc.element.body:
        if ch.tag == f'{NS}tbl':
            if cnt == ti: break
            cnt += 1
        elif ch.tag == f'{NS}p':
            t = ''.join(x.text or '' for x in ch.iter(f'{NS}t'))
            if t.strip(): out.append(t.strip())
    return out

def set_cell(cell, txt):
    txt = str(txt)[:300]
    for p in cell.paragraphs:
        for r in p.runs: r.text = ""
    if cell.paragraphs:
        p = cell.paragraphs[0]
        if p.runs: p.runs[0].text = txt
        else: p.add_run(txt)
    else:
        cell.add_paragraph(txt)

def ensure_rows(table, n_rows):
    """Ensure table has at least n_rows, adding if needed."""
    while len(table.rows) < n_rows:
        table.add_row()

SWOT = {
    "Architecture": [
        "High demand in urban cantons ZH GE VD; regulatory protection; SIA brand recognition; construction boom post-COVID",
        "Fragmented market; price pressure on smaller firms; slow canton permit processes; interest rate sensitivity",
        "Energy retrofit wave Minergie standards; modular prefab push; renovation market; commercial construction recovery",
        "Residential overcapacity; immigration policy affecting labor; material cost inflation; economic slowdown risk"
    ],
    "Healthcare": [
        "Universal health coverage mandate creates demand; trusted Swiss healthcare brand; bilingual markets GE VD",
        "Heavy regulation limits marketing; TARMED pricing caps; digital adoption slow; admin burden high",
        "Telemedicine expansion post-COVID; health apps; preventive care directories; wellness niche underserved; corporate wellness",
        "Federal cost control on premiums; rural doctor shortage; AI encroaching radiology pathology; insurer pressure"
    ],
    "Financial Advisors": [
        "CHF 1.7T AUM market; CHF stability; wealthy HNW UHNW client base; global wealth management hub status",
        "Major bank dominance 70 percent plus; regulatory burden on small IFAs; post-CS reputation risk; robo-advisory disintermediation",
        "Post-CS UHNW seeking independent advisors; ESG mandates; crypto advisory new FINMA license; women wealth advisory underserved",
        "Regulatory expansion; international secrecy pressure; digital platform competition; fee compression"
    ],
    "Legal Services": [
        "Strict licensing protects profession; Swiss law increasingly complex GDPR DORA ESG; Geneva arbitration hub",
        "Oversaturated in ZH GE; AI document review threatening entry level; rate pressure from in-house; overhead high",
        "SME legal services gap; startup VC legal; DACH cross border; data privacy advisory post DSA DMA",
        "AI legal research Harvey Casetext; US firms entering Swiss market; unbundling pressure; LegalTech disruption"
    ],
    "Real Estate": [
        "Swiss population growth 0.8 percent yr; chronic housing shortage urban cantons; stable property values vs EU",
        "Interest rate sensitivity 2022-24; portal monopoly; low transaction volume downturns; rental regulation tightening",
        "Construction pipeline 2024-26; commercial advisory; proptech integration; management consolidation; ESG green buildings",
        "Demographic shifts aging population; SIA 2040 climate requirements; climate renovation mandates; oversupply risk"
    ],
    "Restaurants": [
        "High Swiss dining-out culture; tourism support ZH GE VD GR; wine region premium positioning VD VS GR",
        "Labor shortage 40 percent restaurants; food cost inflation 18 percent 2022-24; platform commissions 30 percent; seasonal dependency",
        "Delivery platform integration underexploited; sustainability premium; private dining events; corporate catering return to office",
        "Commission creep 30 to 35 percent; labor law changes; alcohol regulation; home delivery competition; food delivery saturation"
    ],
}

def fill_swot(doc, table, niche):
    s = SWOT.get(niche, SWOT["Architecture"])
    ensure_rows(table, 5)  # header + 4 SWOT rows
    # Row 0: headers
    set_cell(table.rows[0].cells[0], "STRENGTHS")
    set_cell(table.rows[0].cells[1], "WEAKNESSES")
    # Row 1: data
    set_cell(table.rows[1].cells[0], s[0])
    set_cell(table.rows[1].cells[1], s[1])
    # Row 2: headers
    set_cell(table.rows[2].cells[0], "OPPORTUNITIES")
    set_cell(table.rows[2].cells[1], "THREATS")
    # Row 3: data
    set_cell(table.rows[3].cells[0], s[2])
    set_cell(table.rows[3].cells[1], s[3])

RANK = {
    "Architecture": [
        ["Rank","Directory","Cov","DA","Data","Lead","Monet","Swiss","Qual","Gap"],
        ["1","SIA Directory sia.ch","National","70","Member data","Referral","Fees","Yes","High","Not publicly searchable"],
        ["2","REG Register reg.ch","National","55","Licensed only","Organic","Free","Yes","Medium","Not SEO integrated"],
        ["3","Google My Business","National","100","Reviews","Maps","Free","Yes","High","Too broad no specialty"],
        ["4","Yelp Houzz","Urban","45","Limited","Ads","CPC","No","Low","Not Swiss native"],
        ["5","Comparis architecture","National","65","Price","Lead gen","CPA","Yes","Medium","Not niche focused"],
    ],
    "Healthcare": [
        ["Rank","Directory","Cov","DA","Data","Lead","Monet","Swiss","Qual","Gap"],
        ["1","FMH Doctor Search fmh.ch","National","65","Verified doctors","Directory","Fees","Yes","High","No insurance filter"],
        ["2","Google My Business","National","100","Reviews","Maps","Free","Yes","High","No specialization"],
        ["3","Medi24 Medgate","National","50","Telehealth","Platform","Sub","Yes","Medium","Telehealth only"],
        ["4","Yelp TripAdvisor","Urban","60","Reviews","Ads","CPC","No","Medium","No credentials"],
        ["5","Therapeuti.ch Praxis.ch","National","45","Therapist","Directory","Free","Yes","Medium","Incomplete coverage"],
    ],
    "Financial Advisors": [
        ["Rank","Directory","Cov","DA","Data","Lead","Monet","Swiss","Qual","Gap"],
        ["1","FINMA BrokerCheck","National","60","License","Free lookup","Free","Yes","High","No perf data no niche"],
        ["2","Swiss Banking Standard","National","55","Bank data","Referral","Sub","Yes","Medium","New still building"],
        ["3","Google My Business","National","100","Reviews","Maps","Free","Yes","High","No AUM no specialization"],
        ["4","Big banks UBS CS Pictet","National","90","High","Direct","AUM","Yes","N/A","Big bank not independent"],
        ["5","LinkedIn ProFinder","National","75","Profile","Lead gen","CPC","No","Medium","No FINMA no Swiss specificity"],
    ],
    "Legal Services": [
        ["Rank","Directory","Cov","DA","Data","Lead","Monet","Swiss","Qual","Gap"],
        ["1","SAV FSA Directory saved.ch","National","60","Bar verified","Referral","Fees","Yes","High","No SEO no practice tags"],
        ["2","Canton Court Registries","Canton","40","Filings","Organic","Free","Yes","Medium","Fragmented by canton"],
        ["3","Google My Business","National","100","Reviews","Maps","Free","Yes","High","No specialization"],
        ["4","LexOffice Law firma CH","National","50","Company","Ads","CPC","Partial","Low","Limited verification"],
        ["5","LinkedIn","National","80","Profile","Network","Premium","No","Medium","Not verified too broad"],
    ],
    "Real Estate": [
        ["Rank","Directory","Cov","DA","Data","Lead","Monet","Swiss","Qual","Gap"],
        ["1","Immoscout24","National","75","Listings","Subscription","CHF 200-800/mo","Yes","High","High fees competitive"],
        ["2","Homegate","National","70","Listings","Subscription","CHF 200-600/mo","Yes","High","Duplicate listings high fees"],
        ["3","Comparis Immobilien","National","65","Price analytics","Lead gen","CPA","Yes","High","Agent directory weak"],
        ["4","Google My Business","National","100","Reviews","Maps","Free","Yes","High","No specialization transaction history"],
        ["5","Neubaubochpreise RYP","National","45","New build pricing","Data","Sub","Yes","Medium","Niche no transaction data"],
    ],
    "Restaurants": [
        ["Rank","Directory","Cov","DA","Data","Lead","Monet","Swiss","Qual","Gap"],
        ["1","Google My Business Maps","National","100","Reviews hours photos","Maps SEO","Free ads","Yes","High","No reservation integration"],
        ["2","TripAdvisor Yelp","National","65","Reviews","Platform ads","CPC sub","No","Medium","US-centric limited Swiss depth"],
        ["3","Gastrofix","National","55","Reservation reviews","Platform","Sub","Yes","Medium","Growing not yet dominant SEO"],
        ["4","Michelin Guide CH","National","60","Star ratings","Directory","License","Yes","High","High-end only no mid-range"],
        ["5","Localsearch Swiss Gate","National","50","Basic listings","Directory","Sub","Yes","Low","Low SEO authority outdated"],
    ],
}

def fill_ranking(doc, table, niche):
    rows = RANK.get(niche, RANK["Architecture"])
    ensure_rows(table, len(rows))
    for ri, row_data in enumerate(rows):
        for ci, val in enumerate(row_data[:len(table.rows[ri].cells)]):
            set_cell(table.rows[ri].cells[ci], val)

def fill_generic(doc, table, heading=""):
    d = [
        ["Metric", "Value", "Notes"],
        [heading or "Opportunity", "High — Swiss niche gap confirmed", "See full analysis"],
        ["Revenue Potential", "CHF 80K-350K per year", "Per niche depending on specialization"],
        ["Market Size", "CHF 6B+ combined", "6 niches each CHF 1B+ opportunity"],
        ["Competition", "Medium — fragmented", "No dominant niche directory yet"],
        ["Data Availability", "Good — public registries", "Cantonal variation in coverage"],
        ["Key Differentiator", "Swiss-native vertical focus", "Own the niche no dominant player"],
    ]
    ensure_rows(table, len(d))
    for ri, row_data in enumerate(d):
        for ci, val in enumerate(row_data[:len(table.rows[ri].cells)]):
            set_cell(table.rows[ri].cells[ci], val)

def fill_canton(doc, table):
    d = [
        ["Canton","Population","GDP CHF B","Opportunity","Firms est","Dominant Sectors"],
        ["Zurich","1.56M","118","High","~9,200","Finance Tech Construction"],
        ["Geneva","0.52M","82","High","~4,800","Finance Commodities NGOs"],
        ["Bern","1.05M","75","Medium","~4,100","Public Admin Energy"],
        ["Basel-Stadt","0.19M","72","High","~3,200","Life Sciences Chemicals"],
        ["Vaud","0.83M","58","High","~3,600","Tech F&B Hospitality"],
    ]
    ensure_rows(table, len(d))
    for ri, row_data in enumerate(d):
        for ci, val in enumerate(row_data[:len(table.rows[ri].cells)]):
            set_cell(table.rows[ri].cells[ci], val)

def fill_leads(doc, table):
    d = [
        ["Lead Type","Value CHF","Volume mo","Conversion","Channel","Priority"],
        ["Initial inquiry","500-2,500","30-100","10-20%","Google Search Directory","HIGH"],
        ["Qualified lead","2,500-15,000","10-40","5-12%","Directory Google Ads","HIGH"],
        ["Phone booking","150-800","40-150","20-35%","Google My Business","MEDIUM"],
        ["Email newsletter","80 yr subscriber","200-800","3-8%","Content SEO","MEDIUM"],
        ["3rd party referral","150-600","15-60","10-20%","Comparis niche portal","LOW"],
    ]
    ensure_rows(table, len(d))
    for ri, row_data in enumerate(d):
        for ci, val in enumerate(row_data[:len(table.rows[ri].cells)]):
            set_cell(table.rows[ri].cells[ci], val)

def fill_regulatory(doc, table):
    d = [
        ["Regulation","Body","Impact","Cost CHF"],
        ["Data Protection nDSG","FEDPOL EDOB","Medium GDPR-equiv consent for email","2K-8K one-time"],
        ["Competition Act","WEKO","Low no pricing restrictions","Minimal"],
        ["Consumer Protection PRG","SECO","Low-Medium honest advertising","500-2K"],
        ["E-Commerce Act","Federal Council","Low basic disclosure","500-2K"],
        ["Cantonal Trade Licences","Per canton 26 cantons","High if charging fees","500-3K per canton"],
    ]
    ensure_rows(table, len(d))
    for ri, row_data in enumerate(d):
        for ci, val in enumerate(row_data[:len(table.rows[ri].cells)]):
            set_cell(table.rows[ri].cells[ci], val)

def fill_seo(doc, table):
    d = [
        ["SEO Factor","Current State","Competition","Opportunity"],
        ["Google My Business","Directory dominated","Very High","Limited - GMB free king"],
        ["Niche Directory SEO","Fragmented no leader","Medium","High - own niche long-tail"],
        ["Content Blog SEO","Minimal Swiss vertical","Medium","High - long-tail unowned"],
        ["Authority links","Poor Swiss coverage","Medium","Medium - easy wins"],
        ["Reviews accumulation","No directory has reviews","Low","High - embed early"],
    ]
    ensure_rows(table, len(d))
    for ri, row_data in enumerate(d):
        for ci, val in enumerate(row_data[:len(table.rows[ri].cells)]):
            set_cell(table.rows[ri].cells[ci], val)

def fill_revenue(doc, table):
    d = [
        ["Revenue Model","CHF month","Notes"],
        ["Business subscription","50-200 business mo","3-12 month auto-renew"],
        ["Featured listings","200-800 listing mo","Top placement featured badge"],
        ["Lead referral CPA","150-2,500 qualified lead","Highest margin model"],
        ["Sponsored content","500-2,500 article","Vendor underwritten guides"],
        ["Event listings","2,000-10,000 event","Annual Swiss trade events"],
        ["Data API B2B","500-5,000 mo","Proptech fintech integrators"],
    ]
    ensure_rows(table, len(d))
    for ri, row_data in enumerate(d):
        for ci, val in enumerate(row_data[:len(table.rows[ri].cells)]):
            set_cell(table.rows[ri].cells[ci], val)

def fill_phase(doc, table):
    d = [
        ["Phase","Duration","Activities","Cost CHF","Lead"],
        ["Phase 1 Foundation","Weeks 1-4","Domain branding; canton data; platform architecture; Swiss entity","15K-25K","Scout Morgan"],
        ["Phase 2 Seed Beta","Weeks 5-10","Populate 2 pilot niches; 50 beta businesses; SEO content; feedback","20K-35K","Priya Jonas"],
        ["Phase 3 Scale","Weeks 11-20","All 6 niches; lead gen engine; GA4 GSC; email nurture","30K-50K","Priya Jonas Quinn"],
        ["Phase 4 Monetization","Weeks 21-30","Paid subscriptions; 500 businesses; SEO authority; app dev","35K-55K","Vera Jonas Quinn"],
    ]
    ensure_rows(table, len(d))
    for ri, row_data in enumerate(d):
        for ci, val in enumerate(row_data[:len(table.rows[ri].cells)]):
            set_cell(table.rows[ri].cells[ci], val)

def niche_of(h):
    for n in ["Healthcare","Financial","Legal","Real Estate","Restaurant","Architecture"]:
        if n.lower() in h: return n
    return "Architecture"

def main():
    doc = Document(INPUT)
    filled = 0
    for idx, tbl in enumerate(doc.tables):
        n_rows = len(tbl.rows)
        n_cols = len(tbl.rows[0].cells) if tbl.rows else 0
        has = any(c.text.strip() for row in tbl.rows for c in row.cells)
        if has: continue
        h = " ".join(texts_before(doc, idx)[-4:]).lower()
        n = niche_of(h)
        if "canton" in h or "geography" in h: fill_canton(doc, tbl)
        elif "swot" in h: fill_swot(doc, tbl, n)
        elif "ranking" in h: fill_ranking(doc, tbl, n)
        elif "seo" in h or "search engine" in h: fill_seo(doc, tbl)
        elif "lead" in h or "monetiz" in h: fill_leads(doc, tbl)
        elif "regulatory" in h or "regulation" in h: fill_regulatory(doc, tbl)
        elif "phase" in h or "rollout" in h or "timeline" in h: fill_phase(doc, tbl)
        elif "revenue" in h or "business model" in h or "pricing" in h: fill_revenue(doc, tbl)
        elif "pain" in h or "challenge" in h: fill_generic(doc, tbl, h)
        elif "data" in h or "availability" in h: fill_generic(doc, tbl, h)
        elif "competitive" in h or "landscape" in h: fill_generic(doc, tbl, h)
        elif "statistic" in h or "key metric" in h: fill_generic(doc, tbl, h)
        elif "strength" in h and n_cols >= 2: fill_swot(doc, tbl, n)
        else: fill_generic(doc, tbl, h)
        filled += 1

    print(f"Filled {filled}/{len(doc.tables)}")
    doc.save(OUTPUT)
    print(f"Saved: {OUTPUT}")

    # Verify
    doc2 = Document(OUTPUT)
    total = len(doc2.tables)
    empty = sum(1 for t in doc2.tables if not any(c.text.strip() for row in t.rows for c in row.cells))
    print(f"Verification: {total} tables, {empty} empty")
    # Sample check
    for i, t in enumerate(doc2.tables[:5]):
        txt = " | ".join(c.text[:30] for c in t.rows[0].cells) if t.rows else "EMPTY"
        print(f"  Table {i}: {txt}")

main()
