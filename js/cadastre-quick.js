/**
 * cadastre-quick.js
 * The hero of the Cadastre API page (apis/cadastre.html, `#cadb`) as a demo of an address field: ONE field,
 * filled with Enter alone. A postal code first — five digits give the province and narrow the towns and the
 * streets — or a province's or a city's name; then the town if the postal code covers several, the street,
 * the number, and whatever still tells the properties at that number apart (staircase, floor, door, from the
 * answer's units). What is settled stays in the field as chips, before the text.
 *
 * The keyboard: Enter accepts the first suggestion, the arrows move between them, Backspace in an empty field
 * goes back one step (a step that settled itself goes with it), Esc leaves. A step with one answer settles
 * itself: the fewest steps possible.
 *
 * Behind it: the building in 3D (js/cadastre-building.js) gives way to a map of Spain while the field is in
 * use (assets/maps/spain-provinces.svg), centred on the province a postal code or a name points at. The
 * property found is announced with `cadastre:property`, as the page announces its own: the 3D view asks the
 * shapes routes for its building and, when it draws it, the building comes back with the property lit. A
 * building it holds no shape for is never drawn: the map stays, on its province.
 *
 * Every call to the Cadastre API is usage. So each step asks ONE list — the towns of a postal code or a
 * province, the streets of a town, the numbers of a street, the properties at a number — and what is typed
 * filters it HERE. Only when a list came cut (`truncated`: a city's thousands of streets) is what is typed
 * sent as `q`, once per pause in the typing, and an answer that came whole is filtered for the letters that
 * follow. A province is read off this file's own table and the map: no call. Every call goes through the
 * page's own caller (`InfoniteCadastre.call`), so it is in the page's log and its count.
 *
 * What stops the field is said ON the field (`stopOf`, Ádler 2026-12-11): the API out of reach, a refusal, a
 * production application that does not hold the capability, a province no cadastre answers for today. A notice under it — red for the connection or a refusal, amber for
 * data that is not loaded — says what happened, where and why, with the way out as a button; the field takes
 * its colour and the title says it too. It shows before anything is typed when the page already knows the API
 * cannot be reached, or that the application lacks `product:cadastre` (`cadastre:reach`, js/cadastre.js) — and
 * then nothing is asked at all: the refusal is known. A field that fails without a sign reads as a broken service.
 *
 * Examples: the sandbox's invented building for a sandbox application; for a production one, only public
 * buildings the page already uses (the Palacio de Navarra, the Guggenheim, Vitoria's City Hall) — never a
 * home.
 *
 * Styles: css/cadastre-quick.css (class prefix `cadq-`).
 */
(function () {
    'use strict';

    const R = window.InfoniteResults;
    const Config = window.InfoniteConfigManager;
    const esc = R.esc;
    const fold = R.fold;
    const listOf = (value) => (Array.isArray(value) ? value : []);

    const MARKET = 'ES';
    const MAP_URL = '../assets/maps/spain-provinces.svg?v=1';
    /** A province's municipalities, in the same frame: fetched the first time the province is marked, never before. */
    const TOWNS_URL = (code) => `../assets/maps/municipalities/es-${code}.svg?v=1`;
    /** The longest a step's list may come in one answer: the most the API gives. */
    const WHOLE = 200;
    /** Letters before a cut list is asked with what is typed (`q`), and the pause that asks it. */
    const MIN_Q = { where: 3, town: 2, street: 3 };
    const PAUSE = 350;

    /** The INE's provinces and autonomous cities: their official names and the other names people type. */
    const PROVINCES = {
        '01': ['Araba/Álava', 'alava araba'], '02': ['Albacete'], '03': ['Alacant/Alicante'], '04': ['Almería'], '05': ['Ávila'],
        '06': ['Badajoz'], '07': ['Illes Balears', 'baleares mallorca'], '08': ['Barcelona'], '09': ['Burgos'], '10': ['Cáceres'],
        '11': ['Cádiz'], '12': ['Castelló/Castellón'], '13': ['Ciudad Real'], '14': ['Córdoba'], '15': ['A Coruña', 'la coruna'],
        '16': ['Cuenca'], '17': ['Girona', 'gerona'], '18': ['Granada'], '19': ['Guadalajara'], '20': ['Gipuzkoa', 'guipuzcoa'],
        '21': ['Huelva'], '22': ['Huesca'], '23': ['Jaén'], '24': ['León'], '25': ['Lleida', 'lerida'], '26': ['La Rioja'],
        '27': ['Lugo'], '28': ['Madrid'], '29': ['Málaga'], '30': ['Murcia'], '31': ['Navarra', 'nafarroa'], '32': ['Ourense', 'orense'],
        '33': ['Asturias'], '34': ['Palencia'], '35': ['Las Palmas', 'gran canaria'], '36': ['Pontevedra'], '37': ['Salamanca'],
        '38': ['Santa Cruz de Tenerife', 'tenerife'], '39': ['Cantabria'], '40': ['Segovia'], '41': ['Sevilla'], '42': ['Soria'],
        '43': ['Tarragona'], '44': ['Teruel'], '45': ['Toledo'], '46': ['València/Valencia'], '47': ['Valladolid'], '48': ['Bizkaia', 'vizcaya'],
        '49': ['Zamora'], '50': ['Zaragoza'], '51': ['Ceuta'], '52': ['Melilla'],
    };
    /**
     * Each province's capital: a town a person may type first. Its province is known from here, and the town is
     * then asked of that province's list by its name — one call. Any other town needs its province or its
     * postal code first: the API lists a province's towns, or a postal code's, never the whole country's.
     */
    const CAPITALS = {
        '01': 'Vitoria-Gasteiz', '02': 'Albacete', '03': 'Alicante/Alacant', '04': 'Almería', '05': 'Ávila', '06': 'Badajoz', '07': 'Palma',
        '08': 'Barcelona', '09': 'Burgos', '10': 'Cáceres', '11': 'Cádiz', '12': 'Castellón de la Plana', '13': 'Ciudad Real', '14': 'Córdoba',
        '15': 'A Coruña', '16': 'Cuenca', '17': 'Girona', '18': 'Granada', '19': 'Guadalajara', '20': 'Donostia/San Sebastián', '21': 'Huelva',
        '22': 'Huesca', '23': 'Jaén', '24': 'León', '25': 'Lleida', '26': 'Logroño', '27': 'Lugo', '28': 'Madrid', '29': 'Málaga', '30': 'Murcia',
        '31': 'Pamplona/Iruña', '32': 'Ourense', '33': 'Oviedo', '34': 'Palencia', '35': 'Las Palmas de Gran Canaria', '36': 'Pontevedra',
        '37': 'Salamanca', '38': 'Santa Cruz de Tenerife', '39': 'Santander', '40': 'Segovia', '41': 'Sevilla', '42': 'Soria', '43': 'Tarragona',
        '44': 'Teruel', '45': 'Toledo', '46': 'València', '47': 'Valladolid', '48': 'Bilbao', '49': 'Zamora', '50': 'Zaragoza', '51': 'Ceuta', '52': 'Melilla',
    };
    /** The foral cadastres' provinces; every other one is the state's — until the coverage says otherwise. */
    const FORAL = { '01': 'es-alava', '48': 'es-bizkaia', '20': 'es-gipuzkoa', '31': 'es-navarra' };
    /** The sandbox's one building (infonite.cadastre.sandbox): the only place a sandbox application finds anything. */
    const SANDBOX = { region: '20', postal: '20001' };

    /**
     * What to try, offered when the field is empty — the first one is what Enter takes. A sandbox application
     * gets its invented building; a production one, public buildings the page already uses, each only while
     * the coverage says its cadastre is live. Never a home.
     */
    const TRIES = {
        sandbox: [{ text: SANDBOX.postal, why: 'the sandbox building' }],
        production: [
            { text: '31002', why: 'the Palacio de Navarra', cadastre: 'es-navarra' },
            { text: 'Bilbao', why: 'the Guggenheim Museum Bilbao', cadastre: 'es-bizkaia' },
            { text: 'Vitoria-Gasteiz', why: 'its City Hall', cadastre: 'es-alava' },
        ],
    };
    /**
     * The same public buildings followed to their street and number: offered first in a town they are in. A
     * chain with a `postal` is offered from that postal code only — some streets carry none (Abandoibarra's),
     * and a postal code's list does not have them.
     */
    const CHAINS = {
        sandbox: [{ municipality: '20069', street: 'adibide', has: 'adibide', number: '7', why: 'the sandbox building' }],
        production: [
            { municipality: '31201', street: 'carlos III', has: 'carlos iii', number: '2', why: 'the Palacio de Navarra' },
            { municipality: '48020', street: 'abandoibarra', has: 'abandoibarra', number: '2', why: 'the Guggenheim Museum Bilbao', noPostal: true },
            { municipality: '01059', street: 'españa', has: 'espana', number: '1', why: 'Vitoria-Gasteiz City Hall — its 1995 building' },
            { municipality: '20069', street: 'ijentea', has: 'ijentea', number: '1', why: 'Donostia City Hall' },
        ],
    };

    /** Where a unit is in its building, outermost first (infonite.cadastre.UnitPart). */
    const PARTS = ['block', 'entrance', 'staircase', 'house', 'floor', 'door'];
    /** A part a property does not have: an answer of its own («no staircase»), never sent to the API. */
    const NONE = '∅';
    const USES = {
        dwelling: 'Dwelling', garage: 'Garage', 'storage-room': 'Storage room', attic: 'Attic', commercial: 'Commercial',
        office: 'Office', industrial: 'Industrial', 'common-area': 'Common area', other: 'Other use',
    };
    /** Each use, with the icon a reader takes in before the word (Font Awesome, already on the page). */
    const USE_ICONS = {
        dwelling: 'fa-house', garage: 'fa-car', 'storage-room': 'fa-box-archive', attic: 'fa-box-open', commercial: 'fa-store',
        office: 'fa-briefcase', industrial: 'fa-industry', 'common-area': 'fa-people-roof', other: 'fa-shapes',
    };
    const useIcon = (code) => `<i class="fa-solid ${USE_ICONS[code] || 'fa-building'}" aria-hidden="true"></i>`;
    const useLabel = (code) => USES[code] || (code ? String(code).replace(/[-_]/g, ' ') : 'Property');
    const SURFACE_KINDS = { built: 'built, walls included', useful: 'useful floor', weighted: 'weighted' };

    // ---------------------------------------------------------------- the page around it

    const api = () => window.InfoniteCadastre;
    const page = () => api()?.state || {};
    const config = () => Config?.getConfig?.() || null;
    const hasApplication = () => { const c = config(); return !!(c && !c.isMock && c.secret) && !!page().base?.url; };
    /** The application's environment as the showcase knows it — or as the person picked the page's examples. */
    function environment() {
        const known = config()?.appDetails?.environment;
        if (known === 'sandbox' || known === 'production') return known;
        return page().examplesSet === 'production' ? 'production' : 'sandbox';
    }
    const isProduction = () => environment() === 'production';
    const coverageRows = () => (page().coverage?.ok ? listOf(page().coverage.data?.cadastres) : null);
    /** The cadastre that keeps a province: the coverage's word when it has spoken. */
    function cadastreOf(code) {
        const rows = coverageRows();
        const row = rows && (rows.find(r => listOf(r.region_codes).includes(code)) || rows.find(r => !listOf(r.region_codes).length));
        return row?.cadastre || FORAL[code] || 'es-dgc';
    }
    /** Whether a province answers this application today: true, false, or null while the coverage has not said. */
    function answersIn(code) {
        if (!isProduction()) return code === SANDBOX.region;
        const rows = coverageRows();
        if (!rows) return null;
        const cadastre = cadastreOf(code);
        return rows.some(r => r.cadastre === cadastre && r.status === 'live');
    }
    const liveCadastre = (cadastre) => !cadastre || !isProduction() || !coverageRows() || coverageRows().some(r => r.cadastre === cadastre && r.status === 'live');
    const tries = () => TRIES[environment()].filter(t => liveCadastre(t.cadastre));
    /** The application and the host the answers belong to: when it changes, what was found is another's. */
    const signature = () => JSON.stringify([config()?.id || '', config()?.secret || '', page().base?.url || '', environment()]);

    // ---------------------------------------------------------------- calls

    /** The answers of this visit, by question: a step taken back and taken again asks nothing. Only answers that are an answer are kept. */
    const cache = new Map();
    /** The last refusal of each question: what is typed is not asked again on its own — Enter asks again. */
    const refused = new Map();
    const inflight = new Map();
    let calls = 0;

    const cleanQuery = (query) => Object.fromEntries(Object.entries(query || {}).filter(([, v]) => v !== undefined && v !== null && v !== ''));
    const keyOf = (path, query) => `${signature()}|${path}?${new URLSearchParams(cleanQuery(query))}`;

    function ask(path, query, label) {
        const key = keyOf(path, query);
        if (cache.has(key)) return Promise.resolve(cache.get(key));
        if (inflight.has(key)) return inflight.get(key);
        if (hasApplication()) calls += 1;
        const promise = api().call('GET', path, { query: cleanQuery(query), kind: 'quick', label: `One field · ${label}` }).then(entry => {
            inflight.delete(key);
            if (entry.ok) { cache.set(key, entry); refused.delete(key); } else refused.set(key, entry);
            return entry;
        });
        inflight.set(key, promise);
        return promise;
    }
    /** An answer already had to this question — or its refusal — with no call. */
    const known = (path, query) => cache.get(keyOf(path, query)) || refused.get(keyOf(path, query)) || null;

    // ---------------------------------------------------------------- matching what is typed, here

    /** Every word of a name, folded; a name with two official names gives both. */
    const wordsOf = (text) => fold(text).split(/[\s/\-.,;()'’]+/).filter(Boolean);
    /** The kinds of street a person types before a name: never what finds one (the service ignores them too). */
    const STREET_KINDS = new Set(['c', 'cl', 'calle', 'avenida', 'avda', 'av', 'plaza', 'pl', 'pza', 'paseo', 'po', 'camino', 'carretera', 'ctra',
        'travesia', 'ronda', 'kalea', 'kale', 'etorbidea', 'enparantza', 'plaza', 'pasealekua', 'bidea', 'carrer', 'avinguda', 'rua', 'de', 'del',
        'la', 'las', 'el', 'los', 'da', 'do']);
    /** Whether every word typed starts a word of the name (a street's kind and linking words aside). */
    function fits(name, typed, { street = false } = {}) {
        const words = wordsOf(name);
        let tokens = wordsOf(typed);
        if (street) { const meaningful = tokens.filter(t => !STREET_KINDS.has(t)); if (meaningful.length) tokens = meaningful; }
        return tokens.length > 0 && tokens.every(t => words.some(w => w.startsWith(t)));
    }
    /** An option whose name IS what was typed, or one of its two names, comes first. */
    const exactly = (name, typed) => { const t = fold(typed); return fold(name) === t || String(name).split('/').some(part => fold(part) === t); };

    // ---------------------------------------------------------------- the journey

    /**
     * What is settled, in the order it was: each chip carries what it settles (`patch`), whether it settled
     * itself (`auto`) and what was typed when it was picked (given back when it is taken back).
     */
    const Q = {
        chips: [], text: '', active: 0, stage: 'where', loading: false, focused: false, epoch: 0,
        base: null, problem: null, off: null, done: null, view: 'building', preview: null, announced: '',
        /** The call for what is typed that waits for the pause: its question, its timer, and how to send it now. */
        qKey: '', qTimer: 0, qRun: null,
    };

    function ctx() {
        const c = { filters: {}, lenient: {} };
        Q.chips.forEach(chip => {
            const { filters, lenient, ...rest } = chip.patch;
            Object.assign(c, rest);
            if (filters) Object.assign(c.filters, filters);
            if (lenient) Object.assign(c.lenient, lenient);
        });
        return c;
    }
    function stageOf(c) {
        if (!c.region) return 'where';
        if (!c.municipality) return 'town';
        if (!c.street) return 'street';
        if (!c.number) return 'number';
        if (!c.row) return 'unit';
        return 'done';
    }
    const chainHere = (c) => CHAINS[environment()].find(chain => chain.municipality === c.municipality?.municipality_code && !(chain.noPostal && c.postal)) || null;

    /** The one list a step reads, and the question it is asked with. */
    function baseQuery(stage, c) {
        if (stage === 'town') {
            if (c.postal) return ['/addresses/municipalities', { market: MARKET, postal_code: c.postal, limit: 50 }, 'Towns of the postal code'];
            if (c.townText) return ['/addresses/municipalities', { market: MARKET, region_code: c.region.code, q: c.townText, limit: 20 }, 'The town typed'];
            return ['/addresses/municipalities', { market: MARKET, region_code: c.region.code, limit: WHOLE }, 'Towns of the province'];
        }
        if (stage === 'street') return ['/addresses/streets', { market: MARKET, municipality_code: c.municipality.municipality_code, postal_code: c.postal || '', limit: WHOLE }, 'Streets'];
        if (stage === 'number') return ['/addresses/numbers', { market: MARKET, street_id: c.street.street_id, limit: WHOLE }, 'Numbers'];
        if (stage === 'unit') {
            const query = { market: MARKET, street_id: c.street.street_id, number: c.number.number, limit: WHOLE };
            // a number with more properties than one answer holds is narrowed by the API: its answers go with the question
            const whole = known('/addresses/units', query);
            if (whole && cut(whole)) PARTS.forEach(part => { if (c.filters[part] && c.filters[part] !== NONE && !c.lenient[part]) query[part] = c.filters[part]; });
            return ['/addresses/units', query, 'Properties at the number'];
        }
        return null;
    }
    const cut = (entry) => !!entry?.data?.truncated || (entry?.data?.total ?? 0) > listOf(entry?.data?.options).length;

    /**
     * A step opens: its list is asked for (or found among the answers already had), and a step with one answer
     * settles itself and the next one opens. Nothing is asked for a province that does not answer today.
     */
    async function enterStage({ keepText = false } = {}) {
        const epoch = ++Q.epoch;
        clearTimeout(Q.qTimer);
        Q.qKey = ''; Q.qRun = null;
        const c = ctx();
        const stage = stageOf(c);
        Q.stage = stage;
        Q.active = 0;
        Q.base = null; Q.problem = null; Q.off = null;
        if (!keepText) Q.text = '';
        if (stage !== 'done') Q.done = null;
        if (stage === 'where') { render(); return; }
        if (stage === 'town' && answersIn(c.region.code) === false) { Q.off = c.region; render(); return; }
        if (!hasApplication()) { render(); return; }
        // an application known to lack the capability: the refusal is known, so nothing is asked — the notice says it
        if (api().lacksGrant?.()) { render(); return; }
        if (stage === 'done') { await readProperty(c, epoch); return; }
        const [path, query, label] = baseQuery(stage, c);
        Q.loading = true;
        render();
        const entry = await ask(path, query, label);
        if (epoch !== Q.epoch) return;
        Q.loading = false;
        if (!entry.ok) { Q.problem = entry; render(); return; }
        Q.base = entry;
        const auto = settles(stage, c, entry);
        if (auto) { Q.chips.push({ ...auto, auto: true, typed: '' }); enterStage(); return; }
        render();
    }

    /** The one answer a step has, when it has one: it settles itself. */
    function settles(stage, c, entry) {
        const options = listOf(entry.data?.options);
        if (stage === 'town') {
            const named = c.townText && options.find(o => exactly(o.name, c.townText));
            const one = named || (options.length === 1 ? options[0] : null);
            return one ? { label: one.name, patch: { municipality: one } } : null;
        }
        if ((stage === 'street' || stage === 'number') && options.length === 1 && !cut(entry)) {
            const one = options[0];
            return stage === 'street' ? { label: one.label, patch: { street: one } } : { label: `No. ${one.number}`, patch: { number: one } };
        }
        if (stage === 'unit') {
            const question = unitQuestion(c, entry);
            if (question.lone) return { label: question.lone.label, patch: { filters: { [question.lone.part]: question.lone.value }, lenient: { [question.lone.part]: true } } };
            if (question.remaining.length === 1 && !question.part) return { label: rowLabel(question.remaining[0]), patch: { row: question.remaining[0] } };
        }
        return null;
    }

    // ---------------------------------------------------------------- the properties at a number

    const itemOf = (row, part) => listOf(row.address?.unit || row.unit).find(item => item.part === part) || null;
    const valueOf = (row, part) => itemOf(row, part)?.value ?? NONE;
    function rowLabel(row) {
        const parts = listOf(row.address?.unit || row.unit).map(item => item.label).filter(Boolean);
        return [useLabel(row.use || row.main_use), ...parts].join(' · ');
    }
    /**
     * What still tells the properties apart, the way a person says it: the outermost part with more than one
     * answer among the ones left — a property without that part is an answer too («no staircase»). A list that
     * came whole is narrowed here; a cut one by the API (its `choices`, one call per answer).
     */
    function unitQuestion(c, entry) {
        const rows = listOf(entry.data?.options);
        const choices = listOf(entry.data?.choices);
        if (cut(entry)) {
            const choice = choices.find(ch => !c.filters[ch.part] && listOf(ch.values).length > 1) || null;
            return {
                remaining: rows, total: entry.data?.total ?? rows.length, part: choice?.part || null,
                values: choice ? listOf(choice.values).map(v => ({ value: v.value, label: v.label, count: v.units })) : [],
            };
        }
        const remaining = rows.filter(row => Object.entries(c.filters).every(([part, value]) => valueOf(row, part) === value || (c.lenient[part] && valueOf(row, part) === NONE)));
        if (remaining.length > 1) {
            for (const part of PARTS) {
                if (c.filters[part]) continue;
                const values = new Map();
                let without = 0;
                remaining.forEach(row => {
                    const item = itemOf(row, part);
                    if (!item) { without += 1; return; }
                    const held = values.get(item.value) || { value: item.value, label: item.label || `${part} ${item.value}`, count: 0 };
                    held.count += 1;
                    values.set(item.value, held);
                });
                const list = [...values.values()];
                // one staircase only: it is said, not asked — and the properties without one stay among the answers
                if (list.length === 1) return { remaining, total: remaining.length, part: null, values: [], lone: { part, ...list[0] } };
                if (list.length < 2) continue;
                const order = listOf(choices.find(choice => choice.part === part)?.values).map(v => String(v.value));
                list.sort((a, b) => (order.indexOf(String(a.value)) + 1 || 999) - (order.indexOf(String(b.value)) + 1 || 999));
                if (without) list.push({ value: NONE, label: `No ${part}`, count: without });
                return { remaining, total: remaining.length, part, values: list };
            }
        }
        return { remaining, total: remaining.length, part: null, values: [] };
    }

    // ---------------------------------------------------------------- the options on screen

    /** What the open step offers for what is typed: the first is what Enter takes. Each knows what accepting it settles. */
    function optionsNow() {
        const c = ctx();
        const text = Q.text.trim();
        if (Q.stage === 'where') return whereOptions(text);
        if (Q.stage === 'done') return doneOptions();
        if (Q.loading || Q.off || Q.problem || !Q.base) return [];
        // A long list shown before anything is typed invites scrolling instead of typing (Ádler, 2026-12-10):
        // a province's towns, a town's streets and a street's numbers wait for the first letter or digit. What
        // still shows on an empty field: a postal code's few towns, and the public building's «try it», alone.
        if (Q.stage === 'town' || Q.stage === 'street') {
            const options = nameOptions(Q.stage, c, text);
            if (text || (Q.stage === 'town' && c.postal)) return options;
            return options.filter(o => /^try it/.test(o.sub || '')).slice(0, 1);
        }
        if (Q.stage === 'number') {
            const chain = chainHere(c);
            let options = listOf(Q.base.data?.options).filter(o => !text || fold(o.number).startsWith(fold(text)));
            options.sort((a, b) => (fold(b.number) === fold(text)) - (fold(a.number) === fold(text)));
            // the public building's number comes first while nothing is typed, on its own street
            const trying = !text && chain && fold(c.street?.label).includes(chain.has) ? chain : null;
            if (trying) options = [...options.filter(o => o.number === trying.number), ...options.filter(o => o.number !== trying.number)];
            // nothing typed: no list of every number — only the public building's, as a try
            if (!text) options = trying ? options.filter(o => o.number === trying.number) : [];
            return options.map(o => ({
                key: `n:${o.number}`, label: o.number, sub: trying && o.number === trying.number ? `try it — ${trying.why}` : (o.postal_code || ''),
                accept: () => settle({ label: `No. ${o.number}`, patch: { number: o } }),
            }));
        }
        if (Q.stage === 'unit') {
            const question = unitQuestion(c, Q.base);
            if (question.part) {
                return question.values.filter(v => !text || fits(v.label, text) || fold(v.value).startsWith(fold(text))).map(v => ({
                    key: `p:${question.part}:${v.value}`, label: v.label, count: v.count,
                    accept: () => settle({ label: v.label, patch: { filters: { [question.part]: v.value } } }),
                }));
            }
            return question.remaining.filter(row => !text || fits(`${rowLabel(row)} ${row.cadastral_reference}`, text)).map(row => ({
                key: `r:${row.cadastral_reference}`, label: rowLabel(row), sub: row.cadastral_reference, use: row.main_use || row.use || '',
                accept: () => settle({ label: rowLabel(row), patch: { row } }),
            }));
        }
        return [];
    }

    /** The first step, here alone: five digits are a postal code; letters, a province, a capital or — asked across the market — any town. */
    function whereOptions(text) {
        Q.preview = null;
        if (!text) {
            return tries().map(t => ({ key: `t:${t.text}`, label: t.text, sub: `try it — ${t.why}`, accept: () => { setText(t.text); if (/^\d{5}$/.test(t.text)) acceptFirst(); } }));
        }
        if (/^\d+$/.test(text)) {
            const code = text.slice(0, 2);
            if (text.length >= 2 && PROVINCES[code]) Q.preview = code;
            if (text.length < 5 || text.length > 5 || !PROVINCES[code]) return [];
            const name = PROVINCES[code][0];
            const off = answersIn(code) === false ? (isProduction() ? ' — not loaded yet' : ' — nothing here in the sandbox') : '';
            return [{ key: `pc:${text}`, label: text, sub: `postal code in ${name}${off}`, accept: () => settle({ label: text, patch: { postal: text, region: { code, name } } }) }];
        }
        const found = [];
        Object.entries(CAPITALS).forEach(([code, city]) => {
            if (fits(city, text)) {
                const province = PROVINCES[code][0];
                // a capital named like its province comes after it: the outer place first («Madrid», the province)
                found.push({ rank: exactly(city, text) ? 1 : 2, key: `c:${code}`, label: city, sub: `town in ${province}`, code,
                    accept: () => settle({ label: province, patch: { region: { code, name: province }, townText: city.split('/')[0] } }) });
            }
        });
        Object.entries(PROVINCES).forEach(([code, [name, other = '']]) => {
            if (fits(`${name} ${other}`, text)) {
                found.push({ rank: exactly(name, text) ? 0 : 2, outer: true, key: `r:${code}`, label: name, sub: provinceSub(code), code,
                    accept: () => settle({ label: name, patch: { region: { code, name } } }) });
            }
        });
        // a town with its province, in one go («Getafe, Madrid»): the province settles, the town is asked in it — one call
        const pair = townAndProvince(text);
        if (pair) {
            const province = PROVINCES[pair.code][0];
            found.push({ rank: -1, outer: true, key: `tp:${pair.code}:${fold(pair.town)}`, label: softCase(pair.town), sub: `town in ${province}`, code: pair.code,
                accept: () => settle({ label: province, patch: { region: { code: pair.code, name: province }, townText: pair.town } }) });
        }
        // What resembles no province or capital here is most often a town: it is asked of the whole market's towns,
        // once per pause («Getafe» alone). Only when no town reads like it are the provinces asked, however written
        // («Asturais») — a second call only after the first found nothing.
        if (!found.length && text.length >= MIN_Q.where) {
            const towns = known(...marketTowns(text));
            listOf(towns?.data?.options).forEach(o => {
                const province = PROVINCES[o.region_code]?.[0] || o.region_code;
                const how = looseWords(o.matched_by);
                found.push({ rank: 3, key: `mt:${o.municipality_code}`, label: o.name, sub: `town in ${province}${how ? ` · ${how}` : ''}`, code: o.region_code,
                    accept: () => settleTown(o, province) });
            });
            // an API that does not search the whole market yet refuses the question: the provinces are asked instead
            const noTown = towns && (!towns.ok || !listOf(towns.data?.options).length);
            const forgiving = noTown && known('/addresses/regions', { market: MARKET, q: text });
            listOf(forgiving?.data?.options).forEach(o => found.push({ rank: 4, key: `r:${o.region_code}`, label: o.name, sub: provinceSub(o.region_code), code: o.region_code,
                accept: () => settle({ label: o.name, patch: { region: { code: o.region_code, name: o.name } } }) }));
            if (hasApplication()) {
                if (!towns) askLater(...marketTowns(text));
                else if (noTown) askLater('/addresses/regions', { market: MARKET, q: text }, 'Province, however written');
            }
        }
        found.sort((a, b) => a.rank - b.rank || !!b.outer - !!a.outer || (answersIn(a.code) === false) - (answersIn(b.code) === false));
        Q.preview = found[0]?.code || null;
        return found.slice(0, 8);
    }
    /** A town asked for by name across the whole market: no province, no postal code — the API's forgiving `q`. */
    const marketTowns = (text) => ['/addresses/municipalities', { market: MARKET, q: text, limit: 8 }, 'Town, anywhere'];
    /** A town found across the market settles its province and itself at once: Backspace takes both back to what was typed. */
    function settleTown(o, province) {
        const typed = Q.text;
        Q.chips.push({ label: province, patch: { region: { code: o.region_code, name: province } }, auto: false, typed });
        Q.chips.push({ label: o.name, patch: { municipality: o }, auto: false, typed, joined: true });
        Q.text = '';
        enterStage();
    }
    /**
     * «Getafe, Madrid», «getafe madrid», «Madrid Getafe»: a province named whole at either end, and a town beside it —
     * the town is then asked inside that province, which tells apart two towns of the same name.
     */
    function townAndProvince(text) {
        const words = text.split(/[\s,]+/).filter(Boolean);
        const named = (typed) => Object.keys(PROVINCES).find(code => {
            const [name, other = ''] = PROVINCES[code];
            return exactly(name, typed) || fold(other) === fold(typed) || other.split(' ').some(alias => alias.length >= 4 && fold(alias) === fold(typed));
        });
        for (let n = 1; n < words.length; n += 1) {
            for (const [province, town] of [[words.slice(-n), words.slice(0, -n)], [words.slice(0, n), words.slice(n)]]) {
                const code = named(province.join(' '));
                const name = town.join(' ');
                if (code && fold(name).length >= 2 && !exactly(PROVINCES[code][0], name)) return { code, town: name };
            }
        }
        return null;
    }
    function provinceSub(code) {
        const answers = answersIn(code);
        return answers === false ? (isProduction() ? 'province — not loaded yet' : 'province — nothing here in the sandbox') : 'province';
    }

    /**
     * A town or a street: the list the step read, filtered by the words typed. A list that came cut is asked
     * with what is typed (`q`) once the typing pauses — and an answer to fewer letters that came whole is
     * filtered for the letters that follow, with no call.
     */
    function nameOptions(stage, c, text) {
        const street = stage === 'street';
        const nameOf = (o) => (street ? o.label : o.name);
        let source = listOf(Q.base.data?.options);
        if (text && cut(Q.base)) {
            const [path, query] = baseQuery(stage, c);
            const typedQuery = (t) => ({ ...query, q: t, limit: 50 });
            const exact = known(path, typedQuery(text));
            // the longest fewer-letters answer that came whole holds every name these letters can find
            let shorter = null;
            for (let n = text.length - 1; !exact && n >= (MIN_Q[stage] || 1); n -= 1) {
                const held = known(path, typedQuery(text.slice(0, n)));
                if (held && !cut(held)) { shorter = held; break; }
            }
            if (exact) source = listOf(exact.data?.options);
            else if (shorter && listOf(shorter.data?.options).some(o => fits(nameOf(o), text, { street }))) source = listOf(shorter.data?.options);
            else if (text.length >= (MIN_Q[stage] || 1) && hasApplication()) askLater(path, typedQuery(text), street ? 'The street typed' : 'The town typed');
            if (exact) return source.map(o => nameOption(stage, o, c));
        }
        let options = text ? source.filter(o => fits(nameOf(o), text, { street })) : source;
        options = [...options].sort((a, b) => exactly(nameOf(b), text) - exactly(nameOf(a), text));
        // the public building's street first while nothing is typed: a try, never more than a suggestion
        const chain = street && !text ? chainHere(c) : null;
        if (chain) {
            const hit = options.find(o => fold(o.label).includes(chain.has));
            if (hit) options = [hit, ...options.filter(o => o !== hit)];
            else options = [{ try: chain }, ...options];
        }
        return options.slice(0, 60).map(o => (o.try
            ? { key: `t:${o.try.street}`, label: o.try.street, sub: `try it — ${o.try.why}`, accept: () => setText(o.try.street) }
            : nameOption(stage, o, c, chain)));
    }
    function nameOption(stage, o, c, chain = null) {
        if (stage === 'town') return { key: `m:${o.municipality_code}`, label: o.name, sub: o.matched_by && o.matched_by !== 'exact' ? looseWords(o.matched_by) : '', accept: () => settle({ label: o.name, patch: { municipality: o } }) };
        const tried = chain && fold(o.label).includes(chain.has);
        const codes = listOf(o.postal_codes).join(' ');
        const sub = tried ? `try it — ${chain.why}` : [c.postal ? '' : codes, looseWords(o.matched_by)].filter(Boolean).join(' · ');
        return { key: `s:${o.street_id}`, label: o.label, sub, accept: () => settle({ label: o.label, patch: { street: o } }) };
    }
    const looseWords = (how) => ({ alias: 'its other name', sound: 'sounds like it', typo: 'close spelling' }[how] || '');

    function doneOptions() {
        const d = Q.done;
        if (!d || d.pending) return [];
        const options = [];
        if (d.drawn) options.push({ key: 'x:3d', label: 'Explore it in 3D', sub: 'the whole building, every control', accept: () => window.InfoniteBuilding?.open(d.row.cadastral_reference) });
        options.push({ key: 'x:again', label: 'Find another address', sub: 'start again', accept: () => restart() });
        return options;
    }

    /**
     * One call for what is typed, once the typing pauses — never one per key; Enter sends it at once. A question
     * already answered, or refused, is not asked again on its own.
     */
    function askLater(path, query, label) {
        const key = keyOf(path, query);
        if (known(path, query) || Q.qKey === key) return;
        clearTimeout(Q.qTimer);
        Q.qKey = key;
        const epoch = Q.epoch;
        const text = Q.text;
        Q.qRun = async () => {
            clearTimeout(Q.qTimer);
            Q.qRun = null;
            if (epoch !== Q.epoch || Q.text !== text) return;
            await ask(path, query, label);
            if (Q.qKey === key) Q.qKey = '';
            if (epoch === Q.epoch && Q.text === text) render();
        };
        Q.qTimer = setTimeout(() => Q.qRun?.(), PAUSE);
    }

    // ---------------------------------------------------------------- moving

    function settle(chip) {
        Q.chips.push({ ...chip, auto: false, typed: Q.text });
        Q.text = '';
        enterStage();
    }
    function acceptFirst() {
        const options = optionsNow();
        const option = options[Math.min(Q.active, options.length - 1)];
        if (option) { option.accept(); return; }
        // nothing to take: what is typed is asked now, without waiting for the pause — or a refused step again
        if (Q.qRun) Q.qRun();
        else if (Q.problem) enterStage({ keepText: true });
    }
    /** Back one step: the last chip goes, with any that settled themselves before it, and what was typed comes back. */
    function back() {
        if (!Q.chips.length) return;
        let chip;
        do { chip = Q.chips.pop(); } while ((chip.auto || chip.joined) && Q.chips.length);
        Q.text = chip.typed || '';
        enterStage({ keepText: true });
    }
    function backTo(index) {
        let i = index;
        while (i > 0 && Q.chips[i].auto) i -= 1;
        const chip = Q.chips[i];
        Q.chips.length = i;
        Q.text = chip?.typed || '';
        enterStage({ keepText: true });
        input.focus({ preventScroll: true });
    }
    function restart() {
        Q.chips = [];
        Q.text = '';
        Q.done = null;
        enterStage();
    }
    function setText(text) {
        Q.text = text;
        Q.active = 0;
        render();
        input.value = text;
    }

    // ---------------------------------------------------------------- the property, read and drawn

    /** The property picked is read — one call — and announced as the page announces its own: the 3D view draws its building if it can. */
    async function readProperty(c, epoch) {
        const row = c.row;
        Q.done = { row, pending: true, entry: null, drawn: null };
        render();
        const entry = await ask(`/properties/${encodeURIComponent(row.cadastre)}/${encodeURIComponent(row.cadastral_reference)}`, {}, 'Read the property');
        if (epoch !== Q.epoch) return;
        Q.done = { row, pending: false, entry, drawn: null };
        render();
        if (!entry.ok) return;
        const reference = String(row.cadastral_reference).toUpperCase();
        Q.announced = reference;
        // no 3D on this browser: the map stays, on its province
        if (!window.InfoniteBuilding) { Q.done.drawn = false; render(); return; }
        document.dispatchEvent(new CustomEvent('cadastre:property', { detail: { reference: row.cadastral_reference, property: entry.data, candidates: [row], total: 1 } }));
        // the 3D view says whether it drew it; one that never answers has not
        clearTimeout(Q.drawWait);
        Q.drawWait = setTimeout(() => { if (Q.done?.row === row && Q.done.drawn === null) { Q.done.drawn = false; render(); } }, 12000);
    }
    document.addEventListener('cadastre:building-shown', (event) => {
        const d = Q.done;
        if (!d || d.drawn !== null || String(event.detail?.reference || '').toUpperCase() !== Q.announced) return;
        d.drawn = !!event.detail.drawn;
        clearTimeout(Q.drawWait);
        render();
    });

    // ---------------------------------------------------------------- drawing it

    let slot, stage, input, field, chipsBox, list, say, title, result, live, mapBox, frame, svg, mapFoot, card, deeper, stopBox;
    /** Before the first click the hero names what it is; from the first click on, the words guide each step. */
    const TITLE_IDLE = 'The <b>ideal</b> address search.';
    let sayIdle = '';

    function headline(c) {
        const stop = stopOf();
        if (stop?.head) return stop.head;
        const q = Q.stage === 'unit' && Q.base ? unitQuestion(c, Q.base) : null;
        return {
            where: 'Where is it?',
            town: 'Which town?',
            street: 'Which street?',
            number: 'Which number?',
            unit: q?.part ? `Which ${q.part}?` : 'Which property?',
            done: Q.done?.entry?.ok ? 'Found it. Your form, filled in.' : 'Reading it…',
        }[Q.stage];
    }

    /** What is asked now, and what is already known — in plain words. */
    function sentence(c) {
        const where = [softCase(c.municipality?.name), c.postal].filter(Boolean).join(' · ');
        if (!hasApplication() && Q.stage !== 'where') return 'Choose an application in the settings (the gear, top right) to ask the cadastre: the map works without one.';
        if (Q.stage === 'where') {
            const text = Q.text.trim();
            if (/^\d+$/.test(text)) {
                const code = text.slice(0, 2);
                if (text.length >= 2 && !PROVINCES[code]) return `No province starts with ${esc(code)}: a Spanish postal code starts with its province’s two digits, 01 to 52.`;
                if (text.length > 5) return 'A postal code has five digits.';
                if (text.length >= 2) return text.length < 5 ? `<b>${esc(PROVINCES[code][0])}</b> — ${5 - text.length} digit${text.length === 4 ? '' : 's'} more.` : `A postal code in <b>${esc(PROVINCES[code][0])}</b>. Enter looks it up.`;
            }
            if (text && !optionsNow().length) {
                return Q.qKey ? 'Looking for it…'
                    : known(...marketTowns(text))?.ok === false
                        ? `<b>${esc(text)}</b> is not a province or a capital: a town is found inside its province — add it after a comma, like «Getafe, Madrid» — or by its postal code.`
                        : `Nothing in Spain reads like <b>${esc(text)}</b> — no town, no province. Try its postal code.`;
            }
            return 'Start with the postal code: five digits give the province and narrow the streets. A town’s or a province’s name works too.';
        }
        // what stops the step is said in the notice under the field: here, only the keys that get out of it
        const stop = stopOf();
        if (stop?.say) return stop.say;
        if (Q.loading) return 'Asking the cadastre…';
        const data = Q.base?.data || {};
        const total = data.total ?? listOf(data.options).length;
        if (Q.stage === 'town') {
            if (!total) return c.postal ? (isProduction() ? `No town has the postal code ${esc(c.postal)}.` : `Nothing at ${esc(c.postal)} for a sandbox application: its one building is at ${SANDBOX.postal}.`) : 'No town there reads like that. Backspace and try another.';
            return c.postal ? `${esc(c.postal)} covers <b>${total} towns</b> in ${esc(c.region.name)}: which one?` : `In <b>${esc(c.region.name)}</b>: type the town’s name, in either language.`;
        }
        if (Q.stage === 'street') {
            if (!total) return `The cadastre records no street at ${esc(where)}.`;
            const opts = optionsNow();
            if (Q.text.trim() && !opts.length) {
                const only = wordsOf(Q.text).every(t => STREET_KINDS.has(t));
                return only ? 'That is the kind of street: a word of its name is what finds it.' : Q.qKey ? 'Looking for it…' : `No street of ${esc(where)} reads like that.`;
            }
            return cut(Q.base) ? `Many streets in <b>${esc(where)}</b>: type a word of the name, in either language.` : `<b>${total} street${total === 1 ? '' : 's'}</b> in ${esc(where)}: a word of the name is enough.`;
        }
        if (Q.stage === 'number') return total ? `<b>${esc(softCase(c.street.label))}</b> has ${total} number${total === 1 ? '' : 's'}: type yours — its first digits are enough.` : `The cadastre records no number on ${esc(softCase(c.street.label))}.`;
        if (Q.stage === 'unit') {
            const q = unitQuestion(c, Q.base);
            const at = `${esc(softCase(c.street.label))} ${esc(c.number.number)}`;
            if (!q.total) return `No property at ${at} has all of that. Backspace to change an answer.`;
            return q.part ? `<b>${q.total} properties</b> at ${at}: the ${q.part} tells them apart.` : `Nothing else tells these ${q.total} apart: pick the property.`;
        }
        if (Q.stage === 'done') {
            const d = Q.done;
            if (!d || d.pending) return `Reading ${esc(d?.row?.cadastral_reference || '')}…`;
            if (!d.entry.ok) return 'Backspace goes back.';
            return `What your form needs, from one read of the cadastre — ${calls} call${calls === 1 ? '' : 's'}, one per step${d.drawn ? ', two more to draw it' : ''}.`;
        }
        return '';
    }

    /**
     * What stops the field now, or null: the API out of reach (this step's call, or the page's own check before
     * anything is typed), a refusal, a province no cadastre answers for today. `head` and `say` replace the
     * step's question and its sentence when the step itself is stopped; `tone` colours the field and the
     * notice; `actions` are the ways out, each a button (`do`) or a link (`href`).
     */
    const RETRY = 'Enter asks again; Backspace goes back.';
    const BACK = 'Backspace goes back.';
    function stopOf() {
        const cfg = config();
        if (!cfg || cfg.isMock || !cfg.secret) return null; // no application: the page says so, under the hero
        const p = page();
        const host = p.base?.url || '';
        const connection = { href: '#cad-connection', icon: 'fa-solid fa-plug', label: 'See the connection' };
        const goBack = { do: 'back', icon: 'fa-solid fa-arrow-left', label: 'Go back' };
        const again = { do: 'again', icon: 'fa-solid fa-rotate-right', label: 'Try again' };
        if (!host) {
            return { tone: 'is-bad', icon: 'fa-solid fa-plug-circle-xmark', title: 'No Cadastre API to ask',
                text: 'This environment names no Cadastre API: the field cannot look anything up until its URL is typed in the connection.', actions: [connection] };
        }
        const reading = Q.stage === 'done' && Q.done && !Q.done.pending && Q.done.entry && !Q.done.entry.ok;
        const failed = Q.problem || (reading ? Q.done.entry : null);
        const why = failed ? api().explain?.(failed) : null;
        const actions = [again, ...(Q.chips.length ? [goBack] : []), connection];
        if (why ? why.kind !== 'refused' : p.reach?.status === 'down') {
            const reason = why?.reason || p.reach?.entry?.network || '';
            const stopped = failed || Q.off;
            return { tone: 'is-bad', icon: 'fa-solid fa-plug-circle-xmark', head: stopped ? 'No connection.' : '', say: reading || (!failed && Q.off) ? BACK : failed ? RETRY : '', title: 'Cannot connect to the Cadastre API',
                text: `The browser could not reach <code>${esc(host)}</code>${reason ? ` (${esc(reason)})` : ''}. ${failed ? 'This step was not answered' : 'The field cannot look anything up'}: it is the connection, not the cadastre’s data.`,
                actions };
        }
        const code = (r) => (r?.status ? ` <code>${esc(`${r.status}${r.code ? ` · ${r.code}` : ''}`)}</code>` : '');
        const capability = api().capability || 'product:cadastre';
        if (why?.code === `insufficient_capabilities@${capability}` || (!why && api().lacksGrant?.())) {
            const stopped = failed || Q.stage !== 'where';
            return { tone: 'is-warn', icon: 'fa-solid fa-lock', head: stopped ? 'No access yet.' : '', say: stopped ? BACK : '',
                title: 'This production application does not hold Cadastre',
                text: `The Cadastre API refuses every search of a production application until <code>${esc(capability)}</code> is granted to it for production${why ? code(why) : ''}: the field cannot look anything up with it. A sandbox application is never refused: choose one to try the field, on an invented building.`,
                actions: [{ href: api().capabilityDocs || 'https://infonite.dev/console/capabilities', external: true, icon: 'fa-solid fa-arrow-up-right-from-square', label: 'Request Cadastre' },
                    { do: 'environments', icon: 'fa-solid fa-gear', label: 'Choose another application' }, ...(Q.chips.length ? [goBack] : [])] };
        }
        if (why) {
            // a cadastre that is not loaded is no failure of the service: it says so, and the form lets the person type
            const unloaded = failed.status === 503;
            return { tone: unloaded ? 'is-warn' : 'is-bad', icon: unloaded ? 'fa-solid fa-hourglass-half' : 'fa-solid fa-circle-exclamation',
                head: unloaded ? 'Not loaded yet.' : 'The API said no.', say: reading ? BACK : RETRY,
                title: reading ? 'The property could not be read' : unloaded ? 'The cadastre for this place is not loaded' : 'The Cadastre API refused this step',
                text: `${esc(why.text)}${code(why)}`, actions: [again, ...(Q.chips.length ? [goBack] : [])] };
        }
        if (p.reach?.status === 'refused') {
            const refusal = api().explain?.(p.reach.entry);
            return { tone: 'is-bad', icon: 'fa-solid fa-circle-exclamation', head: Q.off ? 'The API said no.' : '', say: Q.off ? BACK : '', title: 'The Cadastre API refused this application',
                text: `${esc(refusal?.text || 'The service refused the request.')}${code(refusal)} The field cannot look anything up until it accepts it.`, actions: [again, connection] };
        }
        if (Q.off) {
            const name = `<b>${esc(Q.off.name)}</b>`;
            if (!isProduction()) {
                return { tone: 'is-warn', icon: 'fa-solid fa-flask', head: 'Nothing here.', say: `Backspace goes back: the sandbox building is at ${SANDBOX.postal}.`, title: `Nothing in ${esc(Q.off.name)} for a sandbox application`,
                    text: `A sandbox application is answered from one invented building, in Gipuzkoa: nothing can be looked up in ${name}.`,
                    actions: [{ do: 'sandbox', icon: 'fa-solid fa-location-dot', label: `Try ${SANDBOX.postal}` }] };
            }
            const anyLive = listOf(coverageRows()).some(row => row.status === 'live');
            return { tone: 'is-warn', icon: 'fa-solid fa-hourglass-half', head: 'Not loaded yet.', say: 'Backspace goes back: try another place.', title: `${esc(Q.off.name)} is not loaded yet`,
                text: anyLive
                    ? `Nothing can be looked up in ${name} today: the cadastre that keeps it is planned, not live. The map tints the provinces that answer.`
                    : `Nothing can be looked up in ${name} today: no cadastre is loaded for a production application yet.`,
                actions: [{ do: 'back', icon: 'fa-solid fa-arrow-left', label: 'Try another place' }] };
        }
        return null;
    }
    /** The notice under the field: drawn only when what it says changes, so a screen reader hears it once. */
    function renderStop() {
        const stop = stopOf();
        const html = stop ? `<i class="${stop.icon}" aria-hidden="true"></i><div><b>${stop.title}</b><p>${stop.text}</p><div class="cadq-stop-actions">${
            stop.actions.map(a => (a.href
                ? `<a href="${esc(a.href)}" data-cadq-stop="link"${a.external ? ' target="_blank" rel="noopener"' : ''}><i class="${a.icon}" aria-hidden="true"></i> ${esc(a.label)}</a>`
                : `<button type="button" data-cadq-stop="${a.do}"><i class="${a.icon}" aria-hidden="true"></i> ${esc(a.label)}</button>`)).join('')
        }</div></div>` : '';
        field.classList.toggle('is-bad', stop?.tone === 'is-bad');
        field.classList.toggle('is-warn', stop?.tone === 'is-warn');
        if (stopBox.dataset.shown !== html) {
            stopBox.dataset.shown = html;
            stopBox.className = `cadq-stop ${stop?.tone || ''}`;
            stopBox.innerHTML = html;
            stopBox.hidden = !stop;
            if (stop && !calm) stopBox.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
        }
        // the hero grows by the notice's height: it is never cut by the strip below, whatever the screen
        slot.style.setProperty('--cadq-stop-h', stop ? `${stopBox.offsetHeight + 8}px` : '0px');
    }
    /** A way out taken from the notice: ask again what failed, go back a step, or the sandbox's own postal code. */
    function stopAction(action) {
        if (action === 'back') back();
        else if (action === 'sandbox') { restart(); setText(SANDBOX.postal); acceptFirst(); }
        else if (action === 'environments') { if (typeof openSettings === 'function') openSettings(); }
        else if (action === 'again') {
            if (Q.problem) enterStage({ keepText: true });
            else if (Q.stage === 'done' && Q.done && !Q.done.pending && !Q.done.entry?.ok) enterStage();
            else api().recheck?.();
        }
    }
    // the page learnt whether the API answers, what the application holds, or the coverage came: the field says it and
    // the map follows — and a step that was left unasked because the refusal was known is asked now that it is not
    document.addEventListener('cadastre:reach', () => {
        if (!input) return;
        const unasked = !['where', 'done'].includes(Q.stage) && !Q.base && !Q.loading && !Q.off && !Q.problem;
        if (unasked && hasApplication() && !api().lacksGrant?.()) enterStage({ keepText: true }); else render();
    });

    /** A cadastre writes in capitals; the line under the words reads them as a person writes them («Av Salvador Allende»). */
    const SMALL_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'a', 'al', 'd', 'l']);
    const ROMAN = /^(?:i{1,3}|iv|vi{0,3}|ix|xi{0,3}|xiv|xv|xvi{0,3}|xix|xx)$/;
    function softCase(text) {
        const s = String(text ?? '');
        if (s !== s.toLocaleUpperCase('es') || !/\p{L}{2}/u.test(s)) return s;
        return s.toLocaleLowerCase('es').replace(/[\p{L}\p{N}]+/gu, (word, at) => {
            if (ROMAN.test(word) && at > 0) return word.toLocaleUpperCase('es');
            if (at > 0 && SMALL_WORDS.has(word)) return word;
            return word.charAt(0).toLocaleUpperCase('es') + word.slice(1);
        });
    }

    /**
     * A title or a sentence that changes fades into the new one — never a cut. A «Looking for it…» waits a moment
     * before it shows: an answer that comes quickly replaces nothing, so the line does not flicker as one types.
     */
    function swap(el, html) {
        if (el.dataset.want === html) return;
        el.dataset.want = html;
        clearTimeout(el.cadqWait);
        const show = () => {
            if (el.innerHTML === html) return;
            el.innerHTML = html;
            if (!calm) el.animate([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0, 0, 0.2, 1)' });
        };
        if (/Looking for it/.test(html) && el.innerHTML) el.cadqWait = setTimeout(show, 450); else show();
    }
    /** The field's height follows its content softly: measured before and after a render, the change is played. */
    let fieldHeight = 0;
    function easeField() {
        const now = field.offsetHeight;
        if (fieldHeight && now && Math.abs(now - fieldHeight) > 1 && !calm && !field.hidden) {
            field.animate([{ height: `${fieldHeight}px` }, { height: `${now}px` }], { duration: 260, easing: 'cubic-bezier(0.25, 0.8, 0.3, 1)' });
        }
        fieldHeight = field.hidden ? 0 : now;
    }

    function render() {
        if (!input) return;
        const c = ctx();
        const active = Q.focused || Q.chips.length > 0 || !!Q.text;
        slot.classList.toggle('cadq-active', active);
        swap(title, active ? esc(headline(c)) : TITLE_IDLE);
        swap(say, active ? sentence(c) : sayIdle);
        // the chips: what is settled, each a way back to it
        // what is settled, written as one line of the address — each piece a way back to it; a piece already said is not said twice
        const said = new Set();
        let inside = false;
        chipsBox.innerHTML = Q.chips.map((chip, i) => {
            const pieces = String(chip.label).split(' · ');
            const fresh = pieces.filter(piece => !said.has(piece));
            pieces.forEach(piece => said.add(piece));
            const text = chip.patch.number ? chip.patch.number.number : (fresh.length ? fresh : pieces).map(softCase).join(' · ');
            // where the property is inside its building goes on a line of its own, the way an address is written
            const unit = !!(chip.patch.filters || chip.patch.row);
            const opens = unit && !inside;
            inside = inside || unit;
            const kind = i === 0 ? ' is-where' : chip.patch.number ? ' is-glued' : unit ? ' is-unit' : '';
            return `${opens ? '<li class="cadq-break" aria-hidden="true"></li>' : ''}<li class="cadq-piece${kind}${chip.auto ? ' is-auto' : ''}"><button type="button" data-cadq-back="${i}" tabindex="-1" title="${chip.auto ? 'The only one — change what came before' : 'Change it'}" aria-label="${esc(`${softCase(chip.label)}${chip.auto ? ' (the only one)' : ''} — change it`)}">${esc(text)}</button></li>`;
        }).join('');
        if (input.value !== Q.text) input.value = Q.text;
        input.placeholder = placeholderOf();
        // the list
        const options = Q.focused ? optionsNow() : [];
        Q.active = Math.max(0, Math.min(Q.active, options.length - 1));
        list.innerHTML = options.map((o, i) => `<li role="option" id="cadq-opt-${i}" class="cadq-option${i === Q.active ? ' is-active' : ''}" aria-selected="${i === Q.active}" data-cadq-i="${i}">
                ${o.use !== undefined ? `<span class="cadq-option-use">${useIcon(o.use)}</span>` : ''}<span class="cadq-option-label">${esc(softCase(o.label))}</span>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}<span class="cadq-option-end">${o.count ? `<em title="How many properties">${esc(o.count)}</em>` : ''}${i === Q.active ? '<kbd aria-hidden="true">Enter</kbd>' : ''}</span>
            </li>`).join('');
        const open = options.length > 0;
        list.hidden = !open;
        input.setAttribute('aria-expanded', String(open));
        if (open) input.setAttribute('aria-activedescendant', `cadq-opt-${Q.active}`); else input.removeAttribute('aria-activedescendant');
        // the active suggestion kept in sight inside the list only: the page itself never moves under the person
        const shown = list.querySelector('.is-active');
        if (shown) {
            if (shown.offsetTop < list.scrollTop) list.scrollTop = shown.offsetTop;
            else if (shown.offsetTop + shown.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = shown.offsetTop + shown.offsetHeight - list.clientHeight;
        }
        renderStop();
        fitList();
        field.classList.toggle('is-busy', Q.loading || !!Q.done?.pending);
        renderCard(c);
        renderResult();
        renderDeeper(active);
        announce(c, options.length);
        Q.shown = options;
        mapFollow(c);
        easeField();
    }
    function placeholderOf() {
        if (Q.stage === 'where') return Q.chips.length ? '' : 'Postal code, town or province';
        if (Q.stage === 'done') return '';
        return { town: 'The town', street: 'A word of the street', number: 'The number', unit: 'Type or pick' }[Q.stage] || '';
    }
    /** The list fits in the hero: what is below its foot is the page's. */
    function fitList() {
        if (list.hidden) return;
        list.style.maxHeight = '';
        const room = slot.getBoundingClientRect().bottom - 84 - list.getBoundingClientRect().top;
        list.style.maxHeight = `${Math.max(132, Math.floor(room))}px`;
    }
    /**
     * The address found is no longer a field to type in: it becomes a card — its use as an icon, the address
     * written out, the 3D a button of its own, and a way to clear it. Backspace on it still goes back a step.
     */
    function doneCard(c) {
        const d = Q.stage === 'done' ? Q.done : null;
        const p = d && !d.pending && d.entry?.ok ? d.entry.data : null;
        if (!p) return '';
        const row = d.row;
        const at = p.address || row.address || {};
        const units = listOf(at.unit?.length ? at.unit : row.address?.unit || row.unit).map(item => item.label).filter(Boolean);
        const street = [softCase(c.street?.label || at.street_name || ''), c.number?.number || at.number || ''].filter(Boolean).join(' ');
        const town = softCase(c.municipality?.name || at.municipality_name || '');
        const province = c.region?.name && !exactly(c.region.name, town) && !exactly(town, c.region.name) ? c.region.name : '';
        const place = [[at.postal_code || c.postal || c.number?.postal_code || '', town].filter(Boolean).join(' '), province].filter(Boolean).join(' · ');
        const use = p.main_use || row.main_use;
        // the actions stay on one row; what the 3D is doing is said with the address, not among the buttons
        const three = d.drawn === true ? '<button type="button" class="cadq-card-3d" data-cadq-do="3d"><i class="fa-solid fa-cube" aria-hidden="true"></i> Explore in 3D</button>' : '';
        const note = d.drawn === true ? ''
            : d.drawn === null
                ? '<span class="cadq-card-note"><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Drawing its building…</span>'
                : '<span class="cadq-card-note"><i class="fa-regular fa-map" aria-hidden="true"></i> No shape to draw — the map shows where it is</span>';
        return `<div class="cadq-card-main">
                <span class="cadq-card-use" title="${esc(useLabel(use))}">${useIcon(use)}</span>
                <div class="cadq-card-lines">
                    <span class="cadq-card-kind">${esc(useLabel(use))}</span>
                    <b>${esc(street || row.cadastral_reference)}</b>
                    ${units.length ? `<span class="cadq-card-unit">${esc(units.join(' · '))}</span>` : ''}
                    <small>${esc(place)}</small>
                    ${note}
                </div>
                <button type="button" class="cadq-card-clear" data-cadq-do="clear" title="Clear it and find another address" aria-label="Clear the address and find another"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
            </div>
            <dl class="cadq-card-figures">${figuresOf(p)}</dl>
            <div class="cadq-card-foot">${three}${c.street && c.number && api()?.walk ? '<button type="button" class="cadq-card-form" data-cadq-do="form" title="Walks the step-by-step form below with this address — its own calls, one per step, in the log"><i class="fa-solid fa-list-ol" aria-hidden="true"></i> Step by step below <i class="fa-solid fa-arrow-down" aria-hidden="true"></i></button>' : ''}<button type="button" class="cadq-card-change" data-cadq-do="back" title="Back one step — Backspace"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Change</button></div>`;
    }
    /** The figures a form wants, on the card itself: the surface, the year built, and the reference that names it. */
    function figuresOf(p) {
        const value = Number(p.surface?.value);
        const surface = p.surface && Number.isFinite(value) ? `${new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }).format(value)} m²` : 'Not given';
        return [
            ['Surface', surface, SURFACE_KINDS[p.surface?.kind] || p.surface?.kind || ''],
            ['Year built', p.year_built || '—', p.year_scope ? `dates the ${String(p.year_scope).replace(/-/g, ' ')}` : ''],
            ['Reference', p.cadastral_reference, p.cadastre || ''],
        ].map(([name, figure, note]) => `<div><dt>${esc(name)}</dt><dd><b>${esc(figure)}</b>${note ? `<small>${esc(note)}</small>` : ''}</dd></div>`).join('');
    }
    /**
     * The same address, in the step-by-step form below: the page walks it there as a person would (its own calls,
     * one per step, logged and counted), and the form waits at the last question for the property.
     */
    function walkBelow() {
        const c = ctx();
        const page = api();
        if (!page?.walk || !c.region || !c.municipality || !c.street || !c.number) return;
        page.setMode?.('steps');
        document.getElementById('cad-ask-title')?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
        page.walk({
            label: softCase(c.street.label), region: c.region.code,
            municipality: String(c.municipality.name).split('/')[0], street: c.street.street_name || c.street.label, number: c.number.number,
        });
    }
    let cardHtml = '';
    function renderCard(c) {
        const html = doneCard(c);
        const opening = html && !cardHtml;
        if (html !== cardHtml) { card.innerHTML = html; cardHtml = html; }
        card.hidden = !html;
        field.hidden = !!html;
        slot.classList.toggle('cadq-found', !!html);
        // the field that was being typed in is gone: the keys stay on the card
        if (opening && (document.activeElement === input || document.activeElement === document.body)) card.focus({ preventScroll: true });
    }
    /** The demos below, a scroll away: quiet while the search goes on, an invitation once an address is found. */
    function renderDeeper(active) {
        const found = !!cardHtml;
        // while suggestions are open they have the room; the demos below wait for the list to close
        deeper.hidden = !active || (!found && !list.hidden);
        deeper.classList.toggle('is-found', found);
        deeper.querySelector('.cadq-deeper-lead').textContent = found ? 'See it in detail' : 'In detail';
        const count = deeper.querySelector('[data-cadq-calls]');
        count.textContent = calls ? String(calls) : '';
        count.hidden = !calls;
    }

    /** Under the card, the citation its cadastre asks for (the figures a form wants are on the card). */
    function renderResult() {
        const d = Q.stage === 'done' ? Q.done : null;
        const p = d?.entry?.ok ? d.entry.data : null;
        if (!p) { result.hidden = true; result.innerHTML = ''; return; }
        result.hidden = !p.source?.attribution;
        result.innerHTML = p.source?.attribution ? `<p class="cadq-source"><i class="fa-solid fa-scale-balanced" aria-hidden="true"></i> ${esc(p.source.attribution)}</p>` : '';
    }
    /** One polite line for a screen reader: the question when it changes, then how many suggestions are left. */
    let said = '';
    function announce(c, count) {
        if (!Q.focused) return;
        const line = `${title.textContent} ${count ? `${count} suggestion${count === 1 ? '' : 's'}.` : ''}`;
        if (line === said) return;
        said = line;
        clearTimeout(announce.t);
        announce.t = setTimeout(() => { live.textContent = line; }, 250);
    }

    // ---------------------------------------------------------------- the map behind it

    const VIEW = [0, 0, 1024, 789];
    let viewNow = [...VIEW];
    let tween = 0;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

    /**
     * The map is this site's own file, made from Natural Earth (assets/maps/README.md). Only each province's
     * id, code, name and outline are read from it — checked for what they must look like — and drawn anew:
     * nothing of the file's markup reaches the page as it is.
     */
    async function loadMap() {
        try {
            const response = await fetch(new URL(MAP_URL, document.baseURI));
            if (!response.ok) return;
            const doc = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
            const NS = 'http://www.w3.org/2000/svg';
            svg = document.createElementNS(NS, 'svg');
            svg.setAttribute('viewBox', VIEW.join(' '));
            svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
            svg.setAttribute('focusable', 'false');
            const drawable = /^[MZhv0-9.,\s-]+$/;
            const insets = doc.getElementById('es-insets')?.getAttribute('d') || '';
            if (drawable.test(insets)) {
                const boxes = document.createElementNS(NS, 'path');
                boxes.setAttribute('d', insets);
                boxes.setAttribute('class', 'cadq-insets');
                svg.append(boxes);
            }
            doc.querySelectorAll('#es-provinces > path').forEach(node => {
                const code = node.getAttribute('data-ine') || '';
                const d = node.getAttribute('d') || '';
                if (!/^\d{2}$/.test(code) || !PROVINCES[code] || !drawable.test(d)) return;
                const path = document.createElementNS(NS, 'path');
                path.setAttribute('d', d);
                path.setAttribute('class', 'cadq-province');
                path.dataset.code = code;
                svg.append(path);
            });
            frame.append(svg);
            render();
        } catch (error) {
            console.warn('[cadastre-quick] the map did not load:', error);
        }
    }
    /** The view of the map: Spain, or a province and what is around it, in the box's own proportions. */
    function viewOf(code) {
        const path = code && svg?.querySelector(`.cadq-province[data-code="${code}"]`);
        return path ? viewAround(path.getBBox(), 2.4, 150) : VIEW;
    }
    /** A box — a town, or the towns a postal code covers — with room around it, never closer than `least` units. */
    function viewAround(box, room, least) {
        const frameBox = frame.getBoundingClientRect();
        const ratio = (frameBox.width || 4) / (frameBox.height || 3);
        let w = Math.max(box.width * room, least);
        let h = Math.max(box.height * room, least / ratio);
        if (w / h < ratio) w = h * ratio; else h = w / ratio;
        return [box.x + box.width / 2 - w / 2, box.y + box.height / 2 - h / 2, w, h];
    }
    function unionOf(boxes) {
        const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
        return { x, y, width: Math.max(...boxes.map(b => b.x + b.width)) - x, height: Math.max(...boxes.map(b => b.y + b.height)) - y };
    }

    /**
     * A province's municipalities (assets/maps/municipalities/, IGN data): read like the provinces' map — each
     * path's INE code and outline, checked, drawn anew — and kept, one layer per province, for the page's life.
     */
    const townLayers = new Map();
    let townsShown = null;
    function townLayer(code) {
        if (!townLayers.has(code)) {
            townLayers.set(code, (async () => {
                try {
                    const response = await fetch(new URL(TOWNS_URL(code), document.baseURI));
                    if (!response.ok) return null;
                    const doc = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
                    const NS = 'http://www.w3.org/2000/svg';
                    const layer = document.createElementNS(NS, 'g');
                    layer.setAttribute('class', 'cadq-towns');
                    layer.dataset.province = code;
                    doc.querySelectorAll('#es-municipalities > path').forEach(node => {
                        const ine = node.getAttribute('data-ine') || '';
                        const d = node.getAttribute('d') || '';
                        if (!/^\d{5}$/.test(ine) || ine.slice(0, 2) !== code || !/^[MZ0-9.,\s-]+$/.test(d)) return;
                        const path = document.createElementNS(NS, 'path');
                        path.setAttribute('d', d);
                        path.setAttribute('class', 'cadq-town');
                        path.dataset.code = ine;
                        layer.append(path);
                    });
                    return layer.childElementCount ? layer : null;
                } catch (error) {
                    console.warn('[cadastre-quick] the towns did not load:', error);
                    return null;
                }
            })());
        }
        return townLayers.get(code);
    }
    /**
     * Below the province, the town: the one found, or — while a postal code's towns are offered — those it covers,
     * the one under the cursor the strongest. Returns the view to go to, or null to stay on the province.
     */
    function townsFollow(c, province) {
        if (province !== townsShown) {
            svg.querySelector('.cadq-towns')?.remove();
            townsShown = province;
            if (province) townLayer(province).then(layer => { if (layer && townsShown === province && svg) { svg.append(layer); mapFollow(ctx()); } });
        }
        const layer = province ? svg.querySelector(`.cadq-towns[data-province="${province}"]`) : null;
        const found = c.municipality?.municipality_code || null;
        const offered = !found && Q.stage === 'town' ? listOf(Q.shown).filter(o => /^m:\d{5}$/.test(o.key || '')) : [];
        const under = offered[Q.active]?.key?.slice(2) || null;
        // a postal code's few towns are all shown; a province's list is not — only the one under the cursor
        const offeredCodes = new Set(c.postal ? offered.map(o => o.key.slice(2)) : under ? [under] : []);
        let marked = [], cursor = null;
        layer?.querySelectorAll('.cadq-town').forEach(path => {
            const code = path.dataset.code;
            path.classList.toggle('is-marked', code === found);
            path.classList.toggle('is-offered', offeredCodes.has(code));
            path.classList.toggle('is-preview', code === under);
            if (code === found || offeredCodes.has(code)) marked.push(path);
            if (code === under) cursor = path;
        });
        // the strongest on top, so its outline is not hidden under a neighbour's
        const top = cursor || layer?.querySelector('.cadq-town.is-marked');
        if (top && top !== layer.lastElementChild) layer.append(top);
        svg.querySelector(`.cadq-province[data-code="${province}"]`)?.classList.toggle('has-town', marked.length > 0);
        if (!marked.length) return null;
        // a postal code that covers a handful of towns: all of them in view; one town: that one, and its neighbours
        // picking from a province's list, the map stays on the province: it does not jump with every arrow key
        if (!found && !c.postal) return null;
        const box = found || marked.length === 1 ? (cursor || marked[0]).getBBox() : unionOf(marked.map(path => path.getBBox()));
        return viewAround(box, found || marked.length === 1 ? 3.2 : 1.8, 42);
    }
    function moveTo(target) {
        if (!svg || target.every((v, i) => Math.abs(v - viewNow[i]) < 0.5)) return;
        cancelAnimationFrame(tween);
        const from = [...viewNow];
        const started = performance.now();
        const step = (now) => {
            const t = calm ? 1 : Math.min(1, (now - started) / 650);
            const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            viewNow = from.map((v, i) => v + (target[i] - v) * e);
            svg.setAttribute('viewBox', viewNow.map(v => v.toFixed(1)).join(' '));
            if (t < 1) tween = requestAnimationFrame(step);
        };
        tween = requestAnimationFrame(step);
    }
    /** Building or map — and on the map, the province found or the one being typed, and those that answer today. */
    function mapFollow(c) {
        const d = Q.stage === 'done' ? Q.done : null;
        const building = d ? d.drawn === true : !(Q.focused || Q.chips.length || Q.text);
        Q.view = building || !svg ? 'building' : 'map';
        slot.classList.toggle('cadq-map-on', Q.view === 'map');
        mapBox.setAttribute('aria-hidden', 'true');
        if (!svg) return;
        const marked = c.region?.code || null;
        const preview = !marked && Q.stage === 'where' ? Q.preview : null;
        svg.querySelectorAll('.cadq-province').forEach(path => {
            const code = path.dataset.code;
            path.classList.toggle('is-live', answersIn(code) === true);
            path.classList.toggle('is-marked', code === marked);
            path.classList.toggle('is-preview', code === preview);
        });
        // a postal code's two digits already name the province: the map goes there before Enter
        const digits = /^\d{2,5}$/.test(Q.text.trim());
        const closer = townsFollow(c, marked);
        moveTo(closer || viewOf(marked || (digits ? preview : null)));
        const code = marked || preview;
        const name = code ? PROVINCES[code][0] : '';
        const answers = code ? answersIn(code) : null;
        const town = c.municipality?.name ? softCase(String(c.municipality.name).split('/')[0]) : '';
        mapFoot.innerHTML = town
            ? `<i></i><b>${esc(town)}</b><span>· ${d && d.drawn === false ? 'no shape for this building' : esc(name)}</span>`
            : code
            ? `<i></i><b>${esc(name)}</b><span>· ${answers === false ? (isProduction() ? 'not loaded yet' : 'nothing here in the sandbox') : marked ? (d && d.drawn === false ? 'no shape for this building' : 'the province') : 'as typed'}</span>`
            : `<i></i><b>Spain</b><span>· ${isProduction() ? 'tinted where a cadastre answers today' : 'the sandbox answers in Gipuzkoa'}</span>`;
    }

    /**
     * The light round the field: a thin beam that runs along its border — the border's own line, the field's own
     * corners — bright at its front and fading behind, like a gradient drawn along the outline. It is made of a
     * few dashes of an SVG rectangle, each a little fainter than the one ahead: a dash moves along the outline's
     * LENGTH, so the beam keeps one speed on the long sides, the short ones and the corners. It fades in, runs
     * twice round and fades out as it goes.
     */
    function runLight(target) {
        const { width: w, height: h } = target.getBoundingClientRect();
        if (!w || !h || typeof target.animate !== 'function') return [];
        const NS = 'http://www.w3.org/2000/svg';
        target.querySelector('.cadq-ring')?.remove();
        const style = getComputedStyle(target);
        const border = parseFloat(style.borderTopWidth) || 0;
        const radius = parseFloat(style.borderTopLeftRadius) || 16;
        const ring = document.createElementNS(NS, 'svg');
        ring.setAttribute('class', 'cadq-ring');
        ring.setAttribute('aria-hidden', 'true');
        ring.setAttribute('viewBox', `0 0 ${w} ${h}`);
        // exactly on the border box: an absolutely placed child is measured from inside the border
        Object.assign(ring.style, { left: `${-border}px`, top: `${-border}px`, width: `${w}px`, height: `${h}px` });
        const STROKE = 1.5;
        const PIECES = 12, PIECE = 24, START = 250;  // thousandths of the outline: the beam is ~30 % of it
        const LAPS = 2, duration = 5600;
        const laps = [];
        for (let i = 0; i < PIECES; i++) {
            const r = document.createElementNS(NS, 'rect');
            r.setAttribute('x', STROKE / 2); r.setAttribute('y', STROKE / 2);
            r.setAttribute('width', w - STROKE); r.setAttribute('height', h - STROKE);
            r.setAttribute('rx', Math.max(0, radius - STROKE / 2));
            r.setAttribute('pathLength', 1000);
            // the front piece is full; the ones behind fade towards nothing
            r.style.strokeOpacity = (((PIECES - i) / PIECES) ** 1.6).toFixed(3);
            r.style.strokeDasharray = `${PIECE + 0.3} ${1000 - PIECE - 0.3}`;
            ring.append(r);
            const offset = START + i * PIECE;
            laps.push(r.animate([{ strokeDashoffset: offset }, { strokeDashoffset: offset - 1000 * LAPS }], { duration, easing: 'linear' }));
        }
        target.append(ring);
        const fade = ring.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration, easing: 'linear', fill: 'forwards' });
        fade.onfinish = () => ring.remove();
        return [...laps, fade];
    }

    // ---------------------------------------------------------------- wiring

    function build() {
        slot = document.getElementById('cadb');
        stage = document.getElementById('cadb-stage');
        const box = document.getElementById('cadq');
        title = document.getElementById('cad-pitch-title');
        say = document.getElementById('cadq-say');
        if (!slot || !stage || !box || !title || !say) return false;
        sayIdle = say.innerHTML;
        box.innerHTML = `<div class="cadq-card" tabindex="-1" role="group" aria-label="The address found — Backspace changes it" hidden></div>
            <div class="cadq-field" data-cadq-field>
                <i class="fa-solid fa-location-dot cadq-icon" aria-hidden="true"></i>
                <ul class="cadq-chips" aria-label="Already found"></ul>
                <input id="cadq-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="cadq-list"
                    aria-describedby="cadq-keys cadq-say" aria-label="The address, one step at a time" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="next">
                <i class="fa-solid fa-circle-notch fa-spin cadq-spin" aria-hidden="true"></i>
            </div>
            <div class="cadq-stop" role="alert" hidden></div>
            <ul id="cadq-list" class="cadq-list" role="listbox" aria-label="Suggestions" hidden></ul>
            <p id="cadq-keys" class="cadq-keys"><kbd>Enter</kbd> accepts <kbd>↑</kbd><kbd>↓</kbd> choose <kbd>⌫</kbd> back <kbd>Esc</kbd> leave</p>
            <div class="cadq-result" hidden></div>
            <nav class="cadq-deeper" aria-label="The demos below" hidden>
                <span class="cadq-deeper-lead">Go deeper</span>
                <a href="#cad-ask-title"><i class="fa-solid fa-list-ol" aria-hidden="true"></i> Step by step</a>
                <a href="#cad-log"><i class="fa-solid fa-code" aria-hidden="true"></i> Every call <em data-cadq-calls hidden></em></a>
                <a href="#cad-edges"><i class="fa-solid fa-list-check" aria-hidden="true"></i> Edge cases</a>
            </nav>
            <div class="cadq-sr" role="status" aria-live="polite"></div>`;
        field = box.querySelector('[data-cadq-field]');
        chipsBox = box.querySelector('.cadq-chips');
        input = box.querySelector('input');
        list = box.querySelector('.cadq-list');
        stopBox = box.querySelector('.cadq-stop');
        result = box.querySelector('.cadq-result');
        card = box.querySelector('.cadq-card');
        deeper = box.querySelector('.cadq-deeper');
        live = box.querySelector('.cadq-sr');
        mapBox = document.createElement('div');
        mapBox.className = 'cadq-map';
        mapBox.innerHTML = '<div class="cadq-map-frame"></div><p class="cadq-map-foot"><span class="cadq-map-where"></span><span class="cadq-map-credit">Map: Natural Earth · towns © IGN</span></p>';
        frame = mapBox.querySelector('.cadq-map-frame');
        mapFoot = mapBox.querySelector('.cadq-map-where');
        stage.append(mapBox);

        field.addEventListener('mousedown', (event) => { if (event.target === field || event.target.closest('.cadq-icon')) { event.preventDefault(); input.focus({ preventScroll: true }); } });
        input.addEventListener('focus', () => { Q.focused = true; render(); });
        input.addEventListener('blur', () => {
            Q.focused = false;
            // left with nothing written: the building comes back, and the map to the whole of Spain
            render();
        });
        input.addEventListener('input', () => {
            Q.text = input.value;
            Q.active = 0;
            render();
        });
        input.addEventListener('keydown', (event) => {
            if (event.isComposing) return;
            const count = list.hidden ? 0 : list.children.length;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                if (!count) return;
                Q.active = (Q.active + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
                render();
            } else if (event.key === 'Enter') {
                event.preventDefault();
                acceptFirst();
            } else if (event.key === 'Backspace' && !input.value && input.selectionStart === 0) {
                event.preventDefault();
                back();
            } else if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                input.blur();
            }
        });
        // a pointer works too: an option taken, a chip taken back — the field keeps its focus
        list.addEventListener('mousedown', (event) => event.preventDefault());
        list.addEventListener('click', (event) => {
            const item = event.target.closest('[data-cadq-i]');
            if (!item) return;
            Q.active = Number(item.dataset.cadqI);
            acceptFirst();
        });
        const typeAgain = () => { input.focus({ preventScroll: true }); Q.focused = true; render(); };
        // the notice's ways out: a button keeps the field's focus; its link scrolls to the connection, below
        stopBox.addEventListener('mousedown', (event) => { if (event.target.closest('button')) event.preventDefault(); });
        stopBox.addEventListener('click', (event) => {
            const action = event.target.closest('[data-cadq-stop]');
            if (!action) return;
            if (action.dataset.cadqStop !== 'link') { stopAction(action.dataset.cadqStop); return; }
            // a link out (the docs) opens as any link; one into the page scrolls to it
            const href = action.getAttribute('href');
            const target = href.startsWith('#') ? document.getElementById(href.slice(1)) : null;
            if (!target) return;
            event.preventDefault();
            target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
        });
        card.addEventListener('click', (event) => {
            const action = event.target.closest('[data-cadq-do]')?.dataset.cadqDo;
            if (action === '3d') window.InfoniteBuilding?.open(Q.done?.row?.cadastral_reference);
            else if (action === 'clear') { restart(); typeAgain(); }
            else if (action === 'back') { back(); typeAgain(); }
            else if (action === 'form') walkBelow();
        });
        card.addEventListener('keydown', (event) => {
            if (event.target !== card) return;
            if (event.key === 'Backspace') { event.preventDefault(); back(); typeAgain(); }
            else if (event.key === 'Enter' && Q.done?.drawn) { event.preventDefault(); window.InfoniteBuilding?.open(Q.done.row.cadastral_reference); }
            else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); card.blur(); }
        });
        // each time the field comes into view untouched, a light runs round it once: an invitation to try it
        let laps = [];
        const quiet = () => { laps.forEach(lap => lap.cancel()); laps = []; field.querySelector('.cadq-ring')?.remove(); };
        const call = () => {
            if (Q.focused || Q.chips.length || Q.text || field.hidden || calm) return;
            quiet();
            laps = runLight(field);
        };
        input.addEventListener('focus', quiet);
        if ('IntersectionObserver' in window) {
            new IntersectionObserver((entries) => entries.forEach(entry => {
                if (entry.isIntersecting) call(); else quiet();
            }), { threshold: 0.9 }).observe(field);
        } else call();
        // a demo below: the page scrolls to it, nothing else starts
        deeper.addEventListener('click', (event) => {
            const link = event.target.closest('a[href^="#"]');
            const target = link && document.getElementById(link.getAttribute('href').slice(1));
            if (!target) return;
            event.preventDefault();
            target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
        });
        chipsBox.addEventListener('mousedown', (event) => event.preventDefault());
        chipsBox.addEventListener('click', (event) => {
            const chip = event.target.closest('[data-cadq-back]');
            if (chip) backTo(Number(chip.dataset.cadqBack));
        });
        addEventListener('resize', () => { if (Q.view === 'map') mapFollow(ctx()); renderStop(); fitList(); });
        // another application, another host or environment: what was found was another's
        let known = signature();
        setInterval(() => {
            const now = signature();
            if (now === known) return;
            known = now;
            cache.clear();
            refused.clear();
            calls = 0;
            restart();
        }, 1500);
        return true;
    }

    function startQuick() {
        if (!api() || !build()) return;
        render();
        loadMap();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startQuick); else startQuick();
})();
