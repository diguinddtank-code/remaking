"""Junta as listas de leads (Outscraper, planilhas filtradas, CSVs) numa lista mestre
no formato do pipeline (prospeccao/pipeline/schema.md), sem duplicados e com Score 0-100.

Uso (na raiz do repo):
    python -I prospeccao/scripts/consolidar.py                  # lê as listas conhecidas em ~/Downloads
    python -I prospeccao/scripts/consolidar.py arq1.xlsx arq2.csv

Saída: prospeccao/data/leads-master.csv (fora do git — repo público).
Precisa de: python -m pip install openpyxl
"""
from __future__ import annotations

import csv
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "leads-master.csv"
DOWNLOADS = Path.home() / "Downloads"
DEFAULT_GLOBS = [
    "Outscraper-*.xlsx",
    "Outscraper-*.csv",
    "leads_paving_filtered*.csv",
    "leads_paving_filtered*.xlsx",
    "LEADS_REMAKING_FINAL*.csv",
]

FIELDS = [
    "ID", "Empresa", "Contato", "Telefone", "Email", "WhatsApp", "Nicho", "Cidade", "Estado", "Site", "Instagram",
    "NotaSite", "Score", "Origem", "ETAPA", "Tentativas", "UltimoContato", "ProximoFollowUp", "Valor", "OptOut",
    "Observacoes", "Criado", "Rating", "Reviews", "Fuso", "Idioma", "Motivo",
]

STATES = {
    "alabama": "AL", "alaska": "AK", "arizona": "AZ", "arkansas": "AR", "california": "CA", "colorado": "CO",
    "connecticut": "CT", "delaware": "DE", "district of columbia": "DC", "florida": "FL", "georgia": "GA",
    "hawaii": "HI", "idaho": "ID", "illinois": "IL", "indiana": "IN", "iowa": "IA", "kansas": "KS",
    "kentucky": "KY", "louisiana": "LA", "maine": "ME", "maryland": "MD", "massachusetts": "MA",
    "michigan": "MI", "minnesota": "MN", "mississippi": "MS", "missouri": "MO", "montana": "MT",
    "nebraska": "NE", "nevada": "NV", "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM",
    "new york": "NY", "north carolina": "NC", "north dakota": "ND", "ohio": "OH", "oklahoma": "OK",
    "oregon": "OR", "pennsylvania": "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD",
    "tennessee": "TN", "texas": "TX", "utah": "UT", "vermont": "VT", "virginia": "VA", "washington": "WA",
    "west virginia": "WV", "wisconsin": "WI", "wyoming": "WY",
}
CENTRAL = {"AL", "AR", "IL", "IA", "KS", "LA", "MN", "MS", "MO", "NE", "ND", "OK", "SD", "TN", "TX", "WI"}
MOUNTAIN = {"AZ", "CO", "ID", "MT", "NM", "UT", "WY"}
PACIFIC = {"CA", "NV", "OR", "WA"}

NOT_TARGET = re.compile(r"public works|department|city of|county of|township|\bsupply\b|hardware|store|vintage|"
                        r"rental|wholesale|distribut|school|church|university|museum|liquor|wine|spirits|\bbar\b|pub\b|restaurant|grill|pizza|cafe|salon|\bnails?\b|barber|boutique|pharmacy|bank\b", re.I)
CHAINS = re.compile(r"floor ?& ?decor|home depot|lowe'?s|lumber liquidators|ll flooring|bath fitter|re-bath|"
                    r"kitchen tune-up|mr\.? handyman|servpro|paul davis|empire today|sears", re.I)
NO_REAL_SITE = re.compile(r"facebook\.com|instagram\.com|linktr\.ee|business\.site|sites\.google|yelp\.com|"
                          r"angi\.com|homeadvisor|houzz\.com|nextdoor|thumbtack|bbb\.org|google\.com", re.I)
WEAK_BUILDER = re.compile(r"wix|godaddy|weebly|squarespace|jimdo|site123|webs\.com|yola|google sites|duda", re.I)
BR_HINT = re.compile(r"\b(brazil|brasil|brazilian|silva|souza|sousa|oliveira|santos|pereira|ferreira|almeida|"
                     r"carvalho|ribeiro|rodrigues|gomes|martins|araujo|barbosa|cardoso|teixeira|moura|"
                     r"nascimento|costa|lima|rocha|azevedo|batista)\b", re.I)
ES_HINT = re.compile(r"\b(hermanos|garcia|hernandez|martinez|gonzalez|lopez|rodriguez|ramirez|sanchez|torres|"
                     r"flores|rivera|morales|ortiz|cruz|reyes|gutierrez|mendoza|jimenez|vargas|castillo|"
                     r"latino|hispanic|mexican|el |la |los )", re.I)


def norm_key(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def phone(p) -> str:
    d = re.sub(r"\D", "", str(p or ""))
    if len(d) == 10:
        return "+1" + d
    if len(d) == 11 and d.startswith("1"):
        return "+" + d
    return ""


def domain(url: str) -> str:
    u = (url or "").strip().lower()
    u = re.sub(r"^https?://", "", u)
    u = re.sub(r"^www\.", "", u)
    return u.split("/")[0].split("?")[0]


def state_code(s: str) -> str:
    s = (s or "").strip()
    if len(s) == 2:
        return s.upper()
    return STATES.get(s.lower(), "")


def tz_for(st: str, tz: str) -> str:
    if tz:
        return tz
    if st in CENTRAL:
        return "America/Chicago"
    if st in MOUNTAIN:
        return "America/Denver" if st != "AZ" else "America/Phoenix"
    if st in PACIFIC:
        return "America/Los_Angeles"
    return "America/New_York" if st else ""


def niche(text: str) -> str:
    t = (text or "").lower()
    for key, pat in [
        ("paving", r"pav|asphalt|concrete|driveway|seal"),
        ("masonry", r"mason|brick|stucco|chimney"),
        ("excavation", r"excavat|grading|septic|wastewater|gravel|dirt work|demolition"),
        ("exterior", r"wash|pressure|gutter|siding|fenc|deck|window|glass|restoration|waterproof"),
        ("roofing", r"roof"),
        ("countertops", r"counter|granite|stone|marble|quartz|cabinet"),
        ("flooring", r"floor|tile"),
        ("cleaning", r"clean|maid|janitor"),
        ("landscaping", r"landscap|lawn|tree|hardscape|turf|irrigation"),
        ("trades", r"plumb|hvac|electric|heating|cooling|air condition"),
        ("painting", r"paint"),
        ("remodeling", r"remodel|renovat|contract|construct|builder|handyman|kitchen|bath|home improvement|carpent"),
    ]:
        if re.search(pat, t):
            return key
    return "outro"


def read_rows(path: Path):
    if path.suffix.lower() in (".xlsx", ".xlsm"):
        import openpyxl
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        ws = wb.worksheets[0]
        it = ws.iter_rows(values_only=True)
        head = [str(h or "").strip() for h in next(it)]
        for r in it:
            yield {head[i]: ("" if v is None else str(v)).strip() for i, v in enumerate(r) if i < len(head)}
    else:
        with open(path, encoding="utf-8-sig", newline="") as f:
            sample = f.read(4096)
            f.seek(0)
            delim = ";" if sample.split("\n")[0].count(";") > sample.split("\n")[0].count(",") else ","
            for r in csv.DictReader(f, delimiter=delim):
                yield {(k or "").strip(): (v or "").strip() for k, v in r.items()}


def pick(r: dict, *keys: str) -> str:
    for k in keys:
        v = r.get(k)
        if v and v.lower() not in ("nan", "none", "null"):
            return v
    return ""


def to_lead(r: dict, origem: str) -> dict | None:
    name = pick(r, "name", "Business Name", "company_name", "Empresa")
    tel = phone(pick(r, "phone", "Phone", "company_phone", "Telefone"))
    if not name or not tel:
        return None
    status = pick(r, "business_status").upper()
    if status and status != "OPERATIONAL":
        return None
    site = pick(r, "website", "Website", "Site")
    st = state_code(pick(r, "state_code", "State", "state", "Estado"))
    weak_flag = pick(r, "Weak Site?")
    return {
        "Empresa": name,
        "Contato": pick(r, "first_name", "First Name", "Salutation"),
        "Telefone": tel,
        "Email": pick(r, "email", "Email").lower(),
        "Site": site,
        "Instagram": pick(r, "company_instagram", "Instagram"),
        "Cidade": pick(r, "city", "City", "Cidade"),
        "Estado": st,
        "Nicho": niche(" ".join([pick(r, "category", "subtypes", "query"), name])),
        "Rating": pick(r, "rating", "Rating"),
        "Reviews": pick(r, "reviews", "Review Count"),
        "Fuso": tz_for(st, pick(r, "time_zone")),
        "_gen": pick(r, "website_generator"),
        "_gtm": pick(r, "website_has_gtm", "Has GTM"),
        "_px": pick(r, "website_has_fb_pixel", "Has FB Pixel"),
        "_weak": weak_flag,
        "Origem": origem,
    }


def merge(a: dict, b: dict) -> None:
    for k, v in b.items():
        if v and not a.get(k):
            a[k] = v
    if b["Origem"] not in a["Origem"].split("+"):
        a["Origem"] += "+" + b["Origem"]


def score(l: dict) -> tuple[int, str, str, str]:
    """(score 0-100, NotaSite, idioma provável, motivos)"""
    s, why = 30, []
    site = l["Site"]
    try:
        rev = int(float(l["Reviews"] or 0))
    except ValueError:
        rev = 0
    try:
        rating = float(l["Rating"] or 0)
    except ValueError:
        rating = 0.0

    if not site or NO_REAL_SITE.search(site):
        s += 40; nota = "0"; why.append("sem site próprio")
    elif l["_weak"].lower().startswith("yes") or WEAK_BUILDER.search(l["_gen"] or "") or WEAK_BUILDER.search(l["_weak"]):
        s += 20; nota = "3"; why.append("site fraco/builder")
    elif str(l["_gtm"]) in ("0", "False", "false", "") and str(l["_px"]) in ("0", "False", "false", ""):
        s += 8; nota = "5"; why.append("site sem rastreamento")
    else:
        nota = "7"

    if 5 <= rev <= 150:
        s += 15; why.append(f"{rev} reviews (ativo, pequeno)")
    elif rev > 400:
        s -= 15; why.append(f"{rev} reviews (grande)")
    elif rev == 0:
        s -= 5
    if rating >= 4.5:
        s += 5
    if l["Email"]:
        s += 5
    if l["Nicho"] == "outro":
        s -= 15; why.append("nicho fora do foco")
    if NOT_TARGET.search(l["Empresa"]):
        s -= 60; why.append("não é prestador de serviço")
    if CHAINS.search(l["Empresa"]):
        s -= 60; why.append("rede/franquia")

    lang = "en"
    blob = " ".join([l["Empresa"], l["Contato"]])
    if BR_HINT.search(blob):
        lang = "pt"; s += 10; why.append("nome BR")
    elif ES_HINT.search(blob):
        lang = "es"; s += 5; why.append("nome latino")
    return max(0, min(100, s)), nota, lang, ", ".join(why)


def main(argv: list[str]) -> None:
    files = [Path(a) for a in argv] or sorted({p for g in DEFAULT_GLOBS for p in DOWNLOADS.glob(g)})
    if not files:
        sys.exit("Nenhuma lista encontrada.")
    by_phone: dict[str, dict] = {}
    by_dom: dict[str, dict] = {}
    by_name: dict[str, dict] = {}
    uniq: list[dict] = []
    read = dropped = 0
    for f in files:
        origem = re.sub(r"[^a-z0-9]+", "-", f.stem.lower()).strip("-")[:40]
        n = 0
        for r in read_rows(f):
            read += 1
            l = to_lead(r, origem)
            if not l:
                dropped += 1
                continue
            dom = domain(l["Site"]) if l["Site"] and not NO_REAL_SITE.search(l["Site"]) else ""
            key_name = norm_key(l["Empresa"]) + l["Estado"]
            ex = by_phone.get(l["Telefone"]) or (dom and by_dom.get(dom)) or by_name.get(key_name)
            if ex:
                merge(ex, l)
            else:
                uniq.append(l)
                n += 1
            target = ex or l
            by_phone.setdefault(l["Telefone"], target)
            if dom:
                by_dom.setdefault(dom, target)
            by_name.setdefault(key_name, target)
        print(f"  {f.name}: {n} empresas novas")

    today = date.today().isoformat()
    leads = []
    for i, l in enumerate(uniq, 1):
        sc, nota, lang, why = score(l)
        if sc <= 0:
            continue
        leads.append({
            **{k: l.get(k, "") for k in FIELDS},
            "ID": f"rmk-{i:05d}", "NotaSite": nota, "Score": str(sc), "Idioma": lang, "Motivo": why,
            "ETAPA": "base", "WhatsApp": "?", "Tentativas": "0", "Valor": "400", "Criado": today,
        })
    leads.sort(key=lambda x: -int(x["Score"]))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(leads)

    sc = [int(l["Score"]) for l in leads]
    print(f"\nLinhas lidas: {read} · descartadas (sem nome/telefone ou fechadas): {dropped}")
    print(f"Empresas únicas: {len(leads)}  →  {OUT}")
    print(f"Score ≥70: {sum(s >= 70 for s in sc)} · 50–69: {sum(50 <= s < 70 for s in sc)} · <50: {sum(s < 50 for s in sc)}")
    print(f"Sem site próprio: {sum(l['NotaSite'] == '0' for l in leads)} · com email: {sum(bool(l['Email']) for l in leads)}")
    print("Nichos:", ", ".join(f"{k} {v}" for k, v in Counter(l["Nicho"] for l in leads).most_common()))
    print("Estados:", ", ".join(f"{k} {v}" for k, v in Counter(l["Estado"] for l in leads).most_common(10)))
    print("Idioma provável:", ", ".join(f"{k} {v}" for k, v in Counter(l["Idioma"] for l in leads).most_common()))


if __name__ == "__main__":
    main(sys.argv[1:])
