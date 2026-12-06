# gowthamnh.com

Personal academic website of Gowtham Nimmal Haribabu. Plain-text content, a
~150-line Python build script, and GitHub Pages hosting.

```
content/            ← everything you edit
  site.yml          name, bio, links, selected papers, navigation
  news.yml          home-page news (newest first)
  publications.yml  all papers; `areas` links them to research sections
  research/*.md     one file per research area (front matter + Markdown)
  contributions.yml talks and posters
  teaching.yml      courses
  projects.yml      projects and research grants
  cv.yml            positions, education, awards
templates/          Jinja2 page templates
static/             CSS, JS (grain map), images, cv.pdf
build.py            builds everything into _site/
```

## Edit and preview

```bash
pip install -r requirements.txt
python build.py --serve      # http://localhost:8000
```

Common edits:

- **Add news:** add an entry at the top of `content/news.yml`.
- **Add a paper:** add an entry to `content/publications.yml` with a new `id`.
  Put its id in `selected` in `site.yml` to feature it on the home page.
- **Add a research area:** create `content/research/5-name.md` with `key`,
  `title`, `lede`; tag papers with that `key` under `areas`.
- **CV PDF:** drop it at `static/cv.pdf`.
- **Portrait:** not used by default; the visuals are the atom lattice (home)
  and the grain map (research page).
- **Add a project or grant:** `content/projects.yml` (`grants` and `projects` lists).
- **Hide or show home-page sections:** in `content/site.yml`, set
  `show_across_scales` or `show_three_views` to `true` or `false`. The sections
  stay in the code either way.

## Interactive bits

- `static/js/hero.js`: the home-page background slideshow. Four interactive
  scenes (Atoms, Grains, Texture, Graph) crossfade every 9 s (`DWELL`), wait
  while someone is using the pointer, and can be paused. Each scene is a small
  function (`Atoms`, `Grains`, `Texture`, `Graph`) with `build`, `enter` and
  `frame`; add one there and a matching tab and canvas in
  `templates/index.html`. Colours come from `--hero-bg`, `--lattice-*` and
  `--marker` in `style.css`, one set per theme.
- `static/js/grains.js`: EBSD-style grain map on the research page.
- `static/js/micro.js`: the two home-page figures ("Across scales": rolling
  mill, 3D grain cube and crystal lattice; "One microstructure, three
  representations": grain map, oriented unit cells and grain graph, linked on
  hover) and the faint art behind inner page titles. Pick each page's art with
  `data-art="graph|cubes|grains|lattice"` in its template.
- `static/js/site.js`: light/dark toggle (remembers the choice, otherwise
  follows the system setting) and the More menu.

All animations stop when idle or off-screen, and respect the
"reduce motion" accessibility setting.

## Old links

`build.py` writes redirect pages for the old Google Sites addresses
(`/home`, `/more/awards`, `/more/news-and-events`, `/research/genai-for-psp`, …),
so existing links and search results land on the new pages.

Push to `main` and the GitHub Action rebuilds and deploys in about a minute.

## First-time setup

1. Create a public repo, e.g. `nhgowtham/nhgowtham.github.io` (serves at
   `https://nhgowtham.github.io`), and push this folder to `main`.
2. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Wait for the "Build and deploy" action to go green.

## Moving www.gowthamnh.com from Google Sites

1. In repo **Settings → Pages → Custom domain**, enter `www.gowthamnh.com`.
2. At your domain registrar (Squarespace Domains → DNS settings):
   - Remove the Google Sites records for `www` (a CNAME to `ghs.googlehosted.com`).
   - Add `CNAME  www  →  nhgowtham.github.io`
   - For the bare domain `gowthamnh.com`, add four `A` records for `@`:
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
3. Back in Pages settings, tick **Enforce HTTPS** once the certificate is issued.
4. Unpublish the Google Site only after the new one is live.
5. In Google Search Console (already set up for this domain), submit
   `https://www.gowthamnh.com/sitemap.xml`.


## Check before going live

- Dates marked `TODO` in `content/cv.yml` (Ph.D. and B.Tech. years) and the
  project periods in `content/projects.yml` were estimated; please confirm.
- Add `static/cv.pdf`. Until it exists, CV download links are hidden.
