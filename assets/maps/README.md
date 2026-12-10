# Maps

## `spain-provinces.svg` — Spain by province

The map behind the Cadastre API page's one-field address finder (`apis/cadastre.html`, `js/cadastre-quick.js`):
it centres on the province a postal code or a name points at.

| | |
|---|---|
| **Source** | [Natural Earth](https://www.naturalearthdata.com/), *Admin 1 – States, Provinces*, 1:10m (`ne_10m_admin_1_states_provinces.geojson`, version 5.2.0-pre of the [natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) repository, downloaded 2026-12-10; SHA-256 `22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5`, 40.7 MB) |
| **Licence** | **Public domain** — [Natural Earth's terms of use](https://www.naturalearthdata.com/about/terms-of-use/): free to use in any way, no permission needed. Credited anyway, on the page beside the cadastres' own sources. |
| **Size** | 58 KB, 52 paths, `viewBox="0 0 1024 789"` |

### What is in it

- One `<path>` per province and autonomous city: `id="es-<INE code>"`, `data-ine` (the INE's two digits —
  the same codes the Cadastre API calls `region_code`, and the first two digits of a postal code),
  `data-iso` (ISO 3166-2) and `data-name` (the INE's official name, both where a province has two).
- `id="es-insets"`: the frames of the insets. As is customary, the **Canary Islands** sit in a box in
  the sea at the bottom right (at four fifths of the mainland's scale), and **Ceuta** and **Melilla**
  each in a small box at the bottom left, enlarged so they can be seen.
- Nothing else: no styles, no scripts, no links, no fonts, no references outside the file. The page
  colours it from its own stylesheet (`css/cadastre-quick.css`), and its script reads only each path's
  `id`, `data-*` and `d` — it never inserts the file's markup as it is.

### How it was made

`scripts/build-spain-map.py` reads the GeoJSON — only coordinates and each feature's `iso_3166_2` code;
every name, id and element of the output is written by the script — and:

1. keeps Spain's 52 features (`iso_a2 = ES`) and gives each its INE code and official name;
2. projects them with a Lambert conformal conic (standard parallels 37° and 43°, central meridian 3.5° W;
   the Canaries on 15.5° W) and fits the mainland and the Balearics to 1,000 units wide;
3. moves the Canary Islands, Ceuta and Melilla into their insets;
4. simplifies every ring with Douglas–Peucker (0.8 units), drops islets under 6 square units (never a
   province's largest piece) and writes one decimal.

To make it again, download the GeoJSON into an empty folder of its own and run, from `showcase/`:

```bash
python3 -I scripts/build-spain-map.py /path/to/ne_10m_admin_1_states_provinces.geojson assets/maps/spain-provinces.svg
```

The borders are Natural Earth's at 1:10m, simplified: right for a picture of where a province is,
never for measuring or for telling one municipality from another.

## `municipalities/es-<INE>.svg` — each province's municipalities

When the finder marks a province it fetches that province's file — never before, never another — and draws its
municipalities over it, in the very same frame: the town found (or the towns a postal code covers) in full, the
rest as thin lines, and the map zooms closer.

| | |
|---|---|
| **Source** | [es-atlas](https://github.com/martgnz/es-atlas) 0.6.0, `es/municipalities.json` (TopoJSON, built from the Instituto Geográfico Nacional's *Equipamiento Geográfico de Referencia Nacional*; downloaded from `https://unpkg.com/es-atlas@0.6.0/es/municipalities.json` on 2026-12-10; SHA-256 `5fbb353b1b8ef145d2c39d59bb93d9ac473b83fff299aec791c0b812a9924b1e`, 1.8 MB) |
| **Licence** | The data: **CC BY 4.0**, © [Instituto Geográfico Nacional](https://www.ign.es/) ([its terms](http://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf)) — credited on the page, under the hero and on the map itself. es-atlas's own code is MIT; none of it is used here. |
| **Size** | 52 files, 1.6 MB in all, 66 KB at most (Burgos); 8,131 municipalities |

### What is in it

- One `<path>` per municipality: `id="m-<INE code>"` and `data-ine` (the INE's five digits — the
  `municipality_code` the Cadastre API answers with). No names, no other property.
- The `viewBox` of `spain-provinces.svg`: a file lies on the provinces' map as it is, Canary Islands included,
  in their inset. Ceuta and Melilla have a file each, of one municipality.
- The joint lands (`53…`) and the shared territories (`54…`) belong to no province and are left out.

### How it was made

The same script, given the TopoJSON as well — the provinces' file comes out byte for byte as before:

```bash
python3 -I scripts/build-spain-map.py /path/to/ne_10m_admin_1_states_provinces.geojson assets/maps/spain-provinces.svg \
    /path/to/municipalities.json assets/maps/municipalities
```

It reads only the arcs and each geometry's id, projects with each province's own placement (Lambert, insets),
simplifies each shared border ONCE (Douglas–Peucker, 0.06 units) so neighbours keep meeting exactly, drops
islets under 0.02 square units and writes one decimal.

The provinces' borders are Natural Earth's and the municipalities' are the IGN's: at a province's edge the two
may part by a hair. Right for showing where a town is; never for measuring.
