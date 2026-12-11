/**
 * Landmarks: recognisable buildings across Spain, drawn from the cadastres' own shapes — a dataset any demo page
 * can use, written in the SHAPE of the Cadastre API's shapes routes (design §10: GeoJSON, WGS 84, longitude
 * first; one source per layer). Each file in `data/landmarks/` holds the two answers a client would get:
 * `building` (GET /shapes/building/{cadastre}/{reference}) and `surroundings` (GET /shapes/surroundings/…).
 *
 *     import { index, get, mount } from '../js/landmarks.js';
 *     const list = await index();                  // every landmark, with where it is and what it carries
 *     const view = mount(element);                 // a 3D view in that element
 *     view.show(await get('capitol'));             // draw one
 *
 * THE DRAWING RULE (maintainer, 2026-12-09): nothing is drawn that the data does not carry. A building with a
 * layout is drawn unit by unit, floor by floor, as the cadastre drew them; one without is drawn by its outside
 * only. Heights are floors × FLOOR metres — the drawing's assumption, not the cadastre's, and said on screen.
 *
 * A FLOOR MAY BE MARKED (`show({ building, surroundings, floor: { level, text } })`, 2026-12-11) on a building
 * drawn by its outside only: the whole floor a property is on, as a band in the page's accent around the parts
 * that reach it — never the property itself, whose place on that floor the data does not carry. A building
 * with a layout draws its units, and a floor no part reaches is not drawn: `show` answers whether it was.
 *
 * A UNIT MAY BE MARKED (`show({ …, unit: { reference, text } })`, 2026-12-11) on a building drawn unit by unit:
 * every drawn piece the answer gives that `cadastral_reference` takes the page's accent, the rest of the
 * building turns to glass around it and its outline is seen through the building. A layout names the property
 * of a unit only where exactly one holds it, so a reference no drawn unit carries marks nothing — and `show`
 * says so (`marked`).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Metres a floor: the cadastres count floors, they do not measure them. */
export const FLOOR = 3;
const DATA = new URL('../data/landmarks/', import.meta.url);

export async function index() {
    // revalidated every time: the set changes when the landmarks are regenerated, the page does not
    const response = await fetch(new URL('index.json', DATA), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`landmarks index: ${response.status}`);
    return response.json();
}

export async function get(id) {
    const response = await fetch(new URL(`${encodeURIComponent(id)}.json`, DATA), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`landmark ${id}: ${response.status}`);
    return response.json();
}

/**
 * Longitude/latitude → metres east and north of an origin. Equirectangular: at a building's scale (under a
 * kilometre) it is within a centimetre of any projection — the three lines the API's reference gives a client.
 */
export function toLocal([lon0, lat0]) {
    const kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110540;
    return ([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * ky];
}

/** The unit colours: one palette for every 3D view of the showcase (js/use-colours.js). */
export { useOf } from './use-colours.js';
import { useOf } from './use-colours.js';

function shapeOf(polygon, local) {
    const rings = polygon.coordinates.map(ring => ring.map(local));
    const shape = new THREE.Shape(rings[0].map(([x, y]) => new THREE.Vector2(x, y)));
    rings.slice(1).forEach(hole => shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y)))));
    return shape;
}

function polygonsOf(geometry) {
    if (!geometry) return [];
    if (geometry.type === 'Polygon') return [geometry];
    if (geometry.type === 'MultiPolygon') return geometry.coordinates.map(coordinates => ({ type: 'Polygon', coordinates }));
    return [];
}

/** Whether a part of the building's outside has a floor at `level`: 0 the ground, -1 the first basement. */
export const reaches = (part, level) => Number.isInteger(level)
    && (level >= 0 ? level < Math.max(1, part?.floors_above_ground || 1) : -level <= (part?.floors_below_ground || 0));

/** The page's accent, as the application's theme has it now: the showcase's palette follows it (js/use-colours.js). */
function accent() {
    const colour = new THREE.Color(0x00a76f);
    try { colour.set(getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#00a76f'); } catch (_) { /* the house green */ }
    return colour;
}

/** A prism of a footprint from `base` to `base + height` metres, y up, north into the screen. */
function prism(geometry, local, base, height) {
    return polygonsOf(geometry).map(polygon => {
        const g = new THREE.ExtrudeGeometry(shapeOf(polygon, local), { depth: height, bevelEnabled: false });
        g.rotateX(-Math.PI / 2);
        g.translate(0, base, 0);
        return g;
    });
}

/**
 * A 3D view in `element`. `room`: how far the camera stands back from the building's bounding sphere —
 * 1.45 leaves room for a card over a corner; a band with nothing over the building can stand nearer.
 */
export function mount(element, { autoRotate = true, room = 1.45 } = {}) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    element.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 1, 8000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.6;
    controls.maxPolarAngle = Math.PI * 0.49;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9e1e8, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    scene.add(sun, sun.target);
    const group = new THREE.Group();
    scene.add(group);
    const tip = document.createElement('div');
    tip.className = 'lmk-tip';
    element.appendChild(tip);
    const pointer = new THREE.Vector2(), ray = new THREE.Raycaster();
    let picks = [], frameId = 0, hover = null;

    function clear() {
        group.traverse(o => { o.geometry?.dispose?.(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m?.dispose?.()); });
        group.clear();
        picks = [];
    }

    function size() {
        const { clientWidth: w, clientHeight: h } = element;
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(h, 1);
        camera.updateProjectionMatrix();
    }

    function show(landmark) {
        clear();
        const answer = landmark.building, around = landmark.surroundings;
        const local = toLocal(answer.location.coordinates);
        const box = new THREE.Box3();
        const edges = new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.35 });
        // the building's outside: its parts, each its own number of floors
        const parts = answer.shape?.parts || [];
        // a floor the API cannot place (no `level`: a floor no table knows) is never drawn — at no height it would be NaN
        const layout = (answer.layout?.floors || []).filter(floor => Number.isInteger(floor.level));
        const shell = parts.flatMap(p => prism(p.footprint, local, 0, Math.max(1, p.floors_above_ground || 1) * FLOOR));
        const under = parts.filter(p => p.floors_below_ground).flatMap(p => prism(p.footprint, local, -p.floors_below_ground * FLOOR, p.floors_below_ground * FLOOR));
        if (shell.length) {
            const g = mergeGeometries(shell);
            const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9, transparent: !!layout.length, opacity: layout.length ? 0.16 : 1, depthWrite: !layout.length }));
            mesh.castShadow = !layout.length; mesh.receiveShadow = true;
            group.add(mesh, new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), edges));
            g.computeBoundingBox(); box.union(g.boundingBox);
        }
        if (under.length) {
            const g = mergeGeometries(under);
            group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.18, depthWrite: false })));
        }
        // a floor marked on a building drawn by its outside: a band around the parts that reach it. Only the walls
        // of the band are drawn (an extrusion's second group; its caps would paint the roof of a top floor), and
        // they win the depth of the shell's own walls, which they lie on.
        let marked = false;
        const floor = landmark.floor;
        if (floor && !layout.length) {
            const primary = accent();
            const band = new THREE.LineBasicMaterial({ color: primary.clone().multiplyScalar(0.62) });
            parts.filter(p => reaches(p, floor.level)).flatMap(p => prism(p.footprint, local, floor.level * FLOOR, FLOOR)).forEach(g => {
                const walls = g.groups.find(group => group.materialIndex === 1);
                if (walls) g.setDrawRange(walls.start, walls.count);
                const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: primary, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
                mesh.userData = { text: floor.text || '' };
                group.add(mesh, new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), band));
                if (floor.text) picks.push(mesh);
                marked = true;
            });
        }
        // the layout: each unit on its floor, as the cadastre drew it. A unit marked takes the accent: it is opaque,
        // so it is drawn before the glass the rest turns to and shows through it, and its outline through everything.
        const upper = (reference) => String(reference || '').trim().toUpperCase();
        const wanted = layout.length ? upper(landmark.unit?.reference) : '';
        const chosen = !!wanted && layout.some(floor => floor.units.some(unit => upper(unit.cadastral_reference) === wanted));
        const lit = chosen ? accent() : null;
        const outline = chosen ? new THREE.LineBasicMaterial({ color: lit.clone().multiplyScalar(0.62), depthTest: false }) : null;
        layout.forEach(floor => floor.units.forEach(unit => {
            const [label, colour] = useOf(unit.use);
            const mine = chosen && upper(unit.cadastral_reference) === wanted;
            prism(unit.footprint, local, floor.level * FLOOR, FLOOR * 0.92).forEach(g => {
                const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: mine ? lit : colour, roughness: 0.8, transparent: chosen && !mine, opacity: chosen && !mine ? 0.5 : 1 }));
                mesh.castShadow = mesh.receiveShadow = true;
                mesh.userData = { text: `${mine && landmark.unit.text ? `${landmark.unit.text} · ` : ''}${floor.label} · ${label}${unit.surface ? ` · ${Number(unit.surface.value).toLocaleString('en')} m²` : ''}` };
                const lines = new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), mine ? outline : edges);
                if (mine) lines.renderOrder = 10;
                group.add(mesh, lines);
                g.computeBoundingBox(); box.union(g.boundingBox);
                picks.push(mesh);
            });
        }));
        marked = marked || chosen;
        // what stands around it: one block a building, faint
        const blocks = (around?.buildings || []).flatMap(b => prism(b.footprint, local, 0, Math.max(1, b.floors_above_ground || 1) * FLOOR));
        if (blocks.length) {
            const g = mergeGeometries(blocks);
            const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.55, roughness: 1 }));
            mesh.castShadow = mesh.receiveShadow = true;
            group.add(mesh, new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.25 })));
        }
        const ground = new THREE.Mesh(new THREE.CircleGeometry(600, 64), new THREE.ShadowMaterial({ opacity: 0.12 }));
        ground.rotateX(-Math.PI / 2); ground.position.y = -0.05; ground.receiveShadow = true;
        group.add(ground);
        // frame the building, not its street
        if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(30, 20, 30));
        const centre = box.getCenter(new THREE.Vector3()), span = box.getSize(new THREE.Vector3()).length();
        controls.target.copy(centre);
        // the whole building in view, a tower's top included: its bounding sphere fitted to the narrower of the two angles
        const half = THREE.MathUtils.degToRad(camera.fov / 2), narrower = Math.min(half, Math.atan(Math.tan(half) * camera.aspect));
        const distance = (span / 2) / Math.sin(narrower) * room;   // 1.45: room for the card over the top-left corner
        const towards = new THREE.Vector3(0.9, 0.55, 0.9).normalize().multiplyScalar(distance);
        camera.position.copy(centre).add(towards);
        camera.near = Math.max(0.5, span / 200); camera.far = span * 40; camera.updateProjectionMatrix();
        sun.position.set(centre.x - span, centre.y + span * 1.6, centre.z + span * 0.6);
        sun.target.position.copy(centre);
        const s = sun.shadow.camera; s.left = s.bottom = -span * 1.5; s.right = s.top = span * 1.5; s.far = span * 6; s.updateProjectionMatrix();
        return { marked };
    }

    function move(event) {
        const r = renderer.domElement.getBoundingClientRect();
        pointer.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(pointer, camera);
        const hit = ray.intersectObjects(picks, false)[0]?.object || null;
        if (hover && hover !== hit) hover.material.emissive?.setHex(0x000000);
        hover = hit;
        if (hit) {
            hit.material.emissive.setHex(0x1f3d33);
            tip.textContent = hit.userData.text;
            tip.style.transform = `translate(${event.clientX - r.left + 12}px, ${event.clientY - r.top + 12}px)`;
            tip.classList.add('is-on');
        } else tip.classList.remove('is-on');
    }
    renderer.domElement.addEventListener('pointermove', move);
    renderer.domElement.addEventListener('pointerleave', () => { tip.classList.remove('is-on'); if (hover) hover.material.emissive?.setHex(0x000000); hover = null; });
    renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; });
    const observer = new ResizeObserver(size);
    observer.observe(element);
    size();
    // drawn only while it can be seen: scrolled away, or taken out of the page (a view switched), it costs nothing
    let seen = true;
    const watcher = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
    watcher.observe(element);
    (function loop() {
        frameId = requestAnimationFrame(loop);
        if (!seen || !element.isConnected) return;
        controls.update(); renderer.render(scene, camera);
    })();

    return {
        show,
        dispose() { cancelAnimationFrame(frameId); observer.disconnect(); watcher.disconnect(); clear(); renderer.dispose(); element.innerHTML = ''; },
    };
}
