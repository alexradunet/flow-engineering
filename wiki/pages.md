# The site is the folder docs

The site at https://alexradunet.github.io/mage-engineering/ is published by GitHub Pages from the branch `main`, folder `/docs`. It has no build step and no dependency.

- `docs/index.html` is the presentation page. It is one hand-written file with inline CSS and SVG. It loads no script and no font.
- `docs/_config.yml` sets the title and the theme `minima`. Jekyll renders each Markdown page that has a front matter block: `docs/mage.md` and `docs/getting-started.md`.
- `docs/research/` is excluded from the site. It is read in the repository.
- Jekyll does not draw Mermaid. On the site, the diagram of `docs/mage.md` shows as code. On GitHub it is drawn.
- A link inside `docs/mage.md` must not leave the folder `docs` with `../`: on the site, `docs` is the root. Use a full GitHub URL.

To publish by hand: repository settings, Pages, source "Deploy from a branch", branch `main`, folder `/docs`. Or: `gh api -X POST repos/alexradunet/mage-engineering/pages -f "source[branch]=main" -f "source[path]=/docs"`.

Change `docs/index.html` in the same commit as the behavior that it describes.
