/**
 * cadastre.js
 * The Cadastre API, end to end (apis/cadastre.html): three ways in — an address already split into
 * its parts, a cadastral reference, and the step-by-step narrowing — each ending on ONE property,
 * read and shown with the citation its cadastre asks for; the coverage; every answer of the visit
 * with its `x-request-id`. Reports on an answer are switched off (`REPORTS`, below).
 *
 * What it talks to:
 * - the environment in use (js/config.js): its application secret goes in `X-APP-SECRET` and
 *   NOWHERE else — a request shown on screen carries `<YOUR_APP_SECRET>`, always.
 * - the Cadastre API's host for that environment: fixed for production, as the widgets' is;
 *   otherwise suggested from the widgets host (the same local machine on the cadastral service's
 *   port, or `widgets` swapped for `cadastral` in the name) and changeable here. A host typed here
 *   is kept like a flow's setting (`cadastre`), goes when the environment is deleted, and travels
 *   in its setup link.
 *
 * Two sets of examples, picked on the page (`Examples`): the sandbox's invented building
 * (infonite.cadastre.sandbox) — ADIBIDE KALEA 7, Donostia, nobody lives there — or real addresses
 * for a production application, answered from the cadastres that are live: PUBLIC buildings at
 * the building level only (`REAL_ADDRESS_EXAMPLES`), as an example never points at a real
 * person's home. The page needs only the Cadastre API: it asks no other service which environment
 * an application is in, and follows the one the showcase already knows until the person picks.
 *
 * A search's candidates carry `probability`: each one's bar, and the answer's share of 1 with what
 * is left to «none of these» — read as a ranking with a scale, never as a percentage.
 *
 * Styles: css/cadastre.css (class prefix `cad-`), over the results kit (js/results-kit.js).
 */
(function () {
    'use strict';

    const R = window.InfoniteResults;
    const Config = window.InfoniteConfigManager;
    const esc = R.esc;

    // ---------------------------------------------------------------- the contract

    const API = '/api/cadastre/v1';
    const MARKET = 'ES';
    const SECRET = '<YOUR_APP_SECRET>';
    const DOCS = 'https://infonite.dev/cadastre';
    const CAPABILITIES_DOCS = 'https://infonite.dev/console/capabilities';

    /** The production host, fixed like the widgets service's (js/config.js, HOST_URLS). */
    const FIXED_HOSTS = { production: 'https://cadastral.infonite.io' };
    /** The cadastral service's port on a developer machine (apis/cadastral-service). */
    const LOCAL_PORT = 2285;
    const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost|.+\.test)$/i;

    /** The contract's cadastres, for when the coverage has not answered (infonite.cadastre.enums.Cadastre). */
    const CADASTRES = ['es-dgc', 'es-alava', 'es-bizkaia', 'es-gipuzkoa', 'es-navarra'];

    const USES = {
        dwelling: { icon: 'fa-solid fa-house', label: 'Dwelling' },
        garage: { icon: 'fa-solid fa-car', label: 'Garage' },
        'storage-room': { icon: 'fa-solid fa-box-archive', label: 'Storage room' },
        attic: { icon: 'fa-solid fa-house-chimney', label: 'Attic' },
        commercial: { icon: 'fa-solid fa-store', label: 'Commercial' },
        office: { icon: 'fa-solid fa-briefcase', label: 'Office' },
        industrial: { icon: 'fa-solid fa-industry', label: 'Industrial' },
        'common-area': { icon: 'fa-solid fa-people-roof', label: 'Common area' },
        other: { icon: 'fa-solid fa-shapes', label: 'Other' },
    };
    const useOf = (code) => USES[code] || { icon: 'fa-solid fa-shapes', label: code ? String(code).replace(/[-_]/g, ' ') : 'Unknown' };

    const SURFACE_KINDS = {
        built: 'Built — walls included',
        useful: 'Useful — the floor you can walk on',
        weighted: 'Weighted — secondary pieces count at a fraction',
    };
    const YEAR_SCOPES = {
        property: 'dates the property',
        piece: 'dates this piece',
        building: 'dates the whole building',
        'construction-unit': 'dates the part of the building it is in',
    };

    /** Where a unit is in its building, outermost first (infonite.cadastre.UnitPart): the page's own name for each part. */
    const UNIT_PARTS = { block: 'Block', entrance: 'Entrance', staircase: 'Staircase', floor: 'Floor', door: 'Door' };
    /** The languages a label comes in (`Accept-Language`); any other is answered in English. Values never change. */
    const LABEL_LANGUAGES = ['en', 'es'];

    const MATCHES = {
        reference: { tone: 'is-ok', icon: 'fa-solid fa-barcode', title: 'Reference found', text: 'The cadastral reference you sent names this property.' },
        unit: { tone: 'is-ok', icon: 'fa-solid fa-door-open', title: 'Unit found', text: 'The building’s properties that have the parts you sent — one, or the few left to choose from (a staircase alone still has its floors).' },
        building: { tone: 'is-info', icon: 'fa-solid fa-building', title: 'Building found — pick the unit', text: 'The building was found and no unit part narrowed it — none was sent, or the building has no unit with it — so these are its properties for your user to choose from: the most probable first, and among equals, dwellings first.' },
        none: { tone: 'is-quiet', icon: 'fa-solid fa-circle-question', title: 'Nothing found', text: 'An empty list is an answer, not an error, and it has its own x-request-id like any other.' },
    };

    const VERDICTS = [
        { value: 'confirmed', icon: 'fa-solid fa-circle-check', title: 'Confirmed', text: 'It was right as shown.' },
        { value: 'corrected', icon: 'fa-solid fa-pen-to-square', title: 'Corrected', text: 'The right property, and some values were not: say which.' },
        { value: 'wrong_property', icon: 'fa-solid fa-shuffle', title: 'Wrong property', text: 'It pointed at another property — name the right one if you know it.' },
        { value: 'not_found', icon: 'fa-solid fa-magnifying-glass-minus', title: 'Not found', text: 'The property exists and the search did not find it.' },
        { value: 'other', icon: 'fa-solid fa-comment-dots', title: 'Other', text: 'Anything else — say what in a comment.' },
    ];
    const FIELDS = [
        ['address', 'Address'], ['surface', 'Surface'], ['year_built', 'Year built'], ['main_use', 'Main use'],
        ['piece_use', 'Piece · use'], ['piece_surface', 'Piece · surface'], ['piece_floor', 'Piece · floor'], ['piece_door', 'Piece · door'],
        ['piece_missing', 'A piece is missing'], ['piece_extra', 'A piece is not theirs'],
    ];
    const namesAPiece = (field) => field.startsWith('piece_') && field !== 'piece_missing';
    const FEEDBACK_STATUSES = ['received', 'under_review', 'resolved'];
    // Reports on an answer are not offered (maintainer, 2026-12-01): what a report is has not been
    // thought through — for now it would be a dissatisfaction metric (the search's fields and an
    // optional comment), not something to promote. The service's /feedback routes are planned, so
    // the page neither shows nor calls them. The code stays to be reshaped when the design lands:
    // the service now takes `{request_id, comment?}` only and answers 202 with no body (no verdict,
    // reporter, corrections, status or follow-up), so the form and the follow below are the OLD
    // contract — rewrite them to that before switching this on.
    const REPORTS = false;
    const RESOLUTIONS = {
        fixed: 'The error was ours, and the same request now answers correctly.',
        source_confirms: 'The cadastre itself says what we answered: only the cadastre can change it, at its owner’s request.',
        source_corrected: 'The cadastre has published a correction since, and it is loaded.',
        not_reproducible: 'We could not find what was reported.',
        duplicate: 'Another report covers it.',
    };

    /** What each refusal means to the person trying the API: the code before the `@` never changes. */
    const REFUSALS = {
        cadastre_unavailable: (subject) => `The cadastre that would answer is not loaded today${subject ? ` (${subject})` : ''}. Not a failure of the request: a client falls back to letting their user type the data, and the coverage says which cadastres answer.`,
        insufficient_capabilities: (subject) => `This production application does not hold ${subject === 'product:cadastre' ? 'Cadastre' : subject || 'the capability'} for production. A sandbox application is never refused for it.`,
        property_not_found: () => 'No property with that reference in that cadastre.',
        street_not_found: () => 'No street with that street_id — send it exactly as a street option named it. An id from another publication is not one either.',
        request_not_found: () => 'No answer with that request_id for this application — the same whether it never existed or is another application’s.',
        feedback_not_found: () => 'No report with that id for this application.',
        feedback_limit_reached: () => 'That answer already holds the most reports one answer accepts (five).',
        not_authenticated: () => 'The request carried no application secret.',
        invalid_application_secret: () => 'The Cadastre API does not know this application secret. Check that the environment and the service are the same deployment.',
        'Not Found': () => 'This service has no such route. If it is one of the step-by-step endpoints, the service you are pointing at does not have them yet.',
    };

    /** The sandbox's invented building, as each way in reaches it (infonite.cadastre.sandbox). */
    const SANDBOX = {
        label: 'ADIBIDE KALEA 7, 20001 DONOSTIA/SAN SEBASTIÁN',
        // in the order a search of the building lists them: dwellings by staircase, floor and door, then the rest
        references: [
            ['0699999901A', 'dwelling', 'stair 1 · 1 A'], ['0699999902B', 'dwelling', 'stair 1 · 1 B'],
            ['0699999903C', 'dwelling', 'stair 1 · 2 A'], ['0699999904D', 'dwelling', 'stair 1 · 2 B'],
            ['0699999907G', 'dwelling', 'stair 2 · 1 left'], ['0699999908H', 'dwelling', 'stair 2 · penthouse'],
            ['0699999905E', 'commercial', 'ground floor'], ['0699999906F', 'garage', 'basement 1'],
        ],
    };
    const ADDRESS_EXAMPLES = [
        { title: 'The building', gets: 'building', fields: { by: 'code', municipality_code: '20069', street_name: 'Adibide Kalea', number: '7' } },
        { title: 'Floor 1, door A', gets: 'unit', fields: { by: 'code', municipality_code: '20069', street_name: 'Adibide Kalea', number: '7', floor: '1', door: 'A' } },
        { title: 'Staircase 2', hint: 'two flats', gets: 'unit', fields: { by: 'code', municipality_code: '20069', street_name: 'Adibide Kalea', number: '7', staircase: '2' } },
        { title: '1º izda', hint: 'as typed', gets: 'unit', fields: { by: 'code', municipality_code: '20069', street_name: 'Adibide Kalea', number: '7', floor: '1º', door: 'izda' } },
        { title: 'Ático', hint: 'as typed', gets: 'unit', fields: { by: 'code', municipality_code: '20069', street_name: 'Adibide Kalea', number: '7', floor: 'ático' } },
        { title: 'Region + name', gets: 'building', fields: { by: 'name', region_code: '20', municipality_name: 'San Sebastián', street_type: 'Calle', street_name: 'Adibide', number: '7', postal_code: '20001' } },
        { title: 'A floor it lacks', gets: 'building', fields: { by: 'code', municipality_code: '20069', street_name: 'Adibide Kalea', number: '7', floor: '9' } },
        { title: 'Somewhere else', gets: 'none', fields: { by: 'code', municipality_code: '20069', street_type: 'Calle', street_name: 'Mayor', number: '1' } },
        { title: 'No municipality', gets: '422', fields: { by: 'name', street_name: 'Adibide Kalea', number: '7' } },
    ];
    const REFERENCE_EXAMPLES = [
        ...SANDBOX.references.map(([reference, use, unit]) => ({ title: reference, hint: unit, use, gets: 'reference', fields: { cadastral_reference: reference } })),
        { title: '06999 99901-A', hint: 'as typed', gets: 'reference', fields: { cadastral_reference: '06999 99901-A' } },
        { title: '…01A in es-dgc', hint: 'wrong cadastre', gets: 'none', fields: { cadastral_reference: '0699999901A', cadastre: 'es-dgc' } },
        { title: '0699999999Z', hint: 'unknown', gets: 'none', fields: { cadastral_reference: '0699999999Z' } },
    ];

    /**
     * Real addresses, for a PRODUCTION application: answered from the cadastres the coverage lists as
     * live (Álava, Bizkaia and Navarra are loaded on a developer's machine first). PUBLIC buildings
     * only, at the building level — never the floor or door of a home: an example never points at a
     * real person (AGENTS.md). What they show: a name in the other language, a typo and what it does
     * to the probability, the postal code alone saying where to look.
     */
    const REAL_ADDRESS_EXAMPLES = [
        { title: 'Guggenheim, Bilbao', hint: 'Basque name · postal code alone', gets: 'building', fields: { by: 'postal', postal_code: '48009', street_name: 'Abandoibarra etorbidea', number: '2' } },
        { title: 'abandoibara, bilbo', hint: 'a typo: watch the probability', gets: 'building', fields: { by: 'name', region_code: '48', municipality_name: 'bilbo', street_name: 'abandoibara', number: '2' } },
        { title: 'Diputación, Bilbao', hint: 'type as C/', gets: 'building', fields: { by: 'name', region_code: '48', municipality_name: 'Bilbao', street_type: 'C/', street_name: 'gran via', number: '25' } },
        { title: 'Palacio de Navarra', hint: 'Basque name, Spanish record', gets: 'building', fields: { by: 'postal', postal_code: '31002', street_name: 'Karlos III.a etorbidea', number: '2' } },
        { title: 'carlos III, pamplona', hint: 'region + name', gets: 'building', fields: { by: 'name', region_code: '31', municipality_name: 'pamplona', street_type: 'avenida', street_name: 'carlos III', number: '2' } },
        { title: 'Ayuntamiento, Vitoria', hint: 'pl españa', gets: 'building', fields: { by: 'name', region_code: '01', municipality_name: 'vitoria', street_name: 'pl españa', number: '1' } },
        { title: 'plaza españa, 01001', hint: 'postal code alone', gets: 'building', fields: { by: 'postal', postal_code: '01001', street_name: 'plaza españa', number: '1' } },
        { title: 'Bilbao, alone', hint: 'a name needs its region', gets: '422', fields: { by: 'name', municipality_name: 'Bilbao', street_name: 'gran via', number: '25' } },
        { title: 'Donostia', hint: 'Gipuzkoa, not loaded', gets: '503', fields: { by: 'code', municipality_code: '20069', street_name: 'Mayor', number: '1' } },
    ];
    /** The same public buildings by reference: each cadastre writes its own format. */
    const REAL_REFERENCE_EXAMPLES = [
        { title: '310000000001675298YY', hint: 'Palacio de Navarra', gets: 'reference', fields: { cadastral_reference: '310000000001675298YY' } },
        { title: 'N9564181R', hint: 'Diputación, Bilbao', gets: 'reference', fields: { cadastral_reference: 'N9564181R' } },
        { title: '596007960A00010001CR', hint: 'Ayuntamiento, Vitoria', gets: 'reference', fields: { cadastral_reference: '596007960A00010001CR' } },
        { title: 'N-956 4181 R', hint: 'as typed', gets: 'reference', fields: { cadastral_reference: 'N-956 4181 R' } },
        { title: 'N9564181R in es-navarra', hint: 'wrong cadastre', gets: 'none', fields: { cadastral_reference: 'N9564181R', cadastre: 'es-navarra' } },
    ];
    /**
     * Which examples the page offers: the invented building (sandbox) or real public buildings
     * (production). The Cadastre API never says an application's environment, and the page asks no
     * other service for it: the person picks it on the page (`Examples`, kept for the tab); until
     * they do, it follows the environment the showcase already knows, if any — sandbox otherwise.
     */
    const EXAMPLES_KEY = 'infonite-cadastre-examples';
    const isProduction = () => (state.examplesSet ? state.examplesSet === 'production' : appEnvironment() === 'production');
    const addressExamples = () => (isProduction() ? REAL_ADDRESS_EXAMPLES : ADDRESS_EXAMPLES);
    const referenceExamples = () => (isProduction() ? REAL_REFERENCE_EXAMPLES : REFERENCE_EXAMPLES);
    /**
     * What each step's hint types: [shown, typed]. With `q`, the street's hint is written the other
     * way on purpose (a typo, the Basque name). In production the postal path starts from Pamplona:
     * Bizkaia records no postal code for some streets (Abandoibarra's), and a street without one is
     * not in its postal code's list — the search still finds it.
     */
    const STEP_HINTS = {
        sandbox: { region: ['Gipuzkoa', 'gipuz'], postal: ['20001', '20001'], municipality: ['donos', 'donos'], street: ['adibide', 'adibide'], streetQ: ['adivide', 'adivide'], number: ['7', '7'] },
        production: { region: ['Bizkaia', 'bizk'], postal: ['31002', '31002'], municipality: ['bilb', 'bilb'], street: ['abandoi', 'abandoi'], streetQ: ['abandoibara', 'abandoibara'], number: ['2', '2'],
            postalStreet: ['carlos', 'carlos'], postalStreetQ: ['karlos III', 'karlos III'] },
    };
    function stepHint(key) {
        const hints = STEP_HINTS[isProduction() ? 'production' : 'sandbox'];
        const fromPostal = state.steps?.start === 'postal' && hints.postalStreet;
        const q = state.stepsMatch === 'q';
        const street = fromPostal ? (q ? hints.postalStreetQ : hints.postalStreet) : (q ? hints.streetQ : hints.street);
        const [shown, value] = (key === 'street' ? street : hints[key]) || ['', ''];
        return { shown: `${isProduction() ? 'Try' : 'Sandbox'}: ${shown}`, value };
    }

    // ---------------------------------------------------------------- state

    const state = {
        mode: 'address',
        base: { url: '', source: 'none' },
        /** Whether the service lets a browser read `x-request-id`: learnt from the first answer. */
        exposesRequestId: null,
        reach: { status: 'idle', entry: null },
        coverage: null,
        coverageOpen: false,
        log: [],
        /** What each way in has found, kept apart so switching tabs keeps each journey. */
        answers: { address: { list: null, property: null }, reference: { list: null, property: null }, steps: { list: null, property: null } },
        steps: null,
        reports: [],
        feedback: null,
        regions: null,
        /** The language unit labels are asked in (`Accept-Language`), sent explicitly so the browser's own does not decide. */
        language: 'en',
        /** How what is typed in a step narrows its list: `starts_with` (the typeahead) or `q` (however written). */
        stepsMatch: 'starts_with',
        /** The examples picked on the page — `sandbox` or `production` — or null to follow the environment. */
        examplesSet: ['sandbox', 'production'].includes(sessionStorage.getItem(EXAMPLES_KEY)) ? sessionStorage.getItem(EXAMPLES_KEY) : null,
    };
    let sequence = 0;
    const LOG_LIMIT = 80;

    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
    const config = () => Config.getConfig();
    const hasApplication = () => { const c = config(); return !!(c && !c.isMock && c.secret); };
    const appEnvironment = () => config()?.appDetails?.environment || null;

    // ---------------------------------------------------------------- the service's host

    function suggestedHost(cfg) {
        if (FIXED_HOSTS[cfg.hostType]) return { url: FIXED_HOSTS[cfg.hostType], source: 'fixed' };
        try {
            const widgets = new URL(cfg.widgetUrl);
            if (LOCAL_HOST.test(widgets.hostname)) return { url: `https://${widgets.hostname}:${LOCAL_PORT}`, source: 'suggested', why: 'the widgets service is on this machine, so the cadastral service is taken to be beside it' };
            if (/widgets/i.test(widgets.hostname)) return { url: `${widgets.protocol}//${widgets.hostname.replace(/widgets/i, 'cadastral')}`, source: 'suggested', why: `read from the widgets host (${widgets.hostname})` };
        } catch (e) { /* no widgets URL to read it from */ }
        return { url: '', source: 'none' };
    }

    /** An http(s) origin, or '' — what a typed host has to be before it is kept or called. */
    function cleanHost(value) {
        const text = String(value || '').trim().replace(/\/+$/, '').replace(/\/api(\/cadastre(\/v1)?)?$/i, '');
        try {
            const url = new URL(text);
            return /^https?:$/.test(url.protocol) && !url.search && !url.hash ? text : '';
        } catch (e) {
            return '';
        }
    }

    function resolveHost() {
        const cfg = config();
        if (!cfg || cfg.isMock) return { url: '', source: 'none' };
        const suggested = suggestedHost(cfg);
        if (suggested.source === 'fixed') return suggested;
        const kept = cleanHost(Config.getFlowSettings('cadastre', cfg).url);
        if (kept) return { url: kept, source: 'kept', suggested };
        return { ...suggested, suggested };
    }

    function keepHost(url) {
        const settings = Config.getFlowSettings('cadastre');
        if (url) settings.url = url; else delete settings.url;
        const kept = Config.saveFlowSettings('cadastre', settings);
        state.base = kept ? resolveHost() : { url, source: url ? 'session' : 'none', suggested: suggestedHost(config()) };
    }

    // ---------------------------------------------------------------- calling the API

    /**
     * One call, recorded in the log whatever happens: its status, its `x-request-id` when the
     * service lets a browser read it, what came back, how long it took.
     */
    async function call(method, path, { query = null, body = null, kind = 'other', label = '' } = {}) {
        const cfg = config();
        let url;
        try { url = new URL(`${state.base.url}${API}${path}`); } catch (e) { url = null; }
        if (url) {
            Object.entries(query || {}).forEach(([key, value]) => {
                if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
            });
        }
        const entry = {
            n: ++sequence, kind, label, method, url: url ? url.href : `${API}${path}`, path: url ? url.pathname + url.search : `${API}${path}`, body, language: state.language,
            at: new Date(), pending: true, status: 0, requestId: null, data: null, network: null, ms: 0,
        };
        state.log.unshift(entry);
        state.log.length = Math.min(state.log.length, LOG_LIMIT);
        if (!url || !hasApplication()) {
            entry.pending = false;
            entry.network = !hasApplication() ? 'No application chosen' : 'No Cadastre API URL for this environment';
            renderLog();
            return entry;
        }
        renderLog();
        const started = performance.now();
        try {
            const response = await fetch(url.href, {
                method,
                headers: { 'X-APP-SECRET': cfg.secret, 'Accept-Language': entry.language, ...(body ? { 'Content-Type': 'application/json' } : {}) },
                body: body ? JSON.stringify(body) : undefined,
            });
            entry.status = response.status;
            entry.requestId = response.headers.get('x-request-id');
            state.exposesRequestId = !!entry.requestId;
            const text = await response.text();
            try { entry.data = text ? JSON.parse(text) : null; } catch (e) { entry.data = text; }
        } catch (error) {
            entry.network = error && error.message ? error.message : 'The request did not complete';
        }
        entry.ms = Math.round(performance.now() - started);
        entry.pending = false;
        entry.ok = entry.status >= 200 && entry.status < 300;
        renderLog();
        return entry;
    }

    const isRouteMissing = (entry) => entry.status === 404 && entry.data && entry.data.detail === 'Not Found';

    // ---------------------------------------------------------------- small pieces

    const icon = (name) => `<i class="${name}" aria-hidden="true"></i>`;
    const ext = '<i class="fa-solid fa-arrow-up-right-from-square cad-ext" aria-hidden="true"></i>';
    const docLink = (path, label) => `<a class="cad-doc-link" href="${DOCS}/${path}" target="_blank" rel="noopener">${icon('fa-solid fa-book-open')} ${label} ${ext}</a>`;
    const flag = (market) => `<img class="cad-flag" src="${R.flagUrl(market || MARKET)}" alt="${esc(market || MARKET)}" title="Market ${esc(market || MARKET)}">`;

    function metres(surface) {
        if (!surface) return '—';
        const value = Number(surface.value);
        if (surface.value === null || surface.value === undefined || surface.value === '' || !Number.isFinite(value)) {
            return '<span class="cad-unknown" title="NaN: the cadastre does not give this figure">Not given</span>';
        }
        return `${new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }).format(value)} m²`;
    }

    /** Where a unit (or a piece) is in its building: its parts' labels, outermost first — each part's value on hover. */
    function unitOf(holder) {
        const parts = listOf(holder?.unit).map(part => `<span class="cad-part" title="${esc(`${part.part} = ${part.value}`)}">${esc(part.label || `${UNIT_PARTS[part.part] || part.part} ${part.value}`)}</span>`);
        // one inline box, so the commas keep their spaces inside a flex line
        return parts.length ? `<span class="cad-unit">${parts.join(', ')}</span>` : '';
    }

    /** The address's unit as fields: one per part it has — none when the cadastre records no part (a house). */
    function unitFields(address) {
        const parts = listOf(address.unit);
        if (!parts.length) return R.field('Unit', '<span class="cad-muted" title="The answer carries no unit: the cadastre records no part — a house, a whole building">not recorded</span>');
        return parts.map(part => R.field(esc(UNIT_PARTS[part.part] || part.part), `${esc(part.label)} <code class="cad-code" title="value — what to send back to narrow a list">${esc(part.value)}</code>`)).join('');
    }

    /** The unit parts a list was narrowed by: an address search's, or the unit step's filters. */
    function narrowedBy(list) {
        const sent = list.source === 'units' ? (list.filters || {}) : (list.body?.address || {});
        return Object.keys(UNIT_PARTS).filter(part => sent[part]).map(part => [part, sent[part]]);
    }

    /**
     * The answer's `choices` as the questions a form would ask — one select per part that still
     * tells the units apart — and what the list was narrowed by, each removable. Picking asks again
     * with that part: the search with it in the address, the unit step with it as a filter.
     */
    function choicesBlock(list, data) {
        const offered = listOf(data.choices);
        const narrowed = narrowedBy(list);
        if (!offered.length && !narrowed.length) return '';
        const questions = offered.map(choice => `<label class="cad-choice"><span>${esc(choice.label)}</span>
                <select data-choice="${esc(choice.part)}" aria-label="${esc(choice.label)}">
                    <option value="">Any · ${esc(data.total ?? '')}</option>
                    ${listOf(choice.values).map(value => `<option value="${esc(value.value)}">${esc(value.label)} · ${esc(value.units)}</option>`).join('')}
                </select></label>`).join('');
        const chips = narrowed.map(([part, value]) => `<button type="button" class="cad-narrowed" data-unnarrow="${esc(part)}" title="Ask again without it">${esc(part)}=<b>${esc(value)}</b>${icon('fa-solid fa-xmark')}</button>`).join('');
        return `<div class="cad-choices">
            <div class="cad-choices-head"><b>${offered.length ? 'Still to choose' : 'Nothing left to choose'}</b><small>${offered.length
                ? `<code>choices</code>: the parts that still tell these ${esc(data.total ?? '')} apart, each value with how many have it. Ask them as questions.`
                : data.total === 1 ? 'One property left.' : 'No part tells these apart any more.'}</small></div>
            ${questions ? `<div class="cad-choice-row">${questions}</div>` : ''}
            ${chips ? `<div class="cad-narrowed-row"><span>${list.source === 'units' ? 'Filters' : 'Sent'}</span>${chips}</div>` : ''}
        </div>`;
    }

    /** The labels' language changed: the list on screen is asked again in it — its values stay the same. */
    function relabel(language) {
        state.language = language;
        const list = state.answers[state.mode].list;
        if (!list || list.pending || !list.entry) return;
        if (list.source === 'units') { if (state.steps?.number) loadStep('unit'); return; }
        if (list.body) search(state.mode, list.body);
    }

    /** A choice picked, or a part dropped: the same question again with it, as the contract says. */
    function narrow(part, value) {
        const list = state.answers[state.mode].list;
        if (!list || !list.entry || !UNIT_PARTS[part]) return;
        if (list.source === 'units') {
            const s = state.steps;
            if (!s) return;
            if (value) s.unitFilters[part] = value; else delete s.unitFilters[part];
            loadStep('unit');
            return;
        }
        if (!list.body?.address) return;
        const body = JSON.parse(JSON.stringify(list.body));
        if (value) body.address[part] = value; else delete body.address[part];
        const field = $('#cad-panel-address').elements[part];
        if (field) field.value = value;
        search(state.mode, body);
    }

    function requestIdChip(entry, { quiet = false } = {}) {
        if (!entry) return '';
        if (entry.requestId) {
            return `<span class="cad-rid${quiet ? ' is-quiet' : ''}" title="x-request-id: the name of this answer"><span>x-request-id</span><code>${esc(entry.requestId)}</code><button type="button" class="cad-copy" data-copy="${esc(entry.requestId)}" aria-label="Copy the x-request-id">${icon('fa-regular fa-copy')}</button></span>`;
        }
        if (entry.network || entry.pending) return '';
        return `<span class="cad-rid is-hidden" title="The service answered with an x-request-id, and does not let a browser read it (CORS: Access-Control-Expose-Headers). DevTools → Network shows it in the response headers."><span>x-request-id</span><em>hidden from the browser</em></span>`;
    }

    function statusPill(entry) {
        if (entry.pending) return `<span class="cad-status is-pending">${icon('fa-solid fa-circle-notch fa-spin')}</span>`;
        if (entry.network) return '<span class="cad-status is-bad" title="No answer">ERR</span>';
        const tone = entry.status < 300 ? 'is-ok' : entry.status < 500 ? 'is-warn' : 'is-bad';
        return `<span class="cad-status ${tone}">${entry.status}</span>`;
    }

    /** Every refusal said plainly: what the code means, the code itself, the status and the answer's name. */
    function problem(entry, { title = '' } = {}) {
        if (!entry || entry.ok || entry.pending) return '';
        if (entry.network) {
            const host = state.base.url;
            if (!host || !hasApplication()) {
                return `<div class="cad-problem is-warn"><div class="cad-problem-head">${icon('fa-solid fa-plug')}<b>Nothing was sent</b></div><p>${esc(entry.network)}.</p></div>`;
            }
            return `<div class="cad-problem is-bad">
                <div class="cad-problem-head">${icon('fa-solid fa-plug-circle-xmark')}<b>${title || 'No answer from the service'}</b></div>
                <p>The browser could not reach <code>${esc(host)}</code> (${esc(entry.network)}). Either the service is not running there, its certificate is not trusted yet (a local service with a self-signed one: <a href="${esc(host)}/api/ping" target="_blank" rel="noopener">open it once</a> and accept it), or it does not let this page's origin in (CORS).</p>
            </div>`;
        }
        const detail = entry.data && typeof entry.data === 'object' ? entry.data.detail : entry.data;
        if (Array.isArray(detail)) {
            const rows = detail.map(item => {
                const where = Array.isArray(item.loc) ? item.loc.filter(part => part !== 'body' && part !== 'query').join('.') : '';
                return `<li><code>${esc(where || 'request')}</code><span>${esc(String(item.msg || item.type || '').replace(/^Value error, /, ''))}</span></li>`;
            }).join('');
            return `<div class="cad-problem is-warn">
                <div class="cad-problem-head">${icon('fa-solid fa-triangle-exclamation')}<b>${title || 'The request was not valid'}</b><span class="cad-problem-code">${entry.status}</span></div>
                <ul class="cad-problem-list">${rows}</ul>
                <div class="cad-problem-foot">${requestIdChip(entry, { quiet: true })}</div>
            </div>`;
        }
        const code = typeof detail === 'string' ? detail : JSON.stringify(detail ?? null);
        const [head, subject] = code.split('@');
        const explain = REFUSALS[head] ? REFUSALS[head](subject) : 'The service refused the request.';
        const tone = entry.status >= 500 && entry.status !== 503 ? 'is-bad' : 'is-warn';
        const capability = head === 'insufficient_capabilities'
            ? `<a class="cad-cap-action" href="${CAPABILITIES_DOCS}" target="_blank" rel="noopener"><span>Request Cadastre</span><code>${esc(subject || 'product:cadastre')}</code>${ext}</a>` : '';
        return `<div class="cad-problem ${tone}">
            <div class="cad-problem-head">${icon(entry.status === 503 ? 'fa-solid fa-hourglass-half' : 'fa-solid fa-circle-exclamation')}<b>${title || 'Refused'}</b><span class="cad-problem-code">${entry.status}</span></div>
            <p>${esc(explain)}</p>
            ${capability}
            <div class="cad-problem-foot"><code class="cad-detail">${esc(code)}</code>${requestIdChip(entry, { quiet: true })}</div>
        </div>`;
    }

    function copy(text, button) {
        navigator.clipboard?.writeText(text).then(() => {
            if (!button) return;
            const idle = button.innerHTML;
            button.innerHTML = icon('fa-solid fa-check');
            button.classList.add('is-done');
            setTimeout(() => { button.innerHTML = idle; button.classList.remove('is-done'); }, 1600);
        });
    }

    // ---------------------------------------------------------------- the environment

    function renderConnection() {
        const box = $('#cad-connection');
        const cfg = config();
        if (!hasApplication()) {
            box.innerHTML = `<div class="cad-empty-env">
                <div class="cad-empty-env-icon">${icon('fa-solid fa-key')}</div>
                <div><b>Choose an application first</b><p>The Cadastre API answers with an application's secret. Add an environment on the home page (the cog in the bar) — a sandbox application is answered from an invented building, so it is the one to try with.</p></div>
                <a class="cad-btn is-primary" href="../index.html">${icon('fa-solid fa-gear')} Environments</a>
            </div>`;
            return;
        }
        const env = appEnvironment();
        const envTag = env === 'sandbox' ? '<span class="rk-tag is-ok">Sandbox application</span>'
            : env === 'production' ? '<span class="rk-tag is-warn">Production application</span>'
            : '<span class="rk-tag is-quiet" title="The widgets service has not said which: it never answered in this browser">Application environment unknown</span>';
        const name = String(cfg.name || cfg.appName || 'Application').replace(/^\[(PRO|DEV|CSM)\]\s*/i, '');
        const host = state.base;
        const reach = state.reach;
        let reachHtml = '<span class="cad-reach is-idle"><i></i>Not asked yet</span>';
        if (reach.status === 'checking') reachHtml = `<span class="cad-reach is-idle">${icon('fa-solid fa-circle-notch fa-spin')} Asking…</span>`;
        if (reach.status === 'ok') reachHtml = '<span class="cad-reach is-ok"><i></i>Answering</span>';
        if (reach.status === 'refused') reachHtml = `<span class="cad-reach is-warn"><i></i>Refused the secret (${esc(reach.entry?.data?.detail || reach.entry?.status)})</span>`;
        if (reach.status === 'down') reachHtml = '<span class="cad-reach is-bad"><i></i>Unreachable</span>';

        const fixed = host.source === 'fixed';
        const hostNote = fixed ? 'Fixed for production, like the widgets service.'
            : host.source === 'kept' ? 'Typed here and kept for this environment in this browser.'
            : host.source === 'session' ? 'Typed here, for this visit only: the environment has no application id to keep it under yet.'
            : host.source === 'suggested' ? `Suggested: ${esc(host.why || 'read from the widgets host')}. Change it if your deployment differs.`
            : 'No Cadastre API is known for this host: type its URL.';
        const hidden = state.exposesRequestId === false ? `<div class="cad-notice">
            ${icon('fa-solid fa-eye-slash')}
            <p><b>This service does not let a browser read <code>x-request-id</code></b> — it sends it, and does not list it in <code>Access-Control-Expose-Headers</code>. So reads go without <code>from_search</code>; the id is still in the browser's DevTools (Network → the answer → response headers). A backend reads it as any other header.</p>
        </div>` : '';
        box.innerHTML = `
            <div class="cad-connection-row">
                <div class="cad-connection-app">
                    <span class="cad-eyebrow">${icon('fa-solid fa-key')} Application</span>
                    <b>${esc(name)}</b>
                    <div class="cad-tags">${envTag}</div>
                </div>
                <div class="cad-connection-host">
                    <span class="cad-eyebrow">${icon('fa-solid fa-server')} Cadastre API</span>
                    <form class="cad-host-form" id="cad-host-form">
                        <input name="host" value="${esc(host.url)}" placeholder="https://cadastral.example" ${fixed ? 'readonly' : ''} spellcheck="false" autocomplete="off" aria-label="The Cadastre API's base URL">
                        ${fixed ? `<span class="cad-host-lock" title="Fixed for production">${icon('fa-solid fa-lock')}</span>` : '<button type="submit" class="cad-btn is-small">Use</button>'}
                        ${!fixed && host.source === 'kept' ? `<button type="button" class="cad-btn is-small is-quiet" data-host-reset title="Back to ${esc(host.suggested?.url || 'the suggestion')}">Reset</button>` : ''}
                    </form>
                    <small>${hostNote}</small>
                </div>
                <div class="cad-connection-reach">
                    <span class="cad-eyebrow">${icon('fa-solid fa-signal')} Status</span>
                    ${reachHtml}
                    <button type="button" class="cad-link-btn" data-recheck>${icon('fa-solid fa-rotate-right')} Check again</button>
                </div>
            </div>
            ${hidden}`;
    }

    // ---------------------------------------------------------------- the coverage

    async function loadCoverage() {
        if (!hasApplication() || !state.base.url) {
            state.reach = { status: 'idle', entry: null };
            renderConnection();
            renderCoverage();
            return;
        }
        state.reach = { status: 'checking', entry: null };
        renderConnection();
        const entry = await call('GET', '/coverage', { kind: 'coverage', label: 'Read the coverage' });
        state.coverage = entry;
        state.reach = {
            status: entry.ok ? 'ok' : entry.network ? 'down' : entry.status === 401 || entry.status === 403 ? 'refused' : 'ok',
            entry,
        };
        if (entry.ok) fillCadastreSelect(listOf(entry.data?.cadastres).map(item => item.cadastre));
        renderConnection();
        renderCoverage();
        renderSandboxNote();
    }

    const listOf = (value) => (Array.isArray(value) ? value : []);

    function renderCoverage() {
        const box = $('#cad-coverage');
        const entry = state.coverage;
        if (!hasApplication() || !state.base.url) { box.innerHTML = ''; box.classList.add('hidden'); return; }
        box.classList.remove('hidden');
        const head = (extra = '') => `<div class="cad-card-head">
            <div><span class="cad-eyebrow">${icon('fa-solid fa-map')} Coverage</span><h2>Which cadastres answer today</h2></div>
            <div class="cad-card-head-actions">${extra}${docLink('coverage', 'Coverage &amp; sources')}<button type="button" class="cad-btn is-small is-quiet" data-coverage-refresh>${icon('fa-solid fa-rotate-right')} Refresh</button></div>
        </div>`;
        if (!entry || entry.pending) { box.innerHTML = `${head()}<p class="cad-muted">${icon('fa-solid fa-circle-notch fa-spin')} Asking the service…</p>`; return; }
        if (!entry.ok) { box.innerHTML = `${head()}${problem(entry, { title: 'The coverage could not be read' })}`; return; }
        const rows = listOf(entry.data?.cadastres);
        const live = rows.filter(row => row.status === 'live').length;
        const pills = rows.map(row => `<span class="cad-cov-pill ${row.status === 'live' ? 'is-live' : ''}" title="${esc(row.authority)} — ${esc(row.territory)}"><i></i>${esc(row.cadastre)}<em>${esc(row.status)}</em></span>`).join('');
        const table = rows.map(row => `<tr>
            <td>${flag(row.market)}<code>${esc(row.cadastre)}</code></td>
            <td><b>${esc(row.authority)}</b><small>${esc(row.territory)}</small></td>
            <td>${row.region_codes && row.region_codes.length ? row.region_codes.map(code => `<span class="cad-code">${esc(code)}</span>`).join(' ') : '<span class="cad-muted">every other</span>'}</td>
            <td><span class="rk-tag ${row.status === 'live' ? 'is-ok' : 'is-quiet'}">${esc(row.status)}</span></td>
            <td>${row.data_as_of ? R.day(row.data_as_of) : '<span class="cad-muted">—</span>'}</td>
            <td><b class="cad-licence">${esc(row.licence)}</b><small>${esc(row.attribution)}</small></td>
        </tr>`).join('');
        box.innerHTML = `${head(requestIdChip(entry, { quiet: true }))}
            <div class="cad-cov-summary">
                <p><b>${live} of ${rows.length}</b> cadastres live. A production application is answered only where its cadastre is live — elsewhere <code>503 cadastre_unavailable</code>. A sandbox application is answered from the sandbox building, whatever this says.</p>
                <div class="cad-cov-pills">${pills}</div>
                <button type="button" class="cad-link-btn" data-coverage-toggle aria-expanded="${state.coverageOpen}">${icon(`fa-solid fa-chevron-${state.coverageOpen ? 'up' : 'down'}`)} ${state.coverageOpen ? 'Hide' : 'Show'} every cadastre</button>
            </div>
            <div class="cad-table-wrap${state.coverageOpen ? '' : ' hidden'}">
                <table class="cad-table"><thead><tr><th>Cadastre</th><th>Authority · territory</th><th>Regions</th><th>Status</th><th>Data as of</th><th>Licence · attribution</th></tr></thead><tbody>${table}</tbody></table>
            </div>`;
    }

    function fillCadastreSelect(codes) {
        const select = $('#cad-reference-cadastre');
        const chosen = select.value;
        const list = codes && codes.length ? codes : CADASTRES;
        select.innerHTML = `<option value="">Every cadastre of the market</option>${list.map(code => `<option value="${esc(code)}">${esc(code)}</option>`).join('')}`;
        select.value = list.includes(chosen) ? chosen : '';
    }

    // ---------------------------------------------------------------- the sandbox, said once

    function renderSandboxNote() {
        const box = $('#cad-sandbox-note');
        const env = appEnvironment();
        if (!hasApplication()) { box.innerHTML = ''; return; }
        const building = `<b>${esc(SANDBOX.label)}</b> (INE municipality <code>20069</code>, region — the province — <code>20</code>), eight properties <code>0699999901A</code>…<code>0699999908H</code> on two staircases, a shop and a garage. Nobody lives there: <em>adibide</em> is Basque for “example”.`;
        renderExamples();
        // the coverage says which cadastres answer a production application: real data
        const live = state.coverage?.ok ? listOf(state.coverage.data?.cadastres).filter(row => row.status === 'live').map(row => row.cadastre) : null;
        const answered = live === null ? 'the cadastres the coverage lists as live'
            : live.length ? `the cadastres the coverage lists as live — today ${live.map(code => `<code>${esc(code)}</code>`).join(', ')}; any other answers <code>503 cadastre_unavailable</code>`
                : 'the cadastres the coverage lists as live — none here, so every property question answers <code>503 cadastre_unavailable</code>';
        const capability = `It needs <b>Cadastre</b> granted for production (<code>403 insufficient_capabilities@product:cadastre</code> otherwise).`;
        const request = `<a class="cad-cap-action" href="${CAPABILITIES_DOCS}" target="_blank" rel="noopener"><span>Request Cadastre</span><code>product:cadastre</code>${ext}</a>`;
        if (env === 'production') {
            box.innerHTML = `<div class="cad-note is-warn">${icon('fa-solid fa-industry')}<div>
                <p><b>A production application</b> is answered from real data: ${answered}. ${capability} The real examples are public buildings, at the building level — never a home. To try every kind of answer on invented data, use a sandbox application: it is answered from ${building}</p>
                ${request}
            </div></div>`;
            return;
        }
        if (env === 'sandbox') {
            box.innerHTML = `<div class="cad-note">${icon('fa-solid fa-flask')}<div><p><b>A sandbox application</b> is answered from one invented building: ${building} The sandbox examples reach each answer; real addresses find nothing here.</p>${docLink('authentication#sandbox-and-production', 'Sandbox and production')}</div></div>`;
            return;
        }
        // the environment is not known here: the API answers each application as it is, the person picks the examples
        box.innerHTML = `<div class="cad-note">${icon('fa-solid fa-code-branch')}<div>
            <p><b>Sandbox or production?</b> The Cadastre API answers each application as it is: a <b>sandbox</b> one from one invented building, ${building} A <b>production</b> one from real data: ${answered}. ${capability} Pick the examples that match your application above — <b>Sandbox</b>, or <b>Real</b>: public buildings at the building level, never a home.</p>
            ${docLink('authentication#sandbox-and-production', 'Sandbox and production')}
        </div></div>`;
    }

    // ---------------------------------------------------------------- the ways in

    function setMode(mode) {
        state.mode = mode;
        $$('.cad-mode').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.mode === mode)));
        $$('.cad-panel').forEach(panel => panel.classList.toggle('hidden', panel.dataset.panel !== mode));
        if (mode === 'steps') startSteps();
        renderAnswer();
    }

    // 1 — the address, already split

    function addressBody(form) {
        const value = (name) => (form.elements[name] ? form.elements[name].value.trim() : '');
        const by = form.elements.municipality_by.value;
        const address = {};
        // where to look: the INE code, the region with the name, or the postal code alone (sent below either way)
        if (by === 'code') {
            if (value('municipality_code')) address.municipality_code = value('municipality_code');
        } else if (by === 'name') {
            if (value('region_code')) address.region_code = value('region_code');
            if (value('municipality_name')) address.municipality_name = value('municipality_name');
        }
        // the street: its name however written, or our street_id exactly — never both
        const street = form.elements.street_by.value === 'id' ? ['street_id'] : ['street_type', 'street_name'];
        ['postal_code', ...street, 'number', ...Object.keys(UNIT_PARTS)].forEach(name => {
            if (value(name)) address[name] = value(name);
        });
        const body = { market: MARKET, address };
        if (value('limit')) body.limit = Number(value('limit'));
        return body;
    }

    function fillAddress(fields) {
        const form = $('#cad-panel-address');
        form.reset();
        form.elements.municipality_by.value = fields.by || 'code';
        form.elements.street_by.value = fields.street_id ? 'id' : 'name';
        toggleMunicipality();
        Object.entries(fields).forEach(([name, value]) => { if (form.elements[name] && name !== 'by') form.elements[name].value = value; });
    }

    /** The address form shows the fields of the way it names the municipality and the street. */
    function toggleMunicipality() {
        const form = $('#cad-panel-address');
        const by = form.elements.municipality_by.value;
        $$('[data-municipality]', form).forEach(group => group.classList.toggle('hidden', group.dataset.municipality !== by));
        $('[data-postal-note]', form).textContent = by === 'postal'
            ? 'alone, it says where: every municipality it covers is searched'
            : 'beside the municipality: tells apart two streets of one name';
        const street = form.elements.street_by.value;
        $$('[data-street]', form).forEach(group => group.classList.toggle('hidden', group.dataset.street !== street));
    }

    // 2 — the reference

    function referenceBody(form) {
        const body = { market: MARKET, cadastral_reference: form.elements.cadastral_reference.value.trim() };
        if (form.elements.cadastre.value) body.cadastre = form.elements.cadastre.value;
        if (form.elements.limit.value.trim()) body.limit = Number(form.elements.limit.value.trim());
        return body;
    }

    function fillReference(fields) {
        const form = $('#cad-panel-reference');
        form.reset();
        form.elements.cadastral_reference.value = fields.cadastral_reference || '';
        form.elements.cadastre.value = fields.cadastre || '';
    }

    function renderExamples() {
        const expected = (gets) => ({ building: 'is-info', unit: 'is-ok', reference: 'is-ok', none: 'is-quiet', 422: 'is-warn', 503: 'is-warn' }[gets] || 'is-quiet');
        const label = `<span class="cad-examples-label">${icon(isProduction() ? 'fa-solid fa-landmark' : 'fa-solid fa-flask')} ${isProduction() ? 'Real' : 'Try'}</span>`;
        $$('input[name="examples_set"]').forEach(input => { input.checked = input.value === (isProduction() ? 'production' : 'sandbox'); });
        $('#cad-address-examples').innerHTML = `${label}${addressExamples().map((example, i) => `
            <button type="button" class="cad-example" data-example-address="${i}" title="Fills the form and searches">
                <b>${esc(example.title)}</b>${example.hint ? `<small>${esc(example.hint)}</small>` : ''}<span class="cad-gets ${expected(example.gets)}">${esc(example.gets)}</span>
            </button>`).join('')}`;
        $('#cad-reference-examples').innerHTML = `${label}${referenceExamples().map((example, i) => `
            <button type="button" class="cad-example" data-example-reference="${i}" title="Fills the form and searches">
                ${example.use ? icon(useOf(example.use).icon) : ''}<b class="is-mono">${esc(example.title)}</b>${example.hint ? `<small>${esc(example.hint)}</small>` : ''}<span class="cad-gets ${expected(example.gets)}">${esc(example.gets)}</span>
            </button>`).join('')}`;
    }

    async function search(mode, body) {
        const answer = state.answers[mode];
        answer.list = { source: 'search', pending: true, body };
        answer.property = null;
        renderAnswer();
        const entry = await call('POST', '/properties/search', { body, kind: 'search', label: mode === 'reference' ? 'Search by reference' : 'Search by address' });
        answer.list = { source: 'search', entry, body };
        renderAnswer();
        revealAnswer();
    }

    // 3 — step by step

    /**
     * The path, from where it starts. The postal code has two moments: `postalAsked` is the code
     * whose municipalities are on screen (a filter the person may pick), `postal` the one they
     * went on with — only then is the step done and the streets asked for.
     */
    function freshSteps(start) {
        return {
            start,
            region: null, postalAsked: '', postal: '', municipality: null, street: null, number: null,
            typed: { region: '', postal: '', municipality: '', street: '', number: '' },
            /** The unit parts picked from the unit step's `choices`, sent as its filters (`staircase=2`). */
            unitFilters: {},
            answers: {},
            pending: {},
        };
    }

    function startSteps() {
        if (!state.steps) state.steps = freshSteps(document.querySelector('input[name="steps_start"]:checked')?.value || 'region');
        renderSteps();
        const s = state.steps;
        if (s.start === 'region' && !s.region && !s.answers.regions) loadStep('regions');
    }

    /** The steps of the path chosen, each with what it is, what was picked and whether it is open. */
    function stepPlan() {
        const s = state.steps;
        const plan = s.start === 'region'
            ? ['region', 'municipality', 'street', 'number', 'unit']
            : ['postal', 'street', 'number', 'unit'];
        const picked = {
            region: s.region && `${s.region.region_code} · ${s.region.name}`,
            postal: s.postal && `${s.postal}${s.municipality ? ` · ${s.municipality.name}` : ''}`,
            municipality: s.municipality && s.municipality.name,
            street: s.street && s.street.label,
            number: s.number && s.number.number,
            unit: null,
        };
        const firstOpen = plan.find(key => !picked[key]);
        return plan.map((key, index) => ({ key, index, picked: picked[key], open: key === firstOpen }));
    }

    const STEP_TEXT = {
        region: { title: 'Region', icon: 'fa-solid fa-map', placeholder: 'Filter the regions (in Spain, the provinces)', endpoint: 'addresses/regions' },
        postal: { title: 'Postal code', icon: 'fa-solid fa-envelope', placeholder: '20001', endpoint: 'addresses/municipalities?postal_code=…' },
        municipality: { title: 'Municipality', icon: 'fa-solid fa-city', placeholder: 'Type its name', endpoint: 'addresses/municipalities' },
        street: { title: 'Street', icon: 'fa-solid fa-road', placeholder: 'Type its name', endpoint: 'addresses/streets' },
        number: { title: 'Number', icon: 'fa-solid fa-hashtag', placeholder: 'Type the number', endpoint: 'addresses/numbers' },
        unit: { title: 'Unit', icon: 'fa-solid fa-door-open', endpoint: 'addresses/units' },
    };

    function renderSteps() {
        const box = $('#cad-steps');
        const s = state.steps;
        if (!s) { box.innerHTML = ''; return; }
        box.innerHTML = stepPlan().map(step => {
            const text = STEP_TEXT[step.key];
            const status = step.picked ? 'is-done' : step.open ? 'is-open' : 'is-pending';
            const change = step.picked ? `<button type="button" class="cad-link-btn" data-step-change="${step.key}">${icon('fa-solid fa-pen')} Change</button>` : '';
            return `<li class="cad-step ${status}" data-step="${step.key}">
                <div class="cad-step-head">
                    <span class="cad-step-dot">${step.picked ? icon('fa-solid fa-check') : step.index + 1}</span>
                    <div class="cad-step-title"><b>${text.title}</b>${step.picked ? `<span>${esc(step.picked)}</span>` : `<code>${esc(text.endpoint)}</code>`}</div>
                    ${change}
                </div>
                ${step.open ? `<div class="cad-step-body">${stepBody(step.key)}</div>` : ''}
            </li>`;
        }).join('');
        // the typeahead keeps its text and its focus across a repaint
        const open = stepPlan().find(step => step.open);
        if (open) renderStepOptions(open.key);
    }

    function stepBody(key) {
        const s = state.steps;
        const text = STEP_TEXT[key];
        if (key === 'unit') return '<div class="cad-step-options" data-step-options="unit"></div>';
        if (key === 'postal') {
            return `<form class="cad-typeahead" data-postal-form>
                    <input name="postal" inputmode="numeric" maxlength="5" value="${esc(s.typed.postal || '')}" placeholder="${text.placeholder}" autocomplete="off" aria-label="Postal code">
                    <button type="submit" class="cad-btn is-small is-primary">${icon('fa-solid fa-arrow-right')} Continue</button>
                </form>
                <button type="button" class="cad-hint" data-step-hint="postal">${icon('fa-solid fa-flask')} ${esc(stepHint('postal').shown)}</button>
                <div class="cad-step-options" data-step-options="postal"></div>`;
        }
        return `<div class="cad-typeahead">
                ${icon('fa-solid fa-magnifying-glass')}
                <input data-step-input="${key}" value="${esc(s.typed[key] || '')}" placeholder="${text.placeholder}" autocomplete="off" spellcheck="false" aria-label="${text.title}">
            </div>
            <button type="button" class="cad-hint" data-step-hint="${key}">${icon('fa-solid fa-flask')} ${esc(stepHint(key).shown)}</button>
            <div class="cad-step-options" data-step-options="${key}"></div>`;
    }

    /** What each step asks the service, from what the steps before it picked. */
    function stepQuery(key) {
        const s = state.steps;
        const typed = (s.typed[key] || '').trim();
        if (key === 'regions') return { path: '/addresses/regions', query: { market: MARKET } };
        // what is typed goes as `starts_with` (the typeahead) or `q` (however written, best first)
        const typedAs = state.stepsMatch === 'q' ? 'q' : 'starts_with';
        if (key === 'municipality') return { path: '/addresses/municipalities', query: { market: MARKET, region_code: s.region.region_code, [typedAs]: typed, limit: 20 } };
        if (key === 'postal') return { path: '/addresses/municipalities', query: { market: MARKET, postal_code: s.postalAsked, limit: 20 } };
        if (key === 'street') {
            return { path: '/addresses/streets', query: { market: MARKET, municipality_code: s.municipality?.municipality_code, postal_code: s.start === 'postal' ? s.postal : '', [typedAs]: typed, limit: 20 } };
        }
        if (key === 'number') return { path: '/addresses/numbers', query: { market: MARKET, street_id: s.street.street_id, starts_with: typed, limit: 60 } };
        if (key === 'unit') return { path: '/addresses/units', query: { market: MARKET, street_id: s.street.street_id, number: s.number.number, ...s.unitFilters, limit: 50 } };
        return null;
    }

    async function loadStep(key) {
        const s = state.steps;
        const ask = stepQuery(key);
        if (!ask) return;
        const token = (s.pending[key] || 0) + 1;
        s.pending[key] = token;
        renderStepOptions(key === 'regions' ? 'region' : key, { loading: true });
        const entry = await call('GET', ask.path, { query: ask.query, kind: `step:${key}`, label: `${STEP_TEXT[key === 'regions' ? 'region' : key].title} options` });
        if (state.steps !== s || s.pending[key] !== token) return; // a later keystroke, or a new path, won
        s.answers[key] = entry;
        if (key === 'regions') {
            if (entry.ok) fillRegionList(listOf(entry.data?.options));
            renderStepOptions('region');
            return;
        }
        if (key === 'unit') {
            state.answers.steps.list = { source: 'units', entry, street: s.street, number: s.number, filters: { ...s.unitFilters } };
            state.answers.steps.property = null;
            renderAnswer();
            revealAnswer();
        }
        renderStepOptions(key);
    }

    function fillRegionList(options) {
        state.regions = options;
        $('#cad-regions').innerHTML = options.map(option => `<option value="${esc(option.region_code)}">${esc(option.name)}</option>`).join('');
    }

    const debounced = {};
    function typed(key, value) {
        const s = state.steps;
        s.typed[key] = value;
        if (key === 'region') { renderStepOptions('region'); return; }
        clearTimeout(debounced[key]);
        debounced[key] = setTimeout(() => loadStep(key), 260);
    }

    /** One list of options, how many there were, the answer's name and the citation its sources ask for. */
    function renderStepOptions(key, { loading = false } = {}) {
        const box = document.querySelector(`[data-step-options="${key}"]`);
        if (!box) return;
        const s = state.steps;
        const entry = key === 'region' ? s.answers.regions : s.answers[key];
        if (loading || (entry && entry.pending)) {
            box.innerHTML = `<p class="cad-muted">${icon('fa-solid fa-circle-notch fa-spin')} Asking…</p>`;
            return;
        }
        // the postal code goes on to its streets even when its municipalities could not be read: they
        // are only a filter. An empty list is different: no municipality means no street either.
        const goOn = key === 'postal' && s.postalAsked
            ? `<button type="button" class="cad-btn is-small is-primary cad-go-on" data-postal-all>${icon('fa-solid fa-arrow-right')} Streets of ${esc(s.postalAsked)}${s.municipality ? ` in ${esc(s.municipality.name)}` : ''}</button>` : '';
        if (!entry) {
            box.innerHTML = key === 'postal' ? '<p class="cad-muted">Type a postal code: the streets it covers come next.</p>' : '';
            return;
        }
        if (!entry.ok) {
            box.innerHTML = problem(entry, { title: isRouteMissing(entry) ? 'This step is not in the service yet' : `The ${STEP_TEXT[key].title.toLowerCase()} options could not be read` }) + goOn;
            return;
        }
        if (key === 'unit') {
            const count = listOf(entry.data?.options).length;
            const filters = Object.entries(s.unitFilters).map(([part, value]) => `<code>${esc(part)}=${esc(value)}</code>`).join(' ');
            const asks = listOf(entry.data?.choices).length;
            box.innerHTML = `<p class="cad-step-pointer">${icon('fa-solid fa-arrow-right')}<span><b>${count === 1 ? 'One property' : `${count} properties`}</b> at ${esc(s.street.label)} ${esc(s.number.number)}${filters ? ` with ${filters}` : ''} — ${asks ? 'narrow them by what is still to choose, or pick yours,' : 'pick yours'} in the answer.</span></p>
                <button type="button" class="cad-btn is-small is-quiet cad-go-on" data-steps-to-search title="Fills the address form with this street_id and number, and searches: the answer carries each candidate's probability">${icon('fa-solid fa-magnifying-glass')} <span>The same as a search: <code>street_id</code> + number</span></button>${meta(entry)}`;
            return;
        }
        let options = listOf(entry.data?.options);
        if (key === 'region') {
            const query = R.fold(s.typed.region || '');
            if (query) options = options.filter(option => R.fold(`${option.region_code} ${option.name}`).split(/[\s/]+/).some(word => word.startsWith(query)) || option.region_code.startsWith(query));
        }
        const html = options.map((option, i) => optionButton(key, option, i)).join('');
        const none = !options.length ? `<p class="cad-muted">${key === 'postal' ? 'No municipality has this postal code.' : state.stepsMatch === 'q' && key !== 'number' ? 'Nothing resembles that.' : 'Nothing starts with that.'}</p>` : '';
        const intro = key === 'postal' && options.length
            ? `<p class="cad-step-sub">The municipalities this postal code covers. Pick one to list only its streets, or go on with all of them.</p>` : '';
        box.innerHTML = `${intro}<div class="cad-options ${key === 'number' ? 'is-numbers' : ''}">${html}</div>${none}${options.length ? goOn : ''}${meta(entry, key === 'region' ? options.length : null)}`;
    }

    function optionButton(key, option, i) {
        const s = state.steps;
        if (key === 'region') {
            return `<button type="button" class="cad-option" data-pick="region" data-i="${i}" data-code="${esc(option.region_code)}">
                <code>${esc(option.region_code)}</code><b>${esc(option.name)}</b><small>${esc(option.cadastre)}</small></button>`;
        }
        if (key === 'municipality' || key === 'postal') {
            const chosen = key === 'postal' && s.municipality && s.municipality.municipality_code === option.municipality_code;
            return `<button type="button" class="cad-option${chosen ? ' is-chosen' : ''}" data-pick="${key}" data-i="${i}">
                <code>${esc(option.municipality_code)}</code><b>${esc(option.name)}</b><small>${esc(option.cadastre)}${scoreOf(option)}</small></button>`;
        }
        if (key === 'street') {
            const codes = listOf(option.postal_codes).map(code => `<span class="cad-code">${esc(code)}</span>`).join(' ');
            return `<button type="button" class="cad-option is-street" data-pick="street" data-i="${i}">
                <b>${esc(option.label)}</b><small>${esc(option.municipality_name)}${codes ? ` · ${codes}` : ''}${scoreOf(option)}</small></button>`;
        }
        if (key === 'number') {
            return `<button type="button" class="cad-option is-number" data-pick="number" data-i="${i}" title="${option.postal_code ? `Postal code ${esc(option.postal_code)}` : ''}">${esc(option.number)}</button>`;
        }
        return '';
    }

    /** With `q`, how well an option matched what was typed and why — the service's own words. */
    function scoreOf(option) {
        if (option.score === undefined || option.score === null) return '';
        const why = option.matched_by ? ` · ${esc(String(option.matched_by).replace(/[-_]/g, ' '))}` : '';
        return ` · <span class="cad-score" title="score: how well it matched q, 0 to 1">score ${esc(Number(option.score).toFixed(2))}${why}</span>`;
    }

    /** Under every list: how many matched, whether it was cut, the answer's name, its sources. */
    function meta(entry, shown = null) {
        const data = entry.data || {};
        const total = shown !== null ? `${shown} of ${data.total ?? listOf(data.options).length}` : `${listOf(data.options).length} of ${data.total ?? '?'}`;
        const truncated = data.truncated ? `<span class="rk-tag is-warn" title="There were more: type more to narrow it (starts_with)">truncated — type more</span>` : '';
        return `<div class="cad-meta"><span class="cad-count">${total}</span>${truncated}${requestIdChip(entry, { quiet: true })}</div>${sources(data.sources)}`;
    }

    function sources(list) {
        const rows = listOf(list);
        if (!rows.length) return '';
        return `<div class="cad-sources">${rows.map(source => `<p>${icon('fa-solid fa-scale-balanced')}<span><b>${esc(source.attribution)}</b> · ${esc(source.authority)} · ${esc(source.licence)} · data as of ${R.day(source.data_as_of)}</span></p>`).join('')}</div>`;
    }

    function pick(key, i) {
        const s = state.steps;
        const entry = key === 'region' ? s.answers.regions : s.answers[key];
        let options = listOf(entry?.data?.options);
        if (key === 'region') {
            const query = R.fold(s.typed.region || '');
            if (query) options = options.filter(option => R.fold(`${option.region_code} ${option.name}`).split(/[\s/]+/).some(word => word.startsWith(query)) || option.region_code.startsWith(query));
        }
        const option = options[i];
        if (!option) return;
        if (key === 'region') { s.region = option; resetAfter('region'); renderSteps(); loadStep('municipality'); return; }
        if (key === 'municipality') { s.municipality = option; resetAfter('municipality'); renderSteps(); loadStep('street'); return; }
        if (key === 'postal') {
            s.municipality = s.municipality && s.municipality.municipality_code === option.municipality_code ? null : option;
            renderStepOptions('postal');
            return;
        }
        if (key === 'street') { s.street = option; resetAfter('street'); renderSteps(); loadStep('number'); return; }
        if (key === 'number') { s.number = option; resetAfter('number'); renderSteps(); loadStep('unit'); }
    }

    /**
     * The street and number the steps reached, sent as a search: `street_id` names the street
     * exactly (no matching), the parts picked go with it, and the answer carries each candidate's
     * probability — which the unit step, listing a number already chosen, does not.
     */
    function stepsToSearch() {
        const s = state.steps;
        if (!s?.street || !s?.number) return;
        const fields = { by: 'code', street_id: s.street.street_id, number: s.number.number, ...s.unitFilters };
        if (s.start === 'postal' && s.postal) Object.assign(fields, { by: 'postal', postal_code: s.postal });
        fillAddress(fields);
        setMode('address');
        search('address', addressBody($('#cad-panel-address')));
    }

    /** A step changed: everything after it is dropped, its answers and the property too. */
    function resetAfter(key) {
        const s = state.steps;
        const order = s.start === 'region' ? ['region', 'municipality', 'street', 'number', 'unit'] : ['postal', 'street', 'number', 'unit'];
        order.slice(order.indexOf(key) + 1).forEach(later => {
            if (later === 'municipality' && s.start === 'region') s.municipality = null;
            if (later === 'street') s.street = null;
            if (later === 'number') s.number = null;
            if (later !== 'unit') s.typed[later] = '';
            delete s.answers[later];
        });
        s.unitFilters = {};
        state.answers.steps.list = null;
        state.answers.steps.property = null;
        renderAnswer();
    }

    function changeStep(key) {
        const s = state.steps;
        if (key === 'region') { s.region = null; s.typed.region = ''; resetAfter('region'); }
        if (key === 'postal') { s.postal = ''; resetAfter('postal'); }
        if (key === 'municipality') { s.municipality = null; resetAfter('municipality'); }
        if (key === 'street') { s.street = null; resetAfter('street'); }
        if (key === 'number') { s.number = null; resetAfter('number'); }
        renderSteps();
        const open = stepPlan().find(step => step.open);
        if (open && open.key !== 'region' && open.key !== 'postal' && !s.answers[open.key]) loadStep(open.key);
        focusStep();
    }

    function focusStep() {
        const input = document.querySelector('[data-step-input], [data-postal-form] input');
        if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    }

    // ---------------------------------------------------------------- the answer: candidates, then one property

    function renderAnswer() {
        const box = $('#cad-answer');
        const answer = state.answers[state.mode];
        if (!hasApplication()) { box.innerHTML = ''; return; }
        if (!answer.list) {
            const where = state.mode === 'steps' ? 'Walk the steps on the left' : 'Fill the form on the left, or try an example';
            box.innerHTML = `<div class="cad-answer-empty">
                <div class="cad-answer-empty-icon">${icon('fa-solid fa-house-circle-check')}</div>
                <b>The answer lands here</b>
                <p>${where}. First the candidates — several is the normal answer for a building — then the one property your user picks, read with its pieces, its building and the citation its cadastre asks for.</p>
                ${docLink('finding-a-property#what-comes-back', 'What comes back')}
            </div>`;
            return;
        }
        box.innerHTML = `${journey(answer)}${candidates(answer)}<div id="cad-property">${property(answer)}</div>`;
    }

    function journey(answer) {
        const list = answer.list;
        const first = list.source === 'units' ? `${icon('fa-solid fa-list-ol')} Units at ${esc(list.street?.label || '')} ${esc(list.number?.number || '')}`
            : state.mode === 'reference' ? `${icon('fa-solid fa-barcode')} Search by reference` : `${icon('fa-solid fa-rectangle-list')} Search by address`;
        const chosen = answer.property ? `<i class="fa-solid fa-chevron-right cad-journey-sep"></i><span class="is-current">${icon('fa-solid fa-house')} ${esc(answer.property.candidate.cadastral_reference)}</span>` : '';
        return `<nav class="cad-journey"><span class="${answer.property ? '' : 'is-current'}">${first}</span>${chosen}</nav>`;
    }

    /** A candidate's `probability`, or null where the answer has none (the unit step lists a number already chosen). */
    function probabilityOf(row) {
        if (row.probability === undefined || row.probability === null) return null;
        const p = Number(row.probability);
        return Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : null;
    }
    /** A probability as the API wrote it, at most four decimals: `0.25`, `0.9942` — never a percentage. */
    const chance = (p) => String(Number(p.toFixed(4)));

    /**
     * The answer's probabilities at a glance: each candidate's share of 1, and what is left — none of
     * them. What to read off it is what the docs advise thresholding: the first, and its gap to the
     * second. Over all `total` candidates the shares add up to 1 at most, so a cut list leaves part of
     * the rest to the ones not shown.
     */
    function probabilityBlock(data, rows) {
        const shares = rows.map(probabilityOf);
        if (!shares.length || shares.some(p => p === null)) return '';
        const sum = shares.reduce((a, b) => a + b, 0);
        const rest = Math.max(0, 1 - sum);
        const restName = data.truncated ? 'Not shown, or none of these' : 'None of these';
        const segments = shares.map((p, i) => `<i class="cad-prob-seg" style="width:${(p * 100).toFixed(3)}%" title="#${i + 1} ${esc(rows[i].cadastral_reference)}: ${chance(p)}"></i>`).join('');
        const figures = [
            `<span><em>First</em> <b>${chance(shares[0])}</b></span>`,
            shares.length > 1 ? `<span><em>Gap to the second</em> <b>${chance(Math.max(0, shares[0] - shares[1]))}</b></span>` : '',
            `<span><em>${restName}</em> <b>${chance(rest)}</b></span>`,
        ].join('');
        return `<div class="cad-prob-summary">
            <div class="cad-prob-head"><b>${icon('fa-solid fa-chart-simple')} Probability</b><div class="cad-prob-figures">${figures}</div></div>
            <div class="cad-prob-stack" role="img" aria-label="${esc(`Candidates ${chance(sum)}, ${restName.toLowerCase()} ${chance(rest)}`)}">${segments}<i class="cad-prob-rest" style="width:${(rest * 100).toFixed(3)}%" title="${esc(restName)}: ${chance(rest)}"></i></div>
            <p class="cad-prob-note">How likely each candidate is the property asked for, from 0 to 1. A ranking with a scale, not a percentage of times right: put a threshold on the first, or on its gap to the second, and ask your user below it. ${docLink('finding-a-property#how-sure-each-candidate-is', 'How sure each candidate is')}</p>
        </div>`;
    }

    function candidates(answer) {
        const list = answer.list;
        if (list.pending) return `<div class="cad-card cad-candidates"><p class="cad-muted">${icon('fa-solid fa-circle-notch fa-spin')} Searching…</p></div>`;
        const entry = list.entry;
        if (!entry.ok) {
            return `<div class="cad-card cad-candidates">${problem(entry, { title: isRouteMissing(entry) ? 'This step is not in the service yet' : list.source === 'units' ? 'The units could not be read' : 'The search was refused' })}${reportAction(entry, null, 'search')}</div>`;
        }
        const data = entry.data || {};
        const rows = list.source === 'units' ? listOf(data.options) : listOf(data.candidates);
        const match = list.source === 'units' ? null : MATCHES[data.match] || { tone: 'is-quiet', icon: 'fa-solid fa-circle-question', title: data.match, text: '' };
        const head = match ? `<div class="cad-match ${match.tone}">
                ${icon(match.icon)}
                <div><b>${esc(match.title)}</b><p>${esc(match.text)}</p></div>
                <code class="cad-match-code">match: ${esc(data.match)}</code>
            </div>` : `<div class="cad-match is-info">${icon('fa-solid fa-door-open')}<div><b>The properties at this number${narrowedBy(list).length ? ' with the parts picked' : ''}</b><p>The same candidates a search of the building answers, in the same order: dwellings first. Narrow them by what is still to choose, or pick yours.</p></div></div>`;
        const count = `<div class="cad-meta"><span class="cad-count">${rows.length} of ${data.total ?? rows.length}</span>${data.truncated ? '<span class="rk-tag is-warn" title="limit cut the list: ask for the unit, or raise limit">truncated</span>' : ''}${requestIdChip(entry, { quiet: true })}</div>`;
        const chosen = answer.property?.candidate?.cadastral_reference;
        const items = rows.map((row, i) => {
            const use = useOf(row.main_use);
            const p = probabilityOf(row);
            const prob = p === null ? '' : `<span class="cad-candidate-prob" title="probability ${chance(p)}: how likely this is the property asked for — an estimate, comparable between candidates">
                    <span class="cad-prob-meter"><i style="width:${(p * 100).toFixed(2)}%"></i></span><b>${chance(p)}</b></span>`;
            return `<button type="button" class="cad-candidate${prob ? ' has-prob' : ''}${row.cadastral_reference === chosen ? ' is-chosen' : ''}" data-candidate="${i}">
                <span class="cad-candidate-icon">${icon(use.icon)}</span>
                <span class="cad-candidate-main">
                    <b>${esc(row.address?.label || row.cadastral_reference)}</b>
                    <span class="cad-candidate-sub">${[esc(use.label), unitOf(row.address), metres(row.surface) + (row.surface?.kind ? ` ${esc(row.surface.kind)}` : '')].filter(Boolean).join('<i class="rk-dot"></i>')}</span>
                </span>
                ${prob}
                <span class="cad-candidate-ref"><code>${esc(row.cadastral_reference)}</code><small>${esc(row.cadastre)}${row.data_as_of ? ` · ${R.day(row.data_as_of)}` : ''}</small></span>
                <span class="cad-candidate-go">${icon('fa-solid fa-chevron-right')}</span>
            </button>`;
        }).join('');
        const empty = !rows.length ? `<p class="cad-muted cad-candidates-none">No candidates.</p>` : '';
        const fromSearch = list.source === 'search' && rows.length
            ? `<p class="cad-hint-line">${icon('fa-solid fa-circle-info')} Picking one reads it with <code>from_search</code> = this search's x-request-id${state.exposesRequestId === false ? ' — not readable here, so it goes without it' : ''}: what teaches the service which candidates people choose.</p>` : '';
        return `<div class="cad-card cad-candidates">
            <div class="cad-card-head"><div><span class="cad-eyebrow">${icon('fa-solid fa-list')} ${list.source === 'units' ? 'Units' : 'Candidates'}</span></div>
            <div class="cad-card-head-actions">${entryActions(entry, list.source === 'search')}</div></div>
            ${head}${count}${sources(data.sources)}
            ${probabilityBlock(data, rows)}
            ${choicesBlock(list, data)}
            <div class="cad-candidate-list">${items}${empty}</div>
            ${fromSearch}
        </div>`;
    }

    async function choose(i) {
        const answer = state.answers[state.mode];
        const list = answer.list;
        if (!list || !list.entry || !list.entry.ok) return;
        const rows = list.source === 'units' ? listOf(list.entry.data?.options) : listOf(list.entry.data?.candidates);
        const candidate = rows[i];
        if (!candidate) return;
        answer.property = { candidate, pending: true };
        renderAnswer();
        document.getElementById('cad-property')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const query = {};
        if (list.source === 'search' && list.entry.requestId) query.from_search = list.entry.requestId;
        const entry = await call('GET', `/properties/${encodeURIComponent(candidate.cadastre)}/${encodeURIComponent(candidate.cadastral_reference)}`, { query, kind: 'read', label: 'Read the property' });
        if (state.answers[state.mode] !== answer || answer.property?.candidate !== candidate) return;
        answer.property = { candidate, entry };
        renderAnswer();
        document.getElementById('cad-property')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function property(answer) {
        const chosen = answer.property;
        if (!chosen) {
            const list = answer.list;
            if (list && list.entry && list.entry.ok) return `<div class="cad-pick-hint">${icon('fa-solid fa-hand-pointer')} Pick a candidate to read the property.</div>`;
            return '';
        }
        if (chosen.pending) return `<div class="cad-card cad-property"><p class="cad-muted">${icon('fa-solid fa-circle-notch fa-spin')} Reading ${esc(chosen.candidate.cadastral_reference)}…</p></div>`;
        const entry = chosen.entry;
        if (!entry.ok) {
            return `<div class="cad-card cad-property">${problem(entry, { title: 'The property could not be read' })}${reportAction(entry, chosen.candidate, 'read')}</div>`;
        }
        const p = entry.data || {};
        const use = useOf(p.main_use);
        const address = p.address || {};
        const yearText = p.year_built ? `${p.year_built}` : '—';
        const pieces = listOf(p.pieces);
        const building = p.building || null;
        const source = p.source || null;
        const pieceRows = pieces.map(piece => {
            const pieceUse = useOf(piece.use);
            return `<tr>
                <td><code>${esc(piece.piece_id)}</code></td>
                <td><span class="cad-piece-use">${icon(pieceUse.icon)} ${esc(pieceUse.label)}</span><small title="The use as the cadastre coded it">source: <code>${esc(piece.source_use)}</code></small></td>
                <td>${unitOf(piece) || '<span class="cad-muted">—</span>'}</td>
                <td class="is-num">${metres(piece.surface)}<small>${esc(piece.surface?.kind || '')}${piece.surface?.common_areas_included === true ? ' · with common areas' : piece.surface?.common_areas_included === false ? ' · without common areas' : ''}</small></td>
                <td class="is-num">${piece.year_built ? `${piece.year_built}<small title="${esc(YEAR_SCOPES[piece.year_scope] || '')}">${esc(piece.year_scope || '')}</small>` : '<span class="cad-muted">—</span>'}</td>
            </tr>`;
        }).join('');
        const buildingFacts = building ? [
            ['Year built', building.year_built],
            ['Dwellings', building.dwellings],
            ['Properties', building.units],
            ['Floors above ground', building.floors_above_ground],
            ['Floors below ground', building.floors_below_ground],
            ['Lift', building.has_lift === true ? 'Yes' : building.has_lift === false ? 'No' : null],
        ].filter(([, value]) => value !== null && value !== undefined).map(([label, value]) => R.field(label, esc(value))).join('') : '';
        return `<article class="cad-card cad-property">
            <div class="cad-card-head">
                <div><span class="cad-eyebrow">${icon('fa-solid fa-house-circle-check')} The property</span></div>
                <div class="cad-card-head-actions">${entryActions(entry, true)}</div>
            </div>
            <div class="cad-property-head">
                <div class="cad-property-icon">${icon(use.icon)}</div>
                <div class="cad-property-title">
                    <h2>${esc(address.label || p.cadastral_reference)}</h2>
                    <div class="cad-tags">
                        ${flag(p.market)}
                        <span class="rk-tag">${esc(use.label)}</span>
                        <span class="rk-tag is-quiet">${esc(p.cadastre)}</span>
                        <span class="cad-ref"><span>Cadastral reference</span><code>${esc(p.cadastral_reference)}</code><button type="button" class="cad-copy" data-copy="${esc(p.cadastral_reference)}" aria-label="Copy the cadastral reference">${icon('fa-regular fa-copy')}</button></span>
                    </div>
                </div>
            </div>
            <div class="cad-figures">
                <div class="cad-figure"><span>Surface</span><b>${metres(p.surface)}</b><small title="${esc(SURFACE_KINDS[p.surface?.kind] || '')}">${esc(p.surface?.kind || '—')}${p.surface?.common_areas_included === true ? ' · with common areas' : p.surface?.common_areas_included === false ? ' · without common areas' : ''}</small></div>
                <div class="cad-figure"><span>Year built</span><b>${yearText}</b><small title="${esc(YEAR_SCOPES[p.year_scope] || '')}">${esc(p.year_scope || 'not dated')}</small></div>
                <div class="cad-figure"><span>Main use</span><b>${esc(use.label)}</b><small>the use of its main piece</small></div>
                <div class="cad-figure"><span>Pieces</span><b>${pieces.length}</b><small>${esc([...new Set(pieces.map(piece => useOf(piece.use).label.toLowerCase()))].join(', ') || '—')}</small></div>
            </div>
            <div class="cad-property-grid">
                <section>
                    <h3>${icon('fa-solid fa-location-dot')} Address <small>as the cadastre records it</small></h3>
                    <div class="rk-fields">
                        ${R.field('Street', esc([address.street_type, address.street_name].filter(Boolean).join(' ')))}
                        ${R.field('Number', esc(address.number || ''))}
                        ${unitFields(address)}
                        ${R.field('Postal code', esc(address.postal_code || ''))}
                        ${R.field('Municipality', `${esc(address.municipality_name || '')} <code class="cad-code">${esc(address.municipality_code || '')}</code>`)}
                        ${R.field('Region', `<code class="cad-code">${esc(address.region_code || '')}</code>`)}
                    </div>
                </section>
                ${building ? `<section><h3>${icon('fa-solid fa-building')} Building</h3><div class="rk-fields">${buildingFacts}</div></section>` : ''}
            </div>
            <section class="cad-pieces">
                <h3>${icon('fa-solid fa-puzzle-piece')} Pieces <small>the dwelling, and what belongs to it</small></h3>
                <div class="cad-table-wrap"><table class="cad-table"><thead><tr><th>Piece</th><th>Use</th><th>Where</th><th class="is-num">Surface</th><th class="is-num">Year</th></tr></thead><tbody>${pieceRows || '<tr><td colspan="5" class="cad-muted">The cadastre lists no pieces.</td></tr>'}</tbody></table></div>
                <p class="cad-hint-line">${icon('fa-solid fa-ruler-combined')} Never compare two surfaces without their kind, nor a year without what it dates. ${docLink('the-property#how-to-read-a-surface', 'How to read a surface')}</p>
            </section>
            ${source ? `<footer class="cad-source">
                <div class="cad-source-mark">${icon('fa-solid fa-scale-balanced')}</div>
                <div><span class="cad-eyebrow">Source — shown wherever the data is</span>
                <p class="cad-attribution">${esc(source.attribution)}</p>
                <p class="cad-source-meta">${esc(source.authority)} · ${esc(source.licence)} · data as of ${R.day(source.data_as_of)}</p></div>
                ${docLink('the-property#citing-the-source', 'Citing the source')}
            </footer>` : ''}
            ${reportAction(entry, chosen.candidate, 'read')}
        </article>`;
    }

    function revealAnswer() {
        if (window.innerWidth >= 1100) return;
        $('#cad-answer').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // ---------------------------------------------------------------- an answer's own actions

    // A report names an answer the lookup log recorded: never a 401 (no application to record it
    // under) nor a 422 (refused before the handler, so nothing was recorded).
    const reportable = (entry) => REPORTS && entry && (entry.kind === 'search' || entry.kind === 'read') && !entry.pending && !entry.network
        && entry.status !== 401 && entry.status !== 422;

    function entryActions(entry, withReport) {
        return `<button type="button" class="cad-icon-btn" data-entry-json="${entry.n}" title="The answer as it came">${icon('fa-solid fa-code')}<span>JSON</span></button>
            <button type="button" class="cad-icon-btn" data-entry-request="${entry.n}" title="The request, as cURL">${icon('fa-solid fa-terminal')}<span>cURL</span></button>
            ${withReport && reportable(entry) ? `<button type="button" class="cad-icon-btn" data-entry-report="${entry.n}" title="Report on this answer">${icon('fa-solid fa-flag')}<span>Report</span></button>` : ''}`;
    }

    function reportAction(entry, candidate, kind) {
        if (!reportable(entry)) return '';
        const text = kind === 'read' ? 'Was this property right? Say so, or what was wrong — the report names this answer.'
            : 'If your user says the property exists, report it: the report names this answer.';
        return `<div class="cad-report-line">${icon('fa-solid fa-flag')}<p>${text}</p><button type="button" class="cad-btn is-small is-quiet" data-entry-report="${entry.n}"${candidate ? ` data-reference="${esc(candidate.cadastral_reference)}"` : ''}>Report on this answer</button></div>`;
    }

    const entryByN = (n) => state.log.find(entry => entry.n === Number(n));

    // ---------------------------------------------------------------- the requests, shown with the secret replaced

    function curlOf({ method, url, body, language }) {
        const lines = [`curl -X ${method} '${url}' \\`];
        if (language) lines.push(`  -H 'Accept-Language: ${language}' \\`);
        if (body) lines.push(`  -H 'Content-Type: application/json' \\`);
        lines.push(`  -H 'X-APP-SECRET: ${SECRET}'${body ? ' \\' : ''}`);
        if (body) lines.push(`  --data-raw '${JSON.stringify(body, null, 2).replace(/'/g, `'\\''`)}'`);
        return lines.join('\n');
    }

    function httpOf({ method, url, body, language }) {
        let address;
        try { address = new URL(url); } catch (e) { address = { host: '', pathname: url, search: '' }; }
        return [
            `${method} ${address.pathname}${address.search} HTTP/1.1`,
            `Host: ${address.host}`,
            ...(language ? [`Accept-Language: ${language}`] : []),
            ...(body ? ['Content-Type: application/json'] : []),
            `X-APP-SECRET: ${SECRET}`,
            ...(body ? ['', JSON.stringify(body, null, 2)] : []),
        ].join('\n');
    }

    /** The same request as coloured HTML: the secret's placeholder stands out, the body is coloured as JSON. */
    function requestHtml({ method, url, body, language }, format) {
        const span = (kind, text) => `<span class="cad-c-${kind}">${esc(text)}</span>`;
        const json = body ? JSON.stringify(body, null, 2) : '';
        if (format === 'curl') {
            return [
                `${span('cmd', 'curl')} ${span('flag', '-X')} ${span('method', method)} ${span('value', `'${url}'`)} ${span('muted', '\\')}`,
                ...(language ? [`  ${span('flag', '-H')} ${span('value', `'Accept-Language: ${language}'`)} ${span('muted', '\\')}`] : []),
                ...(body ? [`  ${span('flag', '-H')} ${span('value', `'Content-Type: application/json'`)} ${span('muted', '\\')}`] : []),
                `  ${span('flag', '-H')} ${span('value', `'X-APP-SECRET: `)}${span('secret', SECRET)}${span('value', `'`)}${body ? ` ${span('muted', '\\')}` : ''}`,
                ...(body ? [`  ${span('flag', '--data-raw')} ${span('value', `'`)}${R.highlightJson(json.replace(/'/g, `'\\''`))}${span('value', `'`)}`] : []),
            ].join('\n');
        }
        let address;
        try { address = new URL(url); } catch (e) { address = { host: '', pathname: url, search: '' }; }
        return [
            `${span('method', method)} ${span('value', `${address.pathname}${address.search}`)} ${span('muted', 'HTTP/1.1')}`,
            `${span('flag', 'Host:')} ${span('value', address.host)}`,
            ...(language ? [`${span('flag', 'Accept-Language:')} ${span('value', language)}`] : []),
            ...(body ? [`${span('flag', 'Content-Type:')} ${span('value', 'application/json')}`] : []),
            `${span('flag', 'X-APP-SECRET:')} ${span('secret', SECRET)}`,
            ...(body ? ['', R.highlightJson(json)] : []),
        ].join('\n');
    }

    let requestOnScreen = null;
    function showRequest(request, title) {
        requestOnScreen = { request, format: 'curl', title };
        drawRequest();
        $('#cad-request-modal').classList.add('is-open');
    }

    function drawRequest() {
        const { request, format, title } = requestOnScreen;
        $('#cad-request-body').innerHTML = `
            <div class="cad-modal-head"><span class="cad-eyebrow">${icon('fa-solid fa-code')} The request</span><h3 id="cad-request-title">${esc(title)}</h3></div>
            <div class="cad-segment is-small" role="tablist">
                <label><input type="radio" name="request_format" value="curl" ${format === 'curl' ? 'checked' : ''}><span>cURL</span></label>
                <label><input type="radio" name="request_format" value="http" ${format === 'http' ? 'checked' : ''}><span>HTTP</span></label>
            </div>
            <pre class="cad-code-block">${requestHtml(request, format)}</pre>
            <p class="cad-hint-line">${icon('fa-solid fa-shield-halved')} The application secret never appears here: replace <code>${esc(SECRET)}</code> with yours.${request.note ? ` ${esc(request.note)}` : ''}</p>
            <div class="cad-modal-actions"><button type="button" class="cad-btn is-primary" data-copy-request>${icon('fa-regular fa-copy')} Copy</button></div>`;
    }

    function formRequest(mode) {
        if (!state.base.url) return null;
        const language = state.language;
        if (mode === 'address') return { method: 'POST', url: `${state.base.url}${API}/properties/search`, body: addressBody($('#cad-panel-address')), language };
        return { method: 'POST', url: `${state.base.url}${API}/properties/search`, body: referenceBody($('#cad-panel-reference')), language };
    }

    // ---------------------------------------------------------------- the log of answers

    function renderLog() {
        const box = $('#cad-log');
        if (!hasApplication()) { box.innerHTML = ''; box.classList.add('hidden'); return; }
        box.classList.remove('hidden');
        const rows = state.log.map(entry => `<li class="cad-log-row">
            <span class="cad-log-time">${entry.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
            <span class="cad-method is-${entry.method.toLowerCase()}">${entry.method}</span>
            <span class="cad-log-path" title="${esc(entry.path)}"><b>${esc(entry.label)}</b><code>${esc(entry.path.replace(API, ''))}</code></span>
            ${statusPill(entry)}
            <span class="cad-log-rid">${requestIdChip(entry, { quiet: true }) || (entry.network ? `<span class="cad-muted">${esc(entry.network)}</span>` : '')}</span>
            <span class="cad-log-ms">${entry.pending ? '' : `${entry.ms} ms`}</span>
            <span class="cad-log-actions">${entry.pending ? '' : entryActions(entry, true)}</span>
        </li>`).join('');
        box.innerHTML = `<div class="cad-card-head">
                <div><span class="cad-eyebrow">${icon('fa-solid fa-list-check')} Answers</span><h2>Every answer of this visit</h2>
                <p class="cad-card-sub">Each one is named by its <code>x-request-id</code> — a list, a property, an empty search and an error alike. It is what links a read to the search it came from.</p></div>
                <div class="cad-card-head-actions">${docLink('authentication#every-answer-carries', 'Every answer carries')}${state.log.length ? `<button type="button" class="cad-btn is-small is-quiet" data-log-clear>${icon('fa-solid fa-broom')} Clear</button>` : ''}</div>
            </div>
            ${rows ? `<ol class="cad-log-list">${rows}</ol>` : '<p class="cad-muted">No answers yet.</p>'}`;
    }

    // ---------------------------------------------------------------- reports

    function loadReports() {
        const kept = Config.getFlowSettings('cadastre').reports;
        state.reports = Array.isArray(kept) ? kept.filter(report => report && /^[0-9a-f]{24}$/i.test(report.feedback_id)).slice(0, 50) : [];
    }

    function keepReports() {
        const settings = Config.getFlowSettings('cadastre');
        settings.reports = state.reports.slice(0, 50).map(({ feedback_id, request_id, verdict, status, resolution, received_at }) => ({ feedback_id, request_id, verdict, status, resolution, received_at }));
        Config.saveFlowSettings('cadastre', settings);
    }

    function renderReports() {
        const box = $('#cad-reports');
        if (!REPORTS || !hasApplication()) { box.innerHTML = ''; box.classList.add('hidden'); return; }
        box.classList.remove('hidden');
        const rows = state.reports.map((report, i) => {
            const stage = FEEDBACK_STATUSES.indexOf(report.status);
            const track = FEEDBACK_STATUSES.map((status, at) => `<span class="${at <= stage ? 'is-reached' : ''}">${status.replace('_', ' ')}</span>`).join('<i></i>');
            return `<li class="cad-report">
                <div class="cad-report-top"><span class="rk-tag">${esc(String(report.verdict || '').replace('_', ' '))}</span><code title="feedback_id">${esc(report.feedback_id)}</code>
                <button type="button" class="cad-link-btn" data-report-follow="${i}">${icon('fa-solid fa-rotate-right')} Follow</button></div>
                <div class="cad-track">${track}</div>
                ${report.resolution ? `<p class="cad-resolution"><b>${esc(report.resolution.replace(/_/g, ' '))}</b> — ${esc(RESOLUTIONS[report.resolution] || '')}${report.resolution_note ? `<br><em>${esc(report.resolution_note)}</em>` : ''}</p>` : ''}
                <small>About <code>${esc(report.request_id)}</code>${report.received_at ? ` · received ${R.stamp(report.received_at)}` : ''}</small>
                ${report.problem || ''}
            </li>`;
        }).join('');
        box.innerHTML = `<div class="cad-card-head">
                <div><span class="cad-eyebrow">${icon('fa-solid fa-flag')} Reports</span><h2>Reports on an answer</h2>
                <p class="cad-card-sub">Send one from any search or read above. A report never changes an answer: what it fixes is our side — how a cadastre is read, how an address is matched.</p></div>
                <div class="cad-card-head-actions">${docLink('feedback#following-a-report', 'Following a report')}</div>
            </div>
            <form class="cad-follow" id="cad-follow-form">
                <input name="feedback_id" placeholder="A feedback_id to follow" class="is-mono" spellcheck="false" autocomplete="off" aria-label="feedback_id">
                <button type="submit" class="cad-btn is-small">${icon('fa-solid fa-magnifying-glass')} Follow</button>
            </form>
            <div id="cad-follow-result"></div>
            ${rows ? `<ol class="cad-report-list">${rows}</ol>` : '<p class="cad-muted">No reports sent from this browser for this environment.</p>'}`;
    }

    async function follow(feedbackId, i = null) {
        const entry = await call('GET', `/feedback/${encodeURIComponent(feedbackId)}`, { kind: 'feedback', label: 'Follow a report' });
        if (entry.ok) {
            const data = entry.data || {};
            const at = state.reports.findIndex(report => report.feedback_id === data.feedback_id);
            const report = { feedback_id: data.feedback_id, request_id: data.request_id, verdict: data.verdict, status: data.status, resolution: data.resolution, resolution_note: data.resolution_note, received_at: data.received_at };
            if (at === -1) state.reports.unshift(report); else state.reports[at] = report;
            keepReports();
            renderReports();
            return;
        }
        if (i !== null && state.reports[i]) {
            state.reports[i].problem = problem(entry, { title: 'The report could not be read' });
            renderReports();
            return;
        }
        renderReports();
        $('#cad-follow-result').innerHTML = problem(entry, { title: 'The report could not be read' });
    }

    // ---------------------------------------------------------------- the report form

    function openFeedback(entry, reference) {
        const property = entry.kind === 'read' && entry.ok ? entry.data : null;
        state.feedback = {
            entry,
            requestId: entry.requestId || '',
            verdict: 'confirmed',
            reporter: 'end_user',
            reference: reference || (property ? property.cadastral_reference : '') || '',
            pieces: property ? listOf(property.pieces) : [],
            corrections: [],
            comment: '',
            sent: null,
        };
        drawFeedback();
        $('#cad-feedback-modal').classList.add('is-open');
    }

    function feedbackBody() {
        const f = state.feedback;
        const body = { request_id: f.requestId.trim(), verdict: f.verdict, reporter: f.reporter };
        if (f.reference.trim()) body.cadastral_reference = f.reference.trim();
        if (f.verdict === 'corrected' && f.corrections.length) {
            body.corrections = f.corrections.map(row => ({
                field: row.field,
                ...(namesAPiece(row.field) && row.piece_id ? { piece_id: row.piece_id } : {}),
                stated_value: row.stated_value.trim(),
            }));
        }
        if (f.comment.trim()) body.comment = f.comment.trim();
        return body;
    }

    function drawFeedback() {
        const f = state.feedback;
        const box = $('#cad-feedback-body');
        const entry = f.entry;
        if (f.sent && f.sent.ok) {
            const data = f.sent.data || {};
            box.innerHTML = `<div class="cad-modal-head"><span class="cad-eyebrow">${icon('fa-solid fa-flag')} Report sent</span><h3 id="cad-feedback-title">Recorded</h3></div>
                <div class="cad-note is-ok">${icon('fa-solid fa-circle-check')}<div><p>Nothing changes in the answers until we have looked at it. Follow it by its id:</p>
                <p><code class="cad-big-code">${esc(data.feedback_id)}</code> <button type="button" class="cad-copy" data-copy="${esc(data.feedback_id)}" aria-label="Copy the feedback_id">${icon('fa-regular fa-copy')}</button></p>
                <p>Status <b>${esc(data.status)}</b> · received ${R.stamp(data.received_at)}</p></div></div>
                <div class="cad-modal-actions"><button type="button" class="cad-btn is-primary" data-close-feedback>Done</button></div>`;
            return;
        }
        const verdicts = VERDICTS.map(v => `<label class="cad-verdict"><input type="radio" name="verdict" value="${v.value}" ${f.verdict === v.value ? 'checked' : ''}><span>${icon(v.icon)}<b>${v.title}</b><small>${v.text}</small></span></label>`).join('');
        const pieceOptions = (chosen) => f.pieces.length
            ? `<select data-correction-piece aria-label="Piece"><option value="">Piece…</option>${f.pieces.map(piece => `<option value="${esc(piece.piece_id)}" ${chosen === piece.piece_id ? 'selected' : ''}>${esc(piece.piece_id)} · ${esc(useOf(piece.use).label)}</option>`).join('')}</select>`
            : '<input data-correction-piece placeholder="piece_id" aria-label="Piece">';
        const corrections = f.verdict === 'corrected' ? `<div class="cad-corrections">
                <span class="cad-field-label">Corrections <em>what the person says each value is</em></span>
                ${f.corrections.map((row, i) => `<div class="cad-correction" data-correction="${i}">
                    <select data-correction-field aria-label="Field">${FIELDS.map(([value, label]) => `<option value="${value}" ${row.field === value ? 'selected' : ''}>${label}</option>`).join('')}</select>
                    ${namesAPiece(row.field) ? pieceOptions(row.piece_id) : ''}
                    <input data-correction-value value="${esc(row.stated_value)}" placeholder="${row.field === 'surface' || row.field === 'piece_surface' ? '95' : row.field === 'year_built' ? '1978' : 'as they said it'}" maxlength="200" aria-label="Stated value">
                    <button type="button" class="cad-icon-btn" data-correction-remove="${i}" aria-label="Remove">${icon('fa-solid fa-xmark')}</button>
                </div>`).join('')}
                ${f.corrections.length < 20 ? `<button type="button" class="cad-link-btn" data-correction-add>${icon('fa-solid fa-plus')} Add a correction</button>` : ''}
            </div>` : '';
        const referenceHint = { wrong_property: 'The right property, if the person knows it.', not_found: 'The property that exists, if the person knows its reference.' }[f.verdict] || 'Which property, when the answer listed several.';
        const ridField = entry.requestId
            ? `<div class="cad-rid-fixed">${requestIdChip(entry)}</div>`
            : `<label class="cad-field is-wide"><span>request_id <em>the answer's x-request-id</em></span><input data-feedback-rid value="${esc(f.requestId)}" class="is-mono" placeholder="24 hex characters" maxlength="24" spellcheck="false" autocomplete="off"></label>
               <p class="cad-hint-line">${icon('fa-solid fa-eye-slash')} This service does not let a browser read it: copy it from DevTools → Network → <code>${esc(entry.method)} ${esc(entry.path.replace(API, ''))}</code> → response headers.</p>`;
        box.innerHTML = `<div class="cad-modal-head"><span class="cad-eyebrow">${icon('fa-solid fa-flag')} Report on an answer</span><h3 id="cad-feedback-title">${esc(entry.label)}</h3>
                <p class="cad-card-sub"><code>${esc(entry.method)} ${esc(entry.path.replace(API, ''))}</code> · ${entry.status}</p></div>
            ${ridField}
            <div class="cad-field-label">Verdict</div>
            <div class="cad-verdicts">${verdicts}</div>
            <div class="cad-grid">
                <div class="cad-field"><span>Reporter</span>
                    <div class="cad-segment is-small">
                        <label><input type="radio" name="reporter" value="end_user" ${f.reporter === 'end_user' ? 'checked' : ''}><span>End user</span></label>
                        <label><input type="radio" name="reporter" value="client" ${f.reporter === 'client' ? 'checked' : ''}><span>Client</span></label>
                    </div>
                </div>
                <label class="cad-field"><span>Cadastral reference <em>optional</em></span><input data-feedback-reference value="${esc(f.reference)}" class="is-mono" placeholder="0699999901A" spellcheck="false" autocomplete="off"><small>${referenceHint}</small></label>
            </div>
            ${corrections}
            <label class="cad-field is-wide"><span>Comment <em>${f.verdict === 'other' ? 'required' : 'optional'}</em></span><textarea data-feedback-comment maxlength="500" rows="2" placeholder="Anything the fields above cannot say">${esc(f.comment)}</textarea></label>
            <p class="cad-hint-line">${icon('fa-solid fa-user-shield')} Send no personal data — no names, no contact details, nothing about the person beyond what they say about the property.</p>
            ${f.sent ? problem(f.sent, { title: 'The report was refused' }) : ''}
            <div class="cad-modal-actions">
                <button type="button" class="cad-btn is-quiet" data-feedback-request title="See the request">${icon('fa-solid fa-code')}</button>
                <button type="button" class="cad-btn is-quiet" data-close-feedback>Cancel</button>
                <button type="button" class="cad-btn is-primary" data-feedback-send>${icon('fa-solid fa-paper-plane')} Send report</button>
            </div>`;
    }

    function readFeedbackForm() {
        const f = state.feedback;
        const box = $('#cad-feedback-body');
        const rid = $('[data-feedback-rid]', box);
        if (rid) f.requestId = rid.value;
        const verdict = $('input[name="verdict"]:checked', box);
        if (verdict) f.verdict = verdict.value;
        const reporter = $('input[name="reporter"]:checked', box);
        if (reporter) f.reporter = reporter.value;
        const reference = $('[data-feedback-reference]', box);
        if (reference) f.reference = reference.value;
        const comment = $('[data-feedback-comment]', box);
        if (comment) f.comment = comment.value;
        $$('[data-correction]', box).forEach(row => {
            const i = Number(row.dataset.correction);
            const piece = $('[data-correction-piece]', row);
            f.corrections[i] = {
                field: $('[data-correction-field]', row).value,
                piece_id: piece ? piece.value : '',
                stated_value: $('[data-correction-value]', row).value,
            };
        });
    }

    async function sendFeedback() {
        readFeedbackForm();
        const f = state.feedback;
        const button = $('[data-feedback-send]');
        if (button) { button.disabled = true; button.innerHTML = `${icon('fa-solid fa-circle-notch fa-spin')} Sending`; }
        const entry = await call('POST', '/feedback', { body: feedbackBody(), kind: 'feedback', label: 'Report on an answer' });
        f.sent = entry;
        if (entry.ok) {
            const data = entry.data || {};
            state.reports.unshift({ feedback_id: data.feedback_id, request_id: data.request_id, verdict: data.verdict, status: data.status, received_at: data.received_at });
            keepReports();
            renderReports();
        }
        drawFeedback();
    }

    function closeModal(id) { $(id).classList.remove('is-open'); }

    // ---------------------------------------------------------------- wiring

    function onClick(event) {
        const target = event.target.closest('button, a, [data-candidate]');
        if (!target) return;
        const data = target.dataset;
        if (data.copy !== undefined) { copy(data.copy, target); return; }
        if (target.classList.contains('cad-mode')) { setMode(data.mode); return; }
        if (data.exampleAddress !== undefined) {
            fillAddress(addressExamples()[Number(data.exampleAddress)].fields);
            search('address', addressBody($('#cad-panel-address')));
            return;
        }
        if (data.exampleReference !== undefined) {
            fillReference(referenceExamples()[Number(data.exampleReference)].fields);
            search('reference', referenceBody($('#cad-panel-reference')));
            return;
        }
        if (data.showRequest) {
            const request = formRequest(data.showRequest);
            if (request) showRequest(request, data.showRequest === 'address' ? 'Search by address' : 'Search by reference');
            return;
        }
        if (data.candidate !== undefined) { choose(Number(data.candidate)); return; }
        if (data.unnarrow) { narrow(data.unnarrow, ''); return; }
        if (data.entryJson) { const entry = entryByN(data.entryJson); if (entry) R.showJson(entry.data, { name: `${entry.status || 'ERR'} · ${entry.method} ${entry.path.replace(API, '')}`, note: entry.network || 'No body' }); return; }
        if (data.entryRequest) { const entry = entryByN(data.entryRequest); if (entry) showRequest({ method: entry.method, url: entry.url, body: entry.body, language: entry.language }, entry.label); return; }
        if (data.entryReport) { const entry = entryByN(data.entryReport); if (entry) openFeedback(entry, data.reference); return; }
        if (data.copyRequest !== undefined && requestOnScreen) {
            copy(requestOnScreen.format === 'curl' ? curlOf(requestOnScreen.request) : httpOf(requestOnScreen.request), target);
            return;
        }
        if (data.closeRequest !== undefined) { closeModal('#cad-request-modal'); return; }
        if (data.closeFeedback !== undefined) { closeModal('#cad-feedback-modal'); return; }
        if (data.feedbackSend !== undefined) { sendFeedback(); return; }
        if (data.feedbackRequest !== undefined) {
            readFeedbackForm();
            showRequest({ method: 'POST', url: `${state.base.url}${API}/feedback`, body: feedbackBody() }, 'Report on an answer');
            return;
        }
        if (data.correctionAdd !== undefined) { readFeedbackForm(); state.feedback.corrections.push({ field: 'surface', piece_id: '', stated_value: '' }); drawFeedback(); return; }
        if (data.correctionRemove !== undefined) { readFeedbackForm(); state.feedback.corrections.splice(Number(data.correctionRemove), 1); drawFeedback(); return; }
        if (data.coverageToggle !== undefined) { state.coverageOpen = !state.coverageOpen; renderCoverage(); return; }
        if (data.coverageRefresh !== undefined || data.recheck !== undefined) { loadCoverage(); return; }
        if (data.hostReset !== undefined) { keepHost(''); afterHostChange(); return; }
        if (data.logClear !== undefined) { state.log = []; renderLog(); return; }
        if (data.reportFollow !== undefined) { const report = state.reports[Number(data.reportFollow)]; if (report) follow(report.feedback_id, Number(data.reportFollow)); return; }
        if (data.pick) { pick(data.pick, Number(data.i)); return; }
        if (data.stepChange) { changeStep(data.stepChange); return; }
        if (data.stepsToSearch !== undefined) { stepsToSearch(); return; }
        if (data.stepHint) {
            const key = data.stepHint;
            const { value } = stepHint(key);
            if (key === 'postal') { const input = $('[data-postal-form] input'); if (input) { input.value = value; commitPostal(value); } return; }
            const input = $(`[data-step-input="${key}"]`);
            if (input) { input.value = value; typed(key, value); input.focus(); }
            return;
        }
        if (data.postalAll !== undefined) {
            const s = state.steps;
            s.postal = s.postalAsked;
            resetAfter('postal');
            renderSteps();
            loadStep('street');
            focusStep();
        }
    }

    /** A postal code typed: its municipalities are asked for and offered, on the same step, as a filter. */
    function commitPostal(value) {
        const s = state.steps;
        const code = value.trim();
        s.typed.postal = code;
        s.municipality = null;
        delete s.answers.postal;
        if (!/^\d{5}$/.test(code)) {
            s.postalAsked = '';
            const box = document.querySelector('[data-step-options="postal"]');
            if (box) box.innerHTML = '<p class="cad-muted">A Spanish postal code has five digits.</p>';
            return;
        }
        s.postalAsked = code;
        loadStep('postal');
    }

    function afterHostChange() {
        state.coverage = null;
        state.exposesRequestId = null;
        renderConnection();
        loadCoverage();
    }

    function wire() {
        document.addEventListener('click', onClick);
        document.addEventListener('submit', (event) => {
            const form = event.target;
            if (form.id === 'cad-panel-address') { event.preventDefault(); search('address', addressBody(form)); }
            if (form.id === 'cad-panel-reference') { event.preventDefault(); search('reference', referenceBody(form)); }
            if (form.id === 'cad-host-form') {
                event.preventDefault();
                const url = cleanHost(form.elements.host.value);
                if (!url) { form.elements.host.classList.add('is-invalid'); return; }
                keepHost(url);
                afterHostChange();
            }
            if (form.id === 'cad-follow-form') {
                event.preventDefault();
                const id = form.elements.feedback_id.value.trim();
                if (id) follow(id);
            }
            if (form.hasAttribute('data-postal-form')) { event.preventDefault(); commitPostal(form.elements.postal.value); }
        });
        document.addEventListener('input', (event) => {
            const input = event.target;
            if (input.dataset.stepInput) typed(input.dataset.stepInput, input.value);
            if (input.name === 'host') input.classList.remove('is-invalid');
        });
        document.addEventListener('change', (event) => {
            const input = event.target;
            if (input.name === 'municipality_by') {
                toggleMunicipality();
                // the region field offers the regions' names, once the service has said them
                if (input.value === 'name' && !state.regions) {
                    call('GET', '/addresses/regions', { query: { market: MARKET }, kind: 'step:regions', label: 'Region options' })
                        .then(entry => { if (entry.ok) fillRegionList(listOf(entry.data?.options)); });
                }
            }
            if (input.name === 'steps_start') {
                state.steps = freshSteps(input.value);
                state.answers.steps = { list: null, property: null };
                renderSteps();
                renderAnswer();
                if (input.value === 'region') loadStep('regions');
                focusStep();
            }
            if (input.name === 'street_by') toggleMunicipality();
            if (input.name === 'examples_set') {
                state.examplesSet = input.value === 'production' ? 'production' : 'sandbox';
                sessionStorage.setItem(EXAMPLES_KEY, state.examplesSet);
                renderExamples();
                if (state.steps) renderSteps();
            }
            if (input.name === 'steps_match') {
                // the open step asks again with what is typed, the other way
                state.stepsMatch = input.value === 'q' ? 'q' : 'starts_with';
                const open = state.steps && stepPlan().find(step => step.open);
                renderSteps();
                if (open && (open.key === 'municipality' || open.key === 'street')) loadStep(open.key);
            }
            if (input.name === 'request_format' && requestOnScreen) { requestOnScreen.format = input.value; drawRequest(); }
            if (input.dataset.choice) narrow(input.dataset.choice, input.value);
            if (input.name === 'labels_language' && LABEL_LANGUAGES.includes(input.value)) relabel(input.value);
            if (input.name === 'verdict' || input.hasAttribute('data-correction-field')) {
                readFeedbackForm();
                const f = state.feedback;
                if (f.verdict === 'corrected' && !f.corrections.length) f.corrections.push({ field: 'surface', piece_id: '', stated_value: '' });
                drawFeedback();
            }
        });
        document.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape') return;
            closeModal('#cad-feedback-modal');
            closeModal('#cad-request-modal');
        });
        ['#cad-feedback-modal', '#cad-request-modal'].forEach(id => $(id).addEventListener('click', (event) => { if (event.target === event.currentTarget) closeModal(id); }));
    }

    // ---------------------------------------------------------------- start

    /** The environment in use changed under the page (another tab, a poll): start again with it. */
    let environmentSignature = '';
    function signatureOf() {
        const cfg = config();
        return JSON.stringify([cfg?.id, cfg?.secret ? 1 : 0, cfg?.hostType, cfg?.widgetUrl, cfg?.appId, appEnvironment()]);
    }

    function start() {
        environmentSignature = signatureOf();
        document.body.classList.toggle('cad-no-app', !hasApplication());
        state.base = resolveHost();
        loadReports();
        fillCadastreSelect([]);
        renderExamples();
        renderConnection();
        renderSandboxNote();
        renderAnswer();
        renderLog();
        renderReports();
        loadCoverage();
    }

    document.addEventListener('DOMContentLoaded', () => {
        wire();
        start();
        // the widgets service tells the application's environment a moment after load: say it once known
        setInterval(() => {
            const now = signatureOf();
            if (now === environmentSignature) return;
            const sameApp = JSON.parse(now)[0] === JSON.parse(environmentSignature)[0];
            environmentSignature = now;
            if (sameApp) { renderConnection(); renderSandboxNote(); return; }
            state.answers = { address: { list: null, property: null }, reference: { list: null, property: null }, steps: { list: null, property: null } };
            state.steps = null;
            state.log = [];
            start();
        }, 1500);
    });

    window.InfoniteCadastre = { state, search, call };
})();
