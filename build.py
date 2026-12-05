#!/usr/bin/env python3
"""Build the static site from content/ + templates/ into _site/.

    pip install jinja2 pyyaml markdown
    python build.py            # build into _site/
    python build.py --serve    # build, then serve on http://localhost:8000
"""
from __future__ import annotations

import datetime as dt
import html
import re
import shutil
import sys
from pathlib import Path

import markdown as md
import yaml
from jinja2 import Environment, FileSystemLoader, select_autoescape
from markupsafe import Markup

ROOT = Path(__file__).parent
CONTENT = ROOT / "content"
OUT = ROOT / "_site"

TYPE_LABELS = {"preprint": "Preprints", "journal": "Journal articles", "chapter": "Book chapters"}
# Old Google Sites addresses -> new pages, so existing links keep working.
REDIRECTS = {
    "home/": "",
    "more/": "cv/",
    "more/contributions/": "contributions/",
    "more/awards/": "awards/",
    "more/news-and-events/": "news/",
    "more/cv/": "cv/",
    "research/biomechanics/": "research/#mech",
    "research/additive-manufacturing/": "research/#am",
    "research/genai-for-psp/": "research/#genai",
    "research/other-areas/": "research/#other",
}

AREA_LABELS = {
    "genai": "Generative PSP",
    "mech": "Mechanics",
    "am": "Additive manufacturing",
    "sdl": "Self-driving labs",
    "other": "Residual stress",
}


def load(name: str):
    return yaml.safe_load((CONTENT / name).read_text(encoding="utf-8"))


def markdown(text: str, inline: bool = False) -> Markup:
    out = md.markdown(text or "", extensions=["smarty"])
    if inline:
        out = re.sub(r"^<p>(.*)</p>$", r"\1", out.strip(), flags=re.S)
    return Markup(out)


def front_matter(path: Path):
    raw = path.read_text(encoding="utf-8")
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", raw, flags=re.S)
    meta, body = (yaml.safe_load(m.group(1)), m.group(2)) if m else ({}, raw)
    meta["body"] = markdown(body)
    return meta


def build():
    site = load("site.yml")
    pubs = load("publications.yml")
    news = load("news.yml")
    talks = load("contributions.yml")
    projects = load("projects.yml")
    teaching = load("teaching.yml")
    cv = load("cv.yml")
    research = [front_matter(p) for p in sorted((CONTENT / "research").glob("*.md"))]

    if site.get("cv_pdf") and not (ROOT / site["cv_pdf"]).exists():
        print(f"note: {site['cv_pdf']} not found, CV download links hidden")
        site["cv_pdf"] = ""

    me = site.get("me", [])

    def authors(text: str) -> Markup:
        out = html.escape(text)
        for name in me:
            out = out.replace(html.escape(name), f"<strong>{html.escape(name)}</strong>")
        return Markup(out)

    for p in pubs:
        p["link"] = p.get("url") or (f"https://doi.org/{p['doi']}" if p.get("doi") else p.get("arxiv"))
    by_id = {p["id"]: p for p in pubs}
    for r in research:
        r["pubs"] = [p for p in pubs if r["key"] in p.get("areas", [])]

    years = sorted({p["year"] for p in pubs}, reverse=True)
    pubs_by_year = [(y, [p for p in pubs if p["year"] == y]) for y in years]
    counts = {t: sum(p["type"] == t for p in pubs) for t in TYPE_LABELS}

    for n in news:
        d = n["date"] if isinstance(n["date"], dt.date) else dt.date.fromisoformat(str(n["date"]))
        n["date_obj"] = d
    news_years = sorted({n["date_obj"].year for n in news}, reverse=True)
    news_by_year = [(y, [n for n in news if n["date_obj"].year == y]) for y in news_years]

    env = Environment(
        loader=FileSystemLoader(ROOT / "templates"),
        autoescape=select_autoescape(["html"]),
        trim_blocks=True,
        lstrip_blocks=True,
    )
    env.filters["md"] = markdown
    env.filters["mdi"] = lambda t: markdown(t, inline=True)
    env.filters["authors"] = authors
    env.filters["month"] = lambda s: dt.datetime.strptime(str(s), "%Y-%m").strftime("%b %Y")
    env.filters["day"] = lambda d: f"{d.day} {d:%b %Y}"  # portable: %-d fails on Windows
    env.filters["daymonth"] = lambda d: f"{d.day} {d:%B}"

    common = dict(
        site=site,
        year=dt.date.today().year,
        type_labels=TYPE_LABELS,
        area_labels=AREA_LABELS,
        built=dt.date.today().isoformat(),
    )

    pages = {
        "index.html": ("index.html", dict(
            page="home", news=news[:6], selected=[by_id[i] for i in site.get("selected", []) if i in by_id],
            n_pubs=len(pubs))),
        "research/index.html": ("research.html", dict(page="research", title="Research", research=research)),
        "publications/index.html": ("publications.html", dict(
            page="publications", title="Publications", pubs_by_year=pubs_by_year, counts=counts, total=len(pubs))),
        "teaching/index.html": ("teaching.html", dict(page="teaching", title="Teaching", teaching=teaching)),
        "projects/index.html": ("projects.html", dict(page="projects", title="Projects", projects=projects)),
        "contributions/index.html": ("contributions.html", dict(page="contributions", title="Contributions", talks=talks)),
        "awards/index.html": ("awards.html", dict(page="awards", title="Awards", cv=cv)),
        "news/index.html": ("news.html", dict(page="news", title="News and events", news_by_year=news_by_year)),
        "cv/index.html": ("cv.html", dict(
            page="cv", title="CV", cv=cv, n_pubs=len(pubs),
            n_talks=len(talks["oral"]), n_posters=len(talks["poster"]))),
        "404.html": ("404.html", dict(page="404", title="Page not found")),
    }

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    shutil.copytree(ROOT / "static", OUT / "static")

    for dest, (tpl, ctx) in pages.items():
        depth = dest.count("/")
        # The 404 page is served from any depth, so it links from the site root.
        root = "/" if dest == "404.html" else "../" * depth
        ctx = {**common, **ctx, "root": root, "path": dest.replace("index.html", "")}
        out = OUT / dest
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(env.get_template(tpl).render(**ctx), encoding="utf-8")

    for old, new in REDIRECTS.items():
        target = "../" * old.count("/") + new
        absolute = site["url"].rstrip("/") + "/" + new
        f = OUT / old / "index.html"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(
            f'<!DOCTYPE html><meta charset="utf-8"><title>Moved</title>'
            f'<link rel="canonical" href="{absolute}"><meta http-equiv="refresh" content="0; url={target}">'
            f'<p>This page moved to <a href="{target}">{absolute}</a>.</p>'
        )

    (OUT / ".nojekyll").write_text("")
    urls = [site["url"].rstrip("/") + "/" + d.replace("index.html", "") for d in pages if d != "404.html"]
    (OUT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"  <url><loc>{u}</loc></url>\n" for u in urls)
        + "</urlset>\n"
    )
    (OUT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {site['url'].rstrip('/')}/sitemap.xml\n")
    print(f"Built {len(pages)} pages into {OUT.relative_to(ROOT)}/")


if __name__ == "__main__":
    build()
    if "--serve" in sys.argv:
        import functools
        import http.server

        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(OUT))
        print("Serving on http://localhost:8000")
        http.server.ThreadingHTTPServer(("", 8000), handler).serve_forever()
