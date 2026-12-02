# PC Arcade

Browser games for desktop/laptop with keyboard and mouse. Phones and tablets are blocked.

- `index.html` — game library page
- `shared/pc-gate.js` — blocks phones/tablets; asks for a bigger window under 1024×600
- `shared/site.css` — shared styles
- `games/ember-arena/` — top-down arena shooter (WASD, mouse aim, click to shoot, Space/right-click to dodge roll, Esc to pause)

## Run locally

    python3 -m http.server 8000

Then open http://localhost:8000 on your computer.

## Add a game

1. Make `games/<name>/index.html` and include `<script src="../../shared/pc-gate.js"></script>` in `<head>`.
2. Add a card for it in `index.html`.

## Publish

`.github/workflows/pages.yml` deploys the site to GitHub Pages on pushes to `main`.
Turn it on once in the repo: Settings → Pages → Source: **GitHub Actions**.
