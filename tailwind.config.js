/**
 * Tailwind CSS for the Showcase, built once and committed as css/tailwind.css (scripts/build-tailwind.sh).
 *
 * The pages used to run Tailwind's Play CDN in the browser. It is not meant for production, and a
 * resolver that refuses its host leaves every page unstyled — which happened in Colombia on
 * 2026-11-28. This file reproduces what that CDN did, so the built sheet matches it rule for rule:
 * the same version (3.4.17, pinned in the build script), Tailwind's default theme, nothing added.
 *
 * The build only sees the classes written out in full in the files below. A class a script composes
 * at runtime must be listed in `safelist`, or it ships unstyled.
 */
const fs = require('fs');
const path = require('path');

/**
 * The status badges compose `border-<colour>-500/20 bg-<colour>-50 text-<colour>-600` from each
 * status's `col` (getStatusBadge, in es-public-administration.js and financial-rider.js). The
 * colours are read from js/status.js itself, so a status added there gets its classes on the next build.
 */
const statusColours = [...new Set(
    [...fs.readFileSync(path.join(__dirname, 'js/status.js'), 'utf8').matchAll(/col:\s*'([a-z]+)'/g)].map(match => match[1]),
)];

module.exports = {
    content: ['./index.html', './setup.html', './flows/**/*.html', './apis/**/*.html', './js/**/*.js'],
    safelist: statusColours.flatMap(colour => [`border-${colour}-500/20`, `bg-${colour}-50`, `text-${colour}-600`]),
};
