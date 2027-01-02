/**
 * home-hero.js — 🧪 EXPERIMENT (home hero): the customer's home in 3D, from the Cadastre API.
 *
 * Asked for by Ádler on 2026-12-09, as a «wow» for the results of Financial Rider and Spain Public
 * Administration: the person consults their bank or their administrations, and their home rises in 3D
 * at the top of the results, drawn from the cadastre. It may be deleted, so it lives here whole.
 *
 * WHAT IT DOES
 * - The hero: the customer's profile addresses (`data.customer.profile.addresses`), IN ORDER, until one is
 *   sure: each is searched in the Cadastre API (POST /properties/search) and, only if the answer names ONE building
 *   with certainty (`sure`, below), that building's shape is read (GET /shapes/building/…) and the hero is
 *   drawn in the header of the view the results open on: the address small under its title, and the building
 *   small on its right, turning slowly in the background, with «View in 3D» floating at its foot. Anything else draws nothing,
 *   says nothing, and the page stays as it was.
 * - The profile: every address the cadastre could be asked about gets a «View in 3D» in the profile's
 *   «Addresses» (js/results-kit.js, `openProfile`). Those are asked only when the person clicks.
 * - Both open the same whole-window view (`explore`).
 *
 * WHAT IT CALLS — every call is a use of the application, so:
 * - The hero: one search per address it tries — in order, skipping those that cannot be searched (no
 *   call), stopping at the first sure one — and one shape for that one. Nothing else: no surroundings,
 *   nothing «to detect». Cached in memory for the page (`asked`), per application, host and query: a
 *   view switched or a filter changed asks nothing again.
 * - Every other address: the same two calls, only when its «View in 3D» is clicked; then cached too.
 * - «Explore in 3D» (the whole window): one more, the buildings around it (GET /shapes/surroundings/…),
 *   only when it is opened, once per building and page. The hero never asks it.
 * - Never a call without an application chosen, nor for an address that cannot be sent as one
 *   (not in Spain, no postal code, no street number): those get no hero, and in the profile a short
 *   note saying why instead of a button.
 * - An application without the Cadastre permission (`product:cadastre` in production) is no error: the API
 *   answers the first search 403, and from then on the page asks nothing more and shows nothing of the
 *   experiment — no hero, no «View in 3D», no note (`refused`). Only the console says why. A sandbox
 *   application is never refused.
 * - Through the environment the showcase already uses (js/config.js): its secret goes in `X-APP-SECRET`
 *   and nowhere else, to the Cadastre API host js/cadastre.js would use for it (`hostOf`, the same rule).
 *
 * WHEN A SEARCH IS SURE (`verdictOf`) — it never draws a neighbour's house as «your home»:
 * - `match` is `building` or `unit`: the street and THAT number were found. `number-nearby`, `none`,
 *   anything else: not drawn.
 * - every candidate is the same building (cadastre, municipality, street, number), and its number is
 *   the one sent — a `7` is not a `7 B`;
 * - the probabilities the answer gives that building add up to SURE (0.9) or more. The ranking's bench
 *   (infonite.cadastre.ranking) found a first candidate at 0.9 or more right 99.8–100 % of the time.
 *   A building with more units than one page carries is summed over the page: a lower bound, so it can
 *   only refuse a sure building, never accept an unsure one.
 * - and the shape answer carries a `shape` and a `location`: no shape known, nothing drawn.
 *
 * YOUR HOME, NOT ONLY THE BUILDING (Ádler, 2026-12-09: «yes, try it»): whatever the address says beyond
 * the street and its number — `street_extra`, or what follows the number on the street line when the source
 * could not split it — is matched against the units of the building the search ALREADY returned
 * (`homeOf`): each candidate's staircase, block, entrance, floor and door. No call is added, and nothing
 * is guessed about what the text holds («3B» may be a floor and a door, «Esc 2 3B» a staircase too, «Portal
 * 4» an entrance): a candidate whose parts explain EVERY token of the text weighs its probability (half
 * if they read out of the usual order, block → entrance → staircase → floor → door), and the home is the
 * one that ends up with SURE (0.9) or more of the weight, on an answer that holds every candidate. Anything
 * short of that draws the building and says the home was not found — never a neighbour's flat.
 * A building's division has ONE name in the cadastre and another in each person's mouth (2026-12-11: a bank's
 * «bloque: PORTA 2 piso: 3 puerta: A» is the state cadastre's «Es:2 Pl:03 Pt:A»): a token said to be a
 * block, an entrance or a staircase is read as whichever of them the unit has, when it has none by the name
 * said (`reads`); and a word a source cut short still names its part («PORTA», «ESCAL»: `partsOf`).
 * A house of a row is given by its door (2026-12-11: «Puerta 7» is the cadastre's house 7, «Es:7 Pl:00
 * Pt:01»): a door reads as the house only when the text fits no unit under the names it says (`homeAmong`).
 * And it has other words than «casa»: «chalet», «vivienda» and «nº» name a house too (`PART_WORDS`) — and «N 7»
 * or «No 7», the «nº» of a keyboard with no sign, but only when the text fits no unit with its «N» a letter.
 *
 * THE DRAWING RULE (maintainer, 2026-12-09): the view never draws a shape it does not know. It draws
 * with js/landmarks.js (`mount`/`show`): with a `layout`, unit by unit on its floor, coloured by use
 * (js/use-colours.js); without one, the building's outside only. Heights are floors × FLOOR (3 m) — the
 * drawing's assumption, not the cadastre's, and the screen says so. Colours are the showcase's: the API
 * sends none. A home found in a building drawn by its outside lights the WHOLE floor it is on (`floorOf`,
 * 2026-12-11) — never a unit: where the home sits on that floor is not in the answer, and the screen says so.
 * In a building drawn unit by unit the home is its own drawn unit (`unitOf`), where the answer names it.
 * A house of a row lights nothing (`inRow`): its floor is every house's ground floor, and the drawing does
 * not say which of the houses it is — the home is named in words, with its metres.
 *
 * THE SWITCH: `ENABLED` below, for good; `?home-hero=off` in the page's address, for one visit.
 *
 * HOW TO REMOVE IT: delete this file and css/home-hero.css, then what is marked `EXPERIMENT (home hero)`:
 *     grep -rn "EXPERIMENT (home hero)" showcase
 * - flows/financial-rider/financial-rider-results.html and flows/es-public-administration/
 *   es-public-administration-results.html: in the head, the block between «from here» and «to here»
 *   (the stylesheet and the import map for three.js); at the end, the `<script type="module">`; and the
 *   one `offer(...)` line where the results are drawn;
 * - js/results-kit.js: the one `profile(...)` line in `openProfile`.
 * Then bump results-kit.js's `?v=` in the pages that load it. Nothing else knows it exists.
 *
 * Styles: css/home-hero.css (class prefix `hh-`).
 */
import { mount, reaches, FLOOR } from './landmarks.js?v=11';
import { useOf, useKey, cssOf, USE_ORDER } from './use-colours.js';

/** The experiment's switch. `false` and it does nothing at all: no hero, no button, no call. */
const ENABLED = true;
const on = ENABLED && new URLSearchParams(location.search).get('home-hero') !== 'off';

const API = '/api/cadastre/v1';
const MARKET = 'ES';
/** How much of a search's probability one building must hold to be drawn as the person's home. */
const SURE = 0.9;
/** The most candidates a search returns (`limit`'s maximum): a building's units fit in one page, mostly. */
const PAGE = 200;

const listOf = (value) => (Array.isArray(value) ? value : []);
const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const esc = (text) => String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fold = (text) => String(text ?? '').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^0-9a-z]+/g, '');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- where the Cadastre API answers

/** The production host, fixed; elsewhere read from the widgets host — the rule js/cadastre.js follows. */
const FIXED_HOSTS = { production: 'https://cadastre.infonite.io' };
const LOCAL_PORT = 2285;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost|.+\.test)$/i;

function hostOf(cfg) {
    if (FIXED_HOSTS[cfg.hostType]) return FIXED_HOSTS[cfg.hostType];
    // a host typed on the Cadastre API page for this environment is kept as its `cadastre` flow setting
    const kept = String(window.InfoniteConfigManager.getFlowSettings?.('cadastre', cfg)?.url || '').trim().replace(/\/+$/, '');
    if (/^https?:\/\/[^/?#]+$/i.test(kept)) return kept;
    try {
        const widgets = new URL(cfg.widgetUrl);
        if (LOCAL_HOST.test(widgets.hostname)) return `https://${widgets.hostname}:${LOCAL_PORT}`;
        if (/widgets/i.test(widgets.hostname)) return `${widgets.protocol}//${widgets.hostname.replace(/widgets/i, 'cadastre')}`;
    } catch (_) { /* no widgets URL to read it from */ }
    return '';
}

/** The application the showcase uses now, and where its Cadastre API is — or null: then nothing is asked. */
function application() {
    const cfg = window.InfoniteConfigManager?.getConfig?.();
    if (!cfg || cfg.isMock || !cfg.secret) return null;
    const base = hostOf(cfg);
    return base ? { cfg, base } : null;
}

/** Calls made, for whoever wants to check the budget: `InfoniteHomeHero.calls`. */
let calls = 0;
/**
 * The applications the Cadastre API refused (401, or 403: no `product:cadastre` in production), for the
 * page: the experiment is NOT AN ERROR for them — it disappears. No other address is asked, the profile
 * offers nothing, and a «View in 3D» already drawn goes away when its click is refused (Ádler, 2026-12-09).
 */
const refused = new Set();
const appKey = (app) => JSON.stringify([app.cfg.id, app.base]);
async function call(app, method, path, body = null) {
    if (refused.has(appKey(app))) return { ok: false, status: 403, data: null };
    calls += 1;
    console.info(`[home-hero] ${method} ${API}${path}`);
    try {
        const response = await fetch(`${app.base}${API}${path}`, {
            method,
            headers: { 'X-APP-SECRET': app.cfg.secret, 'Accept-Language': 'en', ...(body ? { 'Content-Type': 'application/json' } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (response.status === 401 || response.status === 403) refused.add(appKey(app));
        const text = await response.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch (_) { data = null; }
        return { ok: response.ok, status: response.status, data };
    } catch (error) {
        // on screen the experiment only disappears; why it did is said here, with the host that did not answer
        console.warn(`[home-hero] no answer from ${app.base}: ${error?.message || 'the request did not complete'}`);
        return { ok: false, status: 0, data: null };
    }
}

// ---------------------------------------------------------------- a profile address, as a search

/** Street types as people and banks write them, and the word sent as `street_type` (the API matches it loosely). */
const STREET_TYPES = {
    calle: 'Calle', c: 'Calle', cl: 'Calle', cll: 'Calle', kalea: 'Kalea', carrer: 'Carrer', rua: 'Rúa',
    avenida: 'Avenida', avda: 'Avenida', av: 'Avenida', avd: 'Avenida', etorbidea: 'Etorbidea', avinguda: 'Avinguda',
    plaza: 'Plaza', pza: 'Plaza', pl: 'Plaza', plz: 'Plaza', placa: 'Plaça', enparantza: 'Enparantza',
    paseo: 'Paseo', po: 'Paseo', ps: 'Paseo', pso: 'Paseo', passeig: 'Passeig', pasealekua: 'Pasealekua',
    ronda: 'Ronda', rda: 'Ronda', camino: 'Camino', cm: 'Camino', cno: 'Camino', carretera: 'Carretera', ctra: 'Carretera', cr: 'Carretera',
    travesia: 'Travesía', trva: 'Travesía', tr: 'Travesía', glorieta: 'Glorieta', gta: 'Glorieta', urbanizacion: 'Urbanización', urb: 'Urbanización',
    // the English codes some banks send («AVENUE DE …»): the type's word, never a guess at the name
    avenue: 'Avenida', street: 'Calle', square: 'Plaza', road: 'Carretera', promenade: 'Paseo', passage: 'Pasaje',
    bulevar: 'Bulevar', blvr: 'Bulevar', callejon: 'Callejón', cjon: 'Callejón', costanilla: 'Costanilla', cuesta: 'Cuesta', cta: 'Cuesta',
    pasaje: 'Pasaje', pje: 'Pasaje', via: 'Vía', rambla: 'Rambla', rbla: 'Rambla', alameda: 'Alameda', ald: 'Alameda',
};

/** Street type codes that mean different types by region (es_dgc.SIGLAS leaves them out for the same reason). */
const AMBIGUOUS_TYPES = new Set(['ca', 'ct', 'br', 'ar']);
/** The postal provinces where Catalan is spoken: Alicante, Balearics, Barcelona, Castellón, Girona, Lleida, Tarragona, Valencia. */
const CATALAN_POSTAL = /^(03|07|08|12|17|25|43|46)/;

/**
 * An address of the profile as the body of a search by address (`{ query }`) — or why it cannot be one
 * (`{ why }`, for the console), and then nothing is asked about it. What it needs: a Spanish postal code (it says where to look) and a
 * street with its number; `unit`, the text that may say which home in it (`homeOf` reads it).
 */
// ---------------------------------------------------------------- which home in the building

/** The parts of a unit, outermost first: the order an address writes them in. */
const PART_ORDER = ['block', 'entrance', 'staircase', 'house', 'floor', 'door'];
/**
 * The parts that divide a building before its floors. The cadastre records the division under ONE of these
 * names — the state's has a single field for it, its `Es` — and a person, or the form of the bank that asked
 * them, says «bloque», «portal» or «escalera» for that same thing (`reads`).
 */
const OUTER = new Set(['block', 'entrance', 'staircase', 'house']);
/** What a token read under another name of the building's division weighs: less than under its own. */
const OTHER_NAME = 0.8;
/** Words that say which part the next token is (folded, upper case). */
const PART_WORDS = {
    BLOQUE: 'block', BLOQ: 'block', BLQ: 'block', BL: 'block',
    PORTAL: 'entrance', PTL: 'entrance', PORT: 'entrance',
    ESCALERA: 'staircase', ESCAL: 'staircase', ESC: 'staircase', ES: 'staircase',
    // a house of a row, as its people call it: «Casa 7», «Chalet 7» (or «Chalé»), «Vivienda 7», «Nº 7» (`tokensOf` reads the sign)
    CASA: 'house', CHALET: 'house', CHALE: 'house', VIVIENDA: 'house', VIV: 'house', VVDA: 'house', NUMERO: 'house', NUM: 'house', NRO: 'house',
    PLANTA: 'floor', PLTA: 'floor', PISO: 'floor', PL: 'floor',
    PUERTA: 'door', PTA: 'door', PRTA: 'door', PT: 'door',
};
/** The whole words, for one a source cut short: a form's field of seven characters keeps «PORTA 2» of «PORTAL 2». */
const WHOLE_WORDS = ['BLOQUE', 'PORTAL', 'ESCALERA', 'PLANTA', 'PUERTA', 'CHALET', 'VIVIENDA', 'NUMERO'];
/**
 * The parts a word names, or null when it names none: its own (`PART_WORDS`), or the whole word it is
 * the first four letters or more of («PORTA», «ESCALER», «PUERT»). «PORTA» is also a door where Catalan,
 * Valencian or Galician is spoken, so it names both and the building's units say which it was.
 */
function partsOf(word) {
    const parts = new Set(PART_WORDS[word] ? [PART_WORDS[word]] : []);
    if (word.length >= 4) WHOLE_WORDS.filter(whole => whole !== word && whole.startsWith(word)).forEach(whole => parts.add(PART_WORDS[whole]));
    if (word === 'PORTA') parts.add('door');
    return parts.size ? parts : null;
}
/** A floor or a door as people write it, as the API's canonical value (infonite.cadastre.unit_parts). */
const FLOOR_WORDS = {
    BAJO: '0', BAJA: '0', BJ: '0', BJO: '0', PB: '0', BX: '0', BAIXOS: '0', BAIXA: '0', SOTANO: '-1',
    SEMISOTANO: 'semi-basement', SS: 'semi-basement', ENTRESUELO: 'mezzanine', ENTREPLANTA: 'mezzanine', ENTLO: 'mezzanine', ENTRESOL: 'mezzanine',
    PRINCIPAL: 'principal', PRAL: 'principal', ATICO: 'penthouse', AT: 'penthouse', BAJOCUBIERTA: 'attic',
};
const DOOR_WORDS = {
    IZQUIERDA: 'left', IZQDA: 'left', IZDA: 'left', IZQ: 'left', IZD: 'left', IZ: 'left', ESQUERRA: 'left',
    DERECHA: 'right', DCHA: 'right', DCH: 'right', DER: 'right', DRCHA: 'right', DR: 'right', DRETA: 'right',
    CENTRO: 'centre', CTRO: 'centre', CTR: 'centre', CEN: 'centre',
    FRENTE: 'front', FTE: 'front', INTERIOR: 'inside', INT: 'inside', EXTERIOR: 'outside', EXT: 'outside',
};
/** A door letter that is also the side it abbreviates — `D` is a letter in Madrid and «derecha» elsewhere. */
const SIDE_LETTERS = { D: 'right', I: 'left', C: 'centre' };

/**
 * The tokens of what an address says about the home — `{ text, parts }`, `parts` the ones a word or an
 * «º» says it may be (null: nothing says): «Esc 2, 3º B» → 2 (staircase), 3 (floor), B. Letters and
 * figures run together are told apart («3B», «ESC2»); the words that only name a part are not tokens
 * themselves, and two in a row — a form's label and the word typed in its field, «bloque: PORTAL 2» —
 * both speak for the token that follows. «Nº 7» and «N.º 7» are the word «número»: only with their sign and
 * a figure after it — an «N» alone stays the door letter it may be («3º N»). `bare` reads «N 7», «N. 7» and
 * «No 7» as that word too — the sign left out — when the figure carries no «º» or «ª» of its own («N 3º» is
 * a letter and a floor): a second reading, which `homeAmong` asks for only when the first fits no unit. An
 * «N» that a block, an entrance or a staircase is said to be stays its letter in both («Portal N 1 A»).
 */
function tokensOf(text, bare = false) {
    const signed = String(text ?? '').replace(/(^|[^\p{L}\d])n\s*\.?\s*[º°](?=\s*\d)/giu, '$1 NUMERO ');
    const named = (before) => [...(partsOf((/([A-Z]+)[^A-Z0-9]*$/.exec(before.normalize('NFKD').replace(/\p{M}+/gu, '').toUpperCase()) || [])[1] || '') || [])];
    const unsigned = (all, lead, word, at, whole) => (word.length === 1 && named(whole.slice(0, at + lead.length)).some(part => part !== 'house' && OUTER.has(part))
        ? all : `${lead} NUMERO `);
    const marked = (bare ? signed.replace(/(^|[^\p{L}\d])(no?)\s*\.?\s*(?=\d{1,3}(?!\s*[º°ª\d]))/giu, unsigned) : signed)
        .replace(/(\d{1,3})\s*[º°]/g, ' $1_F ').replace(/(\d{1,3})\s*ª/g, ' $1_O ');
    // «Sótano 2» is the second basement — floor -2 — not the basement's door 2
    const folded = marked.normalize('NFKD').replace(/\p{M}+/gu, '').toUpperCase().replace(/\bSOTANO\s*(\d{1,2})\b/g, ' $1_B ');
    const tokens = [];
    let parts = null;
    for (const chunk of folded.split(/[^A-Z0-9_]+/).filter(Boolean)) {
        for (const piece of /^\d+_[FOB]$/.test(chunk) ? [chunk] : (chunk.match(/\d+|[A-Z]+/g) || [])) {
            const named = partsOf(piece);
            if (named) { parts = new Set([...(parts || []), ...named]); continue; }
            const marked = /^(\d+)_([FOB])$/.exec(piece);
            if (marked?.[2] === 'B') { tokens.push({ text: String(-Number(marked[1])), parts: new Set(['floor']) }); parts = null; continue; }
            tokens.push({ text: marked ? marked[1] : piece, parts: parts || (marked?.[2] === 'F' ? new Set(['floor']) : null) });
            parts = null;
        }
    }
    return tokens;
}

/**
 * How a token said to be one of `said` reads as a unit's `part`: 1 under its own name, or with nothing
 * said; `OTHER_NAME` as the building's division under another name — only for a unit that has NO part by
 * the names said, so «escalera 2» never reads as the block of a unit that has a staircase; 0 otherwise.
 * A house and a staircase are one field of the cadastre (infonite.cadastre.unit_parts, `held_value`): 1.
 * A house of a row has one door of its own and its people give the house by it — «Puerta 7» for the
 * house the cadastre numbers 7, whose door is 1 like every other's: with `byDoor`, a door reads as the
 * house, at `OTHER_NAME`. `homeAmong` asks for it only when the text fits no unit under the names it says.
 */
function reads(said, part, have, byDoor = false) {
    if (!said || said.has(part)) return 1;
    if (!OUTER.has(part)) return 0;
    if (byDoor && part === 'house' && said.has('door')) return OTHER_NAME;
    const outer = [...said].filter(name => OUTER.has(name));
    if (!outer.length || outer.some(name => name in have)) return 0;
    return part === 'house' && said.has('staircase') ? 1 : OTHER_NAME;
}

/** How well a token reads as a unit's value of one part: 1 the same, 0.8 a door letter and its side, 0 not at all. */
function agreement(part, token, value) {
    const have = String(value ?? '').toUpperCase();
    if (!have) return 0;
    if (/^-?\d+$/.test(token)) return have.replace(/^(-?)0+(?=\d)/, '$1') === String(Number(token)) ? 1 : 0;
    if (part === 'floor') return FLOOR_WORDS[token] && FLOOR_WORDS[token].toUpperCase() === have ? 1 : 0;
    if (part === 'door') {
        const named = DOOR_WORDS[token];
        if (token === have || (named && named.toUpperCase() === have)) return 1;
        if ((SIDE_LETTERS[token] || '').toUpperCase() === have || (SIDE_LETTERS[have] && SIDE_LETTERS[have] === named)) return 0.8;
        return 0;
    }
    return token === have ? 1 : 0;
}

/**
 * How well one candidate's unit explains EVERY token: the best product of agreements over the ways of
 * giving each token a part of its own, halved if no way keeps the address's usual order. 0 when a token
 * is left unexplained — the text says something this unit is not. `byDoor`: a door may name a house (`reads`).
 */
function fitOf(tokens, unit, byDoor = false) {
    const have = {};
    listOf(unit).forEach(part => { if (isRecord(part) && part.part) have[part.part] = part.value; });
    let best = 0;
    const walk = (i, used, weight, last, ordered) => {
        if (i === tokens.length) { best = Math.max(best, weight * (ordered ? 1 : 0.5)); return; }
        const { text, parts: said } = tokens[i];
        for (const part of PART_ORDER) {
            if (used.has(part) || !(part in have)) continue;
            const a = reads(said, part, have, byDoor) * agreement(part, text, have[part]);
            if (!a) continue;
            used.add(part);
            walk(i + 1, used, weight * a, PART_ORDER.indexOf(part), ordered && PART_ORDER.indexOf(part) > last);
            used.delete(part);
        }
    };
    walk(0, new Set(), 1, -1, true);
    return best;
}

/**
 * The home among a sure building's candidates, from what the address says beyond the number — or null.
 * Each candidate weighs its probability times its fit (`fitOf`); the home is the one holding SURE or
 * more of the weight. Never on a page that does not hold every candidate: the home could be off it.
 * A door is read as a house (`reads`) only when the text fits NO unit under the names it says — so that
 * reading never takes a home from, nor adds a doubt to, a text some unit already explains. The same holds,
 * after it, for «N 7» and «No 7» read as «nº 7» (`tokensOf`, `bare`): each reading is tried only when the
 * ones before it fit no unit.
 */
function homeAmong(rows, text, complete) {
    const tokens = tokensOf(text);
    if (!tokens.length || !complete) return null;
    const share = rows.length ? 1 / rows.length : 0;
    const weigh = (said, byDoor) => rows.map(row => (Number(row.probability) || share) * fitOf(said, row.address?.unit, byDoor));
    const bare = tokensOf(text, true);
    let weights = [];
    for (const [said, byDoor] of [[tokens, false], [tokens, true], [bare, false], [bare, true]]) {
        weights = weigh(said, byDoor);
        if (weights.some(w => w > 0)) break;
    }
    const total = weights.reduce((sum, w) => sum + w, 0);
    if (!(total > 0)) return null;
    const top = weights.indexOf(Math.max(...weights));
    return weights[top] / total >= SURE ? rows[top] : null;
}

/** Whether what follows a number on the street line reads as a unit: some word, letter or «º» in it, never only figures. */
const unitLike = (text) => !/^[A-Za-z](\s|$)/.test(text) && tokensOf(text).some(t => t.parts || /[A-Z]/.test(t.text)) && tokensOf(text).length <= 4;

function readOf(address) {
    if (!isRecord(address)) return { why: 'no address' };
    const country = String(address.country || '').trim().toUpperCase();
    if (country && country !== MARKET) return { why: 'not in Spain' };
    const postal = String(address.zip_code || address.postal_code || '').trim();
    if (!/^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(postal)) return { why: 'no Spanish postal code' };
    let line = String(address.street || '').trim();
    let number = String(address.number || '').trim();
    let after = '';                                     // the floor and the door, when the street line carries them after its number
    if (!number) {
        // The number is read only where it cannot be anything else — a number misread could find a real
        // building next door, so an ambiguous line is not searched at all. The street name must hold no
        // figure, so the FIRST number after it is the street's: the number is never in `street_extra`, but
        // the floor and the door may be in the street line when the source could not split them (Ádler,
        // 2026-12-09) — then they follow the number, which is read only if they read as a unit (`unitLike`):
        //   «Calle Mayor 12» · «Avda. de la Paz 7B»: the one number, ending the part before a comma
        //   «Calle Mayor 12, 3º A» · «Calle Mayor 12 3º A» · «Calle Mayor 12 Esc 2 3B»: the number, then the unit
        //   «C/ Gran Vía, nº 41» · «Calle Mayor, 12» · «Calle Mayor, 12, 3B»: a part that is only the number
        //   «Calle 25 de Julio 3» (a figure in the name: «Calle» is no name) · «Calle Mayor 12 A 3» (12 A, or 12
        //   and A 3?) · «Calle Siglo 21 4» (only figures follow: Siglo 21, number 4?) — not searched
        const parts = line.split(',').map(part => part.trim());
        const NUMBER = String.raw`(?:n[º°o.]\s*|n[uú]m(?:ero)?\.?\s*)?`;
        const tail = new RegExp(String.raw`^(.*?\p{L}.*?)\s+${NUMBER}(\d{1,5}\s?[A-Za-z]?)$`, 'u').exec(parts[0]);
        const joined = new RegExp(String.raw`^(.*?\p{L}.*?)\s+${NUMBER}(\d{1,5}[A-Za-z]?)\s+(\S.*)$`, 'u').exec(parts[0]);
        const alone = new RegExp(String.raw`^${NUMBER}(\d{1,5}\s?[A-Za-z]?)$`, 'u').exec(parts[1] || '');
        if (tail && !/\d/.test(tail[1])) { line = tail[1]; number = tail[2]; after = parts.length === 2 ? parts[1] : ''; }
        else if (joined && !/\d/.test(joined[1]) && !STREET_TYPES[fold(joined[1])] && parts.length === 1 && unitLike(joined[3])) { line = joined[1]; number = joined[2]; after = joined[3]; }
        else if (!/\d/.test(parts[0]) && alone) { line = parts[0]; number = alone[1]; after = parts.length === 3 ? parts[2] : ''; }
        // the street line carries no number, or more than one it cannot tell apart: `street_extra` is never
        // read as the number — the source never puts it there
        else return { why: /\d/.test(line) ? 'its street line holds more than one number' : 'its street line holds no number' };
    }
    line = line.replace(/[\s,.;:-]+$/u, '').trim();
    if (!/^\d{1,5}\s?[A-Za-z]?$/.test(number) || !line) return { why: 'no street number' };
    // a leading street type, written out or abbreviated («C/», «Avda.»), goes apart
    let streetType = '';
    const head = /^([\p{L}]+)(?:\/|\.|º)?\s+(.+)$/u.exec(line) || /^([\p{L}]+)\/\s*(.+)$/u.exec(line);
    if (head && STREET_TYPES[fold(head[1])]) { streetType = STREET_TYPES[fold(head[1])]; line = head[2].trim(); }
    // a leading code that is a street type somewhere and a different one elsewhere («CA» is a calleja to the
    // state cadastre, a carrera to Navarra's, a calle to some banks: «CA LA CENTRIFUGA»): dropped from the
    // name and never sent as a type — a word the street's name does not hold lowers every candidate, and the
    // name alone finds it (2026-12-09). Not «CA» where Catalan is spoken: «Ca la Rosa», «Ca n'Oliver» are
    // names there («ca» is «casa»).
    else if (head && AMBIGUOUS_TYPES.has(fold(head[1])) && /\p{L}{3}/u.test(head[2]) && !/^\p{L}['’]/u.test(head[2])
        && !(fold(head[1]) === 'ca' && CATALAN_POSTAL.test(postal))) line = head[2].trim();
    if (!line) return { why: 'no street name' };
    const query = { postal_code: postal, street_name: line, number: number.replace(/\s+/g, '').toUpperCase() };
    if (streetType) query.street_type = streetType;
    const municipality = String(address.municipality || address.city || '').trim();
    if (municipality) query.municipality_name = municipality;
    // which home in it: everything the address says beyond the number, from wherever it says it — never sent,
    // matched against the building's units once they are known (`homeAmong`)
    const extra = String(address.street_extra || '').trim();
    const unit = [...new Set([after, extra].map(text => text.trim()).filter(Boolean))].join(' ') || null;
    return { query: { market: MARKET, address: query, limit: PAGE }, unit };
}
const queryOf = (address) => readOf(address).query || null;

// ---------------------------------------------------------------- asking, once

/**
 * What a search answered, read the hero's way: `sure` with the building's first candidate, or why not.
 * See «WHEN A SEARCH IS SURE» above.
 */
function verdictOf(search, query, unit) {
    if (!search.ok || !isRecord(search.data)) return { kind: search.status ? 'refused' : 'failed', status: search.status };
    const { match } = search.data;
    if (match !== 'building' && match !== 'unit') return { kind: 'not-sure', match };
    const rows = listOf(search.data.candidates).filter(isRecord);
    if (!rows.length) return { kind: 'not-sure', match };
    const building = (row) => [row.cadastre, row.address?.municipality_code, fold(row.address?.street_name), fold(row.address?.number)].join('|');
    if (new Set(rows.map(building)).size !== 1) return { kind: 'not-sure', match, why: 'several buildings' };
    if (fold(rows[0].address?.number) !== fold(query.address.number)) return { kind: 'not-sure', match, why: 'another number' };
    const reached = rows.reduce((sum, row) => sum + (Number(row.probability) || 0), 0);
    if (!(reached >= SURE)) return { kind: 'not-sure', match, reached };
    const complete = !search.data.truncated && listOf(search.data.candidates).length === Number(search.data.total);
    const home = unit ? homeAmong(rows, unit, complete) : null;
    return { kind: 'sure', match, reached, candidate: home || rows[0], home, asked: Boolean(unit) };
}

/** Every question asked on this page, by application, host and query: a Promise of its outcome. */
const asked = new Map();

/**
 * An address, through the API: the search and, if it is sure, the building's shape. At most two calls,
 * once per page — `retry` asks again only what failed to reach the API (a click, never the hero).
 */
function lookup(query, { retry = false, unit = null } = {}) {
    const app = application();
    if (!app || !query) return Promise.resolve({ kind: 'no-application' });
    const key = keyOf(app, query, unit);
    const held = asked.get(key);
    if (held && !(retry && held.settled?.kind === 'failed')) return held;
    const promise = (async () => {
        const verdict = verdictOf(await call(app, 'POST', '/properties/search', query), query, unit);
        if (verdict.kind !== 'sure') return verdict;
        const { cadastre, cadastral_reference: reference } = verdict.candidate;
        const shape = await call(app, 'GET', `/shapes/building/${encodeURIComponent(cadastre)}/${encodeURIComponent(reference)}`);
        if (!shape.ok) return { kind: shape.status ? 'no-shape' : 'failed', status: shape.status, match: verdict.match };
        const answer = shape.data;
        if (!isRecord(answer) || !answer.location || !listOf(answer.shape?.parts).length) return { kind: 'no-shape', match: verdict.match };
        return { ...verdict, building: answer };
    })();
    promise.then(outcome => { promise.settled = outcome; });
    asked.set(key, promise);
    return promise;
}
const keyOf = (app, query, unit = null) => JSON.stringify([app.cfg.id, app.base, query, unit]);

// ---------------------------------------------------------------- the words around a drawing

/** The home the address named among the building's units (`homeAmong`), or null. */
const homeOf = (outcome) => outcome.home || null;

/** The building as the cadastre spells it: its street and number, and where. */
function placeOf(outcome) {
    const a = outcome.candidate?.address || {};
    return {
        // a type the cadastre gives as its code («CL», «AV») is left out: «Gran Via 41» reads, «CL GRAN VIA 41» does not
        title: [String(a.street_type || '').length > 3 ? a.street_type : '', a.street_name, a.number].filter(Boolean).join(' ') || outcome.building.building_id || 'Your building',
        place: [a.postal_code, a.municipality_name].filter(Boolean).join(' '),
        // where the home is in the building, as the cadastre labels it — only when the search named one
        unit: homeOf(outcome) ? listOf(a.unit).map(part => part?.label).filter(Boolean).join(', ') : '',
    };
}
const hasLayout = (outcome) => listOf(outcome.building.layout?.floors).some(f => listOf(f.units).length);
const modeOf = (outcome) => (hasLayout(outcome) ? 'Its units, as the cadastre draws them' : 'Its outside only');
const HEIGHTS = `Heights are floors × ${FLOOR} m — the drawing's assumption, not the cadastre's.`;
/**
 * The floor to light for a home found in a building drawn by its outside only — `{ level, text }`, or null.
 * The level is the API's: the building answer's floor of that name, or its own unit for that reference; a
 * counted floor is its own level. Null when the home's address names no floor, when the building has a
 * layout (its units are drawn), or when the cartography's outside has no such floor — the register and the
 * cartography can disagree, and a floor the drawing does not have is not lit. Null too for a house of a row
 * (`inRow`): its floor is the ground floor of every house drawn, and lighting them all would point at
 * the neighbours' as much as at the home.
 */
function floorOf(outcome) {
    const home = homeOf(outcome);
    const said = listOf(home?.address?.unit).find(part => part?.part === 'floor');
    if (!said || hasLayout(outcome) || inRow(outcome)) return null;
    const answer = outcome.building;
    const own = listOf(answer.units).find(unit => unit?.cadastral_reference && unit.cadastral_reference === home.cadastral_reference);
    const named = listOf(answer.floors).find(floor => String(floor?.floor) === String(said.value));
    const level = [named?.level, own?.level, /^-?\d+$/.test(String(said.value)) ? Number(said.value) : null].find(Number.isInteger);
    if (!Number.isInteger(level) || !listOf(answer.shape?.parts).some(part => reaches(part, level))) return null;
    const label = named?.label || said.label || '';
    return { level, text: `Your home's floor${label ? ` · ${label}` : ''}` };
}
const LIT = 'The floor your home is on is lit whole: where on it the home sits, the cadastre does not say.';
/** Whether the home found is a house of a row — several houses the cadastre records as one building. */
const inRow = (outcome) => listOf(homeOf(outcome)?.address?.unit).some(part => part?.part === 'house');
const ROW = 'Your home is one of the houses drawn: which one, the cadastre\'s drawing does not say, so none is lit.';
/**
 * The home's own drawn unit in a building drawn unit by unit — `{ reference, text }`, or null. Only where
 * the answer's layout names it: the API gives a drawn unit its property's reference when exactly one
 * property holds it, so a home no drawn unit names is not lit — the building is drawn as it always was.
 */
function unitOf(outcome) {
    const reference = String(homeOf(outcome)?.cadastral_reference || '').trim().toUpperCase();
    if (!reference) return null;
    const drawn = listOf(outcome.building.layout?.floors).filter(floor => Number.isInteger(floor?.level))
        .some(floor => listOf(floor.units).some(unit => String(unit?.cadastral_reference || '').trim().toUpperCase() === reference));
    return drawn ? { reference, text: 'Your home' } : null;
}
const LIT_UNIT = 'Your home is the one in the page\'s accent: the rest of the building turns to glass around it.';
const noteOf = (outcome) => `${hasLayout(outcome)
    ? `Each unit is drawn on its floor, in the colour of its use.${unitOf(outcome) ? ` ${LIT_UNIT}` : ''}`
    : `The cadastre gives this building's outside, not its units: none is drawn.${floorOf(outcome) ? ` ${LIT}` : inRow(outcome) ? ` ${ROW}` : ''}`} ${HEIGHTS}`;
const attributionOf = (outcome) => [...new Set(listOf(outcome.building.sources).map(s => s?.attribution).filter(Boolean))].join(' · ');
/** The most floors above ground any part of the drawn shape has — the CARTOGRAPHY's count, what the drawing stacks. */
const floorsOf = (outcome) => Math.max(0, ...listOf(outcome.building.shape?.parts).map(p => Number(p.floors_above_ground) || 0));
const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
const wholeNumber = (value) => (Number.isInteger(value) && value >= 0 ? value : null);

/**
 * What the cadastre says about the building and, when the search named ONE property, about the home —
 * each figure with what it measures, and nothing it does not give. The floors are the REGISTER's, not
 * the cartography's the drawing stacks: the cadastre publishes both and they can disagree. They are
 * counted from the answer's `floors` — every floor the building's properties have a piece on, placed by
 * `level` — and only without them from `building.floors_*_ground`, which the state cadastre's loader
 * takes from ONE construction unit of the property (its largest piece's): a block whose garage is a
 * construction unit of its own read 1 basement there and 2 in `floors` (2026-12-09). The building's
 * metres add up its floors only when every floor is measured, the same way.
 */
function factsOf(outcome) {
    const register = isRecord(outcome.building.building) ? outcome.building.building : {};
    const levels = [...new Set(listOf(outcome.building.floors).map(f => f?.level).filter(Number.isInteger))];
    const above = levels.length ? levels.filter(l => l >= 0).length || null : wholeNumber(register.floors_above_ground);
    const below = levels.length ? levels.filter(l => l < 0).length : wholeNumber(register.floors_below_ground);
    const floors = above === null ? null
        : below ? `${count(above, 'floor')} above ground, ${below} below` : `${count(above, 'floor')} above ground`;
    const dwellings = wholeNumber(register.dwellings);
    const units = wholeNumber(register.units);
    const measured = listOf(outcome.building.floors).map(f => f?.surface);
    const kinds = new Set(measured.map(m => m?.kind));
    const metres = measured.reduce((sum, m) => sum + Number(m?.value), 0);
    const common = new Set(measured.map(m => m?.common_areas_included));
    const building = measured.length && kinds.size === 1 && !kinds.has(undefined) && Number.isFinite(metres) && metres > 0
        ? `${Math.round(metres).toLocaleString('en')} m² ${[...kinds][0]}${common.size === 1 && common.has(false) ? ' — common areas not counted' : ''}`
        : null;
    // the home: only a search that ended on one property knows which one it is
    const mine = homeOf(outcome);
    const home = mine && isRecord(mine.surface) && Number(mine.surface.value) > 0
        ? `${Math.round(Number(mine.surface.value)).toLocaleString('en')} m² ${mine.surface.kind}${mine.surface.common_areas_included === true ? ' — its share of the common areas included' : mine.surface.common_areas_included === false ? ' — common areas not counted' : ''}`
        : null;
    return {
        year: wholeNumber(register.year_built) ? `Built ${register.year_built}` : null,
        floors,
        short: above === null ? null : below ? `${count(above, 'floor')} + ${below} underground` : count(above, 'floor'),
        dwellings: dwellings !== null ? count(dwellings, 'dwelling') : null,
        homes: dwellings !== null ? count(dwellings, 'dwelling') + (units !== null && units !== dwellings ? ` · ${count(units, 'property', 'properties')} in all` : '') : null,
        lift: register.has_lift === true ? 'Lift' : null,
        building,
        home,
        // the cartography the drawing stacks, when it does not say what the register says
        drawn: above !== null && floorsOf(outcome) && floorsOf(outcome) !== above ? floorsOf(outcome) : null,
    };
}
const buildingLine = (f) => [f.year, f.floors, f.homes, f.lift].filter(Boolean).join(' · ');
const landmark = (outcome) => ({ building: outcome.building, surroundings: null, floor: floorOf(outcome), unit: unitOf(outcome) });

/**
 * The buildings around a sure building, asked when the whole window opens and kept on the outcome — which
 * is itself kept for the page, so it is asked once per building. Null when there is none to draw (no
 * application now, or the API did not give them): the building is then drawn alone.
 */
function surroundingsOf(outcome) {
    if (!outcome.around) {
        const app = application();
        if (!app) return Promise.resolve(null);
        const { cadastre, cadastral_reference: reference } = outcome.candidate;
        const asking = call(app, 'GET', `/shapes/surroundings/${encodeURIComponent(cadastre)}/${encodeURIComponent(reference)}`).then(answer => {
                // a call that never reached the API is asked again the next time the window opens; any answer is kept
                if (!answer.status && outcome.around === asking) outcome.around = null;
                return answer.ok && isRecord(answer.data) ? answer.data : null;
            });
        outcome.around = asking;
    }
    return outcome.around;
}

// ---------------------------------------------------------------- the hero

let hero = null;          // { element, stage, view, key, landing }
let offered;              // the query the hero stands for, as its key

function removeHero() {
    if (!hero) return;
    hero.view?.dispose();
    hero.element.remove();
    hero.stage.remove();
    hero.open.remove();
    hero = null;
}

/** The header of the view the results opened on: Financial Rider's global position, Spain Public Administration's summary (under a product preset, its first record). */
const VIEW_HEAD = '#dashboardContainer .rk-page > .rk-head';
const titleOf = (head) => head?.querySelector('.rk-title')?.textContent.trim() || '';

/**
 * Where the hero lives (Ádler, 2026-12-09): inside the header of the view the results open on — the address,
 * small, under its title («Hello, …» and «View profile» in Financial Rider); the building small on that
 * header's right, at the title's height, in the background, with «View in 3D» floating at its foot. That view is drawn again each
 * time it is shown, so the hero goes back into the new header (`watch`) — no hook in the pages for it.
 */
function place() {
    if (!hero?.landing) return;
    const head = [...document.querySelectorAll(VIEW_HEAD)].find(h => titleOf(h) === hero.landing);
    if (!head || head.contains(hero.element)) return;
    head.classList.add('hh-host');
    (head.querySelector(':scope > .min-w-0') || head).appendChild(hero.element);
    head.appendChild(hero.stage);
    head.appendChild(hero.open);
}
let watching = false;
function watch() {
    const views = document.getElementById('dashboardContainer');
    if (watching || !views) return;
    watching = true;
    new MutationObserver(() => place()).observe(views, { childList: true, subtree: true });
}

/** The hero's one line: the short form of the facts (the whole window says each in full). */
function heroFacts(outcome) {
    const f = factsOf(outcome);
    const metres = f.home ? `your home ${f.home.split(' — ')[0]}` : f.building ? `building ${f.building.split(' — ')[0]}` : null;
    const line = [f.year, f.short, f.dwellings, metres].filter(Boolean).join(' · ');
    return line ? `<p class="hh-facts-line">${esc(line)}</p>` : '';
}

function drawHero(outcome, key, landing) {
    removeHero();
    const { title, place: where, unit } = placeOf(outcome);
    const element = document.createElement('div');
    element.className = 'hh';
    element.setAttribute('role', 'group');
    element.setAttribute('aria-label', 'Your home, from the cadastre');
    element.innerHTML = `
        <button type="button" class="hh-hide" data-hh-hide title="Hide it for this visit" aria-label="Hide it for this visit"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        <span class="hh-eyebrow"><i class="fa-solid fa-flask" aria-hidden="true"></i> Experiment · your home, from the Cadastre API</span>
        <div class="hh-line">
            <span class="hh-address"><i class="fa-solid fa-house" aria-hidden="true"></i><b>${esc(title)}</b>${unit ? `<em class="hh-unit">${esc(unit)}</em>` : ''}${where ? `<span>${esc(where)}</span>` : ''}</span>
        </div>
        ${heroFacts(outcome)}
        <p class="hh-note"><span class="hh-mode">${esc(modeOf(outcome))}</span> ${floorOf(outcome) ? 'Your home\'s floor is lit. ' : unitOf(outcome) ? 'Your home is lit. ' : ''}${esc(HEIGHTS)}${attributionOf(outcome) ? ` <span class="hh-source">${esc(attributionOf(outcome))}</span>` : ''}</p>`;
    const stage = document.createElement('div');
    stage.className = 'hh-stage';
    stage.setAttribute('aria-hidden', 'true');
    // «View in 3D» floats by the building, not in the card (Ádler, 2026-12-09: it saves the card a line)
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'hh-btn hh-open';
    open.innerHTML = '<i class="fa-solid fa-cube" aria-hidden="true"></i> View in 3D';
    open.addEventListener('click', () => explore(outcome));
    hero = { element, stage, open, view: null, key, landing };
    place();
    if (!element.isConnected) { hero = null; return; }   // the view it belongs to is gone already
    try {
        hero.view = mount(stage, { autoRotate: !calm, room: 0.86 });
        hero.view.show(landmark(outcome));
    } catch (error) {
        // no WebGL, or three.js did not load: no hero, as if nothing had been found
        console.warn('[home-hero] the 3D view did not start:', error);
        removeHero();
        return;
    }
    element.addEventListener('click', (event) => {
        if (event.target.closest('[data-hh-hide]')) removeHero();
    });
    watch();
    requestAnimationFrame(() => { element.classList.add('is-in'); stage.classList.add('is-in'); open.classList.add('is-in'); });
}

/**
 * What the results pages call once their results are drawn: the profile, whose addresses are tried IN
 * ORDER for the hero (Ádler, 2026-12-09: «if the first one does not come out, why not the second?»).
 * One that cannot be searched costs nothing and is skipped; one searched without a sure answer gives
 * way to the next; the first sure one is drawn and the walk stops. Each address is asked at most once
 * per page (`lookup`), so the same profile again asks nothing (and keeps a hidden hero hidden); another
 * profile replaces it.
 */
function offer(profile) {
    if (!on) return;
    const read = listOf(profile?.addresses).filter(isRecord).map((address, i) => ({ ...readOf(address), n: i + 1 }));
    const queries = [...new Map(read.filter(r => r.query).map(r => [JSON.stringify([r.query, r.unit]), r])).values()];
    const key = queries.length ? JSON.stringify(queries.map(r => [r.query, r.unit])) : null;
    if (key === offered) return;
    offered = key;
    // why an address was skipped, without the address itself: the console is no place for a person's home
    read.forEach(r => {
        if (!r.query) console.info(`[home-hero] address ${r.n} is not searched (${r.why}).`);
        else if (!r.unit) console.info(`[home-hero] address ${r.n}: it says nothing beyond its number — the building, not the home.`);
    });
    if (!read.length) console.info('[home-hero] no hero: the profile has no address.');
    else if (!queries.length) console.info('[home-hero] no hero: no address of the profile can be searched.');
    else if (!application()) console.info('[home-hero] no hero: no application chosen, or a mock one — nothing is asked.');
    removeHero();
    const landing = titleOf(document.querySelector(VIEW_HEAD));
    (async () => {
        for (const [i, { query, unit, n }] of queries.entries()) {
            const outcome = await lookup(query, { unit });
            if (offered !== key || outcome.kind === 'no-application') return;
            if (outcome.kind === 'sure') {
                if (outcome.asked && !homeOf(outcome)) console.info(`[home-hero] address ${n}: what it says beyond its number fits no single unit of the building with certainty — the building is drawn, not the home.`);
                drawHero(outcome, key, landing);
                return;
            }
            // the application, not the address: every other address would be refused the same way
            if (outcome.kind === 'refused' && (outcome.status === 401 || outcome.status === 403)) {
                console.info(`[home-hero] no hero: ${outcome.status === 403 ? 'this application has no Cadastre permission (product:cadastre) in production' : 'the Cadastre API did not accept the application'} (${outcome.status}); no other address is asked.`);
                return;
            }
            console.info(`[home-hero] address ${n}: the cadastre's answer is not sure (${outcome.kind}${outcome.match ? `, ${outcome.match}` : ''})${i + 1 < queries.length ? ' — the next one is tried' : ''}.`);
        }
    })().catch(error => console.warn('[home-hero] nothing drawn:', error));
}

// ---------------------------------------------------------------- the whole window

let open = null;          // { element, view }

function closeExplore() {
    if (!open) return;
    open.view?.dispose();
    open.element.remove();
    open = null;
    document.documentElement.classList.remove('hh-locked');
}

function explore(outcome) {
    closeExplore();
    const { title, place, unit } = placeOf(outcome);
    const uses = [...new Set(listOf(outcome.building.layout?.floors).flatMap(f => listOf(f.units).map(u => useKey(u.use))).filter(Boolean))]
        .sort((a, b) => USE_ORDER.indexOf(a) - USE_ORDER.indexOf(b));
    const facts = factsOf(outcome);
    const units = listOf(outcome.building.layout?.floors).reduce((n, f) => n + listOf(f.units).length, 0);
    const element = document.createElement('div');
    element.className = 'hh-view';
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('aria-label', `${title} in 3D`);
    element.innerHTML = `
        <div class="hh-view-stage"></div>
        <div class="hh-view-top">
            <div class="hh-view-card">
                <span class="hh-eyebrow"><i class="fa-solid fa-flask" aria-hidden="true"></i> Experiment · Cadastre API</span>
                <b>${esc(title)}</b>
                ${place || unit ? `<span>${esc([unit, place].filter(Boolean).join(' · '))}</span>` : ''}
                <div class="hh-facts">
                    <em class="is-mode">${esc(modeOf(outcome))}</em>
                    ${[facts.year, facts.floors, facts.homes, facts.lift].filter(Boolean).map(text => `<em>${esc(text)}</em>`).join('')}
                    ${units ? `<em>${units} unit${units === 1 ? '' : 's'} drawn</em>` : ''}
                </div>
                ${facts.home || facts.building ? `<dl class="hh-metres">${facts.home ? `<dt>Your home</dt><dd>${esc(facts.home)}</dd>` : ''}${facts.building ? `<dt>The building</dt><dd>${esc(facts.building)}</dd>` : ''}</dl>` : ''}
                ${homeOf(outcome) ? '' : `<span class="hh-why">${esc(outcome.asked
                    ? 'Your home itself is not named: what the bank\'s address says beyond the number fits no single unit of this building in the cadastre with certainty, so only the building is shown.'
                    : 'Your home itself is not named: the bank\'s address says nothing beyond the street number, so only the building is shown.')}</span>`}
            </div>
            <button type="button" class="hh-btn" data-hh-close title="Back to the page (Esc)"><i class="fa-solid fa-xmark" aria-hidden="true"></i> Close</button>
        </div>
        ${uses.length ? `<div class="hh-legend">${unitOf(outcome) ? '<span><i style="background:var(--primary, #00a76f)"></i>Your home</span>' : ''}${uses.map(use => `<span><i style="background:${cssOf(useOf(use)[1])}"></i>${esc(useOf(use)[0])}</span>`).join('')}</div>` : ''}
        <p class="hh-view-note">${esc(noteOf(outcome))}${facts.drawn ? ` ${esc(`The drawing stacks the floors of the cadastre's cartography, up to ${facts.drawn} above ground; its register counts ${facts.floors}. The cadastre publishes both, and here they differ.`)}` : ''}${attributionOf(outcome) ? ` <b>${esc(attributionOf(outcome))}</b>` : ''}</p>`;
    document.body.appendChild(element);
    document.documentElement.classList.add('hh-locked');
    let view = null;
    try {
        view = mount(element.querySelector('.hh-view-stage'), { autoRotate: !calm });
    } catch (error) {
        console.warn('[home-hero] the 3D view did not start:', error);
        element.querySelector('.hh-view-stage').innerHTML = '<p class="hh-view-none">This browser cannot draw in 3D.</p>';
    }
    if (view) {
        // the street around it comes first, so the camera frames the scene once and does not jump
        const waiting = document.createElement('p');
        waiting.className = 'hh-view-wait';
        waiting.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Reading the buildings around it';
        element.appendChild(waiting);
        surroundingsOf(outcome).catch(() => null).then(around => {
            waiting.remove();
            if (open?.view !== view) return;
            view.show({ building: outcome.building, surroundings: around, floor: floorOf(outcome), unit: unitOf(outcome) });
            if (listOf(around?.buildings).length) element.querySelector('.hh-view-note')?.insertAdjacentText('afterbegin', `The ${around.buildings.length} buildings around it are drawn by their outside, faint. `);
        });
    }
    element.addEventListener('click', (event) => { if (event.target.closest('[data-hh-close]')) closeExplore(); });
    open = { element, view };
    element.querySelector('[data-hh-close]').focus({ preventScroll: true });
}

// Esc closes the whole window first — and only it, not the profile it may have been opened over
window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !open) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    closeExplore();
}, true);

// ---------------------------------------------------------------- the profile's addresses

const NOT_SURE = 'Not found in the cadastre with certainty';
/** An address that is never searched says so, briefly, with the reason in its tooltip (`readOf`'s `why`). */
const UNSEARCHABLE = {
    'its street line holds no number': ['no street number', 'The address carries no street number, so its building cannot be looked up. The floor and the door are never read as one.'],
    'its street line holds more than one number': ['street number unclear', 'The street number cannot be told apart from the rest of the address: a misread number would find the building next door.'],
    'no street number': ['no street number', 'The address carries no street number, so its building cannot be looked up.'],
    'not in Spain': ['outside Spain', 'Only addresses in Spain can be looked up in the cadastre for now.'],
    'no Spanish postal code': ['no postal code', 'The address carries no Spanish postal code, so its building cannot be looked up.'],
};
const shortOf = () => NOT_SURE;
const note = (text, title) => `<small title="${esc(title)}">${esc(text)}</small>`;
const whyNot = (outcome) => (outcome.kind === 'failed' ? 'The Cadastre API did not answer. Try again.'
    : outcome.kind === 'refused' && outcome.status === 403 ? 'This application has no Cadastre permission (product:cadastre) in production: the API refused the question (403).'
    : outcome.kind === 'refused' ? `The Cadastre API refused the question (${outcome.status}).`
        : outcome.kind === 'no-shape' ? 'The cadastre found the building, and holds no shape of it: nothing is drawn that is not known.'
            : outcome.match === 'number-nearby' ? 'The street was found, not that number: a neighbour\'s building is never drawn as this one.'
                : 'The cadastre does not name one building for this address with enough certainty: nothing is drawn.');

/**
 * What js/results-kit.js calls once the profile is drawn: a «View in 3D» on every address the cadastre
 * could be asked about, and a short note on every other one saying why not (no street number, outside
 * Spain, no application chosen…). Clicking asks (an address the hero tried is answered already).
 */
function profile(modal, addresses) {
    if (!on || !modal) return;
    const app = application();
    // an application the Cadastre API refused: nothing of the experiment, not even a note
    if (app && refused.has(appKey(app))) return;
    const rows = [...modal.querySelectorAll('.rk-address')];
    listOf(addresses).forEach((address, i) => {
        const row = rows[i];
        if (!row) return;
        const { query, why, unit } = readOf(address);
        const slot = document.createElement('span');
        slot.className = 'hh-addr';
        row.appendChild(slot);
        // nothing is asked about these, and the row says why instead of staying silent
        if (!query) {
            const [short, long] = UNSEARCHABLE[why] || ['address incomplete', 'The address is not complete enough to look its building up.'];
            slot.innerHTML = note(`Not in the cadastre · ${short}`, long);
            return;
        }
        if (!app) { slot.innerHTML = note('3D needs an application', 'Choose an application (not a mock one) to look this building up in the Cadastre API.'); return; }
        const known = asked.get(keyOf(app, query, unit))?.settled;
        if (known && known.kind !== 'sure' && known.kind !== 'failed') { slot.innerHTML = note(shortOf(known), whyNot(known)); return; }
        slot.innerHTML = '<button type="button" class="hh-addr-btn" title="This address\'s building, from the Cadastre API (EXPERIMENT)"><i class="fa-solid fa-cube" aria-hidden="true"></i> View in 3D</button>';
        const button = slot.querySelector('button');
        button.addEventListener('click', () => {
            button.disabled = true;
            button.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Looking it up';
            lookup(query, { retry: true, unit }).then(outcome => {
                if (outcome.kind === 'sure') {
                    button.disabled = false;
                    button.innerHTML = '<i class="fa-solid fa-cube" aria-hidden="true"></i> View in 3D';
                    explore(outcome);
                } else if (outcome.kind === 'failed') {
                    button.disabled = false;
                    button.title = whyNot(outcome);
                    button.innerHTML = '<i class="fa-solid fa-rotate-right" aria-hidden="true"></i> Try again';
                } else if (outcome.kind === 'refused' && (outcome.status === 401 || outcome.status === 403)) {
                    // no permission is no error: every «View in 3D» of the profile goes, quietly
                    modal.querySelectorAll('.hh-addr').forEach(each => each.remove());
                } else {
                    slot.innerHTML = note(shortOf(outcome), whyNot(outcome));
                }
            });
        });
    });
}

/** An experiment never breaks the page it sits in: whatever it throws stays here (Ádler, 2026-12-09). */
const contained = (run) => (...args) => {
    try { return run(...args); } catch (error) { console.warn('[home-hero] left out:', error); return undefined; }
};

window.InfoniteHomeHero = {
    offer: contained(offer),
    profile: contained(profile),
    /** How many calls this page made to the Cadastre API. */
    get calls() { return calls; },
};

// results drawn before this module loaded: the hero is offered now
if (on && window.currentResultData?.data?.customer?.profile) window.InfoniteHomeHero.offer(window.currentResultData.data.customer.profile);
