# Landmarks

Recognisable buildings from all over Spain, drawn from the official cadastres' own shapes, for any demo
page. Read them with `js/landmarks.js` (`index`, `get`, `mount`); `apis/landmarks.html` shows them all.

## What a file holds

`index.json` lists every landmark: its id, name, place, cadastre, `location` and whether it carries a layout.
Each `<id>.json` holds the two answers the Cadastre API's **shapes routes** give a client (design §10.9), in
the service's exact shape — so whatever reads these files reads the API too:

| Key | Route it stands for |
|---|---|
| `building` | `GET /api/cadastre/v1/shapes/building/{cadastre}/{cadastral_reference}` |
| `surroundings` | `GET /api/cadastre/v1/shapes/surroundings/{cadastre}/{cadastral_reference}` (100 m) |

GeoJSON, WGS 84, longitude first, 7 decimals; exterior rings counter-clockwise; every layer names its
`source`, and `sources` carries the attribution each source requires — show it wherever a landmark is drawn.

## Where it comes from

- **Outsides and neighbours**: each cadastre's INSPIRE buildings (DGC, Álava, Gipuzkoa, Navarra) or
  Bizkaia's own cartography, as loaded on the maintainer's machine.
- **Units per floor** (`layout`): the Dirección General del Catastro's 3D viewer for its parcels; Bizkaia's
  `Elemento` layer for Bilbao.
- Uses are the API's vocabulary (`PieceUse`): what it has no word for — hospitality, shows, health — is `other`.

## Rules

- **Public, recognisable buildings only.** A building whose layout holds homes carries no `layout`: it is
  drawn by its outside, as no unit of someone's home is ever drawn. Units carry no door and no reference.
- **Nothing is drawn that the data does not carry** (the 3D view's rule). Heights are floors × 3 m — the
  drawing's assumption, said on screen.
- Real geometry is published here by the maintainer's decision (2026-12-09): standardised into the API's
  shape, it is already a derived work. Attribution is still shown.
- Generated files: change the generator, not the JSON. The scripts live outside the repo with the data
  they read; ask the maintainer before regenerating.
