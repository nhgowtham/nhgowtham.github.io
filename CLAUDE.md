# Notes for coding agents

- Content lives only in `content/`. Prefer editing YAML/Markdown there over templates.
- Keep `news.yml`, `talks.yml` newest first. Publication ids: `P#` preprint,
  `J#` journal, `B#` chapter; never reuse an id.
- The owner's name variants to bold are listed under `me` in `site.yml`.
- Build with `python build.py`; it must finish without errors before committing.
- Design rules: one loud element (the grain map on the home page). No all-caps
  labels, no card grids, no new fonts or colours outside the variables at the top of
  `static/css/style.css`. Sentence case everywhere.
- Links in templates are relative and prefixed with `{{ root }}`.
