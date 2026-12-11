/**
 * cadastre.js
 * The Cadastre API, end to end (apis/cadastre.html), read from the most practical to the most
 * technical: what it does, where it answers today, then three ways in to ONE property — ordered
 * by who holds the address — and, last, what an integration reads («Under the hood»).
 *
 * The three ways in:
 * 1. Step by step (the default): a person filling in a form. Every field is a list read from the
 *    cadastre (`GET /addresses/…`), so the path always ends on a real property.
 * 2. Cadastral reference: someone holding it, from a receipt or a deed.
 * 3. Address on file: an address that already exists as data (a CRM record, a document), sent
 *    split into its parts with nobody there to choose from lists — which is why its fields
 *    suggest nothing: it is matched however it is written and answers with a `probability`.
 *
 * Two readings of the same page, one switch («API details», `state.details`): off, the answers
 * in plain words; on, what an integration reads beside each of them — the endpoint, the parameter
 * names, the codes, the `x-request-id`, how long it took. Anything technical is marked `cad-tech`
 * and hidden by the stylesheet while the switch is off; the calls log shows it always, and the
 * JSON and the cURL of an answer stay beside it either way.
 *
 * What it talks to:
 * - the environment in use (js/config.js): its application secret goes in `X-APP-SECRET` and
 *   NOWHERE else — a request shown on screen carries `<YOUR_APP_SECRET>`, always.
 * - the Cadastre API's host for that environment: fixed for production, as the widgets' is;
 *   otherwise suggested from the widgets host (the same local machine on the cadastral service's
 *   port, or `widgets` swapped for `cadastre` in the name: the API is published as `cadastre`, the
 *   name of what it serves, never as `cadastral`, the name of the service) and changeable here. A host typed here
 *   is kept like a flow's setting (`cadastre`), goes when the environment is deleted, and travels
 *   in its setup link.
 *
 * Two sets of examples, picked on the page: the sandbox's invented building
 * (infonite.cadastre.sandbox) — ADIBIDE KALEA 7, Donostia, nobody lives there — or real addresses
 * for a production application, answered from the cadastres that are live: PUBLIC buildings at
 * the building level only (`REAL_ADDRESS_EXAMPLES`), as an example never points at a real
 * person's home. The page needs only the Cadastre API: it follows the environment the showcase
 * already knows for the application until the person picks. One question goes elsewhere, once per
 * application: the widgets service says how far the application's `product:cadastre` reaches
 * (`GET /api/app/capabilities` — no Cadastre call, no usage), so a production application that
 * does not hold it is told at the top of the page BEFORE it asks anything, instead of by the first
 * refusal (`lacksGrant`, Ádler 2026-12-11). A service that does not say gates nothing: then the
 * first `403 insufficient_capabilities` says it, for the whole page.
 *
 * Every call is counted as usage of the application: a list is asked for when a step opens and
 * when typing pauses, never on each keystroke, and nothing is called «just to detect». A name's
 * whole list — every town of a province, every street of a town — is one call the person asks
 * for (`allLink`), and a list that came whole is filtered here.
 *
 * A step's hint («Try …») names something that is really in the place selected — a public
 * building followed from its province to its number, the province's capital — or it is not
 * shown (`stepHint`): a street that the town chosen does not have sends a person after nothing.
 *
 * Staircase, floor, door (`questionsBlock`): an answer's `choices` are the parts that still tell
 * its properties apart, outermost first, flat — no building has them all. The page asks them the
 * way a person says them: one at a time, a door once its floor is said, each with the steps' own
 * field (type or pick; its values came with the answer, so typing calls nothing). Every answer is
 * sent back (`floor=3`) and the next question comes with what is left under it.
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
    /** The capability a production application needs for every question but the coverage and the regions. */
    const CAPABILITY = 'product:cadastre';

    /** The production host, fixed like the widgets service's (js/config.js, HOST_URLS). */
    const FIXED_HOSTS = { production: 'https://cadastre.infonite.io' };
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
    const UNIT_PARTS = { block: 'Block', entrance: 'Entrance', staircase: 'Staircase', house: 'House', floor: 'Floor', door: 'Door' };
    /**
     * One field of the cadastre under two names (infonite.cadastre.unit_parts.held_value): a row of
     * houses it records as one building numbers them in its staircase field, so the receipt prints a
     * house as «Es: 10» — a staircase sent finds the house, and a house sent finds a staircase.
     */
    const ONE_FIELD = { staircase: 'house', house: 'staircase' };
    /** The parts outermost first: the order a person says them in, and the order an answer's `choices` come in. */
    const PART_ORDER = Object.keys(UNIT_PARTS);
    /** What a person writes for a part and the service reads all the same — said when what is typed is on no list. */
    const TYPED_AS = { floor: '3º, bajo, ático', door: 'izda, dcha' };
    /**
     * A door's side as the one letter a person writes after a floor (`3º D`). A search reads it;
     * the unit step, which filters by the value itself, does not — so the page reads it against
     * the sides a list has, and never sends the letter there to find nothing.
     */
    const SIDE_LETTERS = { d: 'right', i: 'left', c: 'centre' };
    /**
     * How the service reads a part a person wrote, as far as the page can be sure of it: case,
     * accents and zeros apart, a floor's sign or the ending of a counted one (`2º`, `3rd`), and the
     * spellings its own fields suggest. Any other text reads as itself. For the page's own reckoning only — what is sent
     * is never rewritten with it: the service is the one that reads.
     */
    const READ_WORDS = {
        floor: { bajo: '0', baja: '0', atico: 'penthouse' },
        door: { izquierda: 'left', izda: 'left', izq: 'left', derecha: 'right', dcha: 'right', centro: 'centre' },
    };
    function readAs(part, text) {
        const whole = String(text ?? '');
        // past what the service reads the same way — its 60 characters, its own white space — a text reads as itself
        if (whole.length > 60 || /[^\x20-\x7eºª°À-ÿ]/.test(whole)) return whole;
        const raw = whole.trim();
        const signed = part === 'floor' && /^-\s*0*(\d{1,6})$/.exec(raw);
        if (signed) return String(-Number(signed[1]));
        // a floor written with its door («1 A», «1-2», «1°A») is two parts to the service: it reads as itself
        if (part === 'floor' && /\d.*[\s,\-/°][^\s,\-/°]+$/.test(raw)) return raw.toLowerCase();
        let folded = raw.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^0-9a-z]+/g, '');
        if (part === 'door') folded = folded.replace(/^(?:puerta|pta|door)(?=.)/, '');
        const words = READ_WORDS[part] || {};
        if (Object.hasOwn(words, folded)) return words[folded];
        const counted = part === 'floor' && /^(?:planta|piso|floor|pl|p)?0*(\d{1,6})(?:o|a|er|ero|era|st|nd|rd|th)?$/.exec(folded);
        if (counted) return String(Number(counted[1]));
        return part !== 'floor' && /^\d+$/.test(folded) ? folded.replace(/^0+/, '') || '0' : folded;
    }
    /** The languages a label comes in (`Accept-Language`); any other is answered in English. Values never change. */
    const LABEL_LANGUAGES = ['en', 'es'];

    const MATCHES = {
        reference: { tone: 'is-ok', icon: 'fa-solid fa-barcode', title: 'Reference found', text: 'This is the property that reference names.' },
        unit: { tone: 'is-ok', icon: 'fa-solid fa-door-open', title: 'Found, down to the property', text: 'The address matched with the floor, door or staircase sent: one property, or the few left to choose from.' },
        building: { tone: 'is-info', icon: 'fa-solid fa-building', title: 'Found the building — which property?', text: 'The street and number matched, and nothing sent says which of its properties: here they are, the most probable first. The questions below narrow them.' },
        'number-nearby': { tone: 'is-warn', icon: 'fa-solid fa-arrows-left-right', title: 'The street, not that number — the nearest ones', text: 'The street was found and the number sent was not: these are the properties at the nearest numbers on the same side of the street, each at a low probability. Never one to take without asking the person.' },
        none: { tone: 'is-quiet', icon: 'fa-solid fa-circle-question', title: 'Nothing found', text: 'Nothing in the cadastre answers to that. An empty answer is an answer, not an error: your form lets the person type the data.' },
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
        cadastre_unavailable: () => 'The cadastre that would answer is not loaded today. Not a failure of the request: a client falls back to letting their user type the data, and the coverage says which cadastres answer.',
        insufficient_capabilities: (subject) => `This production application does not hold ${subject === 'product:cadastre' ? 'Cadastre' : subject || 'the capability'} for production. A sandbox application is never refused for it.`,
        property_not_found: () => 'No property with that reference in that cadastre.',
        street_not_found: () => 'No street with that street_id — send it exactly as a street option named it. An id from another publication is not one either.',
        request_not_found: () => 'No answer with that request_id for this application — the same whether it never existed or is another application’s.',
        feedback_not_found: () => 'No report with that id for this application.',
        feedback_limit_reached: () => 'That answer already holds the most reports one answer accepts (five).',
        not_authenticated: () => 'The request carried no application secret.',
        invalid_application_secret: () => 'The application secret is not in the format the API expects: check that it was copied whole.',
        unauthorized: () => 'The Cadastre API does not know this application secret. Check that the environment and the service are the same deployment.',
        app_secret_revoked: () => 'This application secret was revoked: use one that is in force.',
        'Not Found': () => 'This service has no such route. If it is one of the step-by-step endpoints, the service you are pointing at does not have them yet.',
    };

    /** The sandbox's invented building, as each way in reaches it (infonite.cadastre.sandbox). */
    const SANDBOX = {
        label: 'ADIBIDE KALEA 7, 20001 DONOSTIA/SAN SEBASTIÁN',
        /** The only region (in Spain, the province) a sandbox application finds anything in. */
        region: '20',
        regionName: 'Gipuzkoa',
        cadastre: 'es-gipuzkoa',
        // in the order a search of the building lists them: dwellings by staircase, floor and door, then the rest
        references: [
            ['0699999901A', 'dwelling', 'stair 1 · 1 A'], ['0699999902B', 'dwelling', 'stair 1 · 1 B'],
            ['0699999903C', 'dwelling', 'stair 1 · 2 A'], ['0699999904D', 'dwelling', 'stair 1 · 2 B'],
            ['0699999907G', 'dwelling', 'stair 2 · 1 left'], ['0699999908H', 'dwelling', 'stair 2 · penthouse'],
            ['0699999905E', 'commercial', 'ground floor'], ['0699999906F', 'garage', 'basement 1'],
        ],
    };
    /**
     * An address as it sits in someone's data, and what the search answers for it. `line` is the
     * address written in one line, the way a record holds it — the form shows how it splits into
     * the parts the API takes. `edge` marks the answers a developer wants to meet once (a refusal,
     * an empty list): they live under «Under the hood», not among the first things to try.
     */
    const ADDRESS_EXAMPLES = [
        { line: 'Adibide Kalea 7, Donostia', hint: 'a whole building: its eight properties, to choose from', gets: 'building', fields: { region_code: '20', municipality_name: 'Donostia', street_name: 'Adibide Kalea', number: '7' } },
        { line: 'Adibide Kalea 7, 1 A, Donostia', hint: 'with its floor and door: one home', gets: 'unit', fields: { region_code: '20', municipality_name: 'Donostia', street_name: 'Adibide Kalea', number: '7', floor: '1', door: 'A' } },
        { line: 'C/ Adibide 7, 1º izda — 20001', hint: 'as a person writes it, with the postal code alone', gets: 'unit', fields: { postal_code: '20001', street_name: 'C/ Adibide', number: '7', floor: '1º', door: 'izda' } },
        { line: 'calle adibide 7, ático, San Sebastián', hint: 'the Spanish names, a floor in words', gets: 'unit', fields: { region_code: '20', municipality_name: 'San Sebastián', street_name: 'calle adibide', number: '7', floor: 'ático' } },
        { line: 'adivide 7, san sebastain', hint: 'two names misspelt: found, and less sure', gets: 'building', fields: { region_code: '20', municipality_name: 'san sebastain', street_name: 'adivide', number: '7' } },
        { line: 'Adibide Kalea 7, staircase 2', hint: 'a staircase alone leaves two flats', gets: 'unit', fields: { region_code: '20', municipality_name: 'Donostia', street_name: 'Adibide Kalea', number: '7', staircase: '2' } },
        { line: 'Adibide Kalea 4, Es: 2', hint: 'a row of houses kept as one building: the receipt’s staircase is the house', gets: 'unit', fields: { region_code: '20', municipality_name: 'Donostia', street_name: 'Adibide Kalea', number: '4', staircase: '2' } },
        { edge: true, line: 'Adibide Kalea 7, floor 9', hint: 'a floor the building does not have: the building comes back, to choose from', gets: 'building', fields: { region_code: '20', municipality_name: 'Donostia', street_name: 'Adibide Kalea', number: '7', floor: '9' } },
        { edge: true, line: 'Adibide Kalea 5, Donostia', hint: 'a number the street does not have: the nearest ones on the same side come back, at a low probability', gets: 'number-nearby', fields: { region_code: '20', municipality_name: 'Donostia', street_name: 'Adibide Kalea', number: '5' } },
        { edge: true, line: 'Calle de la Demostración 1, Donostia', hint: 'an address the sandbox does not have: an empty list, not an error', gets: 'none', fields: { region_code: '20', municipality_name: 'Donostia', street_name: 'Calle de la Demostración', number: '1' } },
        { edge: true, line: 'Adibide Kalea 7, Donostia — no province', hint: 'a municipality’s name without its province: refused', gets: '422', fields: { municipality_name: 'Donostia', street_name: 'Adibide Kalea', number: '7' } },
    ];
    const REFERENCE_EXAMPLES = [
        ...SANDBOX.references.map(([reference, use, unit]) => ({ title: reference, hint: unit, use, gets: 'reference', fields: { cadastral_reference: reference } })),
        { title: '06999 99901-A', hint: 'as typed', gets: 'reference', fields: { cadastral_reference: '06999 99901-A' } },
        { edge: true, title: '0699999901A in es-dgc', hint: 'the right reference, asked of the wrong cadastre: an empty list', gets: 'none', fields: { cadastral_reference: '0699999901A', cadastre: 'es-dgc' } },
        { edge: true, title: '0699999999Z', hint: 'a reference nobody has: an empty list', gets: 'none', fields: { cadastral_reference: '0699999999Z' } },
    ];

    /**
     * Real addresses, for a PRODUCTION application: answered from the cadastres the coverage lists as
     * live (Álava, Bizkaia and Navarra are loaded on a developer's machine first). PUBLIC buildings
     * only, at the building level — never the floor or door of a home: an example never points at a
     * real person (AGENTS.md). `what` names the public building, so the reader knows whose address it
     * is. The sure ones come first; the last one is misspelt twice, and its probability says so.
     * `cadastre` is the one an example depends on: it is offered only while the coverage on hand
     * lets it answer what its tag says — live for an ordinary one, still planned for the `503`
     * (which is why that one is a public building too: the day its cadastre is live it is hidden,
     * and until the page knows, it must not list homes).
     */
    const REAL_ADDRESS_EXAMPLES = [
        { line: 'C/ gran via 25, Bilbao', what: 'Diputación Foral de Bizkaia', hint: 'the type as “C/”, half the street’s name', gets: 'building', cadastre: 'es-bizkaia', fields: { region_code: '48', municipality_name: 'Bilbao', street_name: 'C/ gran via', number: '25' } },
        { line: 'Karlos III.a etorbidea 2 — 31002', what: 'Palacio de Navarra', hint: 'the Basque name of a street recorded in Spanish, the postal code alone', gets: 'building', cadastre: 'es-navarra', fields: { postal_code: '31002', street_name: 'Karlos III.a etorbidea', number: '2' } },
        { line: 'pl españa 1, vitoria', what: 'Vitoria-Gasteiz City Hall — its 1995 building', hint: 'an abbreviated type, half the city’s name', gets: 'building', cadastre: 'es-alava', fields: { region_code: '01', municipality_name: 'vitoria', street_name: 'pl españa', number: '1' } },
        { line: 'Abandoibarra etorbidea 2 — 48009', what: 'Guggenheim Museum Bilbao', hint: 'four properties at one number: equally likely', gets: 'building', cadastre: 'es-bizkaia', fields: { postal_code: '48009', street_name: 'Abandoibarra etorbidea', number: '2' } },
        { line: 'abandoibara 2, bilbo', what: 'Guggenheim Museum Bilbao', hint: 'two names misspelt: found, and the probability says to ask', gets: 'building', cadastre: 'es-bizkaia', fields: { region_code: '48', municipality_name: 'bilbo', street_name: 'abandoibara', number: '2' } },
        { edge: true, line: 'Calle de la Demostración 1, Bilbao', hint: 'a street that does not exist: an empty list, not an error', gets: 'none', cadastre: 'es-bizkaia', fields: { region_code: '48', municipality_name: 'Bilbao', street_name: 'Calle de la Demostración', number: '1' } },
        { edge: true, line: 'gran via 25, Bilbao — no province', hint: 'a municipality’s name without its province: refused', gets: '422', fields: { municipality_name: 'Bilbao', street_name: 'gran via', number: '25' } },
        { edge: true, line: 'Plaza de Cibeles 1, Madrid', hint: 'Madrid City Hall, where the cadastre is not loaded yet: refused, not empty', gets: '503', cadastre: 'es-dgc', fields: { municipality_code: '28079', street_name: 'Plaza de Cibeles', number: '1' } },
    ];
    /** The same public buildings by reference: each cadastre writes its own format. */
    const REAL_REFERENCE_EXAMPLES = [
        { title: '310000000001675298YY', hint: 'Palacio de Navarra', gets: 'reference', cadastre: 'es-navarra', fields: { cadastral_reference: '310000000001675298YY' } },
        { title: 'N9564181R', hint: 'Diputación Foral de Bizkaia', gets: 'reference', cadastre: 'es-bizkaia', fields: { cadastral_reference: 'N9564181R' } },
        { title: '596007960A00010001CR', hint: 'Vitoria-Gasteiz City Hall — its 1995 building', gets: 'reference', cadastre: 'es-alava', fields: { cadastral_reference: '596007960A00010001CR' } },
        { title: 'N-956 4181 R', hint: 'as typed', gets: 'reference', cadastre: 'es-bizkaia', fields: { cadastral_reference: 'N-956 4181 R' } },
        { edge: true, title: 'N9564181R in es-navarra', hint: 'the right reference, asked of the wrong cadastre: an empty list', gets: 'none', cadastre: 'es-navarra', fields: { cadastral_reference: 'N9564181R', cadastre: 'es-navarra' } },
    ];
    /**
     * Which examples the page offers: the invented building (sandbox) or real public buildings
     * (production). The Cadastre API never says an application's environment, and the page asks no
     * other service for it: it follows the environment the showcase already knows. Only while the
     * showcase knows none does the person say which theirs is — sandbox until they do — and that
     * answer is kept for the tab, for that environment alone: the application decides where its
     * answers come from, so the other set of examples would only be refused or come back empty.
     */
    const EXAMPLES_KEY = 'infonite-cadastre-examples';
    const DETAILS_KEY = 'infonite-cadastre-details';
    const knownEnvironment = () => { const env = appEnvironment(); return env === 'sandbox' || env === 'production' ? env : null; };
    const isProduction = () => (knownEnvironment() || state.examplesSet) === 'production';
    /** The examples the person picked for THIS environment in this tab; a choice made for another one is not this one's. */
    function keptExamples() {
        const [id, set] = String(sessionStorage.getItem(EXAMPLES_KEY) || '').split('|');
        return id && id === String(config()?.id || '') && ['sandbox', 'production'].includes(set) ? set : null;
    }
    /**
     * Whether the coverage on hand lets a real example answer what its tag says: an ordinary one
     * needs its cadastre live, the `503` one needs it still planned. Until the coverage has
     * answered, everything shows.
     */
    function exampleFits(example) {
        if (!isProduction() || !example.cadastre || !state.coverage?.ok) return true;
        const live = listOf(state.coverage.data?.cadastres).some(row => row.cadastre === example.cadastre && row.status === 'live');
        return example.gets === '503' ? !live : live;
    }
    /** Whether a cadastre answers a production application today, as far as the coverage has said: unknown counts as yes. */
    const answersToday = (cadastre) => !isProduction() || !cadastre || !state.coverage?.ok
        || listOf(state.coverage.data?.cadastres).some(row => row.cadastre === cadastre && row.status === 'live');
    const addressExamples = () => (isProduction() ? REAL_ADDRESS_EXAMPLES : ADDRESS_EXAMPLES);
    const referenceExamples = () => (isProduction() ? REAL_REFERENCE_EXAMPLES : REFERENCE_EXAMPLES);
    /**
     * What a step's hint types, and why it is worth typing: [typed, what it shows]. A hint names
     * something that is really in the place the person chose, or it is not there: «try this
     * street» in a town that has no such street sends them after nothing. So only the first step
     * of each path has a hint of its own (`FIRST_HINTS`); the rest belong to a place. `CHAINS` are
     * public buildings followed from their province to their number — the town and the street
     * written wrong on purpose where `q` reads them (a letter missing, the other language's name,
     * as it sounds) — and `CAPITALS` gives every other province a town that is in it. A town the
     * page knows no street of gets no hint: its whole list can be asked for instead (`allLink`).
     *
     * A chain reached from a postal code is matched by that code alone: Bizkaia records no postal
     * code for some streets (Abandoibarra's), and a street without one is not in its postal code's
     * list — the search still finds it. That is why the postal path starts from Pamplona.
     *
     * A first step's hint, and a chain reached by its postal code, name their cadastre: once the
     * coverage says it is not live they are not shown — the step would only be refused.
     */
    const FIRST_HINTS = {
        sandbox: { region: ['gipuz', 'the sandbox building is in Gipuzkoa'], postal: ['20001', 'the sandbox building’s'] },
        // no province suggested to a production application: none is put before the others (maintainer, 2026-12-09)
        production: { region: null, postal: ['31002', 'Pamplona', 'es-navarra'] },
    };
    /** `streetHas` is how the chain's street is known among a town's, folded; a chain with no `municipality` is its province's only town. */
    const CHAINS = {
        sandbox: [{
            region: '20', postal: '20001', streetHas: 'adibide', number: ['7', 'the sandbox building'],
            town: { q: ['san sebastain', 'two letters swapped'], starts_with: ['donos', ''] },
            street: { q: ['adivide', 'a letter wrong'], starts_with: ['adibide', ''] },
        }],
        production: [
            {
                region: '48', municipality: '48020', streetHas: 'abandoibarra', number: ['2', 'the Guggenheim Museum Bilbao'],
                town: { q: ['bilbo', 'written another way'], starts_with: ['bilb', ''] },
                street: { q: ['abandoibara', 'a letter missing'], starts_with: ['abandoi', ''] },
            },
            {
                region: '31', municipality: '31201', postal: '31002', cadastre: 'es-navarra', streetHas: 'carlos iii', number: ['2', 'the Palacio de Navarra'],
                town: { q: ['pamplna', 'a letter missing'], starts_with: ['pamp', ''] },
                street: { q: ['karlos III', 'its Basque spelling'], starts_with: ['carlos', ''] },
            },
            {
                region: '01', municipality: '01059', streetHas: 'espana', number: ['1', 'Vitoria-Gasteiz City Hall — its 1995 building'],
                town: { q: ['vitora', 'a letter missing'], starts_with: ['vito', ''] },
                street: { q: ['espainia', 'its Basque name'], starts_with: ['espa', ''] },
            },
            {
                region: '20', municipality: '20069', streetHas: 'ijentea', number: ['1', 'Donostia City Hall'],
                town: { q: ['san sebastain', 'two letters swapped'], starts_with: ['donos', ''] },
                street: { q: ['igentea', 'written as it sounds'], starts_with: ['ijen', ''] },
            },
        ],
    };
    /** A word of each province's capital, by the INE's code: a town that is surely in the province selected. */
    const CAPITALS = {
        '01': 'vitoria', '02': 'albacete', '03': 'alicante', '04': 'almería', '05': 'ávila', '06': 'badajoz', '07': 'palma', '08': 'barcelona',
        '09': 'burgos', '10': 'cáceres', '11': 'cádiz', '12': 'castelló', '13': 'ciudad', '14': 'córdoba', '15': 'coruña', '16': 'cuenca',
        '17': 'girona', '18': 'granada', '19': 'guadalajara', '20': 'donostia', '21': 'huelva', '22': 'huesca', '23': 'jaén', '24': 'león',
        '25': 'lleida', '26': 'logroño', '27': 'lugo', '28': 'madrid', '29': 'málaga', '30': 'murcia', '31': 'pamplona', '32': 'ourense',
        '33': 'oviedo', '34': 'palencia', '35': 'palmas', '36': 'pontevedra', '37': 'salamanca', '38': 'tenerife', '39': 'santander', '40': 'segovia',
        '41': 'sevilla', '42': 'soria', '43': 'tarragona', '44': 'teruel', '45': 'toledo', '46': 'valencia', '47': 'valladolid', '48': 'bilbao',
        '49': 'zamora', '50': 'zaragoza', '51': 'ceuta', '52': 'melilla',
    };
    /** The chain the path is in: for the town, its province's; for the street and the number, its town's — or, from a postal code, that code's. */
    function chainFor(key) {
        const s = state.steps;
        if (!s) return null;
        const chains = CHAINS[isProduction() ? 'production' : 'sandbox'];
        if (s.start === 'postal') return chains.find(chain => chain.postal && chain.postal === s.postal && answersToday(chain.cadastre)) || null;
        const here = chains.filter(chain => chain.region === s.region?.region_code);
        if (key === 'municipality') return here[0] || null;
        return here.find(chain => !chain.municipality || chain.municipality === s.municipality?.municipality_code) || null;
    }
    /** A step's hint — or null, where the page knows nothing that is surely there. */
    function stepHint(key) {
        const s = state.steps;
        const way = state.stepsMatch === 'starts_with' ? 'starts_with' : 'q';
        const chain = chainFor(key);
        // a sandbox application finds one invented building: no real town is worth trying there
        const capital = isProduction() ? CAPITALS[s?.region?.region_code] : null;
        const hint = key === 'region' || key === 'postal' ? FIRST_HINTS[isProduction() ? 'production' : 'sandbox'][key]
            : key === 'municipality' ? (chain ? chain.town[way] : capital ? [way === 'q' ? capital : capital.slice(0, 4), ''] : null)
                : key === 'street' ? chain?.street[way]
                    : key === 'number' && chain && s?.street && R.fold(s.street.label).includes(chain.streetHas) ? chain.number : null;
        if (!hint || !hint[0] || !answersToday(hint[2])) return null;
        const [value, why] = hint;
        return { shown: `Try “${value}”${why ? ` — ${why}` : ''}`, value };
    }
    /**
     * One address walked from the province to its number, for whoever wants to see the path before
     * typing anything: a public building for a production application, the invented one for a
     * sandbox. Each value is found in the list its step answers, like a person picking it.
     */
    const WALKS = {
        sandbox: { label: 'the sandbox building', region: '20', municipality: 'donostia', street: 'adibide', number: '7' },
        production: { label: 'the Guggenheim Museum Bilbao', region: '48', municipality: 'bilbao', street: 'abandoibarra', number: '2' },
    };

    // ---------------------------------------------------------------- state

    const state = {
        /** The way in on screen: the guided one first — the one a person understands without reading. */
        mode: 'steps',
        base: { url: '', source: 'none' },
        /** Whether the service lets a browser read `x-request-id`: learnt from the first answer. */
        exposesRequestId: null,
        reach: { status: 'idle', entry: null },
        /** How far the application's `product:cadastre` reaches — `production`, or `sandbox` when it is not granted for production — or null while nobody has said. */
        grant: null,
        /** The Cadastre API itself refused this application for the capability: said whatever the showcase knows of its environment. */
        grantRefused: false,
        coverage: null,
        log: [],
        /** What each way in has found, kept apart so switching tabs keeps each journey. */
        answers: { address: { list: null, property: null }, reference: { list: null, property: null }, steps: { list: null, property: null } },
        steps: null,
        reports: [],
        feedback: null,
        regions: null,
        /** The answer that listed the provinces: one call, shared by the first step and the address form's list. */
        regionsEntry: null,
        /** The language unit labels are asked in (`Accept-Language`), sent explicitly so the browser's own does not decide. */
        language: 'en',
        /** How what is typed in a step narrows its list: `q` (however written — the page's default) or `starts_with`. */
        stepsMatch: 'q',
        /** Whether each answer shows its API details beside it (ids, JSON, cURL, parameter names): off until asked for, kept for the tab. */
        details: sessionStorage.getItem(DETAILS_KEY) === 'on',
        /** The examples picked on the page — `sandbox` or `production` — or null to follow the environment. */
        examplesSet: ['sandbox', 'production'].includes(sessionStorage.getItem(EXAMPLES_KEY)) ? sessionStorage.getItem(EXAMPLES_KEY) : null,
    };
    let sequence = 0;
    /** The calls made before the log was last cleared: the count beside the form starts again from there. */
    let cleared = 0;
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
            if (/widgets/i.test(widgets.hostname)) return { url: `${widgets.protocol}//${widgets.hostname.replace(/widgets/i, 'cadastre')}`, source: 'suggested', why: `read from the widgets host (${widgets.hostname})` };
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
            cleared += 1; // nothing was sent: not a call to the API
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
        noteReach(entry);
        return entry;
    }

    /**
     * Whether the service can be reached is read off EVERY call, not only the coverage's: a call the
     * browser could not deliver says so at once, on the whole page, and the next one that is answered
     * takes it back. A page that looks alive while nothing reaches the API reads as a broken service
     * (Ádler, 2026-12-11).
     */
    function noteReach(entry) {
        // the API's own word on the capability: a refusal says the application lacks it, an answer to a gated question that it holds it
        const refusedFor = entry.status === 403 && typeof entry.data?.detail === 'string' && entry.data.detail.startsWith('insufficient_capabilities@');
        const gated = entry.kind !== 'coverage' && !/\/addresses\/regions(\?|$)/.test(entry.path);
        if (refusedFor && !state.grantRefused) { state.grant = 'sandbox'; state.grantRefused = true; renderConnection(); }
        else if (entry.ok && gated && lacksGrant()) { state.grant = 'production'; state.grantRefused = false; renderConnection(); }
        const was = state.reach.status;
        if (entry.network) state.reach = { status: 'down', entry };
        else if (was === 'down') state.reach = { status: entry.status === 401 || (entry.status === 403 && !refusedFor) ? 'refused' : 'ok', entry };
        else return;
        if (state.reach.status !== was) renderConnection();
    }

    /**
     * Whether this application is known to lack the capability: a production one whose
     * `product:cadastre` does not reach production, by the widgets service's word or by the
     * Cadastre API's own refusal. Then every search and every read is refused, and the page says so
     * at the top instead of leaving each form to find out.
     */
    const lacksGrant = () => hasApplication() && state.grant === 'sandbox' && (state.grantRefused || appEnvironment() === 'production');

    let grantAsked = 0;
    /** Asks the widgets service how far the application's capability reaches: one call, never to the Cadastre API. */
    async function loadGrant() {
        const ticket = ++grantAsked;
        const cfg = config();
        if (!hasApplication() || !cfg.widgetUrl) return;
        try {
            const response = await fetch(`${String(cfg.widgetUrl).replace(/\/+$/, '')}/api/app/capabilities`, { headers: { 'X-APP-SECRET': cfg.secret } });
            if (!response.ok || ticket !== grantAsked) return;
            const rows = await response.json();
            const row = (Array.isArray(rows) ? rows : []).find(each => each && each.capability === CAPABILITY);
            if (!row || ticket !== grantAsked) return; // a service that does not know the capability gates nothing
            state.grant = row.environment === 'production' ? 'production' : 'sandbox';
            if (state.grant === 'production') state.grantRefused = false;
        } catch (e) {
            return; // an answer that does not come gates nothing: the first refusal says it
        }
        renderConnection();
    }

    /**
     * A call that was not answered well, in plain words, for whoever says it outside this file
     * (js/cadastre-quick.js): `unsent` (nothing to send it with), `unreachable` (the browser could
     * not deliver it: the host and the browser's reason) or `refused` (the service's status, its
     * code and what the code means).
     */
    function explain(entry) {
        if (!entry || entry.ok || entry.pending) return null;
        if (entry.network) return { kind: state.base.url && hasApplication() ? 'unreachable' : 'unsent', host: state.base.url, reason: entry.network };
        const detail = entry.data && typeof entry.data === 'object' ? entry.data.detail : entry.data;
        const code = typeof detail === 'string' ? detail : Array.isArray(detail) ? 'invalid_request' : '';
        const [head, subject] = code.split('@');
        const text = Array.isArray(detail) ? 'The request was not valid.' : REFUSALS[head] ? REFUSALS[head](subject) : 'The service refused the request.';
        return { kind: 'refused', status: entry.status, code, text };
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
        return parts.map(part => R.field(esc(UNIT_PARTS[part.part] || part.part), `${esc(part.label)} <code class="cad-code cad-tech" title="value — what to send back to narrow a list">${esc(part.value)}</code>`)).join('');
    }

    /** The unit parts a list was narrowed by, outermost first: an address search's, or the unit step's filters. */
    function narrowedBy(list) {
        const sent = list.source === 'units' ? (list.filters || {}) : (list.body?.address || {});
        return PART_ORDER.filter(part => sent[part]).map(part => [part, sent[part]]);
    }

    /** The rows a list shows: a unit step's options, a search's candidates. */
    const rowsOf = (list) => (list.source === 'units' ? listOf(list.entry?.data?.options) : listOf(list.entry?.data?.candidates));

    /** The label the API gave each value of a part, in each language — in a question, on a row — remembered for a part no row carries any more. */
    const choiceLabels = {};
    const choiceLabel = (language, part, value) => choiceLabels[`${language}|${part}:${value}`] || null;

    function learnLabels(language, choices, rows) {
        const keep = (part, value, label) => { choiceLabels[`${language}|${part}:${value}`] = label; };
        choices.forEach(choice => listOf(choice.values).forEach(value => keep(choice.part, value.value, value.label)));
        rows.forEach(row => listOf(row.address?.unit).forEach(item => keep(item.part, item.value, item.label)));
    }

    /**
     * What the questions remember between two answers of one journey: the parts the person
     * skipped, what is typed in the open one, the part they asked to be asked (an answer taken
     * back, a skipped one taken up) and the part the address had already answered with what they
     * picked. It lives with its journey — the path's own for the unit step (`unitAsking`), the
     * list's for a search, handed on only by an answer or a change of language — so a new search,
     * a new example and a new path start with none.
     */
    const freshAsking = () => ({ skipped: {}, typed: '', wanted: '', same: '' });
    function askingFor(list) {
        if (list.source === 'units') return state.steps?.unitAsking || freshAsking();
        if (!list.asking) list.asking = freshAsking();
        return list.asking;
    }

    /** The value every row shows for a part, when each carries one and it is the same. */
    function sharedBy(rows, part) {
        const items = rows.map(row => listOf(row.address?.unit).find(item => item.part === part)).filter(Boolean);
        return rows.length && items.length === rows.length && items.every(item => item.value === items[0].value) ? items[0] : null;
    }

    /**
     * Whether a part sent holds for every row shown. The unit step filters, and a search answered
     * `unit` fitted every part; any other search ranks — a part that fits nothing is left out of
     * the reckoning — so there a part holds only when the rows carry it as it was sent, or as the
     * page reads what was sent (`readAs`: `izda` is the door `left`).
     */
    function holds(list, part, sent) {
        const rows = rowsOf(list);
        if (!rows.length) return false;
        if (list.source === 'units' || list.entry?.data?.match === 'unit') return true;
        const shared = sharedBy(rows, part) || (ONE_FIELD[part] && sharedBy(rows, ONE_FIELD[part]));
        return !!shared && ([shared.value, shared.label].some(text => R.fold(text) === R.fold(sent)) || readAs(part, sent) === readAs(part, shared.value));
    }

    /**
     * An answer's `choices` as the questions a form asks, in the order a person says them —
     * outermost first, the order they come in. A door belongs to its floor, so it is asked once
     * the floor is said, among that floor's doors alone; a part the person cannot say is skipped,
     * and may be asked again; the part they ask for — an answer taken back — is the one asked. A
     * part the answer still offers is asked even when the address sent it: as written, it did not
     * tell the properties apart. A part sent and no longer offered is `done` when the rows carry
     * it (`holds`) and only `said` when they do not.
     */
    function questionsOf(list) {
        const offered = Object.fromEntries(listOf(list.entry?.data?.choices).map(choice => [choice.part, choice]));
        const sent = Object.fromEntries(narrowedBy(list));
        const { skipped, wanted } = askingFor(list);
        const asked = PART_ORDER.filter(part => offered[part]);
        const open = offered[wanted] ? wanted : asked.find(part => !skipped[part]) || asked[0];
        const stateOf = (part) => (!offered[part] ? (holds(list, part, sent[part]) ? 'done' : 'said')
            : part === open ? 'open'
                // a part before the one being asked does not wait for it: it was passed over, and can be asked
                : skipped[part] || PART_ORDER.indexOf(part) < PART_ORDER.indexOf(open) ? 'skipped' : 'pending');
        return PART_ORDER.filter(part => offered[part] || sent[part]).map(part => ({ part, choice: offered[part] || null, sent: sent[part] || '', state: stateOf(part) }));
    }

    /**
     * The values of a question that what is typed could mean: its value, or a word of its label
     * starting that way. The part's own name is not what tells one value from another — «Door A»
     * is the door `a`, so `d` leaves the door D alone — and typed before the value («floor 3») it
     * is read with it. A door's side is found by its letter too, where the list has that side,
     * and a value by any spelling the page reads as it (`2º`, `izda`).
     */
    function matchingValues(choice, typed) {
        const query = R.fold(typed);
        const values = listOf(choice?.values);
        if (!query) return values;
        const name = R.fold(choice.label || '');
        const own = (value) => { const label = R.fold(value.label); return name && label.startsWith(`${name} `) ? label.slice(name.length + 1) : label; };
        const side = choice.part === 'door' ? SIDE_LETTERS[query] : '';
        const found = values.filter(value => R.fold(value.value).startsWith(query) || (side && R.fold(value.value) === side)
            || readAs(choice.part, value.value) === readAs(choice.part, typed)
            || own(value).split(' ').some(word => word !== name && word.startsWith(query)));
        // the whole label being written («floor 1» on the way to «floor 10») keeps every value whose label starts that way
        const labelled = values.filter(value => R.fold(value.label).startsWith(query));
        if (found.length) return name && query.startsWith(`${name} `) ? values.filter(value => found.includes(value) || labelled.includes(value)) : found;
        // the part's own name: every value while it is being written
        return name.startsWith(query) ? values : labelled;
    }

    /**
     * How an answered part reads: the label its rows carry — so a value sent as typed (`bajo`)
     * reads as what it was taken for (`Ground floor`) — or, when no row names it, the label an
     * earlier answer gave that value, or the part and the text sent.
     */
    function said(list, part, sent) {
        const rows = rowsOf(list);
        return (sharedBy(rows, part) || (ONE_FIELD[part] && sharedBy(rows, ONE_FIELD[part])))?.label || choiceLabel(list.entry?.language, part, sent) || `${UNIT_PARTS[part] || part} ${sent}`;
    }

    /** The open question's values, as the step lists are: what is typed leaves the ones it could mean. */
    function questionValues(item, kept, list) {
        const values = matchingValues(item.choice, kept.typed);
        if (values.length) {
            return `<div class="cad-options is-values">${values.map(value => {
                const has = value.units === 1 ? 'One property has it' : `${value.units} properties have it`;
                return `<button type="button" class="cad-option is-value" data-q-pick="${esc(item.part)}" data-value="${esc(value.value)}" title="${esc(has)}" aria-label="${esc(`${value.label}: ${has.toLowerCase()}`)}">
                    <b>${esc(value.label)}</b><small>${esc(value.units)}</small></button>`;
            }).join('')}</div>`;
        }
        const typed = kept.typed.trim();
        // what the address already said is what this list was found with: asked again, it would only find it again
        if (item.sent && R.fold(typed) === R.fold(item.sent)) return `<p class="cad-muted cad-q-none">Nothing on the list reads like <b>${esc(typed)}</b>: the address said it already, and it did not tell these apart.</p>`;
        // on no list: the service still reads what a person writes, so it can be asked as it is
        const reads = item.part === 'door' && list.source !== 'units' ? `${TYPED_AS.door}, D` : TYPED_AS[item.part];
        return `<p class="cad-muted cad-q-none">Nothing on the list reads like <b>${esc(typed)}</b>. <button type="button" class="cad-link-btn" data-q-typed="${esc(item.part)}">Ask with it as typed</button>${reads ? `<span>The service reads what a person writes: ${reads}.</span>` : ''}</p>`;
    }

    function question(item, items, kept, list, total) {
        const rows = rowsOf(list);
        const own = UNIT_PARTS[item.part] || item.part;
        const name = item.choice?.label || own;
        const code = `<code class="cad-tech">${esc(item.part)}=${esc(item.sent)}</code>`;
        const change = `<button type="button" class="cad-link-btn" data-unnarrow="${esc(item.part)}" title="Ask it again: what was answered under it goes with it">${icon('fa-solid fa-pen')} Change</button>`;
        // the label is the answer's own, in its language: «Staircase 1», «Planta baja»
        if (item.state === 'done') return `<li class="cad-q is-done">${icon('fa-solid fa-check')}<b>${esc(said(list, item.part, item.sent))}</b>${code}${change}</li>`;
        if (item.state === 'said') {
            // sent, and not what the rows carry: shown as it was sent, with no tick — and what was found instead
            const shared = sharedBy(rows, item.part);
            const note = list.source === 'units' ? ''
                : `<small>the address said it${shared ? `; the ${rows.length === 1 ? 'one found is' : 'ones found are'} ${esc(shared.label)}` : ''}</small>`;
            return `<li class="cad-q is-said">${icon('fa-regular fa-comment')}<b>${esc(own)} “${esc(item.sent)}”</b>${note}${code}${change}</li>`;
        }
        if (item.state === 'skipped') {
            return `<li class="cad-q is-skipped">${icon('fa-solid fa-forward')}<span class="cad-q-name">${esc(name)}</span><small>${kept.skipped[item.part] ? 'skipped' : 'not asked'}</small>
                <button type="button" class="cad-link-btn" data-q-unskip="${esc(item.part)}">Ask it</button></li>`;
        }
        if (item.state === 'pending') {
            // what it waits for is the question still to be answered before it, not a part already said
            const before = items.slice(0, items.indexOf(item)).reverse().find(other => other.state === 'open' || other.state === 'pending');
            return `<li class="cad-q is-pending">${icon('fa-regular fa-circle')}<span class="cad-q-name">${esc(name)}</span>${before ? `<small>after the ${esc((UNIT_PARTS[before.part] || before.part).toLowerCase())}</small>` : ''}</li>`;
        }
        const lower = own.toLowerCase();
        const remark = item.sent ? `<small>The address said “${esc(item.sent)}”</small>` : '';
        const canSkip = items.some(other => other.state === 'pending');
        // a shop has no staircase: the figures of a question count only the properties that carry the part
        const without = Math.max(0, total - listOf(item.choice.values).reduce((sum, value) => sum + (Number(value.units) || 0), 0));
        const lacking = without ? `<p class="cad-q-note">${without} of the ${total} ${without === 1 ? 'has' : 'have'} no ${esc(lower)}${canSkip ? `: skip it to reach ${without === 1 ? 'it' : 'them'}` : ` — pick ${without === 1 ? 'it' : 'yours'} in the answer`}.</p>` : '';
        const same = kept.same === item.part ? '<p class="cad-q-note">The address already says that, and it does not tell these apart: pick yours in the answer.</p>'
            : kept.same === `${item.part}:asked` ? '<p class="cad-q-note">That finds the same properties as before, and does not tell these apart: pick yours in the answer.</p>' : '';
        const skip = canSkip
            ? `<button type="button" class="cad-link-btn" data-q-skip="${esc(item.part)}" title="Goes on to the next question: this one can be asked again">${without ? `No ${esc(lower)}, or not sure? Skip it` : 'Not sure? Skip it'}</button>` : '';
        return `<li class="cad-q is-open">
                <div class="cad-q-head"><span class="cad-q-name">${esc(name)}</span>${remark}<code class="cad-tech">${esc(item.part)}</code></div>
                <div class="cad-typeahead">${icon('fa-solid fa-magnifying-glass')}<input data-q-input="${esc(item.part)}" value="${esc(kept.typed)}" maxlength="120" placeholder="${esc(`Type the ${lower}, or pick it below`)}" autocomplete="off" spellcheck="false" aria-label="${esc(name)}"></div>
                <span class="sr-only" role="status" data-q-status></span>
                <div data-q-values aria-live="off">${questionValues(item, kept, list)}</div>
                ${lacking}${same}${skip}
            </li>`;
    }

    /**
     * The questions under a list, and what was answered — each answer changeable. An answer asks
     * again with that part: the search with it in the address, the unit step with it as a filter.
     * Only the open question's values are kept out of the answer's announcements: they are redrawn
     * at every letter, and one status line says how many are left.
     */
    function questionsBlock(list) {
        const rows = rowsOf(list);
        const data = list.entry?.data || {};
        learnLabels(list.entry?.language, listOf(data.choices), rows);
        const items = questionsOf(list);
        // a search that found nothing has nothing to tell apart: what was sent is in its form
        if (!items.length || (list.source !== 'units' && !rows.length)) return '';
        const kept = askingFor(list);
        const total = data.total ?? rows.length;
        const head = items.some(item => item.state === 'open')
            ? `<b>Ask your user</b><small>One question at a time, from the outside in. The figure beside an answer is how many properties it holds.<span class="cad-tech"> In the answer: <code>choices</code>, outermost first.</span></small>`
            : !total ? '<b>No property has that</b><small>Nothing at this number carries all of it: change an answer.</small>'
                : `<b>Nothing left to ask</b><small>${total === 1 ? 'One property left.' : 'Nothing tells these apart any more.'}</small>`;
        return `<div class="cad-choices" data-questions>
            <div class="cad-choices-head">${head}</div>
            <ol class="cad-qs">${items.map(item => question(item, items, kept, list, total)).join('')}</ol>
        </div>`;
    }

    /** Where a list's questions are drawn: the form for the unit step, the answer for a search. */
    const questionsHome = (list) => $(list.source === 'units' ? '#cad-steps' : '#cad-answer');

    /** The questions drawn again where they are — one skipped, one taken up again: no call, and nothing else moves. */
    function redrawQuestions(box) {
        const list = state.answers[state.mode].list;
        if (box && list?.entry?.ok) box.outerHTML = questionsBlock(list);
    }

    /** A question skipped, or taken up again — then it is the one asked: the next opens with every value the list still has. */
    function skipQuestion(part, skipped, box, { focus = false } = {}) {
        const list = state.answers[state.mode].list;
        if (!list?.entry?.ok || !UNIT_PARTS[part]) return;
        const kept = askingFor(list);
        if (skipped) kept.skipped[part] = true; else delete kept.skipped[part];
        kept.wanted = skipped ? '' : part;
        kept.typed = '';
        kept.same = '';
        redrawQuestions(box);
        if (focus) questionsHome(list)?.querySelector('[data-q-input]')?.focus({ preventScroll: true });
    }

    /** Something typed in the open question: its values all came with the answer, so they are filtered here, with no call. */
    function typedQuestion(input) {
        const list = state.answers[state.mode].list;
        const box = input.closest('[data-questions]');
        if (!list?.entry?.ok || !box) return;
        const kept = askingFor(list);
        kept.typed = input.value;
        const item = questionsOf(list).find(other => other.state === 'open' && other.part === input.dataset.qInput);
        const values = box.querySelector('[data-q-values]');
        if (!item || !values) return;
        values.innerHTML = questionValues(item, kept, list);
        // the list is silent while it is redrawn: one line says how many are left
        const left = matchingValues(item.choice, kept.typed).length;
        const status = box.querySelector('[data-q-status]');
        if (status) status.textContent = left ? `${left} left` : 'Nothing on the list reads like that';
    }

    /** What is typed in the open question, sent as it is: the service reads `3º`, `bajo` or `izda` itself. */
    function askAsTyped(part, options) {
        const list = state.answers[state.mode].list;
        const typed = list?.entry?.ok ? askingFor(list).typed.trim() : '';
        if (typed) narrow(part, typed, options);
    }

    /** Enter in the open question: the one value left, or the one named exactly, is picked; text on no list is asked as typed. */
    function enterQuestion(part) {
        const list = state.answers[state.mode].list;
        if (!list?.entry?.ok) return;
        const item = questionsOf(list).find(other => other.state === 'open' && other.part === part);
        const typed = askingFor(list).typed.trim();
        if (!item || !typed) return;
        const values = matchingValues(item.choice, typed);
        const named = values.find(value => [value.value, value.label].some(text => R.fold(text) === R.fold(typed)));
        const value = values.length === 1 ? values[0] : named;
        if (value) narrow(part, value.value, { focus: true });
        else if (!values.length) askAsTyped(part, { focus: true });
    }

    /** The labels' language changed: the list on screen is asked again in it — its values, and where its questions stand, stay the same. */
    function relabel(language) {
        state.language = language;
        const list = state.answers[state.mode].list;
        if (!list || list.pending || !list.entry) return;
        if (list.source === 'units') { if (state.steps?.number) loadStep('unit'); return; }
        if (list.body) search(state.mode, list.body, { asking: list.asking, stay: true });
    }

    /**
     * A question answered, or an answer taken back: the same question again with it, as the
     * contract says. An answer is added to what was sent — the figure beside it counted the
     * properties shown, found with all of that — and replaces only its own part; a part the address
     * said that the properties counted do not carry, and only some of them record, goes with it: a
     * search ranks, and it would take some of them away. When the address had said that very value
     * — as written, or as the page reads it (`readAs`) — what it said of the parts still asked is
     * what keeps the properties apart, and goes; and what would still be the question already asked
     * is not sent again. An answer that comes back as it was — a spelling only the service reads —
     * is said the same way. An answer taken back takes what was said under it: a door belongs to
     * its floor. `focus` goes on to the next question's field — or, with
     * none left, to the first property, or to the answer to change — for an answer given from the
     * keyboard; the next question is brought into view either way.
     */
    function narrow(part, value, { focus = false } = {}) {
        const list = state.answers[state.mode].list;
        if (!list || !list.entry || !UNIT_PARTS[part]) return;
        const kept = askingFor(list);
        const drop = value ? [] : [part, ...PART_ORDER.slice(PART_ORDER.indexOf(part) + 1)];
        const settle = () => {
            kept.typed = '';
            kept.same = '';
            kept.wanted = value ? '' : part;
            [part, ...drop].forEach(name => delete kept.skipped[name]);
        };
        const after = () => {
            const home = questionsHome(list);
            const open = home?.querySelector('[data-questions] .cad-q.is-open');
            // a no-op when it is in sight; the form's panel scrolls by itself on a wide screen, the page on a narrow one
            open?.scrollIntoView({ block: 'nearest' });
            if (focus) (open?.querySelector('[data-q-input]') || $('#cad-answer [data-candidate]') || home?.querySelector('[data-unnarrow]'))?.focus({ preventScroll: true });
        };
        if (list.source === 'units') {
            const s = state.steps;
            if (!s) return;
            settle();
            drop.forEach(name => delete s.unitFilters[name]);
            if (value) s.unitFilters[part] = value;
            loadStep('unit').then(after);
            return;
        }
        if (!list.body?.address) return;
        const body = JSON.parse(JSON.stringify(list.body));
        const rows = rowsOf(list);
        const offered = listOf(list.entry.data?.choices).map(choice => choice.part);
        const partOf = (row, name) => listOf(row.address?.unit).find(item => item.part === name);
        // a floor written with its door («1 C», «bajo C») is read apart only while no door is sent: with one,
        // the floor goes back as the rows carry it — when the text names that floor, or no floor is left to ask
        const written = R.fold(body.address.floor || '').split(/[^0-9a-z]+/).filter(Boolean);
        const shared = part === 'door' && value && written.length > 1 ? sharedBy(rows, 'floor') : null;
        const floor = shared && (written.some(word => readAs('floor', word) === readAs('floor', shared.value)) || !offered.includes('floor')) ? shared : null;
        if (floor) body.address.floor = floor.value;
        // a floor answered over such a text would lose the door read from it: the one the rows share goes with it
        const door = part === 'floor' && value && written.length > 1 && !body.address.door && !offered.includes('door') ? sharedBy(rows, 'door') : null;
        if (door) body.address.door = door.value;
        if (value) {
            // a search ranks: a property silent on a part beats one that carries another value of it. So a part
            // the address said, that no property with this answer carries and only some of them record, goes
            const picked = rows.filter(row => partOf(row, part)?.value === value);
            const said = PART_ORDER.filter(name => name !== part && body.address[name]);
            const fits = (name, item) => (name === 'floor' && written.length > 1 ? [body.address.floor, ...written] : [body.address[name]])
                .some(word => [item.value, item.label].some(text => R.fold(text) === R.fold(word)) || readAs(name, word) === readAs(name, item.value));
            // properties with this answer that record as many of the parts sent, and fit as many, weigh the same: the search
            // keeps them together, and taking a part out is what would part them. Not reckoned for an answer the address had
            // given already — it adds nothing — nor over a floor written with its door, read another way afterwards
            const weight = (row) => said.reduce(([had, fit], name) => { const item = partOf(row, name); return [had + (item ? 1 : 0), fit + (item && fits(name, item) ? 1 : 0)]; }, [0, 0]).join();
            const fresh = !(list.body.address[part] && readAs(part, list.body.address[part]) === readAs(part, value));
            const level = fresh && written.length < 2 && new Set(picked.map(weight)).size < 2;
            said.forEach(name => {
                const items = picked.map(row => partOf(row, name));
                const carried = level || items.some(item => item && fits(name, item));
                if (!carried && items.some(Boolean) && !items.every(Boolean)) drop.push(name);
            });
        }
        drop.forEach(name => delete body.address[name]);
        // a value the address had written its own way («2º» for 2, «izda» for left) is the same answer: its text stays
        const wrote = list.body.address[part];
        if (value) body.address[part] = wrote && readAs(part, wrote) === readAs(part, value) ? wrote : value;
        const same = () => JSON.stringify(body) === JSON.stringify(list.body);
        if (value && same()) offered.filter(name => name !== part && body.address[name]).forEach(name => { delete body.address[name]; drop.push(name); });
        if (same()) {
            // the address already says it: the question on screen is this one's answer, and is not asked twice
            kept.typed = '';
            kept.same = part;
            redrawQuestions(questionsHome(list)?.querySelector('[data-questions]'));
            after(); // the button pressed was redrawn: a keyboard goes back to the question's field
            return;
        }
        settle();
        const form = $('#cad-panel-address');
        [part, ...drop, ...(floor ? ['floor'] : []), ...(door ? ['door'] : [])].forEach(name => { if (form.elements[name]) form.elements[name].value = body.address[name] || ''; });
        if (value && MORE_FIELDS.includes(part)) $('#cad-address-more').open = true;
        // an answer that comes back as it was told nothing apart — a spelling only the service reads («iz» for left), a value no property carries
        const told = (data) => JSON.stringify([data?.match, data?.total, listOf(data?.candidates).map(row => row.cadastral_reference), data?.choices]);
        const before = told(list.entry.data);
        search(state.mode, body, { asking: kept, stay: true }).then(() => {
            const now = state.answers[state.mode].list;
            if (value && now?.body === body && now.entry?.ok && told(now.entry.data) === before) {
                kept.same = `${part}:asked`;
                redrawQuestions(questionsHome(now)?.querySelector('[data-questions]'));
            }
            after();
        });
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
                return `<li><code class="cad-tech">${esc(where || 'request')}</code><span>${esc(String(item.msg || item.type || '').replace(/^Value error, /, ''))}</span></li>`;
            }).join('');
            return `<div class="cad-problem is-warn">
                <div class="cad-problem-head">${icon('fa-solid fa-triangle-exclamation')}<b>${title || 'The request was not valid'}</b><span class="cad-problem-code cad-tech">${entry.status}</span></div>
                <ul class="cad-problem-list">${rows}</ul>
                <div class="cad-problem-foot cad-tech">${requestIdChip(entry, { quiet: true })}</div>
            </div>`;
        }
        const code = typeof detail === 'string' ? detail : JSON.stringify(detail ?? null);
        const [head, subject] = code.split('@');
        const explain = REFUSALS[head] ? REFUSALS[head](subject) : 'The service refused the request.';
        const tone = entry.status >= 500 && entry.status !== 503 ? 'is-bad' : 'is-warn';
        const capability = head === 'insufficient_capabilities'
            ? `<a class="cad-cap-action" href="${CAPABILITIES_DOCS}" target="_blank" rel="noopener"><span>Request Cadastre</span><code class="cad-tech">${esc(subject || 'product:cadastre')}</code>${ext}</a>` : '';
        return `<div class="cad-problem ${tone}">
            <div class="cad-problem-head">${icon(entry.status === 503 ? 'fa-solid fa-hourglass-half' : 'fa-solid fa-circle-exclamation')}<b>${title || 'Refused'}</b><span class="cad-problem-code cad-tech">${entry.status}</span></div>
            <p>${esc(explain)}</p>
            ${capability}
            <div class="cad-problem-foot cad-tech"><code class="cad-detail">${esc(code)}</code>${requestIdChip(entry, { quiet: true })}</div>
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

    const appName = (cfg) => String(cfg?.name || cfg?.appName || 'Application').replace(/^\[(PRO|DEV|CSM)\]\s*/i, '');

    function environmentTag() {
        const env = appEnvironment();
        return env === 'sandbox' ? '<span class="rk-tag is-ok">Sandbox application</span>'
            : env === 'production' ? '<span class="rk-tag is-warn">Production application</span>'
            : '<span class="rk-tag is-quiet" title="The showcase does not know which: the Cadastre API answers an application as it is, and never says">Sandbox or production: not known here</span>';
    }

    function reachTag() {
        const reach = state.reach;
        if (reach.status === 'checking') return `<span class="cad-reach is-idle">${icon('fa-solid fa-circle-notch fa-spin')} Asking…</span>`;
        if (reach.status === 'ok') return '<span class="cad-reach is-ok"><i></i>Answering</span>';
        if (reach.status === 'refused') return `<span class="cad-reach is-warn"><i></i>Refused the secret (${esc(reach.entry?.data?.detail || reach.entry?.status)})</span>`;
        if (reach.status === 'down') return '<span class="cad-reach is-bad"><i></i>Unreachable</span>';
        return '<span class="cad-reach is-idle"><i></i>Not asked yet</span>';
    }

    /** A cadastre's territory in a word or two: the province it keeps, or the rest of the market for the one that keeps every other. */
    const territoryOf = (row) => (listOf(row.region_codes).length ? row.territory : `Rest of ${String(row.territory || '').split(/,| except/)[0].trim() || 'the market'}`);

    /** Who asks and whether the service answers, as a chip in the title bar: a click away from the connection. */
    function renderStatusChip() {
        const chip = $('#cad-status-chip');
        if (!chip) return;
        if (!hasApplication()) { chip.hidden = true; chip.innerHTML = ''; return; }
        const env = appEnvironment();
        const kind = env === 'sandbox' ? 'Sandbox application' : env === 'production' ? 'Production application' : 'Application';
        const [tone, word] = !state.base.url ? ['is-bad', 'No service URL']
            : state.reach.status === 'refused' ? ['is-warn', 'Secret refused']
            : state.reach.status === 'down' ? ['is-bad', 'Cannot connect']
            : lacksGrant() ? ['is-warn', 'No Cadastre capability']
            : state.reach.status === 'ok' ? ['is-ok', 'Answering']
            : ['is-idle', 'Asking…'];
        chip.hidden = false;
        chip.className = `cad-status-chip ${tone}`;
        chip.title = state.reach.status === 'down' ? `${appName(config())} — no answer from ${state.base.url}: see the connection` : `${appName(config())} — see the connection`;
        chip.innerHTML = `<i></i><span>${kind}</span><b>${word}</b>`;
    }

    /** What the page knows about the connection changed: said once, for the hero's field (js/cadastre-quick.js). */
    let reachTold = '';
    function tellReach() {
        const now = JSON.stringify([hasApplication(), state.base?.url || '', state.reach.status, !!state.coverage?.ok, lacksGrant()]);
        if (now === reachTold) return;
        reachTold = now;
        document.dispatchEvent(new CustomEvent('cadastre:reach', { detail: { status: state.reach.status } }));
    }

    /**
     * The first thing after the pitch, in plain words: what answers this page — the sandbox's
     * invented building, or the real cadastres live today, by their territory. Without an
     * application it is the one thing to do first; when the service does not answer it says so and
     * points at the connection. When the showcase cannot tell which the application is, it asks —
     * only the person knows. The sources and the licences are further down, a link away.
     */
    function renderLead() {
        renderStatusChip();
        tellReach();
        const box = $('#cad-lead');
        if (!hasApplication()) {
            box.innerHTML = `<div class="cad-card cad-empty-env">
                <div class="cad-empty-env-icon">${icon('fa-solid fa-key')}</div>
                <div><b>Choose an application first</b><p>This page calls the Cadastre API with an application's secret. Add an environment with the cog in the bar: a sandbox application is the one to try with — it is answered from an invented building.</p></div>
                <button type="button" class="cad-btn is-primary" data-environments>${icon('fa-solid fa-gear')} Environments</button>
            </div>`;
            return;
        }
        renderExamples();
        if (!state.base.url || state.reach.status === 'down' || state.reach.status === 'refused') {
            const why = explain(state.reach.entry);
            const [head, text] = !state.base.url
                ? ['No Cadastre API is known for this environment.', 'Type its URL in the connection: nothing on this page can be looked up without one.']
                : state.reach.status === 'down'
                    ? ['This page cannot connect to the Cadastre API.', `The browser could not reach <code>${esc(state.base.url)}</code>${why?.reason ? ` (${esc(why.reason)})` : ''}. Nothing on this page can be looked up until it answers: this is the connection, not the cadastre's data.`]
                    : ['The Cadastre API refused this application.', `${esc(why?.text || 'The service refused the request.')}${why?.status ? ` <code>${esc(`${why.status}${why.code ? ` · ${why.code}` : ''}`)}</code>` : ''} Nothing on this page can be looked up until it accepts it.`];
            box.innerHTML = `<div class="cad-lead-line is-alert" role="alert">${icon('fa-solid fa-plug-circle-xmark')}<div>
                <p><b>${head}</b> ${text}</p>
                <div class="cad-lead-links">${state.base.url ? `<button type="button" class="cad-link-btn is-alert" data-recheck>${icon('fa-solid fa-rotate-right')} Check again</button>` : ''}<a class="cad-link-btn is-alert" href="#cad-connection">Check the connection ${icon('fa-solid fa-arrow-down')}</a></div>
            </div></div>`;
            return;
        }
        if (lacksGrant()) {
            box.innerHTML = `<div class="cad-lead-line is-alert" role="alert">${icon('fa-solid fa-lock')}<div>
                <p><b>This production application does not hold Cadastre.</b> The Cadastre API refuses every search and every read of a production application until <code>${CAPABILITY}</code> is granted to it for production<span class="cad-tech"> (<code>403 insufficient_capabilities@${CAPABILITY}</code>)</span>: nothing on this page will answer with it — only the coverage does. A sandbox application is never refused: choose one to try everything, on an invented building.</p>
                <div class="cad-lead-links"><a class="cad-cap-action" href="${CAPABILITIES_DOCS}" target="_blank" rel="noopener"><span>Request Cadastre</span><code class="cad-tech">${CAPABILITY}</code>${ext}</a><button type="button" class="cad-link-btn is-alert" data-environments>${icon('fa-solid fa-gear')} Choose another application</button><button type="button" class="cad-link-btn is-alert" data-recheck>${icon('fa-solid fa-rotate-right')} Check again</button></div>
            </div></div>`;
            return;
        }
        const env = appEnvironment();
        const real = isProduction();
        const rows = state.coverage?.ok ? listOf(state.coverage.data?.cadastres) : null;
        const live = rows ? rows.filter(row => row.status === 'live') : [];
        const pills = rows ? [...live, ...rows.filter(row => row.status !== 'live')].map(row => `<span class="cad-cov-pill is-plain ${row.status === 'live' ? 'is-live' : ''}" title="${esc(row.authority)}${row.data_as_of ? ` — data as of ${esc(row.data_as_of)}` : ''}"><i></i>${esc(territoryOf(row))}<em>${row.status === 'live' ? 'live' : 'planned'}</em></span>`).join('') : '';
        const other = (to, label) => `<button type="button" class="cad-inline-link" data-examples-set="${to}">${label}</button>`;
        const asked = knownEnvironment() ? '' : '<b>Is your application sandbox or production?</b> The API answers each as it is, and never says which. ';
        const text = !real
            ? `${asked}<b>Sandbox data.</b> A sandbox application is answered from an invented street: <b>${esc(SANDBOX.label)}</b>, with eight properties — six homes on two staircases, a shop and a garage —; number 9 next door, a plain block; and across the street number 4, a row of four houses its cadastre keeps as one building. Nobody lives there: <em>adibide</em> is Basque for “example”. A production application gets the same answers from the real cadastres.`
            : rows && !live.length
                ? `${asked}<b>No cadastre is live here yet.</b> A production application is told so on every search, and your form lets the person type the data. To see every answer today, use a sandbox application.`
                : `${asked}<b>Real data.</b> A production application is answered from the official cadastres that are live today. The examples on this page are public buildings — never a home.`;
        const swap = knownEnvironment() ? ''
            : real ? other('sandbox', 'Mine is a sandbox application') : other('production', 'Mine is a production application');
        box.innerHTML = `<div class="cad-lead-line">${icon(real ? 'fa-solid fa-landmark' : 'fa-solid fa-flask')}<div>
                <p>${text} ${swap}</p>
                ${pills ? `<div class="cad-cov-pills"><span class="cad-lead-label">${real ? 'Today' : 'The real cadastres today'}</span>${pills}</div>` : ''}
                <div class="cad-lead-links"><a class="cad-link-btn" href="#cad-coverage">Sources and licences ${icon('fa-solid fa-arrow-down')}</a>${docLink('authentication#sandbox-and-production', 'Sandbox and production')}</div>
            </div></div>`;
    }

    /** Under the hood: the application, the service's URL — changeable off production — and whether it answers. */
    function renderConnection() {
        const box = $('#cad-connection');
        renderLead();
        if (!hasApplication()) { box.innerHTML = ''; box.classList.add('hidden'); return; }
        box.classList.remove('hidden');
        const host = state.base;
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
            <div class="cad-card-head">
                <div><span class="cad-eyebrow">${icon('fa-solid fa-plug')} Connection</span><h2>Who asks, and which service answers</h2>
                <p class="cad-card-sub">One header authenticates every call: <code>X-APP-SECRET</code>, the application's secret. It stays in this browser and is never shown — a request on screen carries <code>${esc(SECRET)}</code>.</p></div>
                <div class="cad-card-head-actions">${docLink('authentication', 'Authentication')}</div>
            </div>
            <div class="cad-connection-row">
                <div class="cad-connection-app">
                    <span class="cad-eyebrow">${icon('fa-solid fa-key')} Application</span>
                    <b>${esc(appName(config()))}</b>
                    <div class="cad-tags">${environmentTag()}</div>
                </div>
                <div class="cad-connection-host">
                    <span class="cad-eyebrow">${icon('fa-solid fa-server')} Cadastre API</span>
                    <form class="cad-host-form" id="cad-host-form">
                        <input name="host" value="${esc(host.url)}" placeholder="https://cadastre.example" ${fixed ? 'readonly' : ''} spellcheck="false" autocomplete="off" aria-label="The Cadastre API's base URL">
                        ${fixed ? `<span class="cad-host-lock" title="Fixed for production">${icon('fa-solid fa-lock')}</span>` : '<button type="submit" class="cad-btn is-small">Use</button>'}
                        ${!fixed && host.source === 'kept' ? `<button type="button" class="cad-btn is-small is-quiet" data-host-reset title="Back to ${esc(host.suggested?.url || 'the suggestion')}">Reset</button>` : ''}
                    </form>
                    <small>${hostNote}</small>
                </div>
                <div class="cad-connection-reach">
                    <span class="cad-eyebrow">${icon('fa-solid fa-signal')} Status</span>
                    ${reachTag()}
                    <button type="button" class="cad-link-btn" data-recheck>${icon('fa-solid fa-rotate-right')} Check again</button>
                </div>
            </div>
            ${hidden}`;
    }

    // ---------------------------------------------------------------- the coverage

    let coverageAsked = 0;
    async function loadCoverage() {
        const ticket = ++coverageAsked;
        loadGrant();
        if (!hasApplication() || !state.base.url) {
            state.reach = { status: 'idle', entry: null };
            renderConnection();
            renderCoverage();
            return;
        }
        state.reach = { status: 'checking', entry: null };
        renderConnection();
        const entry = await call('GET', '/coverage', { kind: 'coverage', label: 'Read the coverage' });
        if (ticket !== coverageAsked) return; // a later check — another host, another application — won
        state.coverage = entry;
        state.reach = {
            status: entry.ok ? 'ok' : entry.network ? 'down' : entry.status === 401 || entry.status === 403 ? 'refused' : 'ok',
            entry,
        };
        if (entry.ok) fillCadastreSelect(listOf(entry.data?.cadastres));
        renderConnection();
        renderCoverage();
        // the provinces that answer today are read off the coverage: the first step and the address form's list
        if (!state.regionsEntry) fillRegionList(quickRegions(), { partial: true });
        if (state.steps && !state.steps.region && state.steps.start === 'region') renderStepOptions('region');
        // the open step's hint follows what the coverage says now: taken back where its cadastre is not live, drawn where it is and was not
        const open = state.steps && stepPlan().find(step => step.open)?.key;
        const options = open && $('#cad-steps .cad-typeahead') && $(`[data-step-options="${open}"]`);
        if (options) {
            const drawn = $(`[data-step-hint="${open}"]`);
            if (!stepHint(open)) drawn?.remove();
            else if (!drawn) options.insertAdjacentHTML('beforebegin', hintButton(open));
        }
        const postal = $('[data-postal-form] input');
        if (postal) postal.placeholder = stepHint('postal')?.value || STEP_TEXT.postal.placeholder;
    }

    const listOf = (value) => (Array.isArray(value) ? value : []);

    function renderCoverage() {
        const box = $('#cad-coverage');
        const entry = state.coverage;
        if (!hasApplication() || !state.base.url) { box.innerHTML = ''; box.classList.add('hidden'); return; }
        box.classList.remove('hidden');
        const head = (extra = '') => `<div class="cad-card-head">
            <div><span class="cad-eyebrow">${icon('fa-solid fa-map')} Coverage</span><h2>Where it answers, and from which official source</h2></div>
            <div class="cad-card-head-actions">${extra}${docLink('coverage', 'Coverage &amp; sources')}<button type="button" class="cad-btn is-small is-quiet" data-coverage-refresh>${icon('fa-solid fa-rotate-right')} Refresh</button></div>
        </div>`;
        if (!entry || entry.pending) { box.innerHTML = `${head()}<p class="cad-muted">${icon('fa-solid fa-circle-notch fa-spin')} Asking the service…</p>`; return; }
        if (!entry.ok) { box.innerHTML = `${head()}${problem(entry, { title: 'The coverage could not be read' })}`; return; }
        const rows = listOf(entry.data?.cadastres);
        const live = rows.filter(row => row.status === 'live').length;
        const table = rows.map(row => `<tr>
            <td>${flag(row.market)} <b>${esc(territoryOf(row))}</b><small>${esc(row.authority)}</small></td>
            <td class="cad-tech"><code>${esc(row.cadastre)}</code></td>
            <td class="cad-tech">${row.region_codes && row.region_codes.length ? row.region_codes.map(code => `<span class="cad-code">${esc(code)}</span>`).join(' ') : '<span class="cad-muted">every other</span>'}</td>
            <td><span class="rk-tag ${row.status === 'live' ? 'is-ok' : 'is-quiet'}">${esc(row.status)}</span></td>
            <td>${row.data_as_of ? R.day(row.data_as_of) : '<span class="cad-muted">—</span>'}</td>
            <td><b class="cad-licence">${esc(row.licence)}</b><small>${esc(row.attribution)}</small></td>
        </tr>`).join('');
        box.innerHTML = `${head(`<span class="cad-tech">${requestIdChip(entry, { quiet: true })}</span>`)}
            <div class="cad-cov-summary">
                <p><b>${live} of ${rows.length}</b> cadastres live. A production application is answered only where its cadastre is live — elsewhere it is told the cadastre is not loaded yet<span class="cad-tech"> (<code>503 cadastre_unavailable</code>)</span>, and your form lets the person type the data. A sandbox application is answered from the sandbox building, whatever this says.</p>
            </div>
            <div class="cad-table-wrap">
                <table class="cad-table"><thead><tr><th>Territory · authority</th><th class="cad-tech">Cadastre</th><th class="cad-tech">Regions</th><th>Status</th><th>Data as of</th><th>Licence · attribution</th></tr></thead><tbody>${table}</tbody></table>
            </div>`;
    }

    /** The cadastres a reference may be asked of: by their territory once the coverage has named them, by their id until then. */
    function fillCadastreSelect(rows) {
        const select = $('#cad-reference-cadastre');
        const chosen = select.value;
        const list = rows && rows.length ? rows.map(row => [row.cadastre, `${territoryOf(row)} — ${row.cadastre}`]) : CADASTRES.map(code => [code, code]);
        select.innerHTML = `<option value="">Every cadastre of the market</option>${list.map(([code, name]) => `<option value="${esc(code)}">${esc(name)}</option>`).join('')}`;
        select.value = list.some(([code]) => code === chosen) ? chosen : '';
    }

    // ---------------------------------------------------------------- the ways in

    function setMode(mode) {
        state.mode = mode;
        $$('.cad-mode').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.mode === mode)));
        $$('.cad-panel').forEach(panel => panel.classList.toggle('hidden', panel.dataset.panel !== mode));
        if (mode === 'steps') startSteps();
        renderAnswer();
    }

    /** The workbench, back in view: for an example started from further down the page. */
    function revealWorkbench() {
        const head = $('#cad-ask-title');
        if (head && head.getBoundingClientRect().top < 0) $('.cad-workbench').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // 3 — the address as written

    /** The fields of the address form that sit under «More fields»: the other ways the API takes a part. */
    const MORE_FIELDS = ['municipality_code', 'street_type', 'street_id', 'block', 'entrance', 'staircase', 'house', 'limit'];

    /**
     * The form as the request's `address`: every part that is filled, as a record holds them — the
     * API takes the postal code, the town and the province together, and says so when they
     * contradict each other. Only the street is one or the other: our `street_id` exactly when it
     * is given, otherwise its name however written (its type inside the name, in its own field, or
     * nowhere).
     */
    function addressBody(form) {
        const value = (name) => (form.elements[name] ? form.elements[name].value.trim() : '');
        const street = value('street_id') ? ['street_id'] : ['street_type', 'street_name'];
        const address = {};
        ['municipality_code', 'region_code', 'municipality_name', 'postal_code', ...street, 'number', ...Object.keys(UNIT_PARTS)].forEach(name => {
            if (value(name)) address[name] = value(name);
        });
        const body = { market: MARKET, address };
        if (value('limit')) body.limit = Number(value('limit'));
        return body;
    }

    /** A province in the form's list — added on its own when the list has not arrived yet. */
    function setRegion(select, code) {
        if (code && ![...select.options].some(option => option.value === code)) select.add(new Option(code, code));
        select.value = code || '';
    }

    function fillAddress(fields) {
        const form = $('#cad-panel-address');
        form.reset();
        Object.entries(fields).forEach(([name, value]) => {
            if (name === 'region_code') setRegion(form.elements.region_code, value);
            else if (form.elements[name]) form.elements[name].value = value;
        });
        $('#cad-address-more').open = MORE_FIELDS.some(name => fields[name]);
    }

    /**
     * The regions (in Spain, the provinces): the INE's list, the same for every application, asked
     * for once — the first step of the guided path and the address form's list are the same answer.
     */
    let regionsAsked = null;
    /** The option of the address form's short list that asks for the whole one. */
    const ALL_REGIONS = '__all__';
    function ensureRegions() {
        if (state.regionsEntry) return Promise.resolve(state.regionsEntry);
        if (!hasApplication() || !state.base.url) return Promise.resolve(null);
        if (!regionsAsked) {
            regionsAsked = call('GET', '/addresses/regions', { query: { market: MARKET }, kind: 'step:regions', label: 'Province options' }).then(entry => {
                regionsAsked = null;
                if (entry.ok) { state.regionsEntry = entry; fillRegionList(listOf(entry.data?.options)); }
                return entry;
            });
        }
        return regionsAsked;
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
        if (fields.cadastre) $('#cad-reference-more').open = true;
    }

    /** What an example answers, as its tag says it: the match, or the refusal's status. */
    const GETS = {
        building: ['is-info', 'a building'], unit: ['is-ok', 'a unit'], reference: ['is-ok', 'found'],
        'number-nearby': ['is-warn', 'nearby numbers'], none: ['is-quiet', 'empty list'], 422: ['is-warn', '422'], 503: ['is-warn', '503'],
    };
    const gets = (example) => { const [tone, text] = GETS[example.gets] || ['is-quiet', example.gets]; return `<span class="cad-gets ${tone}">${esc(text)}</span>`; };

    /**
     * The examples of each way in — what a first visit clicks — and, apart, the edge cases: the
     * empty lists and the refusals, under «Under the hood». An example's number is its place in its
     * own list, whichever of the two it is drawn in.
     */
    function renderExamples() {
        const real = isProduction();
        const walkNote = $('#cad-walk-note');
        if (walkNote) walkNote.textContent = `Fills it in with ${WALKS[real ? 'production' : 'sandbox'].label}, one field at a time.`;
        // each keeps its place in the whole list: that is what a click names
        const addresses = addressExamples().map((example, i) => ({ example, i })).filter(({ example }) => exampleFits(example));
        const references = referenceExamples().map((example, i) => ({ example, i })).filter(({ example }) => exampleFits(example));
        $('#cad-address-examples').innerHTML = `<span class="cad-examples-label">${icon(real ? 'fa-solid fa-landmark' : 'fa-solid fa-flask')} ${real ? 'Records to try — public buildings, as a system might hold their address' : 'Records to try — the sandbox building, as a system might hold its address'}</span>
            <div class="cad-records">${addresses.filter(({ example }) => !example.edge).map(({ example, i }) => `
                <button type="button" class="cad-record" data-example-address="${i}" title="Splits it into the form's fields and searches">
                    <span class="cad-record-line">${esc(example.line)}</span>
                    <span class="cad-record-hint">${example.what ? `<b>${esc(example.what)}</b> · ` : ''}${esc(example.hint)}</span>
                    ${icon('fa-solid fa-arrow-right')}
                </button>`).join('')}</div>`;
        $('#cad-reference-examples').innerHTML = `<span class="cad-examples-label">${icon(real ? 'fa-solid fa-landmark' : 'fa-solid fa-flask')} ${real ? 'Try one — public buildings' : 'Try one — the sandbox building'}</span>${references.filter(({ example }) => !example.edge).map(({ example, i }) => `
            <button type="button" class="cad-example" data-example-reference="${i}" title="Fills the form and searches">
                ${example.use ? icon(useOf(example.use).icon) : ''}<b class="is-mono">${esc(example.title)}</b>${example.hint ? `<small>${esc(example.hint)}</small>` : ''}
            </button>`).join('')}`;
        const edge = (kind, { example, i }) => `<button type="button" class="cad-edge" data-example-${kind}="${i}" title="Runs it above, in its own tab">
                ${gets(example)}<span class="cad-edge-text"><b${kind === 'reference' ? ' class="is-mono"' : ''}>${esc(example.line || example.title)}</b><small>${esc(example.hint)}</small></span>${icon('fa-solid fa-arrow-up')}
            </button>`;
        const edges = [...addresses.filter(({ example }) => example.edge).map(item => edge('address', item)), ...references.filter(({ example }) => example.edge).map(item => edge('reference', item))];
        const box = $('#cad-edges');
        box.classList.toggle('hidden', !hasApplication());
        box.innerHTML = `<div class="cad-card-head">
                <div><span class="cad-eyebrow">${icon('fa-solid fa-vial')} Edge cases</span><h2>When the API says no</h2>
                <p class="cad-card-sub">The answers an integration must expect, each worth meeting once. An empty list is an answer, not an error; a refusal says why in a code that never changes — what your code branches on. Each of these runs above, in its own tab.</p></div>
                <div class="cad-card-head-actions">${docLink('finding-a-property#when-the-cadastre-is-not-answered', 'When the cadastre is not answered')}</div>
            </div>
            <div class="cad-edge-list">${edges.join('')}</div>`;
    }

    let searchRun = 0;
    async function search(mode, body, { asking = null, stay = false } = {}) {
        const answer = state.answers[mode];
        // the same question again while it is in flight (a double-click): the one in flight answers both
        if (answer.list?.pending && JSON.stringify(answer.list.body) === JSON.stringify(body)) return;
        const run = ++searchRun;
        answer.list = { source: 'search', pending: true, body, run, asking };
        answer.property = null;
        renderAnswer();
        const entry = await call('POST', '/properties/search', { body, kind: 'search', label: mode === 'reference' ? 'Search by reference' : 'Search by address' });
        if (state.answers[mode] !== answer || answer.list?.run !== run) return; // a later search, or another application, won
        answer.list = { source: 'search', entry, body, asking };
        renderAnswer();
        // an answer to a question that leaves another one open keeps the person at it: `narrow` brings it into view
        if (!(stay && entry.ok && listOf(entry.data?.candidates).length && listOf(entry.data?.choices).length)) revealAnswer();
        // a reference names one property: nothing to choose, so it is read at once (an address match is confirmed by a click)
        if (mode === 'reference' && state.mode === 'reference' && entry.ok && entry.data?.match === 'reference' && listOf(entry.data?.candidates).length === 1) choose(0);
    }

    // 1 — step by step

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
            /** The unit step's questions answered so far, sent as its filters (`staircase=2`). */
            unitFilters: {},
            /** Where those questions stand: what was skipped, what is typed (`freshAsking`). */
            unitAsking: freshAsking(),
            /** The unit lists this path was already answered, by what was asked: an answer taken back costs no call. */
            unitLists: {},
            /** A province that does not answer today, asked about all the same (with the API details). */
            askAnyway: false,
            /** What each list on screen was asked with: the same question is not sent twice. */
            asked: {},
            /** The whole list of provinces, when it could not be read: said beside the ones that answer. */
            regionsProblem: null,
            /** The street's numbers when they all came in one answer: what is typed then filters them here, with no call. */
            numbersAll: null,
            /** A name's whole list — every town of the province, every street of the town — when one answer held it: too few letters to ask with then filter it here. */
            whole: {},
            /** How many times each step's place changed under it (`resetAfter`): a whole list asked before that is another place's. */
            placed: {},
            // the provinces are one list for everyone: asked for once, wherever it was first needed
            answers: state.regionsEntry ? { regions: state.regionsEntry } : {},
            pending: {},
        };
    }

    /**
     * The path opens without a call: the provinces that answer today are read off the coverage the
     * page already has, and every other list waits for what the person types.
     */
    function startSteps() {
        if (!hasApplication() || !state.base.url) return;
        if (!state.steps) state.steps = freshSteps(document.querySelector('input[name="steps_start"]:checked')?.value || 'region');
        renderSteps();
    }

    /** The steps of the path chosen, each with what it is, what was picked and whether it is open. */
    function stepPlan() {
        const s = state.steps;
        const plan = s.start === 'region'
            ? ['region', 'municipality', 'street', 'number', 'unit']
            : ['postal', 'street', 'number', 'unit'];
        const picked = {
            region: s.region && s.region.name,
            postal: s.postal && `${s.postal}${s.municipality ? ` · ${s.municipality.name}` : ''}`,
            municipality: s.municipality && s.municipality.name,
            street: s.street && s.street.label,
            number: s.number && s.number.number,
            unit: null,
        };
        const firstOpen = plan.find(key => !picked[key]);
        return plan.map((key, index) => ({ key, index, picked: picked[key], open: key === firstOpen }));
    }

    /** Each step in the page's words; `endpoint` is what answers it, shown with the API details. */
    const STEP_TEXT = {
        region: { title: 'Province', icon: 'fa-solid fa-map', placeholder: 'Type the province', endpoint: 'GET /addresses/regions' },
        postal: { title: 'Postal code', icon: 'fa-solid fa-envelope', placeholder: 'Five digits', endpoint: 'GET /addresses/municipalities?postal_code=…' },
        municipality: { title: 'Town or city', icon: 'fa-solid fa-city', placeholder: 'Start typing its name, in either language', endpoint: 'GET /addresses/municipalities' },
        street: {
            title: 'Street', icon: 'fa-solid fa-road', placeholder: 'Start typing its name', endpoint: 'GET /addresses/streets',
            sub: 'A word of its name is what finds it. The kind of street — calle, avenida, kalea — is not needed, and alone it finds nothing: it comes with the street you pick, as the cadastre records it.',
            // `starts_with` reads every word of the official name, the kind included
            subStartsWith: 'The start of any word of its name finds it. The kind of street — calle, avenida, kalea — is not needed: it comes with the street you pick, as the cadastre records it.',
        },
        number: { title: 'Number', icon: 'fa-solid fa-hashtag', placeholder: 'Type the number', endpoint: 'GET /addresses/numbers' },
        unit: { title: 'Staircase, floor, door', icon: 'fa-solid fa-door-open', endpoint: 'GET /addresses/units' },
    };
    /**
     * The fewest letters a name's list is asked with: every list is a counted call, and the first
     * twenty names of a city in alphabetical order help nobody. Enter asks at any length.
     */
    const MIN_LETTERS = { municipality: 2, street: 3 };
    /**
     * How many names a list asked with nothing typed may bring: the most one answer holds. Nothing
     * typed is a question too — every town of the province, every street of the town, and how many
     * there are — and the person asks it (`allLink`): the page never does on its own.
     */
    const WHOLE_LIST = 200;
    /**
     * The kinds of street a person types before a name — the common ones, folded — and the words
     * that link them to it. The service never matches on a street's kind, so one alone finds
     * nothing: said in those words when a list comes back empty, never instead of asking (a
     * street can be NAMED «Plaza»).
     */
    const STREET_KINDS = ['calle', 'avenida', 'avda', 'plaza', 'pza', 'paseo', 'camino', 'carretera', 'ctra', 'travesia', 'ronda', 'kalea', 'kale',
        'etorbidea', 'enparantza', 'pasealekua', 'bidea', 'carrer', 'avinguda', 'rua', 'barrio', 'auzoa', 'urbanizacion', 'poligono'];
    const LINK_WORDS = ['de', 'del', 'la', 'las', 'el', 'los'];
    /** What was typed, when it is only a kind of street: whole (`calle`, `calle de la`) or the start of one (`ave`). */
    function kindTyped(text) {
        const words = R.fold(text).split(/[\s/.,]+/).filter(word => word && !LINK_WORDS.includes(word));
        if (words.length !== 1) return null;
        if (STREET_KINDS.includes(words[0])) return { kind: words[0], whole: true };
        const kind = words[0].length >= 3 && STREET_KINDS.find(name => name.startsWith(words[0]));
        return kind ? { kind, whole: false } : null;
    }
    const canAsk = (key) => !MIN_LETTERS[key] || (state.steps.typed[key] || '').trim().length >= MIN_LETTERS[key];
    /** How a loose match is said in plain words (`matched_by`); an exact one or the start of a word needs no saying. */
    const MATCHED_BY = { alias: 'its other name', sound: 'sounds like it', typo: 'close spelling' };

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
                    <div class="cad-step-title"><b>${text.title}</b>${step.picked ? `<span>${esc(step.picked)}</span>` : ''}<code class="cad-tech">${esc(text.endpoint)}</code></div>
                    ${change}
                </div>
                ${step.open ? `<div class="cad-step-body">${stepBody(step.key)}</div>` : ''}
            </li>`;
        }).join('');
        // the typeahead keeps its text and its focus across a repaint
        const open = stepPlan().find(step => step.open);
        if (open) renderStepOptions(open.key);
    }

    /** A step's hint as its button — or nothing, where `stepHint` has none. */
    function hintButton(name) {
        const found = stepHint(name);
        return found ? `<button type="button" class="cad-hint" data-step-hint="${name}">${icon('fa-solid fa-wand-magic-sparkles')} ${esc(found.shown)}</button>` : '';
    }

    function stepBody(key) {
        const s = state.steps;
        const text = STEP_TEXT[key];
        const hint = hintButton;
        if (key === 'unit') return '<div class="cad-step-options" data-step-options="unit"></div>';
        if (key === 'postal') {
            return `<form class="cad-typeahead" data-postal-form>
                    <input name="postal" inputmode="numeric" maxlength="5" value="${esc(s.typed.postal || '')}" placeholder="${esc(stepHint('postal')?.value || text.placeholder)}" autocomplete="off" aria-label="Postal code">
                    <button type="submit" class="cad-btn is-small is-primary">${icon('fa-solid fa-arrow-right')} Continue</button>
                </form>
                ${hint('postal')}
                <div class="cad-step-options" data-step-options="postal"></div>`;
        }
        // a province with nothing behind it is said here, without a call that would only be refused
        if (key === 'municipality' && !s.askAnyway && answersIn(s.region) === false) {
            const real = isProduction();
            return `<p class="cad-step-off">${icon('fa-solid fa-hourglass-half')}<span>${real
                ? `<b>${esc(s.region.name)} is not loaded yet.</b> The cadastre that keeps it is planned, not live: an application asking here is told so, and your form lets the person type the data.`
                : `<b>Nothing in ${esc(s.region.name)} for a sandbox application.</b> Its one building is in ${esc(SANDBOX.regionName)}.`}</span></p>
                <div class="cad-step-off-actions">
                    <button type="button" class="cad-btn is-small" data-step-change="region">${icon('fa-solid fa-arrow-left')} Another province</button>
                    <button type="button" class="cad-link-btn cad-tech" data-ask-anyway>${real ? 'Ask anyway: see the 503' : 'Ask anyway'}</button>
                </div>`;
        }
        const placeholder = MIN_LETTERS[key] && state.stepsMatch === 'starts_with' ? 'Type how any of its words starts' : text.placeholder;
        const sub = (state.stepsMatch === 'starts_with' && text.subStartsWith) || text.sub;
        return `<div class="cad-typeahead">
                ${icon('fa-solid fa-magnifying-glass')}
                <input data-step-input="${key}" value="${esc(s.typed[key] || '')}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false" aria-label="${text.title}">
            </div>
            ${sub ? `<p class="cad-step-sub">${sub}</p>` : ''}
            ${hint(key)}
            <div class="cad-step-options" data-step-options="${key}"></div>`;
    }

    /** What each step asks the service, from what the steps before it picked. */
    function stepQuery(key) {
        const s = state.steps;
        const typed = (s.typed[key] || '').trim();
        if (key === 'regions') return { path: '/addresses/regions', query: { market: MARKET } };
        // what is typed goes as `q` (however written, best first) or `starts_with` (the start of a word)
        const typedAs = state.stepsMatch === 'starts_with' ? 'starts_with' : 'q';
        if (key === 'municipality') return { path: '/addresses/municipalities', query: { market: MARKET, region_code: s.region.region_code, [typedAs]: typed, limit: typed ? 20 : WHOLE_LIST } };
        if (key === 'postal') return { path: '/addresses/municipalities', query: { market: MARKET, postal_code: s.postalAsked, limit: 20 } };
        if (key === 'street') {
            return { path: '/addresses/streets', query: { market: MARKET, municipality_code: s.municipality?.municipality_code, postal_code: s.start === 'postal' ? s.postal : '', [typedAs]: typed, limit: typed ? 20 : WHOLE_LIST } };
        }
        if (key === 'number') return { path: '/addresses/numbers', query: { market: MARKET, street_id: s.street.street_id, starts_with: typed, limit: 200 } };
        if (key === 'unit') return { path: '/addresses/units', query: { market: MARKET, street_id: s.street.street_id, number: s.number.number, ...unitFiltersInOrder(s), limit: 50 } };
        return null;
    }

    /** The unit step's filters, outermost first: the same answers are the same question, whatever order they were given in. */
    const unitFiltersInOrder = (s) => Object.fromEntries(PART_ORDER.filter(part => s.unitFilters[part]).map(part => [part, s.unitFilters[part]]));

    async function loadStep(key) {
        const s = state.steps;
        const ask = stepQuery(key);
        if (!ask) return;
        const token = (s.pending[key] || 0) + 1;
        s.pending[key] = token;
        const question = JSON.stringify(ask.query);
        s.asked[key] = question;
        if (key === 'regions') s.regionsProblem = null;
        renderStepOptions(key === 'regions' ? 'region' : key, { loading: true });
        // the labels' language is part of the question: the same list in another one is another answer
        const had = key === 'unit' ? `${state.language}|${question}` : '';
        // a name's list asked with nothing typed is its place's, whatever is typed while it is on its way
        const whole = !!MIN_LETTERS[key] && !ask.query.q && !ask.query.starts_with;
        const placed = s.placed[key] || 0;
        const entry = s.unitLists[had] || await call('GET', ask.path, { query: ask.query, kind: `step:${key}`, label: `${STEP_TEXT[key === 'regions' ? 'region' : key].title} options` });
        if (state.steps !== s) return null; // a new path won
        if (s.pending[key] !== token) {
            // a later keystroke won: the whole list of the same place is kept all the same, and shown while too few letters are typed
            if (whole && (s.placed[key] || 0) === placed && entry.ok && !entry.data?.truncated) {
                // the first one in is the one filtered on screen: a twin of it changes nothing, and the refusal of what was typed since stays
                if (!s.whole[key]) s.whole[key] = entry;
                if (!canAsk(key) && !s.asked[key] && (!s.answers[key] || !(s.typed[key] || '').trim())) { s.answers[key] = s.whole[key]; renderStepOptions(key); }
            }
            return null;
        }
        if (had && entry.ok) s.unitLists[had] = entry;
        if (!entry.ok && s.asked[key] === question) delete s.asked[key]; // a refusal or a failure may be asked again
        if (key === 'regions') {
            if (entry.ok) { s.answers.regions = entry; state.regionsEntry = entry; fillRegionList(listOf(entry.data?.options)); }
            // not read: the provinces that answer stay on screen, with the reason and the way to ask again
            else s.regionsProblem = entry;
            // the field is already there, maybe still being typed in: only its options are drawn again
            if (!s.region && s.start === 'region') {
                if (document.querySelector('[data-step-input="region"]')) { renderStepOptions('region'); forgivingRegions(s); }
                else { renderSteps(); focusStep(); }
            }
            return;
        }
        s.answers[key] = entry;
        // a name's list asked with nothing typed, when one answer held it all: kept, to be filtered here
        if (whole) s.whole[key] = entry.ok && !entry.data?.truncated ? entry : null;
        // a street's numbers that came whole are filtered here from now on, with no further call
        if (key === 'number') s.numbersAll = entry.ok && !ask.query.starts_with && !entry.data?.truncated ? entry : s.numbersAll;
        if (key === 'unit') {
            state.answers.steps.list = { source: 'units', entry, street: s.street, number: s.number, filters: { ...s.unitFilters } };
            state.answers.steps.property = null;
            renderAnswer();
            // a question still open keeps the person at it, and so does an answer no property has: the
            // answer is shown once there is only picking left — or a refusal to read
            const left = entry.data?.total ?? listOf(entry.data?.options).length;
            if (!entry.ok || (left && !listOf(entry.data?.choices).length)) revealAnswer();
        }
        renderStepOptions(key);
    }

    /**
     * The provinces, in the address form's list too: the one it had picked stays picked. `partial`
     * is the short list read off the coverage, closed by the option that asks for the whole one.
     */
    function fillRegionList(options, { partial = false } = {}) {
        if (!partial) state.regions = options;
        const select = $('#cad-address-region');
        const chosen = select.value === ALL_REGIONS ? '' : select.value;
        select.innerHTML = `<option value="">Choose…</option>${options.map(option => `<option value="${esc(option.region_code)}">${esc(option.name)}</option>`).join('')}${partial ? `<option value="${ALL_REGIONS}">Every province…</option>` : ''}`;
        setRegion(select, chosen);
    }

    /**
     * The provinces known without asking: the ones whose cadastre the coverage — already read —
     * lists as live, or the sandbox building's. Each is shaped as an option of the regions' list.
     */
    function quickRegions() {
        if (!isProduction()) return [{ region_code: SANDBOX.region, name: SANDBOX.regionName, cadastre: SANDBOX.cadastre }];
        if (!state.coverage?.ok) return [];
        return listOf(state.coverage.data?.cadastres).filter(row => row.status === 'live').flatMap(row => {
            const codes = listOf(row.region_codes);
            return codes.map(code => ({ region_code: code, name: codes.length === 1 ? row.territory : `${row.territory} (${code})`, cadastre: row.cadastre }));
        });
    }

    /**
     * Whether a region is one this application finds anything in: for a production one, a region
     * whose cadastre the coverage lists as live; for a sandbox one, the sandbox building's. Null
     * while the coverage has not said.
     */
    function answersIn(option) {
        if (!isProduction()) return option.region_code === SANDBOX.region;
        if (!state.coverage?.ok) return null;
        return listOf(state.coverage.data?.cadastres).some(row => row.cadastre === option.cadastre && row.status === 'live');
    }

    /**
     * The provinces on screen: the ones that answer today until the whole list is asked for; then
     * all of them, what is typed filtering them, the ones that answer first.
     */
    function regionOptions() {
        const s = state.steps;
        if (!s?.answers.regions?.ok) return quickRegions();
        let options = listOf(s.answers.regions.data?.options);
        const query = R.fold(s.typed.region || '');
        if (query) options = options.filter(option => R.fold(`${option.region_code} ${option.name}`).split(/[\s/]+/).some(word => word.startsWith(query)) || option.region_code.startsWith(query));
        // nothing starts that way: the service's answer to it written however (`q`), best first, once it is in
        const forgiven = s.regionsForgiven;
        if (query && !options.length && forgiven?.typed === query && forgiven.entry.ok) return listOf(forgiven.entry.data?.options);
        return [...options.filter(option => answersIn(option) !== false), ...options.filter(option => answersIn(option) === false)];
    }

    /** The numbers on screen: the answer as it came, or — when the street's numbers all came at once — the ones that start with what is typed. */
    function numberOptions() {
        const s = state.steps;
        if (!s.numbersAll) return listOf(s.answers.number?.data?.options);
        const query = R.fold(s.typed.number || '');
        return listOf(s.numbersAll.data?.options).filter(option => !query || R.fold(option.number).startsWith(query));
    }

    /** Whether what a name's step shows is its whole list, kept from an answer to nothing typed. */
    const showsWhole = (key) => { const s = state.steps; return !!s.whole[key] && s.answers[key] === s.whole[key]; };

    /**
     * A name step's options on screen: the answer as it came or — while its whole list is what is
     * shown — the names a word of which starts with what is typed.
     */
    function nameOptions(key) {
        const s = state.steps;
        const options = listOf(s.answers[key]?.data?.options);
        // as the service's `starts_with` reads: letters and digits alone, the name from any of its words on
        const letters = (text) => R.fold(String(text ?? '').normalize('NFKD')).replace(/[^0-9a-z]+/g, '');
        const query = letters(s.typed[key] || '');
        if (!query || !showsWhole(key)) return options;
        return options.filter(option => {
            const words = R.fold(option.label || option.name).split(/[\s/\-.,;()]+/).filter(Boolean);
            return words.some((word, i) => letters(words.slice(i).join(' ')).startsWith(query));
        });
    }

    /**
     * The way to a step's whole list, for whoever does not know a name there: a village's streets
     * fit in one answer, a city's first ones come with how many there are.
     */
    function allLink(key) {
        const s = state.steps;
        // from a postal code the streets listed are that code's, in the town picked or in all of its towns
        const where = key === 'municipality' ? s.region?.name
            : s.start === 'postal' ? `${s.postal}${s.municipality ? ` in ${s.municipality.name}` : ''}` : s.municipality?.name;
        return `<p class="cad-step-all"><button type="button" class="cad-link-btn" data-step-all="${key}">${icon('fa-solid fa-list')} See the ${key === 'municipality' ? 'towns' : 'streets'} of ${esc(where)}</button><span class="cad-tech">Nothing typed: no <code>q</code>, and the answer is the list from its start — <code>limit</code> names, and the <code>total</code>.</span></p>`;
    }

    /** The whole list of a name's step, asked for by the person: the field is emptied — that is the question. */
    function listAll(key) {
        const s = state.steps;
        if (!s || !MIN_LETTERS[key]) return;
        walking += 1;
        clearTimeout(debounced[key]);
        s.typed[key] = '';
        const input = $(`[data-step-input="${key}"]`);
        if (input) input.value = '';
        if (s.whole[key]) {
            // already here, whole: shown again with no call, and whatever was on its way is left behind
            s.pending[key] = (s.pending[key] || 0) + 1;
            s.answers[key] = s.whole[key];
            delete s.asked[key];
            renderStepOptions(key);
            input?.focus({ preventScroll: true });
            return;
        }
        loadStep(key).then(() => { if (state.steps === s) $(`[data-step-input="${key}"]`)?.focus({ preventScroll: true }); });
    }

    /** The walk in flight: any move of the person's own — a pick, a keystroke, a change — ends it. */
    let walking = 0;
    const debounced = {};
    /**
     * Something typed in a step. A name waits for its letters and for a pause before it is asked
     * for — every list is a counted call; the provinces and a street's numbers, once here, are
     * filtered in the page.
     */
    /** Whether the list on screen was asked with exactly what would be asked now: then there is nothing to ask. */
    const asksTheSame = (key) => { const ask = stepQuery(key); return !!ask && state.steps.asked[key] === JSON.stringify(ask.query); };

    function typed(key, value) {
        walking += 1;
        const s = state.steps;
        s.typed[key] = value;
        clearTimeout(debounced[key]);
        if (key === 'region') {
            // the first letter brings the whole list, once — the address form's, when it already holds it — and
            // every later one filters it here; a list that could not be read is asked again only by its own button
            if (!s.answers.regions && state.regionsEntry) s.answers.regions = state.regionsEntry;
            if (!s.answers.regions && value.trim() && !s.asked.regions && !s.regionsProblem) { loadStep('regions'); return; }
            renderStepOptions(key); forgivingRegions(s); return;
        }
        if (key === 'number' && s.numbersAll) { renderStepOptions(key); return; }
        if (!canAsk(key)) {
            // too few letters: what an earlier, longer text found is not this text's answer
            s.pending[key] = (s.pending[key] || 0) + 1;
            delete s.answers[key];
            delete s.asked[key];
            // the whole list, when the page has it, is: these letters filter it here
            if (s.whole[key]) s.answers[key] = s.whole[key];
            renderStepOptions(key);
            return;
        }
        // the whole list stays on screen until the pause ends: its rows follow the text, as `pick` reads them
        if (showsWhole(key)) renderStepOptions(key);
        debounced[key] = setTimeout(() => {
            // the pause ended on a step the person has left — picked, changed, another path: nothing to ask
            if (state.steps !== s || stepPlan().find(step => step.open)?.key !== key) return;
            // the street's numbers arrived whole meanwhile: what is typed filters them here
            if (key === 'number' && s.numbersAll) { renderStepOptions(key); return; }
            // a space after the same letters: the list on screen is already this text's
            if (asksTheSame(key)) return;
            loadStep(key);
        }, 350);
    }

    /** One list of options, how many there were, the answer's name and the citation its sources ask for. */
    /**
     * The provinces come whole, once, and what is typed filters them HERE by the start of a word. When nothing
     * starts that way («mard»), the service is asked the same text as `q` — written however, best first —
     * after the same pause as the other steps, and only in the `q` way of matching: one call per pause, never
     * per keystroke, and none while the whole list already has an answer.
     */
    function forgivingRegions(s) {
        const query = R.fold(s.typed.region || '');
        if (!query || state.stepsMatch === 'starts_with' || !s.answers.regions?.ok || regionOptions().length) return;
        if (s.regionsForgiven?.typed === query) return;
        debounced.region = setTimeout(async () => {
            if (state.steps !== s || R.fold(s.typed.region || '') !== query) return;
            const entry = await call('GET', '/addresses/regions', { query: { market: MARKET, q: s.typed.region.trim() }, kind: 'step:regions', label: 'Province options, however written' });
            if (state.steps !== s || R.fold(s.typed.region || '') !== query) return;
            s.regionsForgiven = { typed: query, entry };
            renderStepOptions('region');
        }, 350);
    }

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
            ? `<button type="button" class="cad-btn is-small is-primary cad-go-on" data-postal-all>${icon('fa-solid fa-arrow-right')} Go on with ${esc(s.postalAsked)}${s.municipality ? `, ${esc(s.municipality.name)}` : ''}</button>` : '';
        if (key === 'region' && !entry) {
            // no call yet, and no province put first: the person types theirs (maintainer, 2026-12-09 — a list of
            // the few that answered once read as favourites), or opens the whole list
            const failed = s.regionsProblem ? problem(s.regionsProblem, { title: isRouteMissing(s.regionsProblem) ? 'This step is not in the service yet' : 'The whole list of provinces could not be read' }) : '';
            box.innerHTML = `${failed}<p class="cad-muted">Type the province: the list follows each letter, and a name written wrong or in the other language is found too.</p>
                <button type="button" class="cad-link-btn cad-all-regions" data-regions-all>${icon('fa-solid fa-list')} Every province</button>`;
            return;
        }
        if (!entry) {
            const letters = MIN_LETTERS[key];
            box.innerHTML = key === 'postal' ? '<p class="cad-muted">Type a postal code: the streets it covers come next.</p>'
                : letters ? `<p class="cad-muted">${letters === 2 ? 'Two' : 'Three'} letters or more, and its matches are listed — or press Enter.</p>${allLink(key)}` : '';
            return;
        }
        if (!entry.ok) {
            box.innerHTML = problem(entry, { title: isRouteMissing(entry) ? 'This step is not in the service yet' : `The ${STEP_TEXT[key].title.toLowerCase()} options could not be read` }) + goOn;
            return;
        }
        if (key === 'unit') {
            const list = state.answers.steps.list;
            if (!list?.entry) { box.innerHTML = ''; return; }
            const questions = questionsBlock(list);
            const rows = rowsOf(list);
            const total = entry.data?.total ?? rows.length;
            const answered = narrowedBy(list).map(([part, value]) => esc(said(list, part, value))).join(', ');
            const next = !total ? 'change an answer below'
                : listOf(entry.data?.choices).length ? 'answer below to narrow them, or pick yours in the answer'
                    : total === 1 ? 'pick it in the answer to read it' : 'pick yours in the answer';
            box.innerHTML = `<p class="cad-step-pointer">${icon('fa-solid fa-arrow-right')}<span><b>${!total ? 'No property' : total === 1 ? 'One property' : `${esc(total)} properties`}</b> at ${esc(s.street.label)} ${esc(s.number.number)}${answered ? `, ${answered}` : ''} — ${next}.</span></p>
                ${questions}
                <button type="button" class="cad-btn is-small is-quiet cad-go-on cad-tech" data-steps-to-search title="Fills the address form with this street_id and number, and searches: the answer carries each candidate's probability">${icon('fa-solid fa-magnifying-glass')} <span>The same as a search: <code>street_id</code> + number</span></button>`;
            return;
        }
        const options = key === 'region' ? regionOptions() : key === 'number' ? numberOptions() : nameOptions(key);
        // the provinces in two groups, once it is known which ones answer this application
        const groups = key === 'region' && options.some(option => answersIn(option) === false);
        const group = (off) => `<p class="cad-options-group">${off
            ? (isProduction() ? 'Not loaded yet<span class="cad-tech"> — a question here is answered <code>503</code></span>' : 'Nothing here for a sandbox application')
            : (isProduction() ? 'Answering today' : 'Where the sandbox building is')}</p>`;
        const html = options.map((option, i) => {
            const off = groups && answersIn(option) === false;
            const first = groups && (i === 0 || (answersIn(options[i - 1]) === false) !== off);
            return `${first ? group(off) : ''}${optionButton(key, option, i)}`;
        }).join('');
        // a whole list filtered here to none by a text about to be asked is not the service's «nothing»: it has not read that text yet
        const sandboxOnly = !isProduction() && ['postal', 'municipality', 'street'].includes(key)
            && !(showsWhole(key) && canAsk(key) && listOf(entry.data?.options).length);
        // an empty list says why when the page can tell: a kind of street alone, or its start, is never what finds one
        const whole = !!MIN_LETTERS[key] && showsWhole(key);
        const text = (s.typed[key] || '').trim();
        const kind = key === 'street' && !options.length && !whole && state.stepsMatch !== 'starts_with' ? kindTyped(text) : null;
        const none = !options.length ? `<p class="cad-muted">${kind
            ? (kind.whole
                ? `<b>“${esc(text)}”</b> is the kind of street, and a kind alone finds nothing. Go on with a word of its name.`
                : `Nothing resembles that. If it is the start of <b>${esc(kind.kind)}</b>, leave the kind of street out: a word of the name is what finds it.`)
            : sandboxOnly
                ? `Nothing here for a sandbox application: it only finds its invented street, Adibide Kalea in Donostia (numbers 4, 7 and 9). A production application is answered from the real cadastres.`
                : key === 'postal' ? 'No town has this postal code.'
                    : whole ? (text && listOf(entry.data?.options).length ? 'None of the names listed starts with that. Press Enter to ask the service: it also reads their other official names.' : 'The cadastre records nothing here.')
                        : state.stepsMatch !== 'starts_with' && MIN_LETTERS[key] ? 'Nothing resembles that.' : 'Nothing starts with that.'}</p>${MIN_LETTERS[key] && !whole && (kind || !sandboxOnly) ? allLink(key) : ''}` : '';
        const intro = key === 'postal' && options.length
            ? `<p class="cad-step-sub">The towns this postal code covers. Pick one to look only among its streets, or go on with all of them.</p>` : '';
        box.innerHTML = `${intro}<div class="cad-options ${key === 'number' ? 'is-numbers' : ''}">${html}</div>${none}${options.length ? goOn : ''}${meta(entry, key === 'region' || (key === 'number' && state.steps.numbersAll) || whole ? options.length : null)}`;
    }

    function optionButton(key, option, i) {
        const s = state.steps;
        if (key === 'region') {
            return `<button type="button" class="cad-option${answersIn(option) === false ? ' is-off' : ''}" data-pick="region" data-i="${i}" data-code="${esc(option.region_code)}">
                <b>${esc(option.name)}</b><small class="cad-tech"><code>${esc(option.region_code)}</code> · ${esc(option.cadastre)}</small></button>`;
        }
        if (key === 'municipality' || key === 'postal') {
            const chosen = key === 'postal' && s.municipality && s.municipality.municipality_code === option.municipality_code;
            return `<button type="button" class="cad-option${chosen ? ' is-chosen' : ''}" data-pick="${key}" data-i="${i}">
                <b>${esc(option.name)}</b>${looseMatch(option)}<small class="cad-tech"><code>${esc(option.municipality_code)}</code> · ${esc(option.cadastre)}${scoreOf(option)}</small></button>`;
        }
        if (key === 'street') {
            const codes = listOf(option.postal_codes).map(code => `<span class="cad-code">${esc(code)}</span>`).join(' ');
            return `<button type="button" class="cad-option is-street" data-pick="street" data-i="${i}">
                <b>${esc(option.label)}</b><small>${esc(option.municipality_name)}${codes ? ` · ${codes}` : ''}${looseMatch(option)}<span class="cad-tech">${scoreOf(option)}</span></small></button>`;
        }
        if (key === 'number') {
            return `<button type="button" class="cad-option is-number" data-pick="number" data-i="${i}" title="${option.postal_code ? `Postal code ${esc(option.postal_code)}` : ''}">${esc(option.number)}</button>`;
        }
        return '';
    }

    /** A match that is not the name as typed, said in plain words: the other language's name, a close spelling, the same sound. */
    const looseMatch = (option) => (MATCHED_BY[option.matched_by] ? `<em class="cad-loose">${MATCHED_BY[option.matched_by]}</em>` : '');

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
        const truncated = data.truncated ? `<span class="rk-tag is-warn" title="There were more than fit: type more to narrow the list">type more to narrow it</span>` : '';
        return `<div class="cad-meta"><span class="cad-count">${total}</span>${truncated}<span class="cad-tech">${requestIdChip(entry, { quiet: true })}</span></div>${sources(data.sources)}`;
    }

    function sources(list) {
        const rows = listOf(list);
        if (!rows.length) return '';
        return `<div class="cad-sources">${rows.map(source => `<p>${icon('fa-solid fa-scale-balanced')}<span><b>${esc(source.attribution)}</b> · ${esc(source.authority)} · ${esc(source.licence)} · data as of ${R.day(source.data_as_of)}</span></p>`).join('')}</div>`;
    }

    function pick(key, i) {
        walking += 1;
        const s = state.steps;
        const options = key === 'region' ? regionOptions() : key === 'number' ? numberOptions() : nameOptions(key);
        const option = options[i];
        if (!option) return;
        if (key === 'region') { s.region = option; s.askAnyway = false; resetAfter('region'); renderSteps(); focusStep(); return; }
        if (key === 'municipality') { s.municipality = option; resetAfter('municipality'); renderSteps(); focusStep(); return; }
        if (key === 'postal') {
            s.municipality = s.municipality && s.municipality.municipality_code === option.municipality_code ? null : option;
            renderStepOptions('postal');
            return;
        }
        if (key === 'street') { s.street = option; resetAfter('street'); renderSteps(); loadStep('number'); focusStep(); return; }
        if (key === 'number') {
            s.number = option;
            resetAfter('number');
            renderSteps();
            // the first question's field is the step's own, as every step's: typed into at once — unless the person is elsewhere by then
            loadStep('unit').then(() => { if (state.steps === s && document.activeElement === document.body) $('#cad-steps [data-q-input]')?.focus({ preventScroll: true }); });
        }
    }

    /**
     * The street and number the steps reached, sent as a search: `street_id` names the street
     * exactly (no matching), the parts picked go with it, and the answer carries each candidate's
     * probability — which the unit step, listing a number already chosen, does not.
     */
    function stepsToSearch() {
        const s = state.steps;
        if (!s?.street || !s?.number) return;
        const fields = { street_id: s.street.street_id, number: s.number.number, ...s.unitFilters };
        if (s.start === 'postal' && s.postal) fields.postal_code = s.postal;
        fillAddress(fields);
        setMode('address');
        search('address', addressBody($('#cad-panel-address')));
    }

    /**
     * The example walked for the person, one step at a time: each value is typed into its step and
     * picked from the list the service answers — the same calls a person's own typing makes. It
     * stops, with the step's own message on screen, wherever a list does not have it.
     */
    async function walk(given) {
        // `given`: the address the hero's one field found (js/cadastre-quick.js), walked here the same way
        const plan = given || WALKS[isProduction() ? 'production' : 'sandbox'];
        const run = ++walking;
        const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));
        const radio = document.querySelector('input[name="steps_start"][value="region"]');
        if (radio) radio.checked = true;
        state.steps = freshSteps('region');
        state.answers.steps = { list: null, property: null };
        const s = state.steps;
        const current = () => run === walking && state.steps === s;
        renderSteps();
        renderAnswer();
        let region = regionOptions().find(option => option.region_code === plan.region);
        if (!region) {
            // not among the provinces known to answer: the whole list is asked for, as the person would
            await loadStep('regions');
            if (!current()) return;
            region = listOf(s.answers.regions?.data?.options).find(option => option.region_code === plan.region);
        }
        if (!current() || !region) return;
        await pause(350);
        if (!current()) return;
        s.region = region;
        // a province the coverage says does not answer: its own message, and no call that would only be refused
        if (answersIn(region) === false) { renderSteps(); return; }
        const steps = [
            ['municipality', plan.municipality, (options) => options[0]],
            ['street', plan.street, (options) => options[0]],
            ['number', plan.number, (options) => options.find(option => option.number === plan.number) || options[0]],
        ];
        for (const [key, text, choose] of steps) {
            if (!current()) return;
            if (key !== 'number') s.typed[key] = text;
            renderSteps();
            await loadStep(key);
            if (!current()) return;
            const option = s.answers[key]?.ok ? choose(listOf(s.answers[key].data?.options)) : null;
            if (!option) return;
            if (key === 'number') {
                s.typed[key] = text;
                const input = document.querySelector('[data-step-input="number"]');
                if (input) input.value = text;
                renderStepOptions(key);
            }
            await pause(450);
            if (!current()) return;
            s[key] = option;
        }
        renderSteps();
        loadStep('unit');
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
            if (later === 'number') s.numbersAll = null;
            delete s.whole[later];
            delete s.answers[later];
            delete s.asked[later];
            // a list still on its way for a step that was just dropped is not this path's answer
            s.pending[later] = (s.pending[later] || 0) + 1;
            s.placed[later] = (s.placed[later] || 0) + 1;
        });
        s.unitFilters = {};
        s.unitAsking = freshAsking();
        state.answers.steps.list = null;
        state.answers.steps.property = null;
        renderAnswer();
    }

    function changeStep(key) {
        walking += 1;
        const s = state.steps;
        if (key === 'region') { s.region = null; s.typed.region = ''; s.askAnyway = false; resetAfter('region'); }
        if (key === 'postal') { s.postal = ''; resetAfter('postal'); }
        if (key === 'municipality') { s.municipality = null; resetAfter('municipality'); }
        if (key === 'street') { s.street = null; resetAfter('street'); }
        if (key === 'number') { s.number = null; resetAfter('number'); }
        renderSteps();
        const open = stepPlan().find(step => step.open);
        if (open && ['municipality', 'street', 'number'].includes(open.key) && !s.answers[open.key] && canAsk(open.key)
            && !(open.key === 'municipality' && !s.askAnyway && answersIn(s.region) === false)) loadStep(open.key);
        focusStep();
    }

    function focusStep() {
        const input = document.querySelector('[data-step-input], [data-postal-form] input');
        if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    }

    // ---------------------------------------------------------------- the answer: candidates, then one property

    /** What else the read carries, beside the four figures (the docs: «What it answers, and what it does not»). */
    const COMES_BACK = [
        ['fa-solid fa-barcode', 'Its cadastral reference'],
        ['fa-solid fa-location-dot', 'Its address, as the cadastre records it'],
        ['fa-solid fa-puzzle-piece', 'Every piece: the home, its garage, its storage room'],
        ['fa-solid fa-building', 'The building: floors, dwellings, lift'],
        ['fa-solid fa-scale-balanced', 'The official source, ready to cite'],
    ];

    /**
     * What the answer on screen is about, said to the hero's building (js/cadastre-building.js): the property
     * read, and the list it was picked from. A property READ makes the 3D view ask the shapes routes for its
     * building (two calls, logged like every other); a list asks nothing. A building the API draws no shape for
     * lights nothing — the 3D view never draws one it does not know. Said only when it changes.
     */
    let announced = null;
    let told = '';
    function announceProperty() {
        const answer = hasApplication() ? state.answers[state.mode] : null;
        const property = answer?.property?.entry?.ok ? answer.property.entry.data : null;
        const reference = String(property?.cadastral_reference || '') || null;
        const data = answer?.list?.entry?.ok ? answer.list.entry.data : null;
        // a reference shared by several municipalities lists properties that have nothing to do with each other
        const candidates = data && data.match !== 'reference-shared' ? rowsOf(answer.list) : [];
        const key = JSON.stringify([candidates.map(row => row.cadastral_reference), reference]);
        if (key === told) return;
        told = key;
        announced = { reference, property, candidates, total: data?.total ?? candidates.length };
        document.dispatchEvent(new CustomEvent('cadastre:property', { detail: announced }));
    }
    /** Whether the hero's building draws a property: the way from its card to the whole 3D view. */
    const drawnInBuilding = (reference) => !!window.InfoniteBuilding?.has(reference);

    function renderAnswer() {
        const box = $('#cad-answer');
        const answer = state.answers[state.mode];
        announceProperty();
        if (!hasApplication()) { box.innerHTML = ''; return; }
        if (!answer.list) {
            const where = { steps: 'Fill in the address in the form, one field at a time', reference: 'Type a reference in the form, or try one of the examples', address: 'Pick a record in the form, or fill in the fields' }[state.mode];
            box.innerHTML = `<div class="cad-answer-empty">
                <span class="cad-eyebrow">${icon('fa-solid fa-house-circle-check')} Your form — pre-filled</span>
                <b>What your form receives</b>
                <p>${where}. The property's figures land here, with the source to cite.</p>
                <div class="cad-figures is-ghost" aria-hidden="true">${['Surface', 'Year built', 'Main use', 'Pieces'].map(label => `<div class="cad-figure"><span>${label}</span><b>—</b><small>from the cadastre</small></div>`).join('')}</div>
                <ul class="cad-comes-back">${COMES_BACK.map(([symbol, text]) => `<li>${icon(symbol)}<span>${text}</span></li>`).join('')}</ul>
                <p class="cad-answer-empty-not">Not who owns it, nor what it is worth: no cadastre publishes either.</p>
                ${docLink('the-property', 'The property')}
            </div>`;
            return;
        }
        box.innerHTML = `${journey(answer)}${candidates(answer)}<div id="cad-property">${property(answer)}</div>`;
    }

    function journey(answer) {
        const list = answer.list;
        const first = list.source === 'units' ? `${icon('fa-solid fa-list-ol')} ${esc(list.street?.label || '')} ${esc(list.number?.number || '')}`
            : state.mode === 'reference' ? `${icon('fa-solid fa-barcode')} By reference` : `${icon('fa-solid fa-database')} Address on file`;
        const chosen = answer.property ? `<i class="fa-solid fa-chevron-right cad-journey-sep"></i><span class="is-current">${icon('fa-solid fa-house')} ${esc(answer.property.candidate.cadastral_reference)}</span>` : '';
        return `<nav class="cad-journey"><span class="${answer.property ? '' : 'is-current'}">${first}</span>${chosen}</nav>`;
    }

    /** How long an answer took, as this browser measured it: from sending the request to reading the answer. */
    const took = (entry) => (entry && !entry.pending && !entry.network ? `<span class="cad-took cad-tech" title="From sending the request to reading the answer, measured in this browser — the network included">${icon('fa-solid fa-bolt')} ${entry.ms} ms</span>` : '');

    /** The language the unit labels come in: asked for with each request (`Accept-Language`); the values never change. */
    const labelsSwitch = () => `<div class="cad-lang cad-tech" title="The language a floor's or a door's label comes in (Accept-Language). Its value — what you send back — never changes.">
            <span>Labels</span>
            <div class="cad-segment is-small" role="radiogroup" aria-label="The language of the labels">
                ${LABEL_LANGUAGES.map(language => `<label><input type="radio" name="labels_language" value="${language}" ${state.language === language ? 'checked' : ''}><span>${language.toUpperCase()}</span></label>`).join('')}
            </div>
        </div>`;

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
            <div class="cad-prob-head"><b>${icon('fa-solid fa-chart-simple')} How sure <code class="cad-tech">probability</code></b><div class="cad-prob-figures">${figures}</div></div>
            <div class="cad-prob-stack" role="img" aria-label="${esc(`Candidates ${chance(sum)}, ${restName.toLowerCase()} ${chance(rest)}`)}">${segments}<i class="cad-prob-rest" style="width:${(rest * 100).toFixed(3)}%" title="${esc(restName)}: ${chance(rest)}"></i></div>
            <p class="cad-prob-note">How likely each candidate is the property asked for, from 0 to 1. A ranking with a scale, not a percentage of times right: put a threshold on the first, or on its gap to the second, and ask your user below it. ${docLink('finding-a-property#how-sure-each-candidate-is', 'How sure each candidate is')}</p>
        </div>`;
    }

    /** A unit list's own words in the answer: what there is, and what is left to do with it — the questions are in the form. */
    function unitListHead(list, rows, data) {
        const narrowed = narrowedBy(list).length;
        if (!rows.length && narrowed) return '<b>No property at this number has that</b><p>Nothing there carries what was answered. Change an answer in the form.</p>';
        if (!listOf(data.choices).length && rows.length === 1) return `<b>${narrowed ? 'The one property that fits' : 'The one property at this number'}</b><p>Pick it to read it.</p>`;
        return `<b>The properties at this number${narrowed ? ', narrowed' : ''}</b><p>Every one is a property the cadastre records: homes first. ${listOf(data.choices).length
            ? 'Answer the questions in the form to narrow them, or pick yours here.' : 'Nothing else tells them apart: pick yours here.'}</p>`;
    }

    function candidates(answer) {
        const list = answer.list;
        if (list.pending) return `<div class="cad-card cad-candidates"><p class="cad-muted">${icon('fa-solid fa-circle-notch fa-spin')} Searching…</p></div>`;
        const entry = list.entry;
        if (!entry.ok) {
            return `<div class="cad-card cad-candidates">${problem(entry, { title: isRouteMissing(entry) ? 'This step is not in the service yet' : list.source === 'units' ? 'The properties at this number could not be read' : 'The search was refused' })}${reportAction(entry, null, 'search')}</div>`;
        }
        const data = entry.data || {};
        const rows = list.source === 'units' ? listOf(data.options) : listOf(data.candidates);
        const single = rows.length === 1 && !data.truncated;
        const match = list.source === 'units' ? null
            : data.match === 'building' && narrowedBy(list).length ? { ...MATCHES.building, text: single
                ? 'The street and number matched; the floor, door or staircase sent fits none of its properties exactly: this is the closest.'
                : 'The street and number matched; the floor, door or staircase sent fits none of its properties exactly: here are the closest, the most probable first. The questions below narrow them.' }
            : data.match === 'building' && single ? { ...MATCHES.building, tone: 'is-ok', title: 'Found the building — it holds one property', text: 'The street and number matched, and the cadastre records one property there.' }
            : data.match === 'none' && !isProduction() ? { ...MATCHES.none, text: `A sandbox application only finds its invented street — Adibide Kalea in Donostia, numbers 4, 7 and 9. An empty answer is an answer, not an error: your form lets the person type the data.` }
            : MATCHES[data.match] || { tone: 'is-quiet', icon: 'fa-solid fa-circle-question', title: data.match, text: '' };
        const head = match ? `<div class="cad-match ${match.tone}">
                ${icon(match.icon)}
                <div><b>${esc(match.title)}</b><p>${esc(match.text)}</p></div>
                <code class="cad-match-code cad-tech">match: ${esc(data.match)}</code>
            </div>` : `<div class="cad-match is-info">${icon('fa-solid fa-door-open')}<div>${unitListHead(list, rows, data)}</div></div>`;
        const count = `<div class="cad-meta"><span class="cad-count">${rows.length} of ${data.total ?? rows.length}</span>${data.truncated ? '<span class="rk-tag is-warn" title="There are more than the limit lets through: say the floor or the door, or raise the limit">more than shown</span>' : ''}<span class="cad-tech">${requestIdChip(entry, { quiet: true })}</span></div>`;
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
                <span class="cad-candidate-ref"><code>${esc(row.cadastral_reference)}</code><small class="cad-tech">${esc(row.cadastre)}${row.data_as_of ? ` · ${R.day(row.data_as_of)}` : ''}</small></span>
                <span class="cad-candidate-go">${icon('fa-solid fa-chevron-right')}</span>
            </button>`;
        }).join('');
        const empty = !rows.length ? `<p class="cad-muted cad-candidates-none">No candidates.</p>` : '';
        const fromSearch = list.source === 'search' && rows.length
            ? `<p class="cad-hint-line cad-tech">${icon('fa-solid fa-circle-info')} Picking one reads it with <code>from_search</code> = this search's x-request-id${state.exposesRequestId === false ? ' — not readable here, so it goes without it' : ''}: what teaches the service which candidates people choose.</p>` : '';
        return `<div class="cad-card cad-candidates">
            <div class="cad-card-head"><div><span class="cad-eyebrow">${icon('fa-solid fa-list')} ${rows.length === 1 ? 'The property found' : rows.length ? 'Pick the property' : 'No property found'}</span></div>
            <div class="cad-card-head-actions">${labelsSwitch()}${took(entry)}<span class="cad-actions">${entryActions(entry, list.source === 'search')}</span></div></div>
            ${head}${count}${sources(data.sources)}
            ${data.match === 'reference' && single ? '' : probabilityBlock(data, rows)}
            ${list.source === 'units' ? '' : questionsBlock(list)}
            <div class="cad-candidate-list">${items}${empty}</div>
            ${fromSearch}
        </div>`;
    }

    async function choose(i) {
        const mode = state.mode;
        const answer = state.answers[mode];
        const list = answer.list;
        if (!list || !list.entry || !list.entry.ok) return;
        const rows = list.source === 'units' ? listOf(list.entry.data?.options) : listOf(list.entry.data?.candidates);
        const candidate = rows[i];
        if (!candidate) return;
        // a read in flight answers the click: a second one (a double-click) asks nothing more
        if (answer.property?.pending) return;
        answer.property = { candidate, pending: true };
        renderAnswer();
        document.getElementById('cad-property')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const query = {};
        if (list.source === 'search' && list.entry.requestId) query.from_search = list.entry.requestId;
        const entry = await call('GET', `/properties/${encodeURIComponent(candidate.cadastre)}/${encodeURIComponent(candidate.cadastral_reference)}`, { query, kind: 'read', label: 'Read the property' });
        // another pick, or another application, won; a change of tab did not
        if (state.answers[mode] !== answer || answer.property?.candidate !== candidate) return;
        answer.property = { candidate, entry };
        if (state.mode !== mode) return; // drawn when its tab is back in front
        renderAnswer();
        document.getElementById('cad-property')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function property(answer) {
        const chosen = answer.property;
        if (!chosen) {
            const list = answer.list;
            if (list && list.entry && list.entry.ok && (list.source === 'units' ? listOf(list.entry.data?.options) : listOf(list.entry.data?.candidates)).length) {
                return `<div class="cad-pick-hint">${icon('fa-solid fa-hand-pointer')} Pick one to read everything about it.</div>`;
            }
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
        // the province by its name, when a list on hand has it: the answer carries its code
        const province = [...listOf(state.regions), ...quickRegions()].find(option => option.region_code === address.region_code)?.name;
        const pieceRows = pieces.map(piece => {
            const pieceUse = useOf(piece.use);
            return `<tr>
                <td><code>${esc(piece.piece_id)}</code></td>
                <td><span class="cad-piece-use">${icon(pieceUse.icon)} ${esc(pieceUse.label)}</span><small class="cad-tech" title="The use as the cadastre coded it">source: <code>${esc(piece.source_use)}</code></small></td>
                <td>${unitOf(piece) || '<span class="cad-muted">—</span>'}</td>
                <td class="is-num">${metres(piece.surface)}<small>${esc(piece.surface?.kind || '')}${piece.surface?.common_areas_included === true ? ' · with common areas' : piece.surface?.common_areas_included === false ? ' · without common areas' : ''}</small></td>
                <td class="is-num">${piece.year_built ? `${piece.year_built}<small title="${esc(piece.year_scope ? `year_scope: ${piece.year_scope}` : '')}">${esc(YEAR_SCOPES[piece.year_scope] || piece.year_scope || '')}</small>` : '<span class="cad-muted">—</span>'}</td>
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
                <div><span class="cad-eyebrow">${icon('fa-solid fa-house-circle-check')} Read from the cadastre — what your form gets</span></div>
                <div class="cad-card-head-actions">${took(entry)}<span class="cad-actions">${entryActions(entry, true)}</span></div>
            </div>
            <div class="cad-property-head">
                <div class="cad-property-icon">${icon(use.icon)}</div>
                <div class="cad-property-title">
                    <h2>${esc(address.label || p.cadastral_reference)}</h2>
                    <div class="cad-tags">
                        ${flag(p.market)}
                        <span class="rk-tag">${esc(use.label)}</span>
                        <span class="rk-tag is-quiet cad-tech">${esc(p.cadastre)}</span>
                        <span class="cad-ref"><span>Cadastral reference</span><code>${esc(p.cadastral_reference)}</code><button type="button" class="cad-copy" data-copy="${esc(p.cadastral_reference)}" aria-label="Copy the cadastral reference">${icon('fa-regular fa-copy')}</button></span>
                    </div>
                </div>
                ${drawnInBuilding(p.cadastral_reference) ? `<button type="button" class="cad-btn is-small cad-see-building" data-see-building="${esc(p.cadastral_reference)}" title="This property in its building, in 3D: its floor, its pieces, and the properties around it">${icon('fa-solid fa-cube')} See it in the building</button>` : ''}
            </div>
            <div class="cad-figures">
                <div class="cad-figure"><span>Surface</span><b>${metres(p.surface)}</b><small title="${esc(p.surface?.kind ? `surface.kind: ${p.surface.kind}` : '')}">${esc(SURFACE_KINDS[p.surface?.kind] || p.surface?.kind || '—')}${p.surface?.common_areas_included === true ? ' · with common areas' : p.surface?.common_areas_included === false ? ' · without common areas' : ''}</small></div>
                <div class="cad-figure"><span>Year built</span><b>${yearText}</b><small title="${esc(p.year_scope ? `year_scope: ${p.year_scope}` : '')}">${esc(YEAR_SCOPES[p.year_scope] || p.year_scope || 'not dated')}</small></div>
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
                        ${R.field('Town or city', `${esc(address.municipality_name || '')} <code class="cad-code cad-tech">${esc(address.municipality_code || '')}</code>`)}
                        ${R.field('Province', province ? `${esc(province)} <code class="cad-code cad-tech">${esc(address.region_code || '')}</code>` : `<code class="cad-code">${esc(address.region_code || '')}</code>`)}
                    </div>
                </section>
                ${building ? `<section><h3>${icon('fa-solid fa-building')} Building</h3><div class="rk-fields">${buildingFacts}</div></section>` : ''}
            </div>
            <section class="cad-pieces">
                <h3>${icon('fa-solid fa-puzzle-piece')} Pieces <small>the dwelling, and what belongs to it</small></h3>
                <div class="cad-table-wrap"><table class="cad-table"><thead><tr><th>Piece</th><th>Use</th><th>Where</th><th class="is-num">Surface</th><th class="is-num">Year</th></tr></thead><tbody>${pieceRows || '<tr><td colspan="5" class="cad-muted">The cadastre lists no pieces.</td></tr>'}</tbody></table></div>
                <p class="cad-hint-line is-stacking">${icon('fa-solid fa-ruler-combined')}<span>Never compare two surfaces without their kind, nor a year without what it dates.</span>${docLink('the-property#how-to-read-a-surface', 'How to read a surface')}</p>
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

    /** An answer by its number: in the log, or — once the log was cleared or has dropped it — among the answers on screen. */
    function entryByN(n) {
        const wanted = Number(n);
        const onScreen = Object.values(state.answers).flatMap(answer => [answer.list?.entry, answer.property?.entry]);
        return [...state.log, ...onScreen, state.coverage].find(entry => entry && entry.n === wanted);
    }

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
        const foot = $('#cad-calls-foot');
        const made = sequence - cleared;
        if (foot) foot.innerHTML = made ? `${icon('fa-solid fa-right-left')} <span><b>${made} ${made === 1 ? 'call' : 'calls'}</b> to the API so far.</span> <a class="cad-inline-link" href="#cad-log">See each one</a>` : '';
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
                <div><span class="cad-eyebrow">${icon('fa-solid fa-list-check')} Calls</span><h2>Every call this page has made</h2>
                <p class="cad-card-sub">Each click and each pause in typing above was one of these: the request as cURL, the answer as JSON, how long it took. Each one counts as usage of the application, which is why a list waits for a pause instead of asking on every letter. Every answer is named by its <code>x-request-id</code> — a list, a property, an empty search and a refusal alike; it is what links a read to the search it came from.</p></div>
                <div class="cad-card-head-actions">${docLink('authentication#every-answer-carries', 'Every answer carries')}${state.log.length ? `<button type="button" class="cad-btn is-small is-quiet" data-log-clear>${icon('fa-solid fa-broom')} Clear</button>` : ''}</div>
            </div>
            ${rows ? `<ol class="cad-log-list">${rows}</ol>` : '<p class="cad-muted">No calls yet.</p>'}`;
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
        if (data.seeBuilding !== undefined) { window.InfoniteBuilding?.open(data.seeBuilding); return; }
        if (data.environments !== undefined) { if (typeof openSettings === 'function') openSettings(); return; }
        if (target.classList.contains('cad-mode')) { setMode(data.mode); return; }
        if (data.exampleAddress !== undefined) {
            const example = addressExamples()[Number(data.exampleAddress)];
            if (!example) return;
            setMode('address');
            fillAddress(example.fields);
            revealWorkbench();
            search('address', addressBody($('#cad-panel-address')));
            return;
        }
        if (data.exampleReference !== undefined) {
            const example = referenceExamples()[Number(data.exampleReference)];
            if (!example) return;
            setMode('reference');
            fillReference(example.fields);
            revealWorkbench();
            search('reference', referenceBody($('#cad-panel-reference')));
            return;
        }
        if (data.examplesSet) { setExamples(data.examplesSet); return; }
        if (data.goMode) { setMode(data.goMode); revealWorkbench(); return; }
        if (data.walk !== undefined) { walk(); return; }
        if (data.regionsAll !== undefined) {
            walking += 1;
            // asked for once: the address form's list may already hold it
            if (state.regionsEntry && state.steps) { state.steps.answers.regions = state.regionsEntry; state.steps.regionsProblem = null; renderSteps(); focusStep(); }
            else loadStep('regions');
            return;
        }
        if (data.askAnyway !== undefined) { state.steps.askAnyway = true; renderSteps(); focusStep(); return; }
        if (data.showRequest) {
            const request = formRequest(data.showRequest);
            if (request) showRequest(request, data.showRequest === 'address' ? 'Search by address' : 'Search by reference');
            return;
        }
        if (data.candidate !== undefined) { choose(Number(data.candidate)); return; }
        // `detail` is 0 when a click comes from the keyboard: the focus then goes on to what comes next
        const typedIn = { focus: event.detail === 0 };
        if (data.unnarrow) { narrow(data.unnarrow, '', typedIn); return; }
        if (data.qPick) { narrow(data.qPick, data.value, typedIn); return; }
        if (data.qSkip) { skipQuestion(data.qSkip, true, target.closest('[data-questions]'), typedIn); return; }
        if (data.qUnskip) { skipQuestion(data.qUnskip, false, target.closest('[data-questions]'), typedIn); return; }
        if (data.qTyped) { askAsTyped(data.qTyped, typedIn); return; }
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
        if (data.coverageRefresh !== undefined || data.recheck !== undefined) { loadCoverage(); return; }
        if (data.hostReset !== undefined) { keepHost(''); afterHostChange(); return; }
        if (data.logClear !== undefined) { state.log = []; cleared = sequence; renderLog(); return; }
        if (data.reportFollow !== undefined) { const report = state.reports[Number(data.reportFollow)]; if (report) follow(report.feedback_id, Number(data.reportFollow)); return; }
        if (data.pick) { pick(data.pick, Number(data.i)); return; }
        if (data.stepChange) { changeStep(data.stepChange); return; }
        if (data.stepsToSearch !== undefined) { stepsToSearch(); return; }
        if (data.stepAll) { listAll(data.stepAll); return; }
        if (data.stepHint) {
            const key = data.stepHint;
            const value = stepHint(key)?.value;
            if (!value) return;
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
        s.pending.postal = (s.pending.postal || 0) + 1; // a list still on its way is not this code's
        if (!/^\d{5}$/.test(code)) {
            s.postalAsked = '';
            const box = document.querySelector('[data-step-options="postal"]');
            if (box) box.innerHTML = '<p class="cad-muted">A Spanish postal code has five digits.</p>';
            return;
        }
        s.postalAsked = code;
        loadStep('postal');
    }

    /** Another service answers from here on: what the last one said — its provinces, its lists — is dropped. */
    function afterHostChange() {
        state.coverage = null;
        state.exposesRequestId = null;
        forgetAnswers();
        renderConnection();
        renderSteps();
        setMode(state.mode);
        loadCoverage();
    }

    function forgetAnswers() {
        walking += 1;
        state.answers = { address: { list: null, property: null }, reference: { list: null, property: null }, steps: { list: null, property: null } };
        state.steps = null;
        state.regions = null;
        state.regionsEntry = null;
        regionsAsked = null;
    }

    /** Which examples the page offers, said by the person while the showcase does not know: kept for the tab and this environment, and the province step follows it. */
    function setExamples(set) {
        walking += 1;
        state.examplesSet = set === 'production' ? 'production' : 'sandbox';
        sessionStorage.setItem(EXAMPLES_KEY, `${config()?.id || ''}|${state.examplesSet}`);
        renderLead();
        if (!state.regionsEntry) fillRegionList(quickRegions(), { partial: true });
        if (state.steps) renderSteps();
    }

    /** The API details beside each answer, on or off: one class on the body, kept for the tab. */
    function setDetails(on) {
        state.details = !!on;
        sessionStorage.setItem(DETAILS_KEY, state.details ? 'on' : 'off');
        document.body.classList.toggle('cad-details', state.details);
        $$('input[name="api_details"]').forEach(input => { input.checked = state.details; });
    }

    function wire() {
        document.addEventListener('click', onClick);
        // the hero starts under the head (the title over the 3D ground): it needs the head's height (css/cadastre-building.css)
        const head = $('#flow-head'), hero = $('#cadb');
        if (head && hero && window.ResizeObserver) new ResizeObserver(() => hero.style.setProperty('--cad-head-h', `${head.offsetHeight}px`)).observe(head);
        // only the nav pill stays on screen (fixed, css/cadastre.css): the head keeps its room so the title starts under it
        const dock = $('#cad-nav-dock');
        if (head && dock && window.ResizeObserver) new ResizeObserver(() => head.style.setProperty('--cad-nav-dock-h', `${dock.offsetHeight}px`)).observe(dock);
        // the 3D building loads after the page: a property already on screen gets its way into it then
        document.addEventListener('cadastre:building-ready', () => { if (state.answers[state.mode]?.property?.entry?.ok) renderAnswer(); });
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
            if (input.dataset.qInput) typedQuestion(input);
            if (input.name === 'host') input.classList.remove('is-invalid');
        });
        document.addEventListener('change', (event) => {
            const input = event.target;
            if (input.name === 'api_details') setDetails(input.checked);
            // the address form's provinces: the whole list is asked for by its own option
            if (input.id === 'cad-address-region' && input.value === ALL_REGIONS) { input.value = ''; ensureRegions(); }
            if (input.name === 'steps_start') {
                walking += 1;
                state.steps = freshSteps(input.value);
                state.answers.steps = { list: null, property: null };
                renderSteps();
                renderAnswer();
                focusStep();
            }
            if (input.name === 'steps_match') {
                // the open step asks again with what is typed, the other way
                state.stepsMatch = input.value === 'starts_with' ? 'starts_with' : 'q';
                const open = state.steps && stepPlan().find(step => step.open);
                renderSteps();
                if (open && MIN_LETTERS[open.key] && document.querySelector(`[data-step-input="${open.key}"]`) && canAsk(open.key)) loadStep(open.key);
            }
            if (input.name === 'request_format' && requestOnScreen) { requestOnScreen.format = input.value; drawRequest(); }
            if (input.name === 'labels_language' && LABEL_LANGUAGES.includes(input.value)) relabel(input.value);
            if (input.name === 'verdict' || input.hasAttribute('data-correction-field')) {
                readFeedbackForm();
                const f = state.feedback;
                if (f.verdict === 'corrected' && !f.corrections.length) f.corrections.push({ field: 'surface', piece_id: '', stated_value: '' });
                drawFeedback();
            }
        });
        // Enter in a name's field asks for its list at any length, without waiting for the pause
        document.addEventListener('keydown', (event) => {
            const key = event.key === 'Enter' && event.target.dataset ? event.target.dataset.stepInput : '';
            if (!key || !MIN_LETTERS[key]) return;
            event.preventDefault();
            walking += 1;
            clearTimeout(debounced[key]);
            if (!(state.steps.typed[key] || '').trim() || asksTheSame(key)) return;
            loadStep(key);
        });
        // Enter in a question's field answers it: the value typed, or what is typed as it is
        document.addEventListener('keydown', (event) => {
            const part = event.key === 'Enter' && event.target.dataset ? event.target.dataset.qInput : '';
            if (!part) return;
            event.preventDefault();
            enterQuestion(part);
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
        state.grant = null;
        state.grantRefused = false;
        state.examplesSet = keptExamples();
        document.body.classList.toggle('cad-no-app', !hasApplication());
        setDetails(state.details);
        state.base = resolveHost();
        loadReports();
        fillCadastreSelect([]);
        renderExamples();
        renderConnection();
        renderLead();
        renderSteps();
        setMode(state.mode);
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
            const was = JSON.parse(environmentSignature);
            const is = JSON.parse(now);
            // the same application: the same entry, secret, host and — once it is known — application id; only what the showcase learnt about it changed
            const sameApp = [0, 1, 2, 3].every(i => is[i] === was[i]) && (is[4] === was[4] || !was[4]);
            environmentSignature = now;
            // the same application, now known to be sandbox or production: the examples and the provinces' order follow
            if (sameApp) {
                renderConnection();
                renderLead();
                if (!state.regionsEntry) fillRegionList(quickRegions(), { partial: true });
                if (state.steps && !state.steps.region && state.steps.start === 'region') renderStepOptions('region');
                return;
            }
            forgetAnswers();
            state.log = [];
            cleared = sequence;
            start();
        }, 1500);
    });

    window.InfoniteCadastre = { state, search, call, walk, setMode, explain, lacksGrant, recheck: loadCoverage, capability: CAPABILITY, capabilityDocs: CAPABILITIES_DOCS, get answer() { return announced; } };
})();
