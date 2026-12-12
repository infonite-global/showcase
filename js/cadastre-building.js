/**
 * cadastre-building.js
 * The building behind the Cadastre API page's hero (apis/cadastre.html, `#cadb`), in 3D: Madrid's Edificio
 * Capitol from the showcase's landmarks (data/landmarks/capitol.json, the shapes routes' answer as a static
 * file) until an answer is about another — the sandbox's invented building (ADIBIDE KALEA 7, Donostia) for a
 * sandbox list, the building the API draws for a property read. Units take the colour of their use, from
 * the one palette every 3D view shares (js/use-colours.js); the property chosen takes the accent.
 *
 * Two readings of the same scene:
 * - the hero (the default): the building alone, turning slowly, with the property the page's search
 *   read lit in it. No controls: a first look must not weigh on the page.
 * - in the window's corner: a property is read further down the page, where the hero is out of sight, so
 *   the building follows it there as a small window — the same stage, moved — until the hero is back in
 *   view or the reader hides it. A click on it expands it.
 * - expanded (`expand`, the hero's button or a property's «See it in the building»): it fills the
 *   window — the screen, where the browser allows it — and everything shows: the compass at true
 *   north, the real sun for a day and a minute, the floors apart or opened around the cursor, what is
 *   below ground, and the building's properties to pick from.
 *
 * ONE RULE (maintainer, 2026-12-09): THIS VIEW NEVER DRAWS A SHAPE IT DOES NOT KNOW. Not a building's
 * outside, and not where a property sits on its floor. It once drew a «schematic» block for any real
 * address — a slab sized by surfaces — and it looked nothing like the building; it is gone. So there
 * are two ways to draw, and a building this page holds no shape for is not drawn at all:
 * - UNITS KNOWN: each property is its own outline on its floor, lit whole when it is chosen — a building
 *   whose answer carries a `layout`.
 * - ONLY THE OUTSIDE KNOWN: the building's parts, floor by floor, and its neighbours; a property marks its
 *   whole FLOOR as a band — never drawn as a unit.
 * Where the shapes come from: a property the page READS asks the shapes routes for its building
 * (GET /shapes/building/… and /shapes/surroundings/…, `shapesOf`), through the page's own caller, and the
 * answer is drawn (`sceneOf`). Before any read, the hero shows `INVENTED`: the sandbox's building DRAWN BY
 * HAND, which asks nothing at page load. A building the API draws no shape for (404, 409, 503) lights nothing.
 *
 * The page tells it what its answer is about with a `cadastre:property` event — `detail.reference`
 * (the property read), `detail.property` (its answer), `detail.candidates` (the list it was picked
 * from) — and asks through `window.InfoniteBuilding` — `has(reference)`, `open(reference)`.
 *
 * three.js comes from the page's import map. If it does not load, or the browser has no WebGL, the
 * hero stays as it is drawn in the page: its words over the ground, and no button to expand.
 *
 * Styles: css/cadastre-building.css (class prefix `cadb-`).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { USE_ORDER, useKey, useOf, cssOf } from './use-colours.js';

// ---------------------------------------------------------------- the sandbox's building, drawn by hand

const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const unit = (id, line, use, surface, floorName, level, pieces) => ({ id, line, use, surface, floorName, level, pieces: pieces.map(([what, m, where]) => ({ use: what, surface: m, where })) });
/** Metres, x east and y north, the building's middle at the origin; heights in metres over the street. */
const INVENTED = {
    key: 'invented', stamp: '',
    title: 'Adibide Kalea 7',
    place: '20001 Donostia/San Sebastián',
    badge: ['Invented', "the sandbox's building"],
    caption: ["the sandbox's invented building", "The sandbox's one building: invented, nobody lives there. A sandbox application's answers are about it."],
    corner: "In the sandbox's building",
    shared: 'shared',
    note: "Drawn by hand where the sandbox's data puts each property and each of its pieces. Nothing here is real: neither the building nor its neighbours. Picking here calls nothing.",
    /** Where the sun is reckoned for: Donostia's. The building is invented; the city's sky is not. */
    geo: { lat: 43.3128, lon: -1.975, convergence: 0, where: 'Donostia' },
    floor: 3,
    levels: {
        '-1': { name: 'Basement 1', base: -3, height: 3 }, 0: { name: 'Ground floor', base: 0, height: 3.6 },
        1: { name: 'Floor 1', base: 3.6, height: 3 }, 2: { name: 'Floor 2', base: 6.6, height: 3 }, 3: { name: 'Attic', base: 9.6, height: 2.4 },
    },
    units: [
        unit('0699999901A', 'Staircase 1 · Floor 1 · Door A', 'dwelling', 115.25, 'Floor 1', 1, [['home', 84.3, 'Floor 1'], ['storage room', 6.2, 'Attic'], ['garage space', 24.75, 'Basement 1']]),
        unit('0699999902B', 'Staircase 1 · Floor 1 · Door B', 'dwelling', 76.5, 'Floor 1', 1, [['home', 71.1, 'Floor 1'], ['storage room', 5.4, 'Attic']]),
        unit('0699999903C', 'Staircase 1 · Floor 2 · Door A', 'dwelling', 109.05, 'Floor 2', 2, [['home', 84.3, 'Floor 2'], ['garage space', 24.75, 'Basement 1']]),
        unit('0699999904D', 'Staircase 1 · Floor 2 · Door B', 'dwelling', 71.1, 'Floor 2', 2, [['home', 71.1, 'Floor 2']]),
        unit('0699999907G', 'Staircase 2 · Floor 1 · Left', 'dwelling', 92.4, 'Floor 1', 1, [['home', 92.4, 'Floor 1']]),
        unit('0699999908H', 'Staircase 2 · Penthouse', 'dwelling', 68.9, 'Penthouse', 2, [['home', 68.9, 'Penthouse']]),
        unit('0699999905E', 'Ground floor', 'commercial', 120, 'Ground floor', 0, [['shop', 120, 'Ground floor']]),
        unit('0699999906F', 'Basement 1', 'garage', 12.5, 'Basement 1', -1, [['garage space', 12.5, 'Basement 1']]),
    ],
    /** One slab per floor and property (or shared part): [level, the property or null, its outline]. */
    slabs: [
        // the garage, under the whole footprint: three spaces of properties, the ramp and the lanes shared
        [-1, '0699999906F', rect(-14, -11.5, -6, -1)], [-1, '0699999901A', rect(-11.5, -6.5, -6, -1)], [-1, '0699999903C', rect(-6.5, -1.5, -6, -1)],
        [-1, null, rect(-1.5, 15, -6, -1)], [-1, null, rect(-14, 15, -1, 6)],
        // the ground floor: the portal and staircase 1's core; the shop under staircase 2
        [0, null, rect(-14, 4, -6, 6)], [0, '0699999905E', rect(4, 15, -6, 5)], [0, null, rect(4, 15, 5, 6)],
        // staircase 1: two homes a floor, its core and landing between them
        [1, '0699999901A', rect(-14, -6, -6, 6)], [1, null, rect(-6, -3, -6, 6)], [1, '0699999902B', rect(-3, 4, -6, 6)],
        [2, '0699999903C', rect(-14, -6, -6, 6)], [2, null, rect(-6, -3, -6, 6)], [2, '0699999904D', rect(-3, 4, -6, 6)],
        // staircase 2: one home on the first floor, the penthouse set back with its terrace around it
        [1, '0699999907G', rect(4, 12, -6, 6)], [1, null, rect(12, 15, -6, 6)],
        [2, '0699999908H', rect(5, 12, -4, 5)], [2, null, rect(12, 15, 1, 6)],
        // under the roof of staircase 1: two storage rooms, the rest shared
        [3, '0699999901A', rect(-13.5, -11, 2.5, 5.5)], [3, '0699999902B', rect(-11, -8.5, 2.5, 5.5)],
        [3, null, rect(-8.5, 3.5, 2.5, 5.5)], [3, null, rect(-13.5, 3.5, -5.5, 2.5)],
    ],
    /** The blocks around it, as invented as the building: [x0, x1, y0, y1, floors]. */
    neighbours: [
        [-40, -14.2, -6, 8, 5], [15.2, 32, -6, 9, 6], [32, 52, -6, 7, 4], [-46, -12, -36, -20, 7],
        [-10, 18, -34, -20, 5], [20, 50, -36, -20, 3], [-30, 2, 22, 34, 6], [6, 36, 24, 36, 4],
    ],
};

/** The hero's building when no answer is about another: the Capitol once its file is read, the sandbox's until then. */
let HOME = null;
const home = () => HOME || INVENTED;
const listOf = (value) => (Array.isArray(value) ? value : []);
const upper = (reference) => String(reference || '').toUpperCase();

// ---------------------------------------------------------------- a building the API answers for

/** Metres a floor when the answer measures no height: the drawing's assumption, and said so in its note. */
const FLOOR_M = 3;
const BELOW_M = 3;
const words = (text) => String(text || '').replace(/-/g, ' ');
const polygonsOf = (geometry) => (geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.type === 'MultiPolygon' ? geometry.coordinates : []);

/**
 * The shapes routes' two answers (GET /shapes/building/… and /shapes/surroundings/…, design §10) as a scene of
 * this view: longitude/latitude to metres east and north of the building's `location`, one slab per floor and
 * unit. With a `layout`, each unit is its own outline on its floor (UNITS KNOWN). Without one, the building's
 * parts stand floor by floor and a property marks its whole floor (`bands`: ONLY THE OUTSIDE KNOWN) — never a
 * unit's outline the answer does not carry. A HOUSE OF A ROW (`row`: its unit names a `house`) marks nothing
 * there: every house of the row stands on the ground floor, so its floor would be the whole row, and which of
 * the parts drawn is that house the answer does not say.
 */
/** What the expanded view says of a building drawn by its outside only: what a property lights there, and what lights nothing. */
function outside(units) {
    const rows = units.filter(u => u.row).length;
    if (!rows) return 'The cadastre gives this building\'s outside, not where each property sits on its floor: a property lights its whole floor, and no unit is drawn.';
    return 'The cadastre gives this building\'s outside, not where each property sits in it: no unit is drawn. '
        + `A house of the row lights nothing — which of the houses drawn it is, the drawing does not say${rows < units.length ? '; any other property lights its whole floor' : ''}.`;
}

function sceneOf(answer, around) {
    const [lon0, lat0] = answer.location.coordinates;
    const kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110540;
    const local = ([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * ky];
    const ring = (polygon) => ({ outer: polygon[0].map(local), holes: polygon.slice(1).map(hole => hole.map(local)) });
    const parts = listOf(answer.shape?.parts);
    // a floor's height: the answer's own height of its tallest part over its floors, when it gives one
    const tallest = [...parts].sort((a, b) => (b.floors_above_ground || 0) - (a.floors_above_ground || 0))[0];
    const roof = listOf(tallest?.heights).find(h => h.reference === 'general-roof') || listOf(tallest?.heights).find(h => h.reference === 'top');
    const measured = roof && tallest.floors_above_ground ? Number(roof.value) / tallest.floors_above_ground : NaN;
    const storey = Number.isFinite(measured) && measured > 2.2 && measured < 6 ? measured : FLOOR_M;
    // the floors: their names from the answer, one level each (two floors may share one: a penthouse and an attic)
    // A floor the API cannot place (`level` absent: a floor no table knows, as Bizkaia's `E1`) is listed by name and
    // NEVER drawn — a slab at no height made every coordinate NaN and blanked the whole view (2026-12-10, Gran Vía 25).
    const placed = (f) => Number.isInteger(f?.level);
    const names = new Map(), byValue = new Map();
    listOf(answer.floors).forEach(f => { byValue.set(String(f.floor), f.label); if (placed(f)) names.set(f.level, [...(names.get(f.level) || []), f.label]); });
    listOf(answer.layout?.floors).filter(placed).forEach(f => { if (!(names.get(f.level) || []).includes(f.label)) names.set(f.level, [...(names.get(f.level) || []), f.label]); });
    parts.forEach(p => {
        for (let l = 0; l < (p.floors_above_ground || 0); l++) if (!names.has(l)) names.set(l, [l === 0 ? 'Ground floor' : `Floor ${l}`]);
        for (let l = 1; l <= (p.floors_below_ground || 0); l++) if (!names.has(-l)) names.set(-l, [`Basement ${l}`]);
    });
    const levels = {};
    names.forEach((list, level) => { levels[level] = { name: list.join(' · '), base: level < 0 ? level * BELOW_M : level * storey, height: level < 0 ? BELOW_M : storey }; });
    // the slabs: the layout's units where it has them; otherwise each part, floor by floor
    const slabs = [];
    const layout = listOf(answer.layout?.floors).filter(placed);
    if (layout.length) {
        layout.forEach(f => listOf(f.units).forEach(u => polygonsOf(u.footprint).forEach(p => slabs.push([f.level, upper(u.cadastral_reference) || null, ring(p), u.use]))));
    } else {
        parts.forEach(p => polygonsOf(p.footprint).forEach(poly => {
            for (let l = -(p.floors_below_ground || 0); l < Math.max(1, p.floors_above_ground || 0); l++) slabs.push([l, null, ring(poly)]);
        }));
    }
    // the properties, as the panel lists them
    const where = (holder, level) => byValue.get(String(listOf(holder?.unit).find(x => x.part === 'floor')?.value)) || levels[level]?.name || '';
    const units = listOf(answer.units).map(u => ({
        id: upper(u.cadastral_reference),
        line: listOf(u.unit).map(x => x.label).join(' · ') || where(u, u.level) || upper(u.cadastral_reference),
        use: words(u.main_use), surface: u.surface ? Number(u.surface.value) : null,
        floorName: where(u, u.level), level: u.level ?? 0, row: listOf(u.unit).some(x => x.part === 'house'),
        pieces: listOf(u.pieces).map(p => ({ use: words(p.use), surface: p.surface ? Number(p.surface.value) : null, where: where(p, p.level) })),
    }));
    // what stands around it, nearest first
    const neighbours = listOf(around?.buildings).flatMap(b => polygonsOf(b.footprint).map(p => ({
        outer: p[0].map(local), floors: Math.max(1, b.floors_above_ground || 1), dist: Math.max(1, Number(b.distance) || 1),
    })));
    const address = answer.address || {};
    const sources = [...new Set(listOf(answer.sources).map(s => s.attribution).filter(Boolean))];
    return {
        key: answer.building_id || `${answer.cadastre}/${answer.cadastral_reference}`, api: true, bands: !layout.length,
        title: [address.street_name, address.number].filter(Boolean).join(' ') || answer.building_id,
        place: [address.postal_code, address.municipality_name].filter(Boolean).join(' '),
        badge: ['Cadastre API', layout.length ? 'its units, as the cadastre draws them' : 'its outside only'],
        caption: [layout.length ? 'its building, from the API' : 'its building, from the API — the outside only',
            'Drawn from the Cadastre API\'s shapes routes: GET /shapes/building and /shapes/surroundings.'],
        corner: 'In its building',
        shared: 'the building\'s floors',
        note: `${layout.length ? 'Each property is drawn where the cadastre puts it, on its floor.' : outside(units)} `
            + `${Number.isFinite(measured) && storey === measured ? `Floors are ${storey.toFixed(2)} m: the answer's ${roof.reference.replace('-', ' ')} height (${roof.status}) over its floors.` : `Heights are floors × ${FLOOR_M} m — the drawing's assumption, not the cadastre's.`} `
            + `${sources.join(' · ')}`,
        neighboursLabel: 'The buildings around it',
        geo: { lat: lat0, lon: lon0, convergence: 0, where: address.municipality_name || 'the building' },
        floor: FLOOR_M, levels, units, slabs, neighbours,
    };
}

/** The scene on stage: the sandbox's building until the page's answer is about another. */
let SCENE = INVENTED;

const slot = document.getElementById('cadb');
const stage = document.getElementById('cadb-stage');
if (slot && stage) {
    try { start(); } catch (error) { console.warn('[cadastre-building] the 3D view did not start:', error); }
}

function start() {
    const $ = (selector) => stage.querySelector(selector);
    const esc = (text) => String(text ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
    const cap = (text) => String(text ?? '').charAt(0).toUpperCase() + String(text ?? '').slice(1);
    const m2 = (value) => (value === null || value === undefined || !Number.isFinite(Number(value)) ? '— m²' : `${Number(value).toLocaleString('en', { maximumFractionDigits: 2 })} m²`);
    const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = matchMedia('(pointer: coarse)').matches;

    const COLORS = { property: 0xf8fafc, shared: 0xe2e8f0, below: 0xc9d3df, belowShared: 0xb8c3d0, edge: 0x64748b, neighbour: 0x94a3b8 };
    const GAP = 0.18;                         // the hairline between one floor and the next
    const APART = 1.7;                        // «Apart»: how far each floor moves from the one under it
    const LENS = { gap: 3, reach: 1.5 };      // «At the cursor»: a joint fully open (m), and how far from the cursor one still opens, in floors
    /** The floors selector says it with a drawing, not a word: the label «Floors» names what changes. */
    const FLOOR_WORDS = { together: ['Together', 'Each floor in its place'], apart: ['Apart', 'Every floor spread apart, the same'], lens: ['At the cursor', 'Only the floors next to the cursor open; the rest of the building stays together'] };
    const FLOOR_ICONS = {
        together: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2.6" width="12" height="3" rx="0.8"/><rect x="2" y="6.5" width="12" height="3" rx="0.8"/><rect x="2" y="10.4" width="12" height="3" rx="0.8"/></svg>',
        apart: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="1" width="12" height="2.6" rx="0.8"/><rect x="2" y="6.7" width="12" height="2.6" rx="0.8"/><rect x="2" y="12.4" width="12" height="2.6" rx="0.8"/></svg>',
        lens: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="10" height="2.6" rx="0.8"/><rect x="1" y="6.7" width="7.4" height="2.6" rx="0.8"/><rect x="1" y="12.4" width="7.4" height="2.6" rx="0.8"/><path d="M9.6 5.4v9.2l2.3-2.1 1.5 3.3 1.5-.7-1.5-3.2h3z" transform="translate(-0.8 -0.4)"/></svg>',
    };
    const RAD = Math.PI / 180;
    const TZ = 'Europe/Madrid';
    const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const WORDS = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' };

    /** The page's accent, as the application's theme has it now. */
    const accent = () => {
        const colour = new THREE.Color(0x00a76f);
        try { colour.set(getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#00a76f'); } catch (_) { /* the house green */ }
        return colour;
    };

    // ---------------------------------------------------------------- the stage

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearAlpha(0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'cadb-canvas';
    stage.prepend(renderer.domElement);
    const labelBox = document.createElement('div');
    labelBox.className = 'cadb-labels';
    const tip = document.createElement('div');
    tip.className = 'cadb-tip';
    const chrome = document.createElement('div');
    chrome.className = 'cadb-chrome';
    const corner = document.createElement('div');
    corner.className = 'cadb-corner';
    corner.innerHTML = `<span data-cadb-corner-label><i></i>${esc(SCENE.corner)}</span>
        <button type="button" data-cadb-corner-open title="The whole building, with every control" aria-label="Explore in 3D"><i class="fa-solid fa-expand" aria-hidden="true"></i></button>
        <button type="button" data-cadb-corner-close title="Hide it" aria-label="Hide the building"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>`;
    stage.append(labelBox, tip, chrome, corner);
    const labels = new CSS2DRenderer({ element: labelBox });

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xeef2f6, 110, 290);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 3000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.autoRotate = !calm;
    controls.autoRotateSpeed = 0.45;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.addEventListener('start', () => { controls.autoRotate = false; });
    const hemi = new THREE.HemisphereLight(0xffffff, 0xd8dee6, 1.6);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0012;
    sun.shadow.normalBias = 0.25;      // a low sun grazes the ground: without it the ground shades itself in stripes
    scene.add(hemi, sun, sun.target);

    /** A true bearing (degrees clockwise from north) as a horizontal vector in the scene: x east, −z north. */
    const bearingVec = (deg, r = 1, y = 0) => { const g = (deg + (SCENE.geo?.convergence || 0)) * RAD; return new THREE.Vector3(Math.sin(g) * r, y, -Math.cos(g) * r); };
    /** An outline as points, or as `{outer, holes}` (an answer's courtyard stays open). */
    const shapeOf = (ring) => {
        const outer = Array.isArray(ring) ? ring : ring.outer;
        const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)));
        if (!Array.isArray(ring)) listOf(ring.holes).forEach(hole => shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y)))));
        return shape;
    };
    const prism = (outer, base, height) => { const g = new THREE.ExtrudeGeometry(shapeOf(outer), { depth: height, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, base, 0); return g; };

    const glowTexture = (() => {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r; g.fillRect(0, 0, 128, 128);
        return new THREE.CanvasTexture(c);
    })();

    // Everything the scene on stage is made of: `build` makes it, and makes it again when the scene changes.
    const world = new THREE.Group();
    scene.add(world);
    let meshes = [], neighbourFills = [], lines = [], order = [], bounds = [];
    let top = 0, bottom = 0, reach = 0, radius = 120, dome = 86, arrived = 0;
    let ground, shade, detail, disc, path, riseLine, setLine, riseTag, setTag, label, tagEl;

    /**
     * The scene's building, its neighbours and its ground — and, for the expanded view, its compass and its sky.
     * `arrive`: the floors land one after another, as on a first look; without it they are simply there.
     */
    function build({ arrive = true } = {}) {
        world.traverse(o => {
            if (o.isCSS2DObject) o.element.remove();
            o.geometry?.dispose();
            (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(material => material.dispose());
        });
        world.clear();
        meshes = []; neighbourFills = []; lines = [];
        top = 0; bottom = 0; reach = 0;

        // the building: one mesh per floor and property (or per floor's shared part), its pieces together
        const groups = new Map();
        // what each slab is used for: its own word, or — drawn by hand — its property's piece on that floor
        const slabUse = (level, id, use) => {
            if (useKey(use)) return useKey(use);
            const u = id ? SCENE.units.find(x => x.id === id) : null;
            return u ? useKey(u.pieces.find(p => p.where === SCENE.levels[level]?.name)?.use || u.use) : null;
        };
        SCENE.slabs.forEach(([level, id, outer, said]) => {
            const use = slabUse(level, id, said);
            const key = `${level}|${id || ''}|${use || ''}`;
            if (!groups.has(key)) groups.set(key, { level, unit: id, use, geoms: [] });
            const lv = SCENE.levels[level];
            groups.get(key).geoms.push(prism(outer, lv.base, lv.height - GAP));
        });
        groups.forEach(g => {
            const geometry = mergeGeometries(g.geoms.map(x => (x.index ? x.toNonIndexed() : x)), false);
            g.geoms.forEach(x => x.dispose());
            geometry.computeBoundingBox();
            const below = g.level < 0;
            const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, transparent: true }));
            mesh.castShadow = !below;
            mesh.receiveShadow = true;
            const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 28), new THREE.LineBasicMaterial({ color: COLORS.edge, transparent: true }));
            mesh.add(edges);
            mesh.userData = { unit: g.unit, level: g.level, use: g.use, edges };
            mesh.visible = false;
            world.add(mesh);
            meshes.push(mesh);
            const box = geometry.boundingBox;
            top = Math.max(top, box.max.y); bottom = Math.min(bottom, box.min.y);
            reach = Math.max(reach, Math.hypot(box.max.x, box.max.z), Math.hypot(box.min.x, box.min.z));
        });
        // the neighbours: faint to the eye and fading with distance; under the real sun their shadow is as real as its light
        const neighbours = SCENE.neighbours.map(n => (Array.isArray(n)
            ? (([x0, x1, y0, y1, floors]) => ({ outer: rect(x0, x1, y0, y1), floors, dist: Math.min(Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1)) }))(n)
            : n));
        const near = Math.max(...neighbours.map(n => n.dist), 1);
        neighbours.forEach(n => {
            const g = prism(n.outer, 0, n.floors * SCENE.floor);
            const fade = 1 - 0.75 * Math.min(1, n.dist / near);
            const fill = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: COLORS.neighbour, transparent: true, opacity: 0.05 * fade, depthWrite: false }));
            fill.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: COLORS.neighbour, transparent: true, opacity: 0.32 * fade })));
            neighbourFills.push(fill);
            world.add(fill);
        });
        // the ground: a soft disc the basement shows through, and what catches the shadows
        radius = Math.max(reach * 4, 120, near * 1.25);
        ground = new THREE.Mesh(new THREE.CircleGeometry(radius, 96).rotateX(-Math.PI / 2),
            new THREE.MeshStandardMaterial({ color: 0xdde4ec, transparent: true, opacity: 0.88, depthWrite: false, roughness: 1 }));
        ground.renderOrder = 2;
        shade = new THREE.Mesh(new THREE.CircleGeometry(radius, 96).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.13 }));
        shade.position.y = 0.02;
        shade.receiveShadow = true;
        shade.renderOrder = 3;
        world.add(ground, shade);

        // what only the expanded view shows: the compass on the ground and the sun in the sky
        detail = new THREE.Group();
        detail.visible = S.open && !!SCENE.geo;
        world.add(detail);
        const lineMat = (color, opacity) => { const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }); m.userData.base = opacity; lines.push(m); return m; };
        const seg = (points, material) => { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), material); l.renderOrder = 4; detail.add(l); return l; };
        const tagAt = (text, cls, at, parent = detail) => { const el = document.createElement('div'); el.className = cls; el.textContent = text; const o = new CSS2DObject(el); o.position.copy(at); parent.add(o); return o; };
        // rings at round distances, the eight points at true north, a tick every 10°
        const every = [5, 10, 20, 25, 50, 100, 200].filter(s => s <= radius / 4).pop() || 5;
        const ringMat = lineMat(0xb4bdc9, 0.5);
        for (let r = every; r < radius - 0.5; r += every) {
            const points = [];
            for (let i = 0; i < 128; i++) points.push(bearingVec(i * 360 / 128, r, 0.03), bearingVec((i + 1) * 360 / 128, r, 0.03));
            seg(points, ringMat);
            tagAt(`${r} m`, 'cadb-ring', bearingVec(157.5, r, 0.05));
        }
        seg([bearingVec(0, 0, 0.03), bearingVec(0, radius, 0.03)], lineMat(0xe11d48, 0.45));
        seg([1, 2, 3, 4, 5, 6, 7].flatMap(k => [bearingVec(k * 45, 0, 0.03), bearingVec(k * 45, radius, 0.03)]), lineMat(0xb4bdc9, 0.4));
        seg(Array.from({ length: 36 }, (_, k) => [bearingVec(k * 10, radius * (k % 3 ? 0.985 : 0.965), 0.03), bearingVec(k * 10, radius, 0.03)]).flat(), lineMat(0x94a3b8, 0.7));
        POINTS.forEach((p, k) => tagAt(p, `cadb-cardinal${k % 2 ? '' : ' is-main'}${p === 'N' ? ' is-north' : ''}`, bearingVec(k * 45, radius * 1.05, 0.05)));
        // the sun's disc on a dome over the building, the day's path, and where it rises and sets on the ring
        dome = radius * 0.72;
        disc = new THREE.Mesh(new THREE.SphereGeometry(Math.max(1.2, radius * 0.01), 24, 16), new THREE.MeshBasicMaterial({ color: 0xffc94d, fog: false }));
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffb020, transparent: true, opacity: 0.75, depthWrite: false, fog: false }));
        glow.scale.setScalar(radius * 0.085);
        disc.add(glow);
        path = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xf59e0b, dashSize: radius * 0.018, gapSize: radius * 0.012, transparent: true, opacity: 0.6, fog: false }));
        riseLine = seg([new THREE.Vector3(), new THREE.Vector3()], lineMat(0xf59e0b, 0.9));
        setLine = seg([new THREE.Vector3(), new THREE.Vector3()], lineMat(0xf59e0b, 0.9));
        riseTag = tagAt('', 'cadb-sun-tag', new THREE.Vector3());
        setTag = tagAt('', 'cadb-sun-tag', new THREE.Vector3());
        detail.add(disc, path);
        sun.shadow.camera.left = sun.shadow.camera.bottom = -radius * 0.9;
        sun.shadow.camera.right = sun.shadow.camera.top = radius * 0.9;
        sun.shadow.camera.near = 1;
        sun.shadow.camera.far = radius * 3.4;
        sun.shadow.camera.updateProjectionMatrix();
        scene.fog.near = radius * 0.9; scene.fog.far = radius * 2.4;

        // the label of the property chosen
        tagEl = document.createElement('div');
        tagEl.className = 'cadb-tag';
        label = new CSS2DObject(tagEl);
        label.visible = false;
        world.add(label);

        // the floors land one after another, from the basement up
        order = [...new Set(meshes.map(m => m.userData.level))].sort((a, b) => a - b);
        bounds = order.slice(1).map(level => SCENE.levels[level].base);
        const still = calm || !arrive;
        meshes.forEach(m => { m.userData.arrive = still ? 0 : 350 + order.indexOf(m.userData.level) * 130; m.position.y = still ? 0 : 14 + top * 0.25; });
        arrived = Math.max(...meshes.map(m => m.userData.arrive)) + 500;
        S.born = performance.now();
    }

    const S = {
        open: false,            // expanded: every control on
        chosen: null,           // the property lit
        page: null,             // the property the page's search read
        building: null,         // the building the page's answer is about, by its scene's key — none before a search
        corner: false,          // the stage follows the reader as a small window in the window's corner
        hidden: null,           // the building whose small window the reader closed
        hover: null,
        floors: 'together',     // together | apart | lens
        under: false,
        lensY: null, lensGoal: null,
        born: performance.now(),
        shift: { x: 0, y: 0 }, shiftGoal: { x: 0, y: 0 },
    };
    build();

    // ---------------------------------------------------------------- the sun, for a day and a minute

    /** Where the sun is at an instant, seen from a place: its height and true bearing, in degrees (SunCalc's formulas). */
    function sunAt(ms) {
        const d = ms / 864e5 - 0.5 + 2440588 - 2451545;
        const M = RAD * (357.5291 + 0.98560028 * d);
        const L = M + RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + RAD * 102.9372 + Math.PI;
        const e = RAD * 23.4397;
        const dec = Math.asin(Math.sin(e) * Math.sin(L));
        const ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
        const H = RAD * (280.16 + 360.9856235 * d) + RAD * SCENE.geo.lon - ra;
        const phi = RAD * SCENE.geo.lat;
        const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
        const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
        return { alt: alt / RAD, bearing: (az / RAD + 540) % 360 };
    }
    const sunVec = (s) => bearingVec(s.bearing, Math.cos(s.alt * RAD), Math.sin(s.alt * RAD));
    const hhmm = (min) => { const m = Math.round(min); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
    const pointOf = (bearing) => POINTS[Math.round(((bearing % 360) + 360) % 360 / 45) % 8];
    // Spanish time, whatever the browser's zone
    const wallFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    const wallOf = (ms) => Object.fromEntries(wallFmt.formatToParts(new Date(ms)).filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)]));
    /** The instant of 00:00 in Spain on a day, from its offset at noon (a day of the clock change is off by its hour). */
    function midnightOf(day) {
        const want = Date.UTC(day.y, day.m - 1, day.d, 12, 0);
        let ms = want - 3600e3;
        for (let i = 0; i < 3; i++) { const w = wallOf(ms); ms += want - Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute); }
        return ms - 720 * 60000;
    }
    const nowWall = wallOf(Date.now());
    const DAYS = [
        ['Today', { y: nowWall.year, m: nowWall.month, d: nowWall.day }],
        ['20 March · equinox', { y: nowWall.year, m: 3, d: 20 }], ['21 June · longest day', { y: nowWall.year, m: 6, d: 21 }],
        ['22 September · equinox', { y: nowWall.year, m: 9, d: 22 }], ['21 December · shortest day', { y: nowWall.year, m: 12, d: 21 }],
    ];
    const daylight = { day: DAYS[0][1], minutes: 720, playing: null, info: null };

    function dayChanged() {
        if (!SCENE.geo) { daylight.info = null; applySun(); return; }
        const start0 = midnightOf(daylight.day);
        let rise = null, set = null, noon = 720, high = -90, prev = sunAt(start0);
        for (let min = 1; min <= 1440; min++) {
            const s = sunAt(start0 + min * 60000);
            if (prev.alt < -0.833 && s.alt >= -0.833 && rise === null) rise = min;
            if (prev.alt >= -0.833 && s.alt < -0.833) set = min;
            if (s.alt > high) { high = s.alt; noon = min; }
            prev = s;
        }
        daylight.info = { start: start0, rise, set, noon, high };
        const points = [];
        for (let min = rise ?? 0; min <= (set ?? 1440); min += 6) { const s = sunAt(start0 + min * 60000); if (s.alt > -0.9) points.push(sunVec(s).multiplyScalar(dome)); }
        path.geometry.dispose();
        path.geometry = new THREE.BufferGeometry().setFromPoints(points);
        path.computeLineDistances();
        [[rise, riseLine, riseTag, 'Sunrise'], [set, setLine, setTag, 'Sunset']].forEach(([min, line, tagObj, word]) => {
            line.visible = tagObj.visible = min !== null;
            if (min === null) return;
            const b = sunAt(start0 + min * 60000).bearing;
            line.geometry.setFromPoints([bearingVec(b, radius * 0.9, 0.04), bearingVec(b, radius, 0.04)]);
            tagObj.position.copy(bearingVec(b, radius * 0.86, 0.06));
            tagObj.element.textContent = `${word} ${hhmm(min)}`;
        });
        // the slider says where the day is: night, the golden hours, daylight
        const slider = $('[data-cadb-time]');
        if (slider) {
            const pct = (min) => `${(100 * min / 1440).toFixed(2)}%`;
            const night = '#cbd5e1', gold = '#fcd34d', day = '#fde68a';
            slider.style.setProperty('--cadb-track', rise === null ? (high > 0 ? day : night)
                : `linear-gradient(90deg, ${night} 0 ${pct(rise - 20)}, ${gold} ${pct(rise + 40)}, ${day} ${pct(noon)}, ${gold} ${pct(set - 40)}, ${night} ${pct(set + 20)} 100%)`);
        }
        applySun();
    }
    /**
     * The light. The hero's is a studio's — one fixed lamp over the camera's first shoulder, so a first look is
     * always a clear one. Expanded, it is the sun of the chosen minute: its place, colour and strength, the sky,
     * how dark a shadow is, and the neighbours' shadows with it. A scene with no place on the ground has no sun:
     * it keeps the lamp.
     */
    function applySun() {
        neighbourFills.forEach(fill => { fill.castShadow = S.open; });
        if (!S.open || !SCENE.geo) {
            stage.style.removeProperty('--cadb-sky');
            sun.position.set(-(top * 0.9 + 46), top * 1.4 + 62, top * 0.6 + 44);
            sun.intensity = 2.6; sun.color.set(0xffffff);
            hemi.intensity = 1.5; hemi.color.set(0xffffff);
            scene.fog.color.set(0xeef2f6);
            shade.material.opacity = 0.16;
            return;
        }
        const info = daylight.info;
        const s = sunAt(info.start + daylight.minutes * 60000);
        const dir = sunVec(s);
        const up = smooth(-1, 5, s.alt), day = smooth(-8, 8, s.alt), warm = 1 - smooth(4, 28, s.alt);
        sun.position.copy(dir).multiplyScalar(radius * 1.6);
        sun.intensity = 2.2 * up;
        sun.color.setRGB(1, 0.97 - 0.2 * warm, 0.92 - 0.42 * warm);
        hemi.intensity = 0.95 + 0.95 * day;
        hemi.color.setRGB(0.78 + 0.22 * day, 0.82 + 0.18 * day, 0.92 + 0.08 * day);
        // the sky: the page's own ground by day, a cool dusk by night; the hero keeps the page's, whatever the hour
        const sky = new THREE.Color().setRGB(0.84 + 0.093 * day, 0.87 + 0.079 * day, 0.92 + 0.045 * day, THREE.SRGBColorSpace);
        stage.style.setProperty('--cadb-sky', `#${sky.getHexString()}`);
        scene.fog.color.copy(sky);
        shade.material.opacity = 0.17 * up;
        disc.visible = s.alt > -1.5;
        disc.position.copy(dir).multiplyScalar(dome);
        const slider = $('[data-cadb-time]');
        if (!slider) return;
        slider.value = Math.round(daylight.minutes);
        $('[data-cadb-clock]').textContent = hhmm(daylight.minutes);
        const { rise, set } = info;
        const times = `Sunrise ${rise === null ? '—' : hhmm(rise)} · sunset ${set === null ? '—' : hhmm(set)} · ${esc(SCENE.geo.where)}`;
        $('[data-cadb-sun-text]').innerHTML = s.alt > -0.833
            ? `The sun ${Math.round(s.alt)}° high, from the ${WORDS[pointOf(s.bearing)]} (${Math.round(s.bearing)}°)<br>${times}`
            : `The sun is down${rise !== null && daylight.minutes < rise ? `: it rises at ${hhmm(rise)}` : set !== null ? `: it set at ${hhmm(set)}` : ''}<br>${times}`;
    }
    function stopDay() {
        daylight.playing = null;
        const button = $('[data-cadb-play]');
        if (button) button.innerHTML = '<i class="fa-solid fa-play" aria-hidden="true"></i>';
    }
    function playDay() {
        if (daylight.playing) { stopDay(); return; }
        if (!daylight.info) return;
        const { rise, set } = daylight.info;
        if (rise === null || set === null) return;
        daylight.playing = { t0: performance.now(), from: Math.max(0, rise - 25), to: Math.min(1439, set + 25), ms: 15000 };
        $('[data-cadb-play]').innerHTML = '<i class="fa-solid fa-pause" aria-hidden="true"></i>';
    }
    /** The sun the expanded view opens on: now while it is up, else today's midday — a first look is never a night. */
    function daytime() {
        stopDay();
        daylight.day = DAYS[0][1];
        const select = $('[data-cadb-day]');
        if (select) select.value = '0';
        dayChanged();
        if (!daylight.info) return;
        const { rise, set, noon } = daylight.info, mins = nowWall.hour * 60 + nowWall.minute;
        daylight.minutes = rise !== null && set !== null && mins > rise + 45 && mins < set - 45 ? mins : noon;
        applySun();
    }

    // ---------------------------------------------------------------- the camera

    let flight = null;
    function fly(target, position, ms = 900) {
        if (calm) { controls.target.copy(target); if (position) camera.position.copy(position); return; }
        flight = { t0: performance.now(), ms, fromT: controls.target.clone(), toT: target.clone(), fromP: camera.position.clone(), toP: position ? position.clone() : null };
    }
    /** Where the building sits in the frame: to the right of the hero's words, lower on a narrow one; a little to the left of the expanded view's list. */
    function placeFrame() {
        const w = stage.clientWidth, h = stage.clientHeight, narrow = w < 900;
        const head = S.open ? 0 : (parseFloat(getComputedStyle(slot).getPropertyValue('--cad-head-h')) || 0);
        if (S.corner) { S.shiftGoal = { x: 0, y: -12 }; return; }
        S.shiftGoal = S.open ? { x: narrow ? 0 : 150, y: 0 } : { x: narrow ? 0 : -w * 0.2, y: narrow ? -(head * 0.5 + h * 0.1) : -(head * 0.5 - 34) };
    }
    /** The first view: the whole building, from the south-east, far enough for the width it has. */
    function frame(first) {
        const w = stage.clientWidth || 1, h = stage.clientHeight || 1, narrow = w < 900;
        const room = (S.open || narrow ? w : w * 0.6) / h;      // the part of the frame the building has to itself
        const size = Math.max(top * 1.15, reach * 2.6, 40);      // a small block is not brought nearer than this: it would fill the hero
        const fit = reach * (narrow && !S.open ? 1.5 : 1.25) / (Math.tan(camera.fov * RAD / 2) * room);
        // seen from above at this angle, what has to fit in the frame's height is the building's and part of its depth
        const tall = (top * 0.62 + reach * 0.5) / Math.tan(camera.fov * RAD / 2) * (S.open ? 1.1 : 1.45);
        const target = new THREE.Vector3(0, top * 0.38, 0);
        const dir = new THREE.Vector3(0.78, 0.42, 0.95).normalize();
        // a narrow tall block stands as far as a wide low one: its height, not only its width, sets the distance
        const position = target.clone().add(dir.multiplyScalar(Math.max(size * (S.corner ? 1.25 : 1.6), top * (S.corner ? 2.4 : 3), fit, tall)));
        if (first) { controls.target.copy(target); camera.position.copy(position); } else fly(target, position);
        controls.minDistance = size * 0.25; controls.maxDistance = size * 5;
    }
    /** The camera looking at a point from the side it looks from now, at a distance and a height of its own. */
    function look(at, distance, rise) {
        const flat = camera.position.clone().sub(controls.target); flat.y = 0;
        if (flat.lengthSq() < 1e-6) flat.set(1, 0, 1);
        const offset = flat.normalize().multiplyScalar(distance); offset.y = rise;
        fly(at, at.clone().add(offset));
    }

    // ---------------------------------------------------------------- choosing a property

    const unitOf = (id) => SCENE.units.find(u => u.id === id) || null;
    /**
     * Whether a slab is the property's: its own outline — or, where the scene knows only the building's outside
     * (`bands`), the whole floor the property is on. A house of a row has no slab there: its floor is the ground
     * floor of every house, and lighting it would say «all of them».
     */
    const lights = (m, id) => {
        if (!id) return false;
        if (m.userData.unit === id) return true;
        const u = SCENE.bands && !m.userData.unit ? unitOf(id) : null;
        return !!u && !u.row && u.level === m.userData.level;
    };
    /** Whether the scene draws anything of the property: one that lights nothing is named, and the building stays as it is. */
    const drawn = (id) => !!id && meshes.some(m => lights(m, id));
    function boxOf(id, level = null) {
        const box = new THREE.Box3();
        meshes.filter(m => lights(m, id) && (level === null || m.userData.level === level)).forEach(m => { m.updateMatrixWorld(); box.expandByObject(m); });
        return box;
    }
    function paint() {
        const primary = accent(), dark = primary.clone().multiplyScalar(0.62);
        // the property the rest steps back for: the one chosen, if the scene draws it
        const chosen = drawn(S.chosen) ? S.chosen : null;
        meshes.forEach(m => {
            const { unit: id, level, use, edges } = m.userData;
            const mine = lights(m, chosen);
            const below = level < 0;
            // below ground, what stands above it steps back so the basement reads
            const quiet = S.under && !below;
            // each unit in the colour of its use (js/use-colours.js, the same palette as the landmarks); the one chosen in the accent
            m.material.color.set(mine ? primary : use ? useOf(use)[1] : id ? (below ? COLORS.below : COLORS.property) : (below ? COLORS.belowShared : COLORS.shared));
            m.material.emissive.set(mine ? primary : 0x000000);
            m.material.emissiveIntensity = mine ? 0.35 : 0;
            // Around the property chosen the rest turns to glass. Expanded, it is thin: it writes no depth, so the ground
            // drawn after it washes it out and the property shows from any side. In the hero the building must still
            // read as one: the glass is thick and solid to the ground, and the property is drawn first, to show through it.
            const thick = !S.open && !!chosen && !quiet;
            m.material.opacity = mine ? 1 : quiet ? 0.1 : !chosen ? 1 : thick ? 0.62 : (below ? 0.55 : 0.5);
            m.material.depthWrite = mine || thick || (!chosen && !quiet);
            m.renderOrder = mine ? (thick ? -1 : 1) : 0;
            edges.material.color.set(mine ? dark : COLORS.edge);
            edges.material.opacity = mine ? 0.95 : quiet ? 0.12 : (chosen ? (below ? 0.45 : 0.28) : (below ? 0.35 : 0.5));
            // the property under the cursor: its outline lit, seen through every other floor, all its pieces together
            const hovered = lights(m, S.hover);
            edges.material.depthTest = !hovered;
            edges.renderOrder = hovered ? 10 : 0;
            if (hovered) {
                edges.material.color.set(mine ? dark : primary);
                if (!mine) { m.material.emissive.set(primary); m.material.emissiveIntensity = 0.12; m.material.opacity = Math.max(m.material.opacity, 0.7); }
            }
        });
    }
    /**
     * The label of the property chosen stands BESIDE the building, at the property's height — never over its middle
     * (maintainer, 2026-12-10: over a courtyard block it sat in the courtyard, on top of the drawing).
     *
     * It goes WITH the turn a little, and stops at an end (maintainer, 2026-12-10: pinned to a corner of the building it
     * jumped back each time another corner became the outermost). It keeps to its side — the building's left edge on
     * screen, or its right edge when the left has no room for the pill (the hero's text, the open view's panel or the
     * stage's edge in the way), or over its top when neither has — and on that side it swings, `labelT` from 0 to 1,
     * SWING pixels from end to end, the way the building's near face moves: a quarter turn takes it from one end to the
     * other, and at an end it stays however long the turn goes on; only turning back takes it to the other end. It
     * changes side only when its side has no room left. What is drawn eases towards that place every frame, so
     * nothing ever jumps.
     *
     * `placeLabel` measures the building and the property's height (the choice or the floors changed); `sideLabel` places
     * the pill (every frame the label is shown).
     */
    let labelAt = null, labelT = null, labelPx = null, lastTurn = null, labelSide = null;
    /** Which way the pill moves with the turn: with the building's near face (a turn of the view to the left moves it right). */
    const WITH_THE_TURN = -1;
    /** How far the pill swings with the turn, end to end, in pixels. */
    const SWING = 56;
    function placeLabel({ fresh = false } = {}) {
        if (fresh) labelT = labelPx = lastTurn = labelSide = null;
        const u = unitOf(S.chosen);
        if (!u) { labelAt = null; return; }
        const main = boxOf(u.id, u.level), at = main.isEmpty() ? boxOf(u.id) : main;
        const whole = new THREE.Box3();
        meshes.forEach(m => { m.updateMatrixWorld(); whole.expandByObject(m); });
        // a property the scene draws nothing of (a house of a row) is named beside the building, at its mid height
        const box = whole.isEmpty() ? at : whole, y = at.isEmpty() ? (box.min.y + box.max.y) / 2 : (at.min.y + at.max.y) / 2, mid = box.getCenter(new THREE.Vector3());
        labelAt = { y, box, centre: new THREE.Vector3(mid.x, y, mid.z), top: new THREE.Vector3(mid.x, box.max.y, mid.z) };
        sideLabel();
    }
    /** Where on the stage, in pixels from its left, the pill may go: clear of the hero's text and of the open view's panel. */
    function labelRoom() {
        const r = stage.getBoundingClientRect(), shown = (el) => el && el.offsetParent !== null && el.getBoundingClientRect().width > 0;
        const text = stage.querySelector('.cadb-pitch-text'), panel = chrome.querySelector('.cadb-panel');
        return {
            from: shown(text) && !S.open ? text.getBoundingClientRect().right - r.left + 12 : 8,
            to: shown(panel) && S.open ? panel.getBoundingClientRect().left - r.left - 12 : r.width - 8,
        };
    }
    function sideLabel() {
        if (!labelAt) return;
        const { y, box } = labelAt, w = stage.clientWidth || 1, h = stage.clientHeight || 1;
        const onScreen = (v) => { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h, z: p.z }; };
        let lo = Infinity, hi = -Infinity;
        for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) {
            const sx = onScreen(new THREE.Vector3(x, y, z)).x;
            lo = Math.min(lo, sx); hi = Math.max(hi, sx);
        }
        const pill = tagEl.firstElementChild, half = (pill?.offsetWidth || 0) / 2, tall = pill?.offsetHeight || 0, room = labelRoom();
        const L = lo - 14 - half, R = hi + 14 + half, fitsL = L - half >= room.from, fitsR = R + half <= room.to;
        // its side: kept while it has room
        if (!(labelSide === 'left' && fitsL) && !(labelSide === 'right' && fitsR)) labelSide = fitsL ? 'left' : fitsR ? 'right' : 'top';
        // the turn since the last frame, in radians around the building, swings it — and an end holds it
        const v = camera.position.clone().sub(controls.target), turn = Math.atan2(v.x, v.z);
        const d = lastTurn === null ? 0 : Math.atan2(Math.sin(turn - lastTurn), Math.cos(turn - lastTurn));
        lastTurn = turn;
        if (labelT === null) labelT = 0.5;
        labelT = Math.min(1, Math.max(0, labelT + WITH_THE_TURN * d / (Math.PI / 2)));
        const centre = onScreen(labelAt.centre), top = onScreen(labelAt.top);
        // on the left its near end touches the building's edge; on the right, too; over the top it swings about the middle
        const goal = labelSide === 'left' ? { x: L + (labelT - 1) * SWING, y: centre.y }
            : labelSide === 'right' ? { x: R + labelT * SWING, y: centre.y }
            : { x: top.x + (labelT - 0.5) * SWING, y: top.y - 12 - tall / 2 };
        goal.x = Math.min(room.to - half, Math.max(room.from + half, goal.x));
        labelPx = labelPx ? { x: labelPx.x + (goal.x - labelPx.x) * 0.2, y: labelPx.y + (goal.y - labelPx.y) * 0.2 } : goal;
        // back into the scene, at the building's depth: the label renderer draws it where the pill was placed
        const at = new THREE.Vector3(labelPx.x / w * 2 - 1, 1 - labelPx.y / h * 2, centre.z).unproject(camera);
        label.position.copy(label.parent ? label.parent.worldToLocal(at) : at);
    }
    function choose(id, { move = true } = {}) {
        const u = unitOf(id);
        S.chosen = u ? u.id : null;
        if (u && u.level < 0 && !S.under) setUnder(true, { move: false });
        if ((!u || u.level >= 0) && S.under && !S.open) setUnder(false, { move: false });
        paint();
        renderPanel();
        if (!u) { if (move) frame(false); return; }
        tagEl.innerHTML = `<span>${esc(u.line)}<small>${esc(u.use)} · ${m2(u.surface)}</small></span>`;
        placeLabel({ fresh: true });
        if (!move) return;
        // nothing of it is drawn: the whole building stays in frame
        if (!drawn(u.id)) { frame(false); return; }
        const c = boxOf(u.id).getCenter(new THREE.Vector3());
        if (u.level < 0) look(c, Math.max(reach * 2.6, 45), Math.max(reach * 0.9, 14));
        else fly(c, c.clone().add(camera.position.clone().sub(controls.target)));
    }

    // ---------------------------------------------------------------- the floors, and the ground

    function setFloors(mode) {
        S.floors = mode;
        chrome.querySelectorAll('[data-cadb-floors]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cadbFloors === mode));
        if (mode === 'lens' && S.lensGoal === null) {
            // it opens first at the property chosen, so a touch screen sees it too
            const lv = SCENE.levels[unitOf(S.chosen)?.level ?? 1] || SCENE.levels[0];
            S.lensGoal = S.lensY = lv.base + lv.height / 2;
        }
    }
    /** How far «At the cursor» moves a floor. ONLY the joints next to the cursor's height open — the one under the floor it
     *  points at and the one over it, in full; half each of the next two while it crosses from a floor to another — so the
     *  building always grows by two joints and no more, and every floor further away moves with its neighbours, as one block.
     *  (It once opened every joint a little, by a bell curve: the far floors added them all up and the building doubled.)
     *  The ground stays where it is, so the floors above it rise and the basement sinks. */
    function lensOffset(lv) {
        const yc = S.lensY, centre = lv.base + lv.height / 2;
        const gap = (b) => LENS.gap * Math.min(1, Math.max(0, LENS.reach - Math.abs(b - yc) / SCENE.floor));
        let o = 0;
        bounds.forEach(b => { if (centre >= 0 && b > 0 && b <= centre) o += gap(b); else if (centre < 0 && b <= 0 && b >= centre) o -= gap(b); });
        return o;
    }
    function setUnder(on, { move = true } = {}) {
        S.under = on;
        chrome.querySelector('[data-cadb-under]')?.setAttribute('aria-pressed', on);
        controls.maxPolarAngle = on ? Math.PI * 0.9 : Math.PI * 0.62;
        paint();
        if (!move) return;
        if (on && bottom < 0) look(new THREE.Vector3(0, bottom * 0.5, 0), Math.max(reach * 3, 50), Math.max(reach * 1.1, 16));
        else if (!on) frame(false);
    }

    // ---------------------------------------------------------------- the expanded view's controls

    /** Everything the expanded view adds, drawn the first time it opens. */
    function drawChrome() {
        if (chrome.childElementCount) return;
        chrome.innerHTML = `
            <div class="cadb-top">
                <div class="cadb-id">
                    <span class="cadb-badge"><i></i>${esc(SCENE.badge[0])}<span> · ${esc(SCENE.badge[1])}</span></span>
                    <b>${esc(SCENE.title)}</b>
                    <span>${esc(SCENE.place)}</span>
                </div>
                <div class="cadb-top-actions">
                    <button type="button" class="cadb-compass" data-cadb-north title="Turns the view to face north" aria-label="Face north">
                        <svg viewBox="-30 -30 60 60" aria-hidden="true"><circle r="26" fill="none" stroke="#e2e8f0" stroke-width="1.5"/>
                            <g data-cadb-needle><path d="M0,-21 L5.5,0 L0,-3 L-5.5,0Z" fill="#e11d48"/><path d="M0,21 L5.5,0 L0,3 L-5.5,0Z" fill="#cbd5e1"/>
                            <text y="-23.5" text-anchor="middle" font-family="Outfit, sans-serif" font-size="9" font-weight="800" fill="#e11d48" dominant-baseline="middle">N</text></g></svg>
                    </button>
                    <button type="button" class="cadb-btn" data-cadb-close title="Back to the page (Esc)"><i class="fa-solid fa-compress" aria-hidden="true"></i> <span>Close</span></button>
                </div>
            </div>
            <div class="cadb-sun">
                <div class="cadb-sun-head">
                    <span class="cadb-eyebrow" title="The sun over ${esc(SCENE.geo?.where)}, in Spanish time"><i class="fa-solid fa-sun" aria-hidden="true"></i> Sunlight</span>
                    <button type="button" class="cadb-mini is-play" data-cadb-play title="Plays the day, from sunrise to sunset" aria-label="Play the day"><i class="fa-solid fa-play" aria-hidden="true"></i></button>
                    <select class="cadb-mini" data-cadb-day title="The day" aria-label="The day">${DAYS.map(([name], i) => `<option value="${i}">${esc(name)}</option>`).join('')}</select>
                    <button type="button" class="cadb-mini" data-cadb-now title="The sun as it is now">Now</button>
                </div>
                <input type="range" data-cadb-time min="0" max="1439" step="1" aria-label="Time of day">
                <div class="cadb-sun-marks"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
                <div class="cadb-sun-read"><b data-cadb-clock>12:00</b><span data-cadb-sun-text></span></div>
            </div>
            <aside class="cadb-panel" aria-label="The building's properties">
                <div class="cadb-chosen" data-cadb-chosen></div>
                <div class="cadb-units" data-cadb-units></div>
                <p class="cadb-note">${esc(SCENE.note)}</p>
            </aside>
            <div class="cadb-legend">
                <span><b class="is-chosen"></b>The property chosen</span>
                ${[...new Set(meshes.map(m => m.userData.use).filter(Boolean))].sort((a, b) => USE_ORDER.indexOf(a) - USE_ORDER.indexOf(b))
                    .map(use => `<span><b style="background:${cssOf(useOf(use)[1])}"></b>${esc(useOf(use)[0])}</span>`).join('')}
                ${meshes.some(m => !m.userData.use) ? `<span><b style="background:#e2e8f0"></b>${esc(cap(SCENE.shared))}</span>` : ''}
                ${meshes.some(m => m.userData.level < 0 && !m.userData.use) ? '<span><b style="background:#c9d3df"></b>Below ground</span>' : ''}
                ${SCENE.neighbours.length ? `<span><b class="is-line"></b>${esc(SCENE.neighboursLabel || 'Neighbours, invented too')}</span>` : ''}
            </div>
            <div class="cadb-tools">
                <div class="cadb-seg" role="group" aria-label="Floors"><span>Floors</span>
                    ${['together', 'apart', 'lens'].map(mode => `<button type="button" data-cadb-floors="${mode}" aria-pressed="${S.floors === mode}" aria-label="${FLOOR_WORDS[mode][0]}" title="${FLOOR_WORDS[mode][0]} — ${FLOOR_WORDS[mode][1]}">${FLOOR_ICONS[mode]}</button>`).join('')}
                </div>
                <button type="button" class="cadb-btn" data-cadb-under aria-pressed="false" title="Fades the ground to show what is below it">Below ground</button>
                <button type="button" class="cadb-btn" data-cadb-reset title="Back to the first view">Reset view</button>
            </div>`;
        dayChanged();
        renderPanel();
    }
    function renderPanel() {
        const box = chrome.querySelector('[data-cadb-chosen]');
        if (!box) return;
        const u = unitOf(S.chosen);
        box.innerHTML = u ? `<span class="cadb-eyebrow">${u.id === S.page ? 'The property your search read' : 'The property chosen'}</span>
            <h3>${esc(u.line)}</h3>
            <p>${esc(cap(u.use))} · ${m2(u.surface)}</p>
            ${u.pieces.length > 1 ? `<ul>${u.pieces.map(p => `<li><span>${esc(cap(p.use))} <em>· ${esc(p.where)}</em></span><span>${m2(p.surface)}</span></li>`).join('')}</ul>` : ''}
            <code>${esc(u.id)}</code>` : SCENE.units.length ? '<span class="cadb-eyebrow">Pick a property</span><h3>On the list, or in the building</h3>'
            : '<span class="cadb-eyebrow">Point at a unit</span><h3>Its floor and its use, as the cadastre draws it</h3>';
        const byFloor = new Map();
        // numbers in a name count as numbers: house 2 before house 10, door 9 before door 10
        [...SCENE.units].sort((a, b) => b.level - a.level || (b.floorName === 'Penthouse') - (a.floorName === 'Penthouse') || a.line.localeCompare(b.line, 'en', { numeric: true }))
            .forEach(x => { if (!byFloor.has(x.floorName)) byFloor.set(x.floorName, []); byFloor.get(x.floorName).push(x); });
        chrome.querySelector('[data-cadb-units]').innerHTML = [...byFloor].map(([name, list]) => `<p class="cadb-floor">${esc(name)}</p>${list.map(x =>
            `<button type="button" class="cadb-unit" data-cadb-unit="${esc(x.id)}" aria-pressed="${x.id === S.chosen}"><b>${esc(x.line.split(' · ').filter(part => part !== name).join(' · ') || name)}</b><small>${esc(cap(x.use))} · ${m2(x.surface)}</small></button>`).join('')}`).join('');
    }

    chrome.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        const data = button.dataset;
        if (data.cadbClose !== undefined) closeView();
        else if (data.cadbUnit) { controls.autoRotate = false; choose(data.cadbUnit); }
        else if (data.cadbFloors) setFloors(data.cadbFloors);
        else if (data.cadbUnder !== undefined) setUnder(!S.under);
        else if (data.cadbReset !== undefined) { setFloors('together'); setUnder(false, { move: false }); frame(false); }
        else if (data.cadbPlay !== undefined) playDay();
        else if (data.cadbNow !== undefined) {
            const w = wallOf(Date.now());
            stopDay();
            chrome.querySelector('[data-cadb-day]').value = '0';
            daylight.day = DAYS[0][1]; daylight.minutes = w.hour * 60 + w.minute;
            dayChanged();
        } else if (data.cadbNorth !== undefined) {
            // the camera to the south of what it looks at, so north is straight ahead
            const offset = camera.position.clone().sub(controls.target);
            controls.autoRotate = false;
            fly(controls.target, controls.target.clone().add(bearingVec(180, Math.hypot(offset.x, offset.z), offset.y)));
        }
    });
    chrome.addEventListener('input', (event) => {
        if (event.target.dataset.cadbTime !== undefined) { stopDay(); daylight.minutes = Number(event.target.value); applySun(); }
    });
    chrome.addEventListener('change', (event) => {
        if (event.target.dataset.cadbDay !== undefined) { daylight.day = DAYS[Number(event.target.value)][1]; dayChanged(); }
    });

    // ---------------------------------------------------------------- the hero, and the whole window

    let nativeFull = false;
    function expand(reference = undefined) {
        if (S.open) { if (reference !== undefined && unitOf(reference)) choose(reference); return; }
        S.open = true;
        S.corner = false;
        stage.classList.remove('is-corner');
        stage.classList.add('is-open');
        document.documentElement.classList.add('cadb-locked');
        drawChrome();
        detail.visible = !!SCENE.geo;
        controls.enabled = true;
        controls.enableZoom = true;
        renderer.domElement.style.touchAction = 'none';
        resize();
        applySun();
        paint();
        frame(false);
        if (reference !== undefined && unitOf(reference)) choose(reference, { move: false });
        // the whole screen where the browser allows it; the window otherwise
        if (stage.requestFullscreen && document.fullscreenEnabled) {
            stage.requestFullscreen().then(() => { nativeFull = true; }).catch(() => { nativeFull = false; });
        }
        wake();
    }
    function closeView() {
        if (!S.open) return;
        S.open = false;
        if (nativeFull && document.fullscreenElement) document.exitFullscreen().catch(() => {});
        nativeFull = false;
        stage.classList.remove('is-open');
        document.documentElement.classList.remove('cadb-locked');
        detail.visible = false;
        tip.style.display = 'none';
        heroControls();
        // the hero is the page's again: its property, its floors together, daylight
        S.floors = 'together'; S.lensGoal = S.lensY = null;
        chrome.querySelectorAll('[data-cadb-floors]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cadbFloors === 'together'));
        S.under = false;
        chrome.querySelector('[data-cadb-under]')?.setAttribute('aria-pressed', 'false');
        controls.maxPolarAngle = Math.PI * 0.62;
        daytime();
        resize();
        choose(S.page, { move: false });
        frame(false);
        if (!calm) controls.autoRotate = true;
        follow();
    }
    /**
     * The small window. A property the building draws has been read and the hero is out of sight — the page
     * scrolls to the property's card — so the stage leaves its slot for the window's corner and the reader sees
     * the property in the building without going back up. It returns when the hero is in view again, and
     * stays away for a property whose window the reader closed.
     */
    function follow() {
        const want = !S.open && !!S.building && !onScreen && S.hidden !== S.building;
        if (want === S.corner) return;
        S.corner = want;
        stage.classList.toggle('is-corner', want);
        tip.style.display = 'none';
        resize();
        S.shift = { ...S.shiftGoal };
        frame(true);
        if (!calm) controls.autoRotate = true;
        wake();
    }
    /** In the hero the page scrolls: no zoom on the wheel, and a touch screen drags the page, not the building. */
    function heroControls() {
        controls.enableZoom = false;
        controls.enabled = !coarse;
        renderer.domElement.style.touchAction = coarse ? 'pan-y' : 'none';
    }
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && nativeFull) closeView(); });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && S.open && !document.fullscreenElement) closeView(); });
    slot.addEventListener('click', (event) => {
        if (event.target.closest('[data-cadb-open]')) expand();
        else if (event.target.closest('[data-cadb-corner-open]')) expand(S.page || undefined);
        else if (event.target.closest('[data-cadb-corner-close]')) { S.hidden = S.building; follow(); }
    });

    // ---------------------------------------------------------------- pointing at the building

    const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
    let down = null;
    function hit(event) {
        const r = renderer.domElement.getBoundingClientRect();
        pointer.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(pointer, camera);
        const hits = ray.intersectObjects(meshes.filter(m => m.visible), false);
        return (hits.find(h => h.object.material.opacity > 0.5 || !S.chosen) || hits[0]) || null;
    }
    renderer.domElement.addEventListener('pointermove', (event) => {
        const h = hit(event), m = h?.object || null;
        const u = m ? unitOf(m.userData.unit) : null;
        if ((u?.id || null) !== S.hover) { S.hover = u?.id || null; paint(); wake(); }
        if (S.open && S.floors === 'lens') {
            // the cursor's height in the building at rest: on a floor, that floor's; elsewhere, on the upright plane through the building
            let y = h ? h.point.y - m.position.y : null;
            if (y === null) {
                const n = camera.getWorldDirection(new THREE.Vector3()); n.y = 0;
                const p = new THREE.Vector3();
                if (n.lengthSq() > 1e-6 && ray.ray.intersectPlane(new THREE.Plane(n.normalize(), 0), p)) y = p.y;
            }
            if (y !== null) S.lensGoal = Math.min(top, Math.max(bottom, y));
        }
        renderer.domElement.style.cursor = u && S.open ? 'pointer' : 'grab';
        if (!m) { tip.style.display = 'none'; return; }
        const r = stage.getBoundingClientRect();
        tip.style.display = 'block'; tip.style.left = `${event.clientX - r.left + 14}px`; tip.style.top = `${event.clientY - r.top + 12}px`;
        tip.textContent = u ? `${u.line} · ${u.use}` : `${SCENE.levels[m.userData.level].name} · ${m.userData.use ? useOf(m.userData.use)[0] : SCENE.shared}`;
    });
    renderer.domElement.addEventListener('pointerleave', () => { tip.style.display = 'none'; if (S.hover) { S.hover = null; paint(); } });
    renderer.domElement.addEventListener('pointerdown', (event) => { down = [event.clientX, event.clientY]; });
    renderer.domElement.addEventListener('pointerup', (event) => {
        // a pick is the expanded view's: in the hero the property lit is the one the page read
        if (!down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) return;
        // the small window opens whole on a click; a drag turns it
        if (S.corner) { expand(S.page || undefined); return; }
        if (!S.open) return;
        const m = hit(event)?.object;
        if (m?.userData.unit) choose(m.userData.unit);
    });

    // ---------------------------------------------------------------- the loop

    let live = false;       // everything below is set up: a frame can be drawn
    function resize() {
        const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
        renderer.setSize(w, h); labels.setSize(w, h);
        camera.aspect = w / h;
        placeFrame();
        // a new size empties the canvas: it is drawn again at once, even where the loop is asleep
        if (live) tick(performance.now());
        wake();
    }
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    function tick(now) {
        if (flight) {
            const t = Math.min(1, (now - flight.t0) / flight.ms), k = ease(t);
            controls.target.lerpVectors(flight.fromT, flight.toT, k);
            if (flight.toP) camera.position.lerpVectors(flight.fromP, flight.toP, k);
            if (t === 1) flight = null;
        }
        // the building slides to its place in the frame when the view changes
        S.shift.x += (S.shiftGoal.x - S.shift.x) * 0.14; S.shift.y += (S.shiftGoal.y - S.shift.y) * 0.14;
        const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
        camera.setViewOffset(w, h, S.shift.x, S.shift.y, w, h);
        const age = now - S.born;
        if (daylight.playing) {
            const p = daylight.playing, t = Math.min(1, (now - p.t0) / p.ms);
            daylight.minutes = p.from + (p.to - p.from) * t;
            applySun();
            if (t === 1) stopDay();
        }
        if (S.lensGoal !== null) S.lensY += (S.lensGoal - S.lensY) * 0.2;
        if (S.hover) {
            // the hovered outline breathes, so the eye finds it at once
            const pulse = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(now / 160));
            meshes.forEach(m => { if (m.userData.unit === S.hover) m.userData.edges.material.opacity = pulse; });
        }
        let moved = false;
        meshes.forEach(m => {
            if (age < m.userData.arrive) return;
            m.visible = true;
            const want = S.floors === 'apart' ? m.userData.level * APART : S.floors === 'lens' ? lensOffset(SCENE.levels[m.userData.level]) : 0;
            const y = m.position.y + (want - m.position.y) * 0.14;
            if (Math.abs(y - m.position.y) > 1e-3) { m.position.y = y; moved = true; }
        });
        if (moved) placeLabel();
        label.visible = !!S.chosen && age > arrived;
        if (label.visible) sideLabel(); else lastTurn = null;
        const goal = S.under ? 0.18 : 0.88;
        ground.material.opacity += (goal - ground.material.opacity) * 0.12;
        const k = ground.material.opacity / 0.88;
        lines.forEach(material => { material.opacity = material.userData.base * k; });
        if (S.open && SCENE.geo) {
            // the compass turns with the view: true north, from where the camera looks
            const v = controls.target.clone().sub(camera.position);
            const turn = `rotate(${(SCENE.geo.convergence - Math.atan2(v.x, -v.z) / RAD).toFixed(1)})`;
            const needle = chrome.querySelector('[data-cadb-needle]');
            if (needle && needle.getAttribute('transform') !== turn) needle.setAttribute('transform', turn);
        }
        controls.update();
        renderer.render(scene, camera);
        labels.render(scene, camera);
    }
    // it draws only while it is on screen, in a tab in front
    let running = false, onScreen = true;
    const shouldRun = () => !document.hidden && (S.open || S.corner || onScreen);
    function loop(now) {
        if (!shouldRun()) { running = false; return; }
        tick(now);
        requestAnimationFrame(loop);
    }
    function wake() { if (!running && shouldRun()) { running = true; requestAnimationFrame(loop); } }
    new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; follow(); wake(); }).observe(slot);
    document.addEventListener('visibilitychange', wake);
    new ResizeObserver(resize).observe(stage);

    // ---------------------------------------------------------------- start

    live = true;
    heroControls();
    resize();
    S.shift = { ...S.shiftGoal };
    daytime();
    paint();
    frame(true);
    slot.classList.add('is-live');

    /** The scene's own words, wherever the page shows them: the hero's caption, the small window's bar. */
    function nameScene() {
        const caption = slot.querySelector('.cadb-caption');
        if (caption) {
            caption.title = SCENE.caption[1];
            caption.querySelector('b').textContent = SCENE.title;
            caption.querySelector('span').textContent = `· ${SCENE.caption[0]}`;
        }
        corner.querySelector('[data-cadb-corner-label]').innerHTML = `<i></i>${esc(SCENE.corner)}`;
    }
    /** Another scene on stage. The same building drawn again — its property was read, so its pieces are known — keeps the view it had. */
    function load(next) {
        const again = next.key === SCENE.key;
        SCENE = next;
        S.hover = null; S.chosen = null; S.page = null;
        S.floors = 'together'; S.lensGoal = S.lensY = null; S.under = false;
        controls.maxPolarAngle = Math.PI * 0.62;
        build({ arrive: !again });
        nameScene();
        // the expanded view's controls are the scene's: its name, its sun or none, its note
        chrome.innerHTML = '';
        if (S.open) drawChrome();
        daytime();
        paint();
        if (!again) { frame(true); if (!calm && !S.open) controls.autoRotate = true; }
        wake();
    }
    /** The property the page's search read: lit in the building, if the building has it. */
    function select(reference) {
        const u = unitOf(upper(reference));
        S.page = u ? u.id : null;
        if (S.open) { renderPanel(); if (u) choose(u.id); return; }
        // the hero keeps the whole building in frame: the property lights up where it is
        choose(S.page, { move: false });
        follow();
        wake();
    }
    /**
     * The buildings the API has drawn for this page, by their key, and the read in flight for a reference. A
     * building's answer holds all its properties: reading another of them asks nothing more.
     */
    const answered = new Map(), asking = new Map();
    let told = 0;
    const holding = (reference) => [...answered.values()].find(scene => scene.units.some(u => u.id === reference)) || null;
    /**
     * The building of a property the page has READ, from the shapes routes: two calls (the building, then what
     * stands around it), through the page's own caller so they are logged and counted like every other. Never
     * for a list or a keystroke — a call is usage. `null` when the API draws no shape for it (404/409/503, or
     * no shapes routes on that service): this view then draws nothing for it.
     */
    function shapesOf(property) {
        const reference = upper(property?.cadastral_reference);
        const api = window.InfoniteCadastre;
        if (!reference || !property?.cadastre || typeof api?.call !== 'function') return Promise.resolve(null);
        const held = holding(reference);
        if (held) return Promise.resolve(held);
        if (!asking.has(reference)) {
            const path = (route) => `/shapes/${route}/${encodeURIComponent(property.cadastre)}/${encodeURIComponent(property.cadastral_reference)}`;
            asking.set(reference, (async () => {
                const building = await api.call('GET', path('building'), { kind: 'shapes', label: 'Read its building' });
                if (!building.ok || !building.data?.shape || !building.data?.location) return null;
                const around = await api.call('GET', path('surroundings'), { kind: 'shapes', label: 'Read the buildings around it' });
                const scene = sceneOf(building.data, around.ok ? around.data : null);
                answered.set(scene.key, scene);
                return scene;
            })().catch(error => { console.warn('[cadastre-building] the shapes did not draw:', error); return null; })
                .finally(() => asking.delete(reference)));
        }
        return asking.get(reference);
    }
    /**
     * What the page's answer is about (`cadastre:property`). A list lights a building this page already holds —
     * the sandbox's hand-drawn one, or one the API drew — if every reference in it is that building's. A property
     * READ asks the API for its building's shape (`shapesOf`) and puts it on stage when it comes. Any other
     * building lights nothing — the 3D view never draws a shape it does not know.
     */
    function show(detail) {
        const reference = upper(detail?.reference) || null;
        const references = [...listOf(detail?.candidates).map(row => upper(row.cadastral_reference)), reference].filter(Boolean);
        const holds = (scene) => references.length > 0 && references.every(r => scene.units.some(u => u.id === r));
        const scene = (holds(SCENE) && SCENE) || [...answered.values()].find(holds) || (holds(INVENTED) ? INVENTED : null);
        if (scene ? SCENE !== scene : SCENE !== home()) load(scene || home());
        const building = scene ? scene.key : null;
        if (building !== S.building) { S.building = building; S.hidden = null; }
        select(scene ? reference : null);
        const turn = ++told;
        if (!reference || !detail?.property) return;
        shapesOf(detail.property).then(drawn => {
            // another answer won meanwhile, or the API drew nothing: what is on stage stays
            if (turn !== told) return;
            if (drawn && drawn.units.some(u => u.id === reference)) {
                if (SCENE !== drawn) load(drawn);
                if (drawn.key !== S.building) { S.building = drawn.key; S.hidden = null; }
                select(reference);
                // the property card's «See it in the building» is drawn from `has`: the page draws it again
                document.dispatchEvent(new CustomEvent('cadastre:building-ready'));
            }
            // whether the property read is drawn now: the hero's one field (js/cadastre-quick.js) keeps its map when it is not
            document.dispatchEvent(new CustomEvent('cadastre:building-shown', { detail: { reference, drawn: !!unitOf(reference) } }));
        });
    }
    document.addEventListener('cadastre:property', (event) => show(event.detail));
    window.InfoniteBuilding = {
        /** Whether the scene on stage draws this cadastral reference. */
        has: (reference) => !!unitOf(upper(reference)),
        /** The expanded view, on a property of the scene if one is named. */
        open: (reference) => expand(reference === undefined ? undefined : upper(reference)),
        close: closeView,
    };
    document.dispatchEvent(new CustomEvent('cadastre:building-ready'));
    if (window.InfoniteCadastre?.answer) show(window.InfoniteCadastre.answer);
    // the hero's own building, until an answer is about another: the Capitol, from the showcase's static
    // landmarks (data/landmarks/) — a file of this site, not a call to the API
    fetch(new URL('../data/landmarks/capitol.json', import.meta.url)).then(r => (r.ok ? r.json() : null)).then(landmark => {
        if (!landmark?.building?.location) return;
        HOME = { ...sceneOf(landmark.building, landmark.surroundings), key: 'landmark:capitol',
            title: landmark.name, place: `Gran Vía 41 · ${landmark.place}`,
            badge: ['Real', "the state cadastre's own shapes"],
            caption: ["a real building, from the cadastre's shapes", "Madrid's Edificio Capitol, drawn from the Dirección General del Catastro's shapes, in the answer the shapes routes give. A sandbox search shows the sandbox's building instead."],
            corner: 'The Edificio Capitol' };
        HOME.geo = { ...HOME.geo, where: landmark.place };
        // nothing read yet, and nothing of the sandbox's on screen: the hero turns to it
        if (SCENE === INVENTED && !S.building) load(HOME);
    }).catch(() => { /* the hand-drawn building stays */ });
    wake();
}
