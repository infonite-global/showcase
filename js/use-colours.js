/**
 * The colour of a unit by what it is used for — ONE palette for every 3D view of the showcase
 * (js/landmarks.js, js/cadastre-building.js), keyed by the Cadastre API's own vocabulary: a unit's `use`
 * (the house's PieceUse).
 *
 * 🔴 The colours are the SHOWCASE's, never the API's. The API answers what a unit is used for and nothing
 * about how to paint it; a client's own screen picks its own colours. This file is a demo's choice.
 *
 * Tied to each application's theme: the palette is the house's, TURNED to the app's hue. Every use keeps its
 * saturation and lightness — soft, low-saturation tones, so a building reads as one object and its uses as
 * shades of it — and every hue moves by the distance from the house green to the app's primary (`--primary`,
 * which js/config.js sets from the app's settings). So the relations between uses — homes in the app's own
 * colour, offices a cool step away, shops and the rest a warm one — hold for any app, and with the house
 * theme the palette is exactly the house's. A primary with no hue to speak of (a grey) keeps the house's, and
 * a hue turned into the yellow-greens is muted, as it would shout at the saturation of a gold or a blue.
 *
 * To change a colour, change `HOUSE` here: both views follow. The cadastres say more than the API has words
 * for (hospitality, shows, health…): those reach us as `other`, and share its colour.
 */

/** The house palette, drawn for the house green (#00a76f). */
const HOUSE_PRIMARY = '#00a76f';
const HOUSE = {
    dwelling: ['Dwelling', 0x7fb8a4],
    garage: ['Garage', 0xb8c2cc],
    'storage-room': ['Storage room', 0xc7ccd3],
    attic: ['Attic', 0xd5d9de],
    commercial: ['Commercial', 0xe0b060],
    office: ['Office', 0x8fa8d8],
    industrial: ['Industrial', 0x9aa0a6],
    'common-area': ['Common area', 0xdfe5ea],
    other: ['Other uses', 0xc9a27a],
};

/** The order a legend lists the uses in. */
export const USE_ORDER = Object.keys(HOUSE);

/** Words a hand-drawn scene uses for a piece, read as the API's. */
const ALIASES = { home: 'dwelling', 'garage space': 'garage', shop: 'commercial', 'storage room': 'storage-room', 'common area': 'common-area' };

/** The API's word for a use, whatever form it came in (`storage-room`, `storage room`, `home`). */
export const useKey = (use) => {
    const word = String(use || '').trim().toLowerCase();
    if (!word) return null;
    if (HOUSE[word]) return word;
    return ALIASES[word] || (HOUSE[word.replace(/ /g, '-')] ? word.replace(/ /g, '-') : 'other');
};

const toHsl = (rgb) => {
    const [r, g, b] = [rgb >> 16 & 255, rgb >> 8 & 255, rgb & 255].map(v => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
};
const fromHsl = ([h, s, l]) => {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [r, g, b].reduce((rgb, v) => (rgb << 8) | Math.round((v + m) * 255), 0);
};
const hexOf = (text) => {
    const value = String(text || '').trim().replace('#', '');
    const full = value.length === 3 ? value.split('').map(c => c + c).join('') : value;
    return /^[0-9a-f]{6}$/i.test(full) ? parseInt(full, 16) : null;
};

/** The application's primary, as the page wears it now. */
const primaryNow = () => {
    try { return getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || HOUSE_PRIMARY; } catch (_) { return HOUSE_PRIMARY; }
};

let turned = { primary: null, palette: HOUSE };
/** The palette for the app's primary: the house's, every hue turned by the house green's distance to it. */
export function palette(primary = primaryNow()) {
    if (turned.primary === primary) return turned.palette;
    const rgb = hexOf(primary);
    const [hue, saturation] = rgb === null ? [0, 0] : toHsl(rgb);
    // a grey has no hue to turn to: the house's palette stays
    const shift = saturation < 0.15 ? 0 : hue - toHsl(hexOf(HOUSE_PRIMARY))[0];
    const result = Object.fromEntries(Object.entries(HOUSE).map(([key, [label, colour]]) => {
        const [h, s, l] = toHsl(colour);
        if (!shift) return [key, [label, colour]];
        const turnedHue = (h + shift + 720) % 360;
        // the yellow-greens shout at the saturation a gold or a blue carries: a turn that lands there is muted
        return [key, [label, fromHsl([turnedHue, turnedHue >= 55 && turnedHue <= 165 ? Math.min(s, 0.4) : s, l])]];
    }));
    turned = { primary, palette: result };
    return result;
}

/** `[label, colour]` of a use in the app's palette; `other`'s for one the palette does not know. */
export const useOf = (use) => { const p = palette(); return p[useKey(use)] || p.other; };

/** A colour as CSS `#rrggbb`, for a legend. */
export const cssOf = (colour) => `#${colour.toString(16).padStart(6, '0')}`;
