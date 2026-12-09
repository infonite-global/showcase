# Third-party assets, served from this repo

The Showcase loads nothing from a CDN. Its pages used to pull Tailwind from `cdn.tailwindcss.com`,
Font Awesome and highlight.js from `cdnjs.cloudflare.com` and Twemoji from `cdn.jsdelivr.net`. On
2026-11-28 a Colombian ISP resolver refused `cdn.tailwindcss.com` and every page rendered unstyled
for anyone behind it. Each library now lives here, copied unmodified from its official release. The
version is in the directory name, so an upgrade is a new directory and every URL changes with it,
with no `?v=` to bump.

| Directory | Source | What is copied |
|---|---|---|
| `fontawesome-free-6.4.0/` | npm `@fortawesome/fontawesome-free@6.4.0` | `css/all.min.css`, `webfonts/` (all eight files), `LICENSE.txt` |
| `highlight.js-11.9.0/` | npm `@highlightjs/cdn-assets@11.9.0` | `highlight.min.js`, `styles/atom-one-dark.min.css`, `LICENSE` |
| `three-0.170.0/` | npm `three@0.170.0` | `three.module.min.js` (the package's `build/three.module.min.js`, kept at the top: this repo ignores every `build/` directory) and, under `examples/jsm/` as in the package, `controls/OrbitControls.js`, `renderers/CSS2DRenderer.js`, `utils/BufferGeometryUtils.js`, `LICENSE` |
| `twemoji-14.0.2/` | GitHub release `twitter/twemoji` v14.0.2 (the npm package ships no SVGs) | `svg/`: the 258 country flags (`1f1xx-1f1xx.svg`) and the horse (`1f3c7.svg`), `LICENSE-GRAPHICS` |

The files were checked byte for byte against what the CDNs served at the versions the pages used:

```
1edb1725a9ea8ca4dcf2f5508cee183218aa1685e47c1b23056717f754f58ebf  fontawesome-free-6.4.0/css/all.min.css
837a6fa5b0c736b52bbde2b2b6190f305da3fc9ed41681db5321507057b5c846  highlight.js-11.9.0/highlight.min.js
4237ffca7ce6aadb438c457e0a675b125c534bbdda5b87f41f3a1495603bcc9b  highlight.js-11.9.0/styles/atom-one-dark.min.css
```

**three.js** was never on a CDN here: it came in on 2026-12-08, straight from the npm package, for the
Cadastre page's building (`js/cadastre-building.js`). The page's import map names it (`three`,
`three/addons/`), so the three add-ons keep the package's own paths and their `from 'three'` resolves.

```
08fd7545d13d2c7fb65ab691530a802dafefd638596501854f267d0fb13c39e7  three-0.170.0/three.module.min.js
80efaadea4f8a636a65fb0bd08bfef62f3d93a0bb94e2e7500f23176c5c07f4e  three-0.170.0/examples/jsm/controls/OrbitControls.js
7de0bb70e3c1d6da58416353ed7140a7a7743ece99d73b56eb62bc2dd79bfed5  three-0.170.0/examples/jsm/renderers/CSS2DRenderer.js
c25b7930e570e9ec56173cd3b866ec8d2e10016630db3937efb439daf1cedbf6  three-0.170.0/examples/jsm/utils/BufferGeometryUtils.js
```

**Why every flag.** `flagUrl` in `js/financial-rider-entities.js`, `js/results-kit.js` and
`js/session-ending.js` draws a flag for whatever country a response carries (an engine's market, a
nationality, an address), so the set cannot be known in advance. A code with no flag is a 404, as
it was on the CDN.

**Tailwind is not here.** It is built from the pages into `css/tailwind.css`. See
`tailwind.config.js` and `scripts/build-tailwind.sh`.

Licences: Font Awesome Free (icons CC BY 4.0, fonts SIL OFL 1.1, code MIT), highlight.js (BSD-3-Clause),
Twemoji graphics (CC BY 4.0), three.js (MIT).
