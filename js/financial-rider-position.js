/**
 * financial-rider-position.js
 * A Financial Rider session's results, drawn the way a bank draws its global position: the banks
 * the person connected and what each holds, every product under its bank, an account's or a card's
 * movements, and the person's profile behind their avatar. A session whose banks returned two
 * different people says so on every screen.
 *
 * Every amount is one the bank returned, product by product. The one sum on any screen is what a
 * securities account holds of one kind (3 stocks, 3.000 €): it adds only the valuations the bank
 * gave, and never two currencies.
 *
 * It reads the results page's state — FR_RESULTS, inScope(), the session (currentSessionData) and
 * its environment (configObj) — and the entity helpers of financial-rider-entities.js. What every
 * flow's results draw the same way (figures, cards, the search, the document viewer, the profile)
 * is the results kit's: js/results-kit.js. Styles: css/financial-rider-position.css over
 * css/results-kit.css.
 */
(function () {
    'use strict';

    const FAMILIES = [
        { key: 'accounts', title: 'Accounts', one: 'account', many: 'accounts', icon: 'fa-solid fa-piggy-bank', features: ['accounts_read'], blurb: 'Current and savings accounts, with their balances and movements.' },
        { key: 'cards', title: 'Cards', one: 'card', many: 'cards', icon: 'fa-solid fa-credit-card', features: ['cards_read'], blurb: 'Debit, credit and prepaid cards, with their limits and movements.' },
        { key: 'deposits', title: 'Deposits', one: 'deposit', many: 'deposits', icon: 'fa-solid fa-vault', features: ['deposits_read'], blurb: 'Term deposits and savings products.' },
        { key: 'loans', title: 'Loans', one: 'loan', many: 'loans', icon: 'fa-solid fa-hand-holding-dollar', features: ['loans_read'], blurb: 'Loans and mortgages, with what is left to pay.' },
        { key: 'investments', title: 'Investments', one: 'portfolio', many: 'portfolios', icon: 'fa-solid fa-chart-line', features: ['investment_accounts_read', 'stocks_read', 'funds_read', 'pensions_read'], blurb: 'Securities accounts and what each one holds: stocks, funds and pension plans.' },
        { key: 'direct_debits', title: 'Direct debits', one: 'direct debit', many: 'direct debits', icon: 'fa-solid fa-money-bill-transfer', features: ['direct_debits_read'], blurb: 'The direct debits the banks hold, with their charges and the last receipt.' },
    ];

    /** What a securities account holds, kind by kind, in the order a bank's position lists them. */
    const HOLDING_KINDS = [
        { key: 'stocks', title: 'Stocks', one: 'stock', many: 'stocks', icon: 'fa-solid fa-chart-column' },
        { key: 'funds', title: 'Funds', one: 'fund', many: 'funds', icon: 'fa-solid fa-layer-group' },
        { key: 'pensions', title: 'Pension plans', one: 'pension plan', many: 'pension plans', icon: 'fa-solid fa-umbrella' },
    ];

    /**
     * The pension plans on a page of their own, besides Investments, which keeps them inside the
     * securities account that holds them. Its entry in the rail shows only when the session read one.
     */
    const PENSIONS = { key: 'pensions', title: 'Pension plans', one: 'pension plan', many: 'pension plans', icon: 'fa-solid fa-umbrella', features: ['pensions_read'], blurb: 'Each pension plan the banks hold: what was contributed, what it is worth and how it performs. Investments shows them too, inside the securities account that holds them.' };

    // ---------------------------------------------------------------- reading the results

    const RK = window.InfoniteResults;
    const {
        esc, has, plural, kindOf, titleCase, tidy, money, pct, qty, share, day, term, signOf, signOfRate,
        isRecord: isProduct, listOf, amount, fact, facts: factsHtml, ledger, meter, subLine, go,
        card: productCard, empty: emptyState, initials, fold, leaves, spellings, searchBox, searchNone,
    } = RK;

    const results = () => window.currentResultData || {};
    const data = () => results().data || {};

    /** A product's name: its alias when the alias is a name (some banks put a number there), else the product's. */
    function nameOf(product, fallback) {
        const alias = product.product_alias;
        return tidy(alias && /\p{L}/u.test(alias) ? alias : product.product_name || alias || fallback);
    }

    /** What the bank says the product is, when that is more than its name. */
    function describe(product) {
        const text = tidy(product.product_description);
        return text && text.toLowerCase() !== nameOf(product, '').toLowerCase() ? text : '';
    }

    /** A card's holder as the plastic embosses it: some banks separate name and surnames with an asterisk. */
    const holderName = (name) => tidy(String(name || '').replace(/\*/g, ' '));

    // ---------------------------------------------------------------- how a figure is written

    /** A card's expiry the way the plastic prints it: `2030-12-31` is 12/30. */
    const expiry = (value) => (/^\d{4}-\d{2}/.test(String(value || '')) ? `${String(value).slice(5, 7)}/${String(value).slice(2, 4)}` : '');

    /** An IBAN or a card number in groups of four, its mask as dots: «ES10 0182 •••• •••• •••• 0198». Other numbers as they came. */
    function grouped(identifier, { full = false } = {}) {
        const text = String((full ? identifier?.value || identifier?.masked : identifier?.masked || identifier?.value) || '').replace(/\s+/g, '');
        if (!text) return '';
        return ['iban', 'pan'].includes(identifier?.type) ? text.replace(/\*/g, '•').replace(/(.{4})(?=.)/g, '$1 ') : text;
    }

    /** The end of a number, for where the whole one does not fit: «•••• 0198». */
    const tail = (identifier) => {
        const text = String(identifier?.masked || identifier?.value || '').replace(/\s+/g, '');
        return text ? `•••• ${text.slice(-4)}` : '';
    };

    const TONES = { active: 'is-ok', booked: 'is-ok', pending: 'is-warn', suspended: 'is-warn', blocked: 'is-warn', cancelled: 'is-off', expired: 'is-off', failed: 'is-bad', reversed: 'is-bad' };
    const statusTag = (status) => (status && status !== 'unknown' ? `<span class="rk-tag ${TONES[status] || 'is-quiet'}">${esc(kindOf(status))}</span>` : '');
    const kindTag = (subFamily) => (subFamily ? `<span class="rk-tag">${esc(kindOf(subFamily))}</span>` : '');

    // ---------------------------------------------------------------- the products, bank by bank

    /** The family's products that the bank filter lets through (anything that is not a product is left out). */
    function productsOf(familyKey, scoped = true) {
        const items = (Array.isArray(data()[familyKey]) ? data()[familyKey] : []).filter(isProduct).map(product => ({ product }));
        return scoped ? items.filter(item => inScope(item.product)) : items;
    }

    /**
     * A product drawn whatever its shape: one the bank sent in a form this page does not expect
     * takes its place as a note pointing at the raw JSON, and the rest of the view still draws.
     */
    function safely(draw, args, shape = 'card') {
        return RK.safely(draw, args, () => {
            const product = args.find(isProduct);
            const name = (isProduct(product) && (product.product_alias || product.product_name || product.beneficiary?.name || product.id)) || 'A product';
            const note = 'It came in a shape this demo does not draw. RAW JSON shows it as the bank returned it.';
            if (shape === 'tr') return `<tr><td colspan="5"><b>${esc(name)}</b><small>${note}</small></td></tr>`;
            if (shape === 'row') return `<div class="frp-row"><span class="frp-row-main"><b>${esc(name)}</b><small>${note}</small></span></div>`;
            return RK.broken(name, note);
        });
    }

    /** Whether the session was created to read the family at all. */
    function requested(family) {
        const features = requestedFeatures();
        return !features.length || family.features.some(code => features.includes(code));
    }

    /** The products, bank by bank in the order the session connected them, the unmatched last. */
    function byBank(items, bankOf = (item) => bankOfProduct(FR_RESULTS.banks, item.product)) {
        const groups = [...FR_RESULTS.banks.values()].map(bank => ({ bank, items: [] }));
        const unmatched = { bank: null, items: [] };
        items.forEach(item => {
            const bank = bankOf(item);
            (bank ? groups.find(group => group.bank.key === bank.key) : unmatched).items.push(item);
        });
        return [...groups, unmatched].filter(group => group.items.length);
    }

    const bankLogo = (bank, size = '') => bank
        ? `<span class="rk-logo ${size}"><img src="${engineLogoUrl(bank.engines[0].code)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('i'), {className: 'fa-solid fa-building-columns'}))"></span>`
        : `<span class="rk-logo ${size} is-unknown"><i class="fa-solid fa-circle-question"></i></span>`;

    /** The name of a bank no connection of the session reads: its entity code, if the product gives one. */
    function strangerName(product) {
        const entity = (entityOfProduct(product) || '').split(':').pop();
        return entity ? `Entity ${entity}` : 'Unknown bank';
    }

    /** A product's bank in a line: its logo and name, or the entity no connection reads. */
    function bankLine(product, bank = bankOfProduct(FR_RESULTS.banks, product)) {
        return `${bankLogo(bank, 'xs')}<span>${esc(bank ? bank.name : strangerName(product))}</span>`;
    }

    /** The session's own account an identifier names, when the session read it. */
    const idOf = (identifier) => (identifier && typeof identifier === 'object' ? String(identifier.value || '').replace(/\s+/g, '').toUpperCase() : '');
    function accountNamed(identifier) {
        const key = idOf(identifier);
        return key ? listOf(data().accounts).filter(isProduct).find(account => idOf(account.identifier) === key) || null : null;
    }

    /** A fact naming an account: a way to it when the session read it, with its number's end under; its number's end otherwise. */
    function accountFact(label, identifier, options = {}) {
        if (!identifier || !(identifier.masked || identifier.value)) return null;
        const account = accountNamed(identifier);
        const number = `<span class="rk-mono" title="${esc(grouped(identifier))}">${esc(tail(identifier))}</span>`;
        if (!account) return fact(label, number, options);
        const link = `<button type="button" class="rk-inline-link" title="${esc(grouped(identifier))}" onclick="event.stopPropagation(); FRP.showAccount('${esc(account.id)}')"><span>${esc(nameOf(account, 'Account'))}</span><i class="fa-solid fa-chevron-right"></i></button>`;
        return fact(label, link, { ...options, sub: number });
    }

    // ---------------------------------------------------------------- securities accounts and what they hold

    /** Whether a holding sits in a securities account: the account it names is that one. */
    function holds(account, product) {
        const mine = account.identifier;
        const named = product.account;
        if (!idOf(mine) || idOf(mine) !== idOf(named)) return false;
        return !mine.entity_code || !named.entity_code || mine.entity_code === named.entity_code;
    }

    /**
     * The investments as portfolios: each securities account the bank returned, with the holdings
     * that name it, and — bank by bank — one more for the holdings no returned account holds, grouped
     * by the account they name when they name one.
     */
    function portfolios(scoped = true) {
        const own = data().investments || {};
        const list = (Array.isArray(own.accounts) ? own.accounts : [])
            .filter(isProduct)
            .filter(account => !scoped || inScope(account))
            .map(account => ({ account, bank: bankOfProduct(FR_RESULTS.banks, account), named: null, holdings: [] }));
        const loose = new Map();
        HOLDING_KINDS.forEach(kind => (Array.isArray(own[kind.key]) ? own[kind.key] : []).filter(isProduct).forEach(product => {
            if (scoped && !inScope(product)) return;
            const home = list.find(folio => holds(folio.account, product));
            if (home) return home.holdings.push({ product, kind: kind.key });
            const bank = bankOfProduct(FR_RESULTS.banks, product);
            const key = `${bank?.key || '?'}|${idOf(product.account)}`;
            if (!loose.has(key)) loose.set(key, { account: null, bank, named: idOf(product.account) ? product.account : null, holdings: [] });
            loose.get(key).holdings.push({ product, kind: kind.key });
        }));
        return [...list, ...loose.values()];
    }

    const folioTitle = (folio) => (folio.account ? nameOf(folio.account, 'Securities account') : folio.named ? `Securities account ${folio.named.value}` : 'Outside a securities account');

    /**
     * The sum of the valuations the bank gave, currency by currency: a holding without one adds
     * nothing, and two currencies are never added together.
     */
    function sumOf(products) {
        const valued = products.filter(product => has(product.valuation));
        const cents = new Map();
        valued.forEach(({ valuation }) => cents.set(valuation.currency || '', (cents.get(valuation.currency || '') || 0) + Math.round(Number(valuation.amount) * 100)));
        const text = [...cents].map(([currency, total]) => money({ amount: total / 100, currency })).join(' + ');
        const missing = products.length - valued.length;
        return { text, note: missing ? `The sum of the ${plural(valued.length, 'valuation', 'valuations')} the bank returned: ${plural(missing, 'holding has', 'holdings have')} none.` : 'The sum of the valuations the bank returned.' };
    }

    /** What a portfolio holds, kind by kind: how many, and what their valuations add up to. */
    function composition(folio) {
        const parts = HOLDING_KINDS.map(kind => {
            const own = folio.holdings.filter(holding => holding.kind === kind.key).map(holding => holding.product);
            if (!own.length) return '';
            const total = sumOf(own);
            return `<span class="frp-comp" title="${esc(total.text ? total.note : '')}"><i class="${kind.icon}"></i>${plural(own.length, kind.one, kind.many)}${total.text ? `<b>${total.text}</b>` : ''}</span>`;
        }).join('');
        return parts || '<span class="frp-comp is-empty"><i class="fa-regular fa-folder-open"></i>No holdings returned</span>';
    }

    /** How a bank's investments read in a chip: its securities accounts, and the holdings outside them. */
    function investmentCount(products) {
        const accounts = products.filter(entry => entry.family === 'investments.accounts').map(entry => entry.product);
        const loose = products.filter(entry => entry.family !== 'investments.accounts' && !accounts.some(account => holds(account, entry.product))).length;
        const parts = [
            accounts.length ? plural(accounts.length, 'securities account', 'securities accounts') : '',
            loose ? plural(loose, accounts.length ? 'other holding' : 'holding', accounts.length ? 'other holdings' : 'holdings') : '',
        ].filter(Boolean);
        return parts.length ? `<span class="frp-count"><i class="fa-solid fa-chart-line"></i>${parts.join(' · ')}</span>` : '';
    }

    // ---------------------------------------------------------------- the person

    const profile = () => data().customer?.profile || null;

    /** The flag a session raises when its banks returned different people, if it did. */
    const crossedIdentity = () => listOf(results().messages).find(message => message.message_id === 'crossed_identity') || null;
    const identityMismatch = () => listOf(results().messages).find(message => message.message_id === 'profile_identity_mismatch') || null;

    /** The banner every screen of the position carries while the banks disagree on who the person is. */
    function renderIdentityBanner() {
        RK.identityBanner(document.getElementById('identityBanner'), {
            flag: crossedIdentity(),
            detail: identityMismatch()?.message,
            fallback: 'Two banks returned a different identity for this session.',
        });
    }

    /** The bar over every view: which bank, and the person whose position it is. */
    function renderBar() {
        const bar = document.getElementById('bankFilter');
        if (!bar) return;
        const banks = [...FR_RESULTS.banks.values()];
        const unmatched = allProducts(data()).some(({ product }) => isUnmatched(product));
        const chips = [{ key: 'all', label: 'All banks', icon: '<i class="fa-solid fa-layer-group"></i>' }]
            .concat(banks.map(bank => ({ key: bank.key, label: bank.name, icon: `<img src="${engineLogoUrl(bank.engines[0].code)}" alt="" onerror="this.remove()">` })))
            .concat(unmatched ? [{ key: 'unmatched', label: 'Not matched', icon: '<i class="fa-solid fa-circle-question"></i>' }] : []);
        const person = profile();
        const filters = chips.length > 2 || unmatched ? `
            <div class="frp-bar-banks">
                <span class="frp-bar-label">Bank</span>
                ${chips.map(chip => `<button type="button" class="fr-bank-filter ${FR_RESULTS.filter === chip.key ? 'is-on' : ''}" onclick="setBankFilter('${chip.key}')">${chip.icon}<span>${esc(chip.label)}</span></button>`).join('')}
            </div>` : '<div class="frp-bar-banks"></div>';
        const me = person ? RK.personChip(person, { alert: !!crossedIdentity(), open: 'FRP.openProfile()' }) : '';
        bar.classList.remove('hidden');
        bar.innerHTML = filters + me;
        renderIdentityBanner();
        renderRailCounts();
    }

    /** The rail's counts: how many of each family the bank filter lets through; a family with none goes quiet. */
    function renderRailCounts() {
        const count = { investments: () => portfolios().length, pensions: () => pensionPlans().length };
        document.querySelectorAll('.rk-rail-item [data-count]').forEach(slot => {
            let n = 0;
            try { n = (count[slot.dataset.count] || (() => productsOf(slot.dataset.count).length))(); } catch { n = 0; }
            slot.textContent = n ? String(n) : '';
            slot.closest('.rk-rail-item')?.classList.toggle('is-empty', !n);
        });
        // the profile has an entry of its own (beside the avatar) only when a bank returned one
        const hasProfile = !!profile();
        document.querySelectorAll('[data-profile-entry]').forEach(entry => { entry.style.display = hasProfile ? '' : 'none'; });
        // the pension plans have an entry only when the session read one
        const pensions = document.getElementById('nav-pensions');
        if (pensions) {
            let any = false;
            try { any = pensionPlans(false).length > 0; } catch { any = false; }
            pensions.style.display = any ? '' : 'none';
        }
    }

    // ---------------------------------------------------------------- the profile, behind the avatar

    function openProfile() {
        RK.openProfile(profile(), { flag: crossedIdentity(), flagText: "The banks disagree on who this person is: this profile is the first bank's." });
    }

    // ---------------------------------------------------------------- whose the money is

    /** What a balance or a payment in the person's favour is called, wherever it is drawn. */
    const FAVOUR = 'In your favour';

    /**
     * Whether a card's or a loan's balance, or their next payment, is in the person's favour. The
     * sign is the one the API returned and is only read here, never changed: what the person owes is
     * negative, what is theirs is positive. Owing is what a credit card or a loan usually says, so a
     * debt is drawn as it came, like any other figure. A figure in favour is the one that must not
     * pass for a debt (0,02 € would read as two cents spent), so it carries its plus sign, its own
     * name and its own colour. An amount the bank did not give (`NaN`) is neither of the two.
     */
    const inFavour = (value) => has(value) && Number(value.amount) > 0;

    /** A balance or a payment as it is written: what is in the person's favour, with its plus sign. */
    const standing = (value) => (inFavour(value) ? money(value, { sign: true }) : money(value));
    const favourTone = (value) => (inFavour(value) ? 'is-favour' : '');

    /** The name a figure in favour goes by, in the place of «Used» or «Outstanding». */
    const favourMark = () => `<span class="frp-favour"><i class="fa-solid fa-circle-plus"></i>${FAVOUR}</span>`;

    /** The next payment of a card or a loan: owed, as it came; in the person's favour, said so over its date. */
    function nextPayment(value, date) {
        const when = date ? day(date) : '';
        const sub = inFavour(value) ? `<em class="frp-favour-word">${FAVOUR}</em>${when ? ` · ${when}` : ''}` : when;
        return fact('Next payment', has(value) ? standing(value) : '', { tone: favourTone(value), sub });
    }

    // ---------------------------------------------------------------- the pieces a product is drawn with

    /** The figure a product is read by in a list, or null when the bank returned none; `favour` when it is the person's. */
    function headline(familyKey, p) {
        const pick = (...pairs) => pairs.find(([, value]) => has(value)) || null;
        const owed = (label, value) => [inFavour(value) ? FAVOUR : label, value];
        const found = {
            accounts: () => pick(['Available', p.available], ['Booked', p.booked]),
            cards: () => pick(owed('Used', p.disposed), ['Available', p.available]),
            deposits: () => pick(['Balance', p.balance], ['Available', p.available]),
            loans: () => pick(owed('Outstanding', p.outstanding_balance)),
            pensions: () => pick(['Valuation', p.valuation]),
            direct_debits: () => pick(['Last charge', lastCharge(p)?.amount]),
        }[familyKey]?.();
        return found ? { label: found[0], value: found[1], favour: found[0] === FAVOUR } : null;
    }

    /**
     * A headline's name and figure as they are drawn: the favour mark and the plus sign when it is the
     * person's, with a line under the mark (`note`) where there is room to say what that means.
     */
    const headLabel = (head, note = '') => (head.favour ? favourMark() + (note ? `<small class="frp-favour-note">${note}</small>` : '') : head.label);
    const headFigure = (head) => (head.favour ? standing(head.value) : money(head.value));

    /** How much of a loan is repaid — only when the bank gave both what it lent and what is left. */
    function repaid(p) {
        if (!has(p.initial_balance) || !has(p.outstanding_balance)) return null;
        const lent = Math.abs(Number(p.initial_balance.amount));
        // a balance in the person's favour leaves nothing to repay
        const left = inFavour(p.outstanding_balance) ? 0 : Math.abs(Number(p.outstanding_balance.amount));
        return lent && left <= lent * 1.0001 ? { part: 1 - left / lent, left } : null;
    }

    /** How much of a credit card's limit is in use — only when the bank gave both the limit and what is drawn. */
    function inUse(p) {
        if (!has(p.limit) || !has(p.disposed)) return null;
        const limit = Math.abs(Number(p.limit.amount));
        if (!limit) return null;
        // a balance in the holder's favour draws on no credit: none of the limit is in use
        const part = inFavour(p.disposed) ? 0 : Math.abs(Number(p.disposed.amount)) / limit;
        return { part, tone: part >= 0.9 ? 'is-high' : part >= 0.7 ? 'is-mid' : '' };
    }

    // ---------------------------------------------------------------- the global position

    /** One line of a family's list: the product, its bank and the figure that bank returned for it. */
    function row(familyKey, p) {
        const head = headline(familyKey, p);
        const debit = familyKey === 'direct_debits';
        const title = debit ? tidy(p.beneficiary?.name || 'Direct debit') : nameOf(p, 'Product');
        const number = debit ? tail(p.account) : ['loans', 'deposits', 'pensions'].includes(familyKey) ? (p.identifier?.value || p.contract?.value || '') : grouped(p.identifier);
        const open = familyKey === 'accounts' ? `FRP.showAccount('${esc(p.id)}')` : familyKey === 'cards' ? `FRP.showCard('${esc(p.id)}')` : `switchDashboardView('${familyKey}')`;
        return `
            <button type="button" class="frp-row" onclick="${open}">
                <span class="frp-row-main">
                    <b title="${esc(title)}">${esc(title)}</b>
                    <small>${bankLine(p)}${number ? `<i class="rk-dot"></i><span class="rk-mono">${esc(number)}</span>` : ''}</small>
                </span>
                ${head ? `<span class="frp-row-figure ${head.favour ? 'is-favour' : ''}"><b class="${signOf(head.value) === 'is-negative' && head.label === 'Available' ? 'is-negative' : ''}">${headFigure(head)}</b><small>${head.favour ? '<i class="fa-solid fa-circle-plus"></i>' : ''}${head.label}</small></span>` : ''}
                <i class="fa-solid fa-chevron-right frp-row-go"></i>
            </button>`;
    }

    /** A portfolio in the position: the securities account (or the holdings outside one), and what it holds. */
    function folioRow(folio) {
        const account = folio.account;
        const anchor = account || folio.holdings[0]?.product || {};
        const number = account ? account.identifier?.value : folio.named?.value;
        return `
            <button type="button" class="frp-row" onclick="switchDashboardView('investments')">
                <span class="frp-row-main">
                    <b title="${esc(folioTitle(folio))}">${esc(folioTitle(folio))}</b>
                    <small>${bankLine(anchor, folio.bank)}${number ? `<i class="rk-dot"></i><span class="rk-mono">${esc(number)}</span>` : ''}</small>
                    <span class="frp-comps">${composition(folio)}</span>
                </span>
                ${account && has(account.valuation) ? `<span class="frp-row-figure"><b>${money(account.valuation)}</b><small>Valuation</small></span>` : ''}
                <i class="fa-solid fa-chevron-right frp-row-go"></i>
            </button>`;
    }

    function renderOverview() {
        const person = profile();
        const banks = [...FR_RESULTS.banks.values()];
        const all = allProducts(data());
        const counts = (items) => FAMILIES.map(family => {
            if (family.key === 'investments') return investmentCount(items.filter(entry => entry.family.startsWith('investments.')));
            const n = items.filter(entry => entry.family === family.key).length;
            return n ? `<span class="frp-count"><i class="${family.icon}"></i>${plural(n, family.one, family.many)}</span>` : '';
        }).join('');
        const bankCards = banks.map(bank => {
            const items = all.filter(({ product }) => bankOfProduct(FR_RESULTS.banks, product)?.key === bank.key);
            const on = FR_RESULTS.filter === bank.key;
            return `
                <article class="frp-bank ${on ? 'is-on' : ''}">
                    <div class="frp-bank-head">
                        ${bankLogo(bank, 'lg')}
                        <div class="min-w-0">
                            <b>${esc(bank.name)}</b>
                            <small><img src="${flagUrl(bank.country)}" alt=""> Entity ${esc(String(bank.entity).padStart(4, '0'))}</small>
                        </div>
                    </div>
                    <div class="frp-bank-counts">${counts(items) || '<span class="rk-muted">Nothing read from this bank.</span>'}</div>
                    <button type="button" class="frp-bank-action" onclick="setBankFilter('${on ? 'all' : bank.key}')">${on ? '<i class="fa-solid fa-xmark"></i> Show every bank' : '<i class="fa-solid fa-filter"></i> Only this bank'}</button>
                </article>`;
        }).join('');
        const unmatched = all.filter(({ product }) => isUnmatched(product));
        const orphan = unmatched.length ? `
            <article class="frp-bank is-unknown ${FR_RESULTS.filter === 'unmatched' ? 'is-on' : ''}">
                <div class="frp-bank-head">${bankLogo(null, 'lg')}<div class="min-w-0"><b>Not matched</b><small>No connection of this session reads their entity</small></div></div>
                <div class="frp-bank-counts">${counts(unmatched)}</div>
                <button type="button" class="frp-bank-action" onclick="setBankFilter('${FR_RESULTS.filter === 'unmatched' ? 'all' : 'unmatched'}')">${FR_RESULTS.filter === 'unmatched' ? '<i class="fa-solid fa-xmark"></i> Show every bank' : '<i class="fa-solid fa-filter"></i> Only these'}</button>
            </article>` : '';
        // the pension plans have their own list too, after the portfolios that hold them
        const listed = FAMILIES.flatMap(family => (family.key === 'investments' ? [family, PENSIONS] : [family]));
        const sections = listed.filter(requested).map(family => {
            const lines = family.key === 'investments'
                ? portfolios().map(folio => safely(folioRow, [folio], 'row'))
                : family.key === PENSIONS.key
                    ? pensionPlans().map(item => safely(row, [PENSIONS.key, item.product], 'row'))
                    : productsOf(family.key).map(item => safely(row, [family.key, item.product], 'row'));
            if (!lines.length) return '';
            return `
                <section class="rk-section">
                    <div class="rk-section-head">
                        <span class="rk-section-label"><i class="${family.icon}"></i> ${family.title}<em>${lines.length}</em></span>
                        <button type="button" class="rk-link" onclick="switchDashboardView('${family.key}')">See all <i class="fa-solid fa-chevron-right"></i></button>
                    </div>
                    <div class="frp-list">${lines.join('')}</div>
                </section>`;
        }).join('');
        return `
            <div class="rk-page">
                <header class="rk-head">
                    <div class="min-w-0">
                        <span class="rk-eyebrow">Global position</span>
                        <div class="frp-hello">
                            <h2 class="rk-title">${person ? `Hello, ${esc(titleCase(person.name))}` : 'Global position'}</h2>
                            ${person ? `<button type="button" class="frp-view-profile" onclick="FRP.openProfile()"><span class="frp-view-profile-icon"><i class="fa-solid fa-id-card"></i></span><span>View profile</span><i class="fa-solid fa-arrow-right"></i></button>` : ''}
                        </div>
                        <p class="rk-sub">${plural(banks.length, 'bank', 'banks')} connected in this session, and what each of them holds.</p>
                    </div>
                </header>
                <section class="rk-section">
                    <div class="rk-section-head"><span class="rk-section-label"><i class="fa-solid fa-building-columns"></i> Connected banks<em>${banks.length}</em></span></div>
                    <div class="frp-banks">${bankCards + orphan || '<p class="rk-muted">No connection recorded for this session.</p>'}</div>
                </section>
                ${sections || emptyState('fa-solid fa-box-open', 'Nothing to show', FR_RESULTS.filter === 'all' ? 'The banks returned no product.' : 'This bank returned no product.')}
            </div>`;
    }

    // ---------------------------------------------------------------- a family, bank by bank

    const cardOf = {
        accounts: (p) => {
            const head = headline('accounts', p);
            const holders = listOf(p.holders).map(holder => titleCase(holder.name)).filter(Boolean);
            return productCard({
                open: `FRP.showAccount('${esc(p.id)}')`,
                title: nameOf(p, 'Account'),
                tags: kindTag(p.sub_family),
                sub: subLine(`<span class="rk-mono">${esc(grouped(p.identifier))}</span>`, esc(describe(p))),
                main: head ? amount(head.label, money(head.value), { tone: signOf(head.value) === 'is-negative' ? 'is-negative' : '' }) : '',
                facts: [
                    head?.label !== 'Booked' ? fact('Booked', money(p.booked)) : null,
                    fact('Opened', p.opening_date ? day(p.opening_date) : ''),
                    fact(holders.length > 1 ? 'Holders' : 'Holder', `<span title="${esc(holders.join(', '))}">${esc(holders.join(', '))}</span>`),
                    fact('Movements', String(listOf(p.transactions).length)),
                ],
                foot: go('See movements'),
            });
        },
        cards: (p) => {
            const head = headline('cards', p);
            const use = inUse(p);
            const told = use && head?.label !== 'Available' && has(p.available);
            return productCard({
                open: `FRP.showCard('${esc(p.id)}')`,
                title: nameOf(p, 'Card'),
                tags: kindTag(p.sub_family) + statusTag(p.status),
                sub: subLine(`<span class="rk-mono">${esc(grouped(p.identifier))}</span>`, esc(titleCase(p.identifier?.brand)), esc(describe(p))),
                main: head ? amount(headLabel(head), headFigure(head), { tone: head.favour ? 'is-favour' : '' }) : '',
                gauge: use ? meter(use.part, { left: `<b>${share(use.part)}</b> of the limit in use`, right: told ? `${money(p.available)} available` : '', tone: use.tone }) : '',
                facts: [
                    head?.label !== 'Available' && has(p.available) && !told ? fact('Available', money(p.available)) : null,
                    fact('Limit', has(p.limit) ? money(p.limit) : ''),
                    nextPayment(p.payment_amount, p.next_payment_date),
                    fact('Expires', expiry(p.expiration_date)),
                    accountFact('Linked account', p.linked_account),
                ],
                foot: go('See movements'),
            });
        },
        deposits: (p) => {
            const head = headline('deposits', p);
            return productCard({
                title: nameOf(p, 'Deposit'),
                tags: kindTag(p.sub_family),
                sub: subLine(p.contract?.value ? `<span class="rk-mono">${esc(p.contract.value)}</span>` : '', esc(describe(p))),
                main: head ? amount(head.label, money(head.value)) : '',
                facts: [
                    head?.label !== 'Available' && has(p.available) ? fact('Available', money(p.available)) : null,
                    fact('Goal', has(p.goal_amount) ? money(p.goal_amount) : ''),
                    fact('Interest', pct(p.interest_rate), { sub: esc(p.interest_rate?.description || '') }),
                    fact('Term', term(p.start_date, p.last_date), { sub: p.start_date ? `From ${day(p.start_date)}` : '' }),
                    accountFact('Account', p.account),
                ],
            });
        },
        loans: (p) => {
            const periods = p.total_periods ? `${p.current_period ?? '—'} of ${p.total_periods}` : '';
            const head = headline('loans', p);
            const paid = repaid(p);
            return productCard({
                title: nameOf(p, 'Loan'),
                tags: kindTag(p.sub_family),
                sub: subLine(p.identifier?.value ? `<span class="rk-mono">${esc(p.identifier.value)}</span>` : '', esc(describe(p))),
                main: head ? amount(headLabel(head), headFigure(head), { tone: head.favour ? 'is-favour' : '' }) : '',
                gauge: paid ? meter(paid.part, { left: `<b>${share(paid.part)}</b> repaid`, right: `${money({ ...p.outstanding_balance, amount: paid.left })} left of ${money(p.initial_balance)}` }) : '',
                facts: [
                    paid ? null : fact('Initial amount', has(p.initial_balance) ? money(p.initial_balance) : ''),
                    nextPayment(p.next_payment_amount, p.next_payment_date),
                    fact('Interest', pct(p.interest_rate), { sub: esc(p.interest_rate?.description || '') }),
                    fact('Term', term(p.begin_date, p.end_date), { sub: p.renovation_date ? `Renewal ${day(p.renovation_date)}` : p.end_date ? `Ends ${day(p.end_date)}` : '' }),
                    fact('Instalments', periods, { sub: p.pending_periods !== undefined && p.pending_periods !== null ? `${plural(Number(p.pending_periods), 'instalment', 'instalments')} left` : '' }),
                    accountFact('Account', p.linked_account),
                ],
            });
        },
        direct_debits: (p) => {
            const charges = chargesOf(p);
            const last = charges[0];
            const receipt = listOf(p.attachments).find(file => file && file.id);
            const beneficiary = p.beneficiary || {};
            return productCard({
                title: tidy(beneficiary.name || 'Direct debit'),
                tags: statusTag(p.status),
                sub: subLine(beneficiary.identifier ? `<span title="The creditor's SEPA identifier">Creditor <span class="rk-mono">${esc(beneficiary.identifier)}</span></span>` : '', beneficiary.tax_id ? `Tax ID <span class="rk-mono">${esc(beneficiary.tax_id)}</span>` : '', esc([kindOf(p.sub_family).toUpperCase(), titleCase(p.customer_segment)].filter(Boolean).join(' · '))),
                main: last && has(last.amount) ? amount('Last charge', money(last.amount), { sub: day(last.payment_date || last.issue_date) }) : '',
                facts: [
                    fact('Mandate', p.debit_reference ? `<span class="rk-mono" title="${esc(p.debit_reference)}">${esc(p.debit_reference)}</span>` : '', { wide: true }),
                    accountFact('Charged to', p.account),
                    fact('Payer', p.payer?.name ? `<span title="${esc(titleCase(p.payer.name))}">${esc(titleCase(p.payer.name))}</span>` : '', { sub: esc(p.payer?.identifier || '') }),
                    fact('Collects into', beneficiary.account ? `<span class="rk-mono">${esc(tail(beneficiary.account))}</span>` : ''),
                ],
                below: last?.concept ? `<p class="frp-concept" title="${esc(last.concept)}"><span>Concept</span>${esc(last.concept)}</p>` : '',
                foot: `
                    <button type="button" class="rk-toggle" aria-expanded="false" ${charges.length ? 'onclick="FRP.toggleCharges(this)"' : 'disabled'}><i class="fa-solid fa-chevron-right"></i>${charges.length ? `${plural(charges.length, 'charge', 'charges')} read` : 'No charge read'}</button>
                    ${receipt ? `<button type="button" class="frp-receipt" title="Open ${esc(receipt.content_name || 'the receipt')}" onclick="FRP.openReceipt(this, '${esc(receipt.id)}')"><i class="fa-solid fa-file-pdf"></i><span>Last receipt</span><i class="fa-solid fa-up-right-from-square"></i></button>` : ''}`,
                after: charges.length ? `<div class="frp-charges">${chargesTable(charges, receipt)}</div>` : '',
            });
        },
    };

    /** A direct debit's charges, newest first. */
    const chargesOf = (p) => [...listOf(p.transactions)].sort((a, b) => String(b.payment_date || b.issue_date || '').localeCompare(String(a.payment_date || a.issue_date || '')));
    const lastCharge = (p) => chargesOf(p)[0] || null;

    /** The charges a direct debit produced; the newest carries the receipt the bank gave for it. */
    function chargesTable(charges, receipt) {
        const rows = charges.map((charge, index) => {
            const paid = charge.payment_date || charge.issue_date;
            const issued = charge.issue_date && charge.payment_date && day(charge.issue_date) !== day(charge.payment_date) ? `<small>Issued ${day(charge.issue_date)}</small>` : '';
            const clip = index === 0 && receipt ? `<button type="button" class="frp-clip" title="Open the receipt: ${esc(receipt.content_name || '')}" onclick="FRP.openReceipt(this, '${esc(receipt.id)}')"><i class="fa-solid fa-paperclip"></i></button>` : '';
            return `
                <tr>
                    <td class="frp-tx-date"><b>${day(paid)}</b>${issued}</td>
                    <td class="frp-charge-concept">${esc(charge.concept || '—')}</td>
                    <td class="frp-tx-kind">${charge.status ? `<span class="rk-pill ${TONES[charge.status] || ''}">${esc(kindOf(charge.status))}</span>` : ''}</td>
                    <td class="frp-tx-amount"><b>${money(charge.amount)}</b>${clip}</td>
                </tr>`;
        }).join('');
        return `<table class="rk-table"><thead><tr><th>Paid</th><th>Concept</th><th class="frp-tx-kind">Status</th><th class="text-right">Amount</th></tr></thead><tbody>${rows}</tbody></table>`;
    }

    /** A bank's heading inside a family: its logo, its name and how much of the family it holds. */
    function groupHead(bank, count) {
        return `<div class="frp-group">${bankLogo(bank, 'sm')}<b>${bank ? esc(bank.name) : 'Not matched'}</b><small>${count}</small><span class="frp-group-rule"></span></div>`;
    }

    const familyHead = (family) => RK.head(family.icon, family.title, family.blurb);

    function renderFamily(familyKey) {
        const family = FAMILIES.find(f => f.key === familyKey);
        const head = familyHead(family);
        if (!requested(family)) {
            return `<div class="rk-page">${head}${emptyState('fa-solid fa-lock', 'Not requested', 'The session was not created to read this family, so no bank was asked for it.')}</div>`;
        }
        if (familyKey === 'investments') return renderInvestments(head);
        const items = productsOf(familyKey);
        if (!items.length) {
            return `<div class="rk-page">${head}${emptyState(family.icon, `No ${family.many}`, FR_RESULTS.filter === 'all' ? `The banks returned no ${family.one}.` : `This bank returned no ${family.one}.`)}</div>`;
        }
        const groups = byBank(items).map(group => `
            <section class="frp-bank-group">
                ${groupHead(group.bank, plural(group.items.length, family.one, family.many))}
                <div class="frp-cards">${group.items.map(item => safely(cardOf[familyKey], [item.product])).join('')}</div>
            </section>`).join('');
        return `<div class="rk-page">${head}${groups}</div>`;
    }

    // ---------------------------------------------------------------- investments: each account and what it holds

    function renderInvestments(head) {
        const folios = portfolios();
        if (!folios.length) {
            return `<div class="rk-page">${head}${emptyState('fa-solid fa-chart-line', 'No investments', FR_RESULTS.filter === 'all' ? 'The banks returned no securities account and no holding.' : 'This bank returned no securities account and no holding.')}</div>`;
        }
        const groups = byBank(folios, folio => folio.bank).map(group => {
            const accounts = group.items.filter(folio => folio.account).length;
            const loose = group.items.filter(folio => !folio.account).reduce((n, folio) => n + folio.holdings.length, 0);
            const count = [accounts ? plural(accounts, 'securities account', 'securities accounts') : '', loose ? plural(loose, accounts ? 'other holding' : 'holding', accounts ? 'other holdings' : 'holdings') : ''].filter(Boolean).join(' · ');
            return `
                <section class="frp-bank-group">
                    ${groupHead(group.bank, count)}
                    <div class="frp-cards">${group.items.map(folio => safely(folioCard, [folio])).join('')}</div>
                </section>`;
        }).join('');
        return `<div class="rk-page">${head}${groups}</div>`;
    }

    /** A securities account (or the holdings outside one): its own figures, then a table of what it holds. */
    function folioCard(folio) {
        const a = folio.account;
        const sub = a
            ? subLine(a.identifier?.value ? `<span class="rk-mono">${esc(a.identifier.value)}</span>` : '', esc(describe(a)), a.valuation_date ? `Valued ${day(a.valuation_date)}` : '')
            : `<span>${folio.named ? 'The bank returned what this account holds, not the account itself.' : 'Holdings the bank returned without a securities account to hold them.'}</span>`;
        return `
            <article class="rk-card frp-folio ${a ? '' : 'is-loose'}">
                <header class="rk-card-head">
                    <span class="frp-folio-icon"><i class="fa-solid ${a ? 'fa-briefcase' : 'fa-layer-group'}"></i></span>
                    <div class="rk-card-id">
                        <div class="rk-card-title"><h3 title="${esc(folioTitle(folio))}">${esc(folioTitle(folio))}</h3>${a ? '' : '<span class="rk-tag is-quiet">No account returned</span>'}</div>
                        <div class="rk-card-sub">${sub}</div>
                    </div>
                    ${a && has(a.valuation) ? amount('Valuation', money(a.valuation)) : ''}
                </header>
                ${a ? factsHtml([
                    fact('Gain', has(a.appreciation) ? money(a.appreciation, { sign: true }) : '', { tone: signOf(a.appreciation) }),
                    fact('Return', pct(a.performance, { sign: true }), { tone: signOfRate(a.performance), sub: esc(a.performance?.description || '') }),
                    fact('Holdings', folio.holdings.length ? String(folio.holdings.length) : ''),
                    fact('Segment', esc(titleCase(a.customer_segment))),
                ]) : ''}
                ${holdingsTable(folio)}
            </article>`;
    }

    /** What a portfolio holds, kind after kind, each kind headed by how many there are and what they add up to. */
    function holdingsTable(folio) {
        if (!folio.holdings.length) return '<p class="frp-folio-empty"><i class="fa-regular fa-folder-open"></i>The bank returned no holding in this account.</p>';
        const valuedOn = folio.account?.valuation_date;
        const body = HOLDING_KINDS.map(kind => {
            const own = folio.holdings.filter(holding => holding.kind === kind.key).map(holding => holding.product);
            if (!own.length) return '';
            const total = sumOf(own);
            return `
                <tr class="frp-kind-row">
                    <td><span class="frp-kind"><i class="${kind.icon}"></i>${kind.title}<em>${own.length}</em></span></td>
                    <td class="is-wide"></td><td class="is-wide"></td>
                    <td class="is-num">${total.text ? `<b title="${esc(total.note)}">${total.text}</b>` : ''}</td>
                    <td></td>
                </tr>
                ${own.map(product => safely(holdingRow, [product, valuedOn], 'tr')).join('')}`;
        }).join('');
        return `
            <div class="frp-holdings">
                <table>
                    <colgroup><col><col class="is-wide frp-col-qty"><col class="is-wide frp-col-price"><col class="frp-col-value"><col class="frp-col-gain"></colgroup>
                    <thead><tr><th>Holding</th><th class="is-num is-wide">Quantity</th><th class="is-num is-wide">Price</th><th class="is-num">Valuation</th><th class="is-num">Gain</th></tr></thead>
                    <tbody>${body}</tbody>
                </table>
            </div>`;
    }

    function holdingRow(p, valuedOn) {
        const name = nameOf(p, 'Holding');
        const codes = [p.isin, p.ticker, p.market ? titleCase(p.market) : '', p.category ? tidy(p.category) : '', p.identifier?.value || p.contract?.value || ''].filter(Boolean);
        const units = qty(p.quantity);
        const price = has(p.unit_price) ? money(p.unit_price, { decimals: 6 }) : '';
        const contributed = has(p.total_contribution) ? `Contributed ${money(p.total_contribution)}${has(p.year_to_date_contribution) ? ` · ${money(p.year_to_date_contribution)} this year` : ''}` : '';
        const yearly = pct(p.performance_year_to_date, { sign: true });
        return `
            <tr>
                <td class="frp-h-name">
                    <b title="${esc(name)}">${esc(name)}</b>
                    ${codes.length ? `<small>${codes.map(esc).join(' · ')}</small>` : ''}
                    ${contributed ? `<small>${contributed}</small>` : ''}
                    ${units ? `<small class="frp-h-units">${units}${price ? ` × ${price}` : ''}</small>` : ''}
                </td>
                <td class="is-num is-wide"><b class="is-plain">${units || '—'}</b></td>
                <td class="is-num is-wide"><b class="is-plain">${price || '—'}</b></td>
                <td class="is-num"><b>${money(p.valuation)}</b>${p.valuation_date && p.valuation_date !== valuedOn ? `<small>${day(p.valuation_date)}</small>` : ''}</td>
                <td class="is-num"><b class="${signOf(p.appreciation)}">${has(p.appreciation) ? money(p.appreciation, { sign: true }) : '—'}</b>${pct(p.performance) ? `<small class="${signOfRate(p.performance)}">${pct(p.performance, { sign: true })}</small>` : ''}${yearly ? `<small class="${signOfRate(p.performance_year_to_date)}">${yearly} this year</small>` : ''}</td>
            </tr>`;
    }

    // ---------------------------------------------------------------- the pension plans, on a page of their own

    /** The pension plans the bank filter lets through (`scoped`), each as an item of a family. */
    const pensionPlans = (scoped = true) => listOf(data().investments?.pensions).filter(isProduct)
        .filter(product => !scoped || inScope(product)).map(product => ({ product }));

    /**
     * A pension plan in full: what it is worth, what was contributed, how it performs, and the term
     * it runs for — the years left counted from today, only when the bank gave both ends.
     */
    function pensionCard(p) {
        const id = p.identifier?.value || p.contract?.value;
        const begins = Date.parse(p.begin_date);
        const ends = Date.parse(p.end_date);
        let gauge = '';
        if (Number.isFinite(begins) && Number.isFinite(ends) && ends > begins) {
            const left = Math.max(0, Math.floor((ends - Date.now()) / 31557600000));
            gauge = meter((Date.now() - begins) / (ends - begins), {
                left: `Since <b>${day(p.begin_date, { month: true })}</b>`,
                right: `Until <b>${day(p.end_date, { month: true })}</b>${left ? ` · ${plural(left, 'year', 'years')} left` : ''}`,
            });
        }
        return productCard({
            title: nameOf(p, 'Pension plan'),
            tags: kindTag(p.sub_family) + (p.category ? `<span class="rk-tag is-quiet">${esc(tidy(p.category))}</span>` : ''),
            sub: subLine(bankLine(p), id ? `<span class="rk-mono">${esc(id)}</span>` : '', esc(describe(p))),
            main: has(p.valuation) ? amount('Valuation', money(p.valuation), { sub: p.valuation_date ? `on ${day(p.valuation_date)}` : '' }) : '',
            gauge,
            facts: [
                fact('Contributed', has(p.total_contribution) ? money(p.total_contribution) : ''),
                fact('Contributed this year', has(p.year_to_date_contribution) ? money(p.year_to_date_contribution) : ''),
                fact('Gain', has(p.appreciation) ? money(p.appreciation, { sign: true }) : '', { tone: signOf(p.appreciation) }),
                fact('Return', pct(p.performance, { sign: true }), { tone: signOfRate(p.performance) }),
                fact('Return this year', pct(p.performance_year_to_date, { sign: true }), { tone: signOfRate(p.performance_year_to_date) }),
                fact('Last 12 months', pct(p.performance_last_12_months, { sign: true }), { tone: signOfRate(p.performance_last_12_months) }),
                fact('Units', qty(p.quantity), { sub: has(p.unit_price) ? `× ${money(p.unit_price, { decimals: 6 })}` : '' }),
                accountFact('Linked account', p.linked_account),
            ],
        });
    }

    function renderPensions() {
        const head = familyHead(PENSIONS);
        if (!requested(PENSIONS)) {
            return `<div class="rk-page">${head}${emptyState('fa-solid fa-lock', 'Not requested', 'The session was not created to read pension plans, so no bank was asked for them.')}</div>`;
        }
        const items = pensionPlans();
        if (!items.length) {
            return `<div class="rk-page">${head}${emptyState(PENSIONS.icon, 'No pension plans', FR_RESULTS.filter === 'all' ? 'The banks returned no pension plan.' : 'This bank returned no pension plan.')}</div>`;
        }
        const groups = byBank(items).map(group => `
            <section class="frp-bank-group">
                ${groupHead(group.bank, plural(group.items.length, PENSIONS.one, PENSIONS.many))}
                <div class="frp-cards">${group.items.map(item => safely(pensionCard, [item.product])).join('')}</div>
            </section>`).join('');
        return `<div class="rk-page">${head}${groups}</div>`;
    }

    // ---------------------------------------------------------------- an account's or a card's own page

    const crumbs = (familyKey, title) => RK.crumbs({ label: FAMILIES.find(f => f.key === familyKey).title, open: `switchDashboardView('${familyKey}')`, title });

    /** Who a movement went to or came from, when the bank named them and the descriptions do not. */
    function counterpart(tx) {
        const said = (listOf(tx.descriptions)).join(' ').toLowerCase();
        const fresh = (name) => name && !said.includes(String(name).toLowerCase());
        const income = Number(tx.amount?.amount) > 0;
        if (tx.merchant?.name && fresh(tx.merchant.name)) return `${titleCase(tx.merchant.name)}${tx.merchant.country_code ? ` · ${tx.merchant.country_code}` : ''}`;
        if (income && fresh(tx.payer?.name)) return `From ${titleCase(tx.payer.name)}`;
        if (!income && fresh(tx.payee?.name)) return `To ${titleCase(tx.payee.name)}`;
        return '';
    }

    // ---------------------------------------------------------------- finding a movement

    /**
     * What a movement can be found by: its descriptions, the bank's id and reference, its category,
     * whoever paid and was paid (all they say, shown in the table or not), the merchant, the amount
     * in every spelling and the dates. A movement of a shape this does not expect is found by its
     * descriptions alone, and one with none by nothing — the search never breaks the table.
     */
    function findable(tx) {
        try {
            return fold([
                ...leaves(tx.descriptions), tx.provider_id, tx.reference, tx.type, tx.status,
                String(tx.category || '').replace(/::/g, ' '),
                ...leaves(tx.payee), ...leaves(tx.payer), ...leaves(tx.merchant),
                ...spellings(tx.amount),
                tx.operation_date, tx.value_date, tx.operation_date ? day(tx.operation_date) : '', tx.value_date ? day(tx.value_date) : '',
            ].filter(part => part !== null && part !== undefined && part !== '').join(' '));
        } catch {
            try {
                return fold(leaves(tx?.descriptions).join(' '));
            } catch {
                return '';
            }
        }
    }

    /** The movements' heading: how many there are, and a box to find one by anything the bank said about it. */
    function movementsHead(list) {
        return `
            <div class="rk-section-head is-search">
                <span class="rk-section-label"><i class="fa-solid fa-list-ul"></i> Movements<em id="frpTxCount">${list.length}</em></span>
                ${list.length ? searchBox({ target: 'frpTx', placeholder: 'Search movements', label: 'Search the movements', title: "Descriptions, payer, payee, merchant, amount, date or the bank's id — every word must match; quotes keep a phrase together" }) : ''}
            </div>`;
    }

    function movements(list, family = 'accounts') {
        RK.index('frpTx', list, findable);
        onTable = { list, family };
        if (!list.length) return emptyState('fa-solid fa-list-ul', 'No movements', 'The bank returned no movement for this product in the window the session asked for.');
        const rows = list.map((tx, index) => {
            const amountValue = Number(tx.amount?.amount);
            const kind = tx.category ? tx.category.split('::').pop().replace(/_/g, ' ') : '';
            const direction = tx.category?.startsWith('income::') ? 'is-in' : tx.category?.startsWith('expenses::') ? 'is-out' : '';
            const [first, second] = listOf(tx.descriptions);
            const who = counterpart(tx);
            return `
                <tr data-i="${index}" class="frp-tx-row" tabindex="0" role="button" aria-label="Open the movement's details" onclick="FRP.openMovement(${index})" onkeydown="if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); FRP.openMovement(${index}); }">
                    <td class="frp-tx-date"><b>${day(tx.operation_date || tx.value_date)}</b>${tx.operation_date && tx.value_date && tx.value_date !== tx.operation_date ? `<small>Value ${day(tx.value_date)}</small>` : ''}</td>
                    <td class="frp-tx-what"><b title="${esc(first || '')}">${esc(first || '—')}</b>${second ? `<small title="${esc(second)}">${esc(second)}</small>` : ''}${who ? `<small class="frp-tx-who" title="${esc(who)}">${esc(who)}</small>` : ''}<small class="frp-tx-when">${day(tx.operation_date || tx.value_date)}</small></td>
                    <td class="frp-tx-kind">${kind ? `<span class="rk-pill ${direction}">${esc(kind)}</span>` : ''}</td>
                    <td class="frp-tx-amount"><b class="${amountValue > 0 ? 'is-positive' : ''}">${money(tx.amount, { sign: true })}</b>${has(tx.balance) ? `<small>${money(tx.balance)}</small>` : ''}</td>
                    <td class="frp-tx-open"><i class="fa-solid fa-chevron-right"></i></td>
                </tr>`;
        }).join('');
        const none = searchNone('No movement matches the search.', 5);
        return `<div class="rk-table-card"><table class="rk-table" id="frpTx"><thead><tr><th class="frp-tx-date">Date</th><th>Description</th><th class="frp-tx-kind">Category</th><th class="text-right">Amount</th><th class="frp-tx-open"><span class="sr-only">Details</span></th></tr></thead><tbody>${rows}${none}</tbody></table></div>`;
    }


    // ---------------------------------------------------------------- one movement, in full

    /**
     * The table keeps a movement to a line: a date, two descriptions, a category, an amount. This is
     * everything else the bank said about it, over the page — every description, both dates, the
     * balance it left, the category's whole path, who paid and who was paid with their documents,
     * the merchant, the bank's own id and reference — and the movement exactly as the API returned
     * it. Nothing is left out: a field this does not know is listed under «Also returned», and the
     * ones the bank did not return are named, so an empty movement reads as the bank's, not the demo's.
     */

    /** The movements on screen and whose they are, so a row opens by its place in the list. */
    let onTable = { list: [], family: 'accounts' };
    /** The movement the detail shows, and which of its two faces. */
    let onDetail = { index: -1, face: 'details' };

    /** What a movement of each family may carry, in the API's words: what is missing is said, not hidden. */
    const MOVEMENT_FIELDS = {
        accounts: ['category', 'operation_date', 'value_date', 'amount', 'balance', 'descriptions', 'reference', 'provider_id', 'payer', 'payee', 'merchant'],
        cards: ['value_date', 'amount', 'descriptions', 'provider_id', 'merchant'],
    };
    /** The fields the detail draws by name; anything else a movement brings goes under «Also returned». */
    const MOVEMENT_KNOWN = new Set(['type', 'status', ...MOVEMENT_FIELDS.accounts]);

    const STATUS_TONE = { booked: 'is-ok', pending: 'is-warn', cancelled: 'is-bad', failed: 'is-bad', reversed: 'is-warn' };

    const given = (value) => value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && !value.length) && !(isProduct(value) && !Object.keys(value).length);

    /** A category's path, step by step: `expenses::financial & organizations::credit obligations`. */
    function categoryPath(category) {
        const steps = String(category || '').split('::').map(step => step.replace(/_/g, ' ').trim()).filter(Boolean);
        // the API repeats a step when a level has no name of its own (`income::income::transfers`)
        return steps.filter((step, at) => at === 0 || step !== steps[at - 1]);
    }

    /** A value nobody drew a place for, as short as it can be read. */
    function plainValue(value) {
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return esc(String(value));
        if (has(value)) return money(value);
        return `<code class="frp-mv-code">${esc(JSON.stringify(value))}</code>`;
    }

    const copyButton = (text) => `<button type="button" class="frp-mv-copy" title="Copy" data-copy="${esc(text)}" onclick="FRP.copyValue(this)"><i class="fa-regular fa-copy"></i></button>`;

    /** A line of the detail: its name on the left, what the bank said on the right. */
    const line = (label, value, { mono = false, copy = '' } = {}) => `
        <div class="frp-mv-line"><span>${label}</span><b class="${mono ? 'rk-mono' : ''}">${value}${copy ? copyButton(copy) : ''}</b></div>`;

    /** Someone a movement names — who paid, who was paid, the merchant — with all the bank said of them. */
    function party(role, icon, entity) {
        if (!isProduct(entity) || !Object.keys(entity).length) return '';
        const id = isProduct(entity.identifier) ? entity.identifier : null;
        const more = Object.entries(entity).filter(([key, value]) => !['name', 'code', 'country_code', 'identifier'].includes(key) && given(value));
        return `
            <div class="frp-mv-party">
                <span class="frp-mv-party-icon"><i class="${icon}"></i></span>
                <div class="min-w-0">
                    <span class="frp-mv-party-role">${role}</span>
                    <b>${esc(entity.name || '—')}</b>
                    <div class="frp-mv-party-facts">${[
                        id && id.value ? RK.documentChip(id).trim() : '',
                        given(entity.code) ? `<span class="frp-mv-chip"><em>Code</em><span class="rk-mono">${esc(entity.code)}</span></span>` : '',
                        given(entity.country_code) ? `<span class="frp-mv-chip"><img src="${RK.flagUrl(entity.country_code)}" alt="" onerror="this.remove()"><span>${esc(entity.country_code)}</span></span>` : '',
                        ...more.map(([key, value]) => `<span class="frp-mv-chip"><em>${esc(key.replace(/_/g, ' '))}</em><span>${plainValue(value)}</span></span>`),
                    ].join('')}</div>
                </div>
            </div>`;
    }

    function movementDetails(tx, family) {
        const descriptions = listOf(tx.descriptions).filter(text => given(text));
        const path = categoryPath(tx.category);
        const direction = tx.category?.startsWith('income::') ? 'is-in' : tx.category?.startsWith('expenses::') ? 'is-out' : '';
        const parties = [party('Payer', 'fa-solid fa-upload', tx.payer), party('Payee', 'fa-solid fa-download', tx.payee), party('Merchant', 'fa-solid fa-store', tx.merchant)].filter(Boolean).join('');
        const extra = Object.entries(tx).filter(([key, value]) => !MOVEMENT_KNOWN.has(key) && given(value));
        const missing = (MOVEMENT_FIELDS[family] || MOVEMENT_FIELDS.accounts).filter(key => !given(tx[key]) || (['amount', 'balance'].includes(key) && !has(tx[key])));
        // on a wide screen, two columns: what happened on the left, who and the bank's own on the right
        const left = `
            ${descriptions.length ? `
            <div class="frp-mv-section">
                <span class="rk-section-label">Descriptions<em>${descriptions.length}</em></span>
                <ol class="frp-mv-descriptions">${descriptions.map(text => `<li>${esc(text)}</li>`).join('')}</ol>
            </div>` : ''}
            <div class="frp-mv-section">
                <span class="rk-section-label">Dates and amounts</span>
                <div class="frp-mv-lines">
                    ${tx.operation_date ? line('Operation date', day(tx.operation_date)) : ''}
                    ${tx.value_date ? line('Value date', day(tx.value_date)) : ''}
                    ${has(tx.amount) ? line('Amount', money(tx.amount, { sign: true })) : ''}
                    ${has(tx.balance) ? line('Balance after it', money(tx.balance)) : ''}
                </div>
            </div>
            ${path.length ? `
            <div class="frp-mv-section">
                <span class="rk-section-label">Category</span>
                <div class="frp-mv-path">${path.map((step, at) => `<span class="rk-pill ${at === path.length - 1 ? direction : ''}">${esc(step)}</span>`).join('<i class="fa-solid fa-chevron-right"></i>')}</div>
            </div>` : ''}`;
        const right = `
            ${parties ? `
            <div class="frp-mv-section">
                <span class="rk-section-label">Who is in it</span>
                <div class="frp-mv-parties">${parties}</div>
            </div>` : ''}
            ${given(tx.reference) || given(tx.provider_id) ? `
            <div class="frp-mv-section">
                <span class="rk-section-label">The bank's own</span>
                <div class="frp-mv-lines">
                    ${given(tx.reference) ? line('Reference', esc(tx.reference), { mono: true, copy: tx.reference }) : ''}
                    ${given(tx.provider_id) ? line('Provider id', esc(tx.provider_id), { mono: true, copy: tx.provider_id }) : ''}
                </div>
            </div>` : ''}
            ${extra.length ? `
            <div class="frp-mv-section">
                <span class="rk-section-label">Also returned</span>
                <div class="frp-mv-lines">${extra.map(([key, value]) => line(esc(key), plainValue(value))).join('')}</div>
            </div>` : ''}`;
        return `
            <div class="frp-mv-columns${right.trim() ? '' : ' is-one'}"><div class="frp-mv-column">${left}</div>${right.trim() ? `<div class="frp-mv-column">${right}</div>` : ''}</div>
            ${missing.length ? `<p class="frp-mv-missing"><i class="fa-solid fa-circle-info"></i><span>Not returned by the bank for this movement: ${missing.map(key => `<code>${key}</code>`).join(' ')}</span></p>` : ''}`;
    }

    /** The rows a movement can step to: the ones the search has left on screen, in their order. */
    function steps() {
        const rows = [...document.querySelectorAll('#frpTx tr[data-i]:not([hidden])')].map(row => Number(row.dataset.i));
        return rows.length ? rows : onTable.list.map((_, at) => at);
    }

    /** Draws the movement on screen; only opening it animates, so stepping and changing face do not flicker. */
    function drawMovement({ opening = false } = {}) {
        const modal = document.getElementById('frpMovement');
        const tx = onTable.list[onDetail.index];
        if (!modal || !isProduct(tx)) return;
        const order = steps();
        const place = order.indexOf(onDetail.index);
        const amountValue = Number(tx.amount?.amount);
        const way = !has(tx.amount) || amountValue === 0 ? '' : amountValue > 0 ? 'is-in' : 'is-out';
        const [first] = listOf(tx.descriptions);
        const when = tx.operation_date || tx.value_date;
        let body;
        if (onDetail.face === 'json') {
            body = `<pre class="frp-mv-json"><code>${RK.highlightJson(tx)}</code></pre>`;
        } else {
            try {
                body = movementDetails(tx, onTable.family);
            } catch (error) {
                console.warn('Financial Rider position: a movement could not be drawn', error);
                body = `<p class="frp-mv-missing"><i class="fa-solid fa-triangle-exclamation"></i><span>This movement came in a shape this demo does not draw. JSON shows it as it was returned.</span></p>`;
            }
        }
        modal.innerHTML = `
            <div class="rk-modal-panel frp-mv${opening ? '' : ' is-still'}" role="dialog" aria-modal="true" aria-label="Movement details">
                <button type="button" class="rk-modal-close" onclick="FRP.closeMovement()" title="Close"><i class="fa-solid fa-xmark"></i></button>
                <div class="frp-mv-head">
                    <span class="frp-mv-way ${way}"><i class="fa-solid ${way === 'is-in' ? 'fa-arrow-down' : way === 'is-out' ? 'fa-arrow-up' : 'fa-right-left'}"></i></span>
                    <div class="min-w-0">
                        <span class="frp-mv-amount ${way === 'is-in' ? 'is-positive' : ''}">${has(tx.amount) ? money(tx.amount, { sign: true }) : '—'}</span>
                        <h3>${esc(first || 'Movement')}</h3>
                        <div class="frp-mv-tags">
                            ${when ? `<span class="frp-mv-when">${day(when)}</span>` : ''}
                            ${given(tx.status) ? `<span class="rk-pill ${STATUS_TONE[tx.status] || ''}">${esc(String(tx.status).replace(/_/g, ' '))}</span>` : ''}
                            ${given(tx.type) && tx.type !== 'default' && tx.type !== 'unknown' ? `<span class="rk-pill">${esc(String(tx.type).replace(/_/g, ' '))}</span>` : ''}
                        </div>
                    </div>
                </div>
                <div class="frp-mv-bar">
                    <div class="frp-mv-faces" role="tablist">
                        <button type="button" role="tab" aria-selected="${onDetail.face === 'details'}" class="${onDetail.face === 'details' ? 'is-active' : ''}" onclick="FRP.movementFace('details')"><i class="fa-solid fa-list-ul"></i> Details</button>
                        <button type="button" role="tab" aria-selected="${onDetail.face === 'json'}" class="${onDetail.face === 'json' ? 'is-active' : ''}" onclick="FRP.movementFace('json')"><i class="fa-solid fa-code"></i> JSON</button>
                    </div>
                    ${onDetail.face === 'json' ? `<button type="button" class="frp-mv-copy-all" data-copy="${esc(JSON.stringify(tx, null, 4))}" onclick="FRP.copyValue(this)"><i class="fa-regular fa-copy"></i><span>Copy</span></button>` : ''}
                    <div class="frp-mv-steps">
                        <button type="button" title="Previous movement (←)" ${place <= 0 ? 'disabled' : ''} onclick="FRP.stepMovement(-1)"><i class="fa-solid fa-chevron-left"></i></button>
                        <span>${place + 1} of ${order.length}</span>
                        <button type="button" title="Next movement (→)" ${place < 0 || place >= order.length - 1 ? 'disabled' : ''} onclick="FRP.stepMovement(1)"><i class="fa-solid fa-chevron-right"></i></button>
                    </div>
                </div>
                <div class="frp-mv-body">${body}</div>
            </div>`;
    }

    /** Opens a movement of the table on screen, by its place in the list. */
    function openMovement(index) {
        if (!isProduct(onTable.list[index])) return;
        let modal = document.getElementById('frpMovement');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'frpMovement';
            modal.className = 'rk-modal';
            modal.addEventListener('click', (event) => { if (event.target === modal) closeMovement(); });
            document.addEventListener('keydown', (event) => {
                if (!modal.classList.contains('is-open')) return;
                if (event.key === 'Escape') closeMovement();
                else if (event.key === 'ArrowLeft') stepMovement(-1);
                else if (event.key === 'ArrowRight') stepMovement(1);
            });
            document.body.appendChild(modal);
        }
        onDetail = { index, face: onDetail.face };
        drawMovement({ opening: true });
        modal.classList.add('is-open');
        document.body.classList.add('overflow-hidden');
    }

    function closeMovement() {
        document.getElementById('frpMovement')?.classList.remove('is-open');
        document.body.classList.remove('overflow-hidden');
        document.querySelector(`#frpTx tr[data-i="${onDetail.index}"]`)?.focus({ preventScroll: true });
    }

    /** The movement before or after the one on screen, among those the search has left. */
    function stepMovement(by) {
        const order = steps();
        const at = order.indexOf(onDetail.index);
        const next = order[at + by];
        if (at < 0 || next === undefined) return;
        onDetail.index = next;
        drawMovement();
    }

    function movementFace(face) {
        onDetail.face = face === 'json' ? 'json' : 'details';
        drawMovement();
    }

    /** Copies what a button carries, and says so on the button for a moment. */
    function copyValue(button) {
        navigator.clipboard?.writeText(button.dataset.copy || '').then(() => {
            button.classList.add('is-copied');
            setTimeout(() => button.classList.remove('is-copied'), 1400);
        }).catch(() => { /* the value stays on screen to be selected by hand */ });
    }

    function find(familyKey, id) {
        return listOf(data()[familyKey]).filter(isProduct).find(product => String(product.id) === String(id));
    }

    function renderAccount(id) {
        const p = find('accounts', id);
        if (!p) return renderFamily('accounts');
        const holders = listOf(p.holders).map(holder => `
            <div class="frp-holder"><span class="rk-avatar sm">${esc(initials({ name: holder.name, name_extra: String(holder.name || '').split(' ')[1] }))}</span><div><b>${esc(titleCase(holder.name))}</b><small>${esc(titleCase(holder.role || 'holder'))}${holder.identifier?.value ? ` · ${esc(holder.identifier.value)}` : ''}</small></div></div>`).join('');
        const head = headline('accounts', p);
        return `
            <div class="rk-page">
                ${crumbs('accounts', nameOf(p, 'Account'))}
                <section class="frp-hero">
                    <div class="frp-hero-main">
                        <div class="frp-hero-bank">${bankLine(p)}<span class="frp-hero-tags">${kindTag(p.sub_family)}</span></div>
                        <h2 class="frp-hero-title">${esc(nameOf(p, 'Account'))}</h2>
                        ${describe(p) ? `<p class="frp-hero-desc">${esc(describe(p))}</p>` : ''}
                        <span class="frp-hero-number rk-mono">${esc(grouped(p.identifier, { full: true }) || '—')}</span>
                    </div>
                    ${ledger([
                        head ? fact(head.label, money(head.value), { main: true, tone: signOf(head.value) === 'is-negative' ? 'is-negative' : '' }) : null,
                        head?.label !== 'Booked' ? fact('Booked', money(p.booked)) : null,
                        fact('Opened', p.opening_date ? day(p.opening_date) : ''),
                        fact('Segment', esc(titleCase(p.customer_segment))),
                        fact('Read on', p.fetch_date ? day(p.fetch_date) : ''),
                    ])}
                </section>
                ${holders ? `<div class="rk-section-head"><span class="rk-section-label"><i class="fa-solid fa-user-group"></i> Holders<em>${p.holders.length}</em></span></div><div class="frp-holders">${holders}</div>` : ''}
                ${movementsHead(listOf(p.transactions))}
                ${movements(listOf(p.transactions), 'accounts')}
            </div>`;
    }

    // ---------------------------------------------------------------- a card's plastic, in its bank's colours

    /** A colour's relative luminance (WCAG), from `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`. */
    function luminance(hex) {
        let digits = String(hex).replace('#', '');
        if (digits.length <= 4) digits = [...digits].map(char => char + char).join('');
        const [r, g, b] = [0, 2, 4]
            .map(at => parseInt(digits.slice(at, at + 2), 16) / 255)
            .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    /**
     * A bank's colours as a plastic: a dark ground runs from its main colour to its dark one and
     * carries white; a light ground runs from its light colour to its main one and carries the ink the
     * bank declares. Without the bank's colours, the app's (the stylesheet's default).
     */
    function plasticLook(color) {
        if (!color) return { tone: 'is-dark', style: '' };
        const light = color.contrast ? luminance(color.contrast) < 0.5 : luminance(color.main) > 0.45;
        const [from, to] = light ? [color.light, color.main] : [color.main, color.dark];
        const ink = color.contrast || (light ? '#0f172a' : '#ffffff');
        return { tone: light ? 'is-light' : 'is-dark', style: `--plastic-from:${from};--plastic-to:${to};--plastic-ink:${ink};--plastic-glow:color-mix(in srgb, ${color.main} 38%, transparent)` };
    }

    function plastic(p) {
        const bank = bankOfProduct(FR_RESULTS.banks, p);
        const look = plasticLook(bank?.color);
        const brand = String(p.identifier?.brand || '').trim();
        const mark = /^master/i.test(brand)
            ? '<span class="frp-plastic-mc" title="Mastercard"><i></i><i></i></span>'
            : brand ? `<span class="frp-plastic-brand">${esc(/^american/i.test(brand) ? 'AMEX' : brand.toUpperCase())}</span>` : '';
        const logo = bank
            ? `<img class="frp-plastic-logo" src="${engineLogoUrl(bank.engines[0].code, 'rectangle')}" alt="${esc(bank.name)}" crossorigin="anonymous" onload="FRP.checkLogo(this)" onerror="FRP.logoFailed(this)">`
            : `<span class="frp-plastic-name">${esc(strangerName(p))}</span>`;
        return `
            <div class="frp-plastic ${look.tone}" ${look.style ? `style="${look.style}"` : ''}>
                <div class="frp-plastic-top">${logo}<span class="frp-plastic-kind">${esc(kindOf(p.sub_family))}</span></div>
                <div class="frp-plastic-chip"><span></span><i class="fa-solid fa-wifi"></i></div>
                <span class="frp-plastic-number">${esc(grouped(p.identifier) || '•••• •••• •••• ••••')}</span>
                <div class="frp-plastic-bottom">
                    <div class="min-w-0">
                        ${p.expiration_date ? `<span class="frp-plastic-exp"><small>Valid thru</small>${esc(expiry(p.expiration_date))}</span>` : ''}
                        <span class="frp-plastic-holder">${esc(holderName(p.holder_name))}</span>
                    </div>
                    ${mark}
                </div>
            </div>`;
    }

    /**
     * Whether a wide logo can become a silhouette in the plastic's ink: one drawn on its own ground,
     * or with white inside it, cannot — it would turn into a block — so it keeps its colours on a
     * white plate. A logo the browser may not read stays a silhouette.
     */
    function checkLogo(img) {
        try {
            const canvas = Object.assign(document.createElement('canvas'), { width: 48, height: 24 });
            const context = canvas.getContext('2d', { willReadFrequently: true });
            context.drawImage(img, 0, 0, 48, 24);
            const pixels = context.getImageData(0, 0, 48, 24).data;
            const alpha = (x, y) => pixels[(y * 48 + x) * 4 + 3];
            let ink = 0;
            let white = 0;
            for (let at = 0; at < pixels.length; at += 4) {
                if (pixels[at + 3] < 128) continue;
                ink += 1;
                if (pixels[at] > 225 && pixels[at + 1] > 225 && pixels[at + 2] > 225) white += 1;
            }
            const grounded = [[0, 0], [47, 0], [0, 23], [47, 23]].every(([x, y]) => alpha(x, y) > 200);
            if (grounded || (ink && white / ink > 0.08)) img.classList.add('is-plate');
        } catch { /* nothing to read: it stays a silhouette */ }
    }

    /** A wide logo that did not load: the bank's name in its place. */
    function logoFailed(img) {
        img.replaceWith(Object.assign(document.createElement('span'), { className: 'frp-plastic-name', textContent: img.alt }));
    }

    function renderCard(id) {
        const p = find('cards', id);
        if (!p) return renderFamily('cards');
        const head = headline('cards', p);
        const use = inUse(p);
        const linked = accountFact('Linked account', p.linked_account);
        return `
            <div class="rk-page">
                ${crumbs('cards', nameOf(p, 'Card'))}
                <section class="frp-hero is-card">
                    <div class="frp-hero-plastic">
                        ${plastic(p)}
                        ${linked ? `<div class="frp-hero-aside"><span>${linked.label}</span><div>${linked.value}${linked.sub || ''}</div></div>` : ''}
                    </div>
                    <div class="frp-hero-main">
                        <div class="frp-hero-bank">${bankLine(p)}<span class="frp-hero-tags">${kindTag(p.sub_family)}${statusTag(p.status)}</span></div>
                        <h2 class="frp-hero-title">${esc(nameOf(p, 'Card'))}</h2>
                        ${describe(p) ? `<p class="frp-hero-desc">${esc(describe(p))}</p>` : ''}
                        ${ledger([
                            head ? fact(headLabel(head, 'Money the bank owes you'), headFigure(head), { main: true, tone: head.favour ? 'is-favour' : '' }) : null,
                            use ? { meter: meter(use.part, { left: `<b>${share(use.part)}</b> of the limit in use`, tone: use.tone }) } : null,
                            fact('Limit', has(p.limit) ? money(p.limit) : ''),
                            head?.label !== 'Available' && has(p.available) ? fact('Available', money(p.available)) : null,
                            nextPayment(p.payment_amount, p.next_payment_date),
                            fact('Billing period', p.billing_period_start ? `${day(p.billing_period_start)} – ${day(p.billing_period_end)}` : ''),
                            fact('Expires', p.expiration_date ? day(p.expiration_date) : ''),
                        ])}
                    </div>
                </section>
                ${movementsHead(listOf(p.transactions))}
                ${movements(listOf(p.transactions), 'cards')}
            </div>`;
    }

    // ---------------------------------------------------------------- a direct debit's receipt and charges

    function toggleCharges(button) {
        const card = button.closest('.rk-card');
        const open = !card.classList.contains('is-open');
        card.classList.toggle('is-open', open);
        button.setAttribute('aria-expanded', String(open));
    }

    const attachmentOf = (id) => listOf(data().direct_debits).filter(isProduct).flatMap(p => listOf(p.attachments)).find(file => String(file?.id) === String(id)) || null;

    /** Opens a direct debit's receipt over the page, in the kit's document viewer. */
    function openReceipt(button, id) {
        const file = attachmentOf(id);
        if (!file) return;
        RK.openDocument(button, {
            key: id,
            name: file.content_name || `${id}.pdf`,
            type: file.content_type,
            fetch: () => window.InfoniteFlowsManager.downloadAttachment(configObj?.widgetUrl, configObj?.secret, currentSessionData?.session_id, id),
        });
    }

    // ---------------------------------------------------------------- what the page calls

    /** Draws a view into the page's root; true when this module drew it. */
    function render(view, root) {
        if (view !== 'overview' && view !== PENSIONS.key && !FAMILIES.some(f => f.key === view)) return false;
        try {
            root.innerHTML = view === 'overview' ? renderOverview() : view === PENSIONS.key ? renderPensions() : renderFamily(view);
        } catch (error) {
            console.warn(`Financial Rider position: the ${view} view could not be drawn`, error);
            root.innerHTML = RK.undrawn();
        }
        renderIdentityBanner();
        return true;
    }

    function showDetail(familyKey, id, draw) {
        FR_RESULTS.view = familyKey;
        markNav(familyKey);
        const root = document.getElementById('dashboard-view-root');
        try {
            root.innerHTML = draw(id);
        } catch (error) {
            console.warn(`Financial Rider position: a ${familyKey} page could not be drawn`, error);
            root.innerHTML = RK.undrawn();
        }
        renderIdentityBanner();
        root.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }

    /** The rail's active entry; when the rail is a strip of tabs, the strip slides to show it. */
    function markNav(view) {
        document.querySelectorAll('.dashboard-nav-btn').forEach(btn => btn.classList.toggle('is-active', btn.id === `nav-${view}`));
        const rail = document.querySelector('.rk-rail');
        const active = document.getElementById(`nav-${view}`);
        if (rail && active && rail.scrollWidth > rail.clientWidth) {
            rail.scrollTo({ left: Math.max(0, active.offsetLeft - rail.clientWidth / 2 + active.offsetWidth / 2), behavior: 'smooth' });
        }
    }

    window.FRP = {
        render,
        renderBar,
        renderIdentityBanner,
        openProfile,
        markNav,
        showAccount: (id) => showDetail('accounts', id, renderAccount),
        showCard: (id) => showDetail('cards', id, renderCard),
        openMovement,
        closeMovement,
        stepMovement,
        movementFace,
        copyValue,
        toggleCharges,
        openReceipt,
        checkLogo,
        logoFailed,
    };
})();
