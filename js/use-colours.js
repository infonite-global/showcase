/**
 * The colour of a unit by what it is used for — ONE palette for every 3D view of the showcase
 * (js/landmarks.js, js/cadastre-building.js), keyed by the Cadastre API's own vocabulary: a unit's `use`
 * (the house's PieceUse). Soft, low-saturation tones, so a building reads as one object and its uses as
 * shades of it; the property a page points at takes the application's accent on top of them.
 *
 * To change a colour, change it here: both views follow. The cadastres say more than the API has words for
 * (hospitality, shows, health…): those reach us as `other`, and share its colour.
 */
export const USES = {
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

/** Words a hand-drawn scene uses for a piece, read as the API's. */
const ALIASES = { home: 'dwelling', 'garage space': 'garage', shop: 'commercial', 'storage room': 'storage-room', 'common area': 'common-area' };

/** The API's word for a use, whatever form it came in (`storage-room`, `storage room`, `home`). */
export const useKey = (use) => {
    const word = String(use || '').trim().toLowerCase();
    if (!word) return null;
    if (USES[word]) return word;
    return ALIASES[word] || (USES[word.replace(/ /g, '-')] ? word.replace(/ /g, '-') : 'other');
};

/** `[label, colour]` of a use; `other`'s for one the palette does not know. */
export const useOf = (use) => USES[useKey(use)] || USES.other;
