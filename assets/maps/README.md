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
