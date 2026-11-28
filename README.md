# INFONITE Brand Guidelines

<p align="center">
  <img src="assets/logo/text-logo-light.png" alt="INFONITE" height="60">
</p>

<p align="center">
  <strong>Data Extraction & Process Automation Solutions.</strong>
</p>

<p align="center">
  <a href="https://infonite-global.github.io/showcase/docs/brand-guidelines.html">📖 View Full Brand Guidelines</a>
</p>

---

## 🏷️ The Name

**INFONITE** = _Information_ + _Infinite_

The brand represents the limitless potential of data extraction and process automation.

---

## 🎨 Color Palette

### Primary Green

- **HEX:** `#00a76f`
- **RGB:** `0, 167, 111`
- **Usage:** Primary accent, CTAs, highlights

### Dark Brand

- **HEX:** `#1C252E`
- **RGB:** `28, 37, 46`
- **Usage:** Dark backgrounds, text

### Pure White

- **HEX:** `#fcfcfc`
- **RGB:** `252, 252, 252`
- **Usage:** Light backgrounds, contrast

---

## 🔤 Typography

| Purpose      | Font   | Fallback          | Link                                                     |
| ------------ | ------ | ----------------- | -------------------------------------------------------- |
| **Headings** | Outfit | Helvetica Bold    | [Google Fonts](https://fonts.google.com/specimen/Outfit) |
| **Body**     | Inter  | Helvetica Regular | [Google Fonts](https://fonts.google.com/specimen/Inter)  |

---

## 📦 Logo Assets

### Icon (for apps, favicons, avatars)

| Variant                      | Preview                                            | Raw URL                                                                                                         |
| ---------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Dark (for light backgrounds) | <img src="assets/logo/logo-light.png" height="32">  | [logo-light.png](https://assets.infonite.dev/logo/logo-light.png)   |
| Light (for dark backgrounds) | <img src="assets/logo/logo-dark.png" height="32"> | [logo-dark.png](https://assets.infonite.dev/logo/logo-dark.png) |
| Universal (any background) | <img src="assets/logo/logo.png" height="40"> | [logo.png](https://assets.infonite.dev/logo/logo.png) |

### Wordmark (for headers, documents)

| Variant                      | Preview                                                 | Raw URL                                                                                                                   |
| ---------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Dark (for light backgrounds) | <img src="assets/logo/text-logo-light.png" height="24">  | [text-logo-light.png](https://assets.infonite.dev/logo/text-logo-light.png)   |
| Light (for dark backgrounds) | <img src="assets/logo/text-logo-dark.png" height="24"> | [text-logo-dark.png](https://assets.infonite.dev/logo/text-logo-dark.png) |
| Universal (any background) | <img src="assets/logo/text-logo.png" height="26"> | [text-logo.png](https://assets.infonite.dev/logo/text-logo.png) |

> The **universal** variants carry a solid white border around the mark so they stay legible on any background. Use them on surfaces you don't control (email clients with forced dark mode, theme-switching sites); email signatures use the universal wordmark.

> 💡 **The Icon**: Simplified from the wordmark's **"it"** — two connected data points symbolizing infinite information flow.

---

## 🚀 Quick Usage

### Embed Logo (HTML)

```html
<img
  src="https://assets.infonite.dev/logo/logo-light.png"
  alt="INFONITE"
  height="32"
/>
```

### Embed Wordmark (Markdown)

```markdown
![INFONITE](https://assets.infonite.dev/logo/text-logo-light.png)
```

---

## 📁 Repository Structure

```
infonite-brand/
├── assets/
│   ├── favicon/          # Favicons for web
│   └── logo/             # Logo variants (PNG & SVG)
├── docs/
│   └── brand-guidelines.html   # Full interactive guide
├── index.html            # Redirect to guidelines
├── .gitignore
└── README.md
```

---

## 🧱 Styles and third-party assets

The Showcase loads nothing from a CDN: a resolver that refuses one leaves the pages unstyled.

- **Tailwind** is a static sheet, `css/tailwind.css`, built from the classes the pages and scripts
  use. **After adding a Tailwind class anywhere, run `./scripts/build-tailwind.sh` and bump the
  sheet's `?v=` in the pages**: a class missing from the sheet renders unstyled.
  `./scripts/build-tailwind.sh --check` fails when the sheet is out of date. A class a script
  composes at runtime goes in `safelist` (`tailwind.config.js`).
- **Font Awesome, highlight.js and Twemoji** live in `assets/vendor/`, one directory per version.
  Its `README.md` says where each came from.

---

## 📄 License

© 2026 INFONITE TECHNOLOGIES SL. All rights reserved.

Brand assets are proprietary and intended for authorized use only.
