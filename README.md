# Itulau Editor

> **An open document editor that knows structure and pages.**

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-blue)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF)](https://vite.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-5-6E9F18)](https://vitest.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-24-5FA04E)](https://nodejs.org/)

---

## 📖 About

> Documents everyone can read, written that way from the first keystroke.

**Itulau** is a fast document editor in the browser where every document is accessible by construction. Headings, lists, tables, image descriptions, the language of each part and the reading order belong to the document itself, not to its formatting.

**This repository** is the open-source editor at its core. It has its own document model, line breaking, pagination, caret and selection. The browser's editing engine lays out nothing in the document: a hidden `contenteditable` element only receives keyboard and input-method events.

The editor began as part of Pubwebkit, a platform for digital publications. In 2026 it moved from Google Closure Library to TypeScript and Vite.

---

## ✨ Key Features

### Documents
- **Own document model**: paragraphs and lists, stored as JSON
- **Text styles**: font, weight, size, bold, italic, underline, strikethrough, subscript, superscript, color and highlight
- **Paragraphs**: alignment, lists, indent and outdent
- **Undo and redo** for every change

### Layout
- **Own line breaking**: the editor measures text with the document's fonts and breaks lines itself
- **Real pages**: a page size and margins, or one continuous page
- **Pure pagination**: lines are placed on pages from their heights alone, without the DOM, so the screen and print can share it

### Long documents
- **One layout pass per change**: a change is laid out once it is done, from the first part it touched
- **Virtual column**: only the parts of a document near the view are in the DOM, so a long document costs the browser what a few pages do

---

## 🗺️ Roadmap

Planned, and not built yet:

- **Accessible structure** in the model: headings, tables with header rows, figures with descriptions, the language of each part and the reading order
- **An accessibility checker** whose rules are code
- **Exports** that keep the structure: tagged PDF, HTML, EPUB 3, Word and Markdown
- **Text shaping from the font files** (HarfBuzz), so line and page breaks are the same in every browser

---

## 🚀 Tech Stack

- **[TypeScript](https://www.typescriptlang.org/)**: new code is strict TypeScript, and older code is JavaScript with JSDoc types
- **[Vite](https://vite.dev/)**: development server and production build
- **[Vitest](https://vitest.dev/)** in browser mode, with **[Playwright](https://playwright.dev/)**: specs run in a real browser
- **[Sass](https://sass-lang.com/)**: document styles
- **No third-party runtime dependencies**

---

## 🤝 Contributing

The editor isn't ready for contributions yet. Once the source is here, this section will explain how to help.

---

## 📄 License

The Itulau editor is available under two licenses:

- **Open source**: the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0). It's free. If you ship a product that includes the editor, or let people use it over a network, you share that product's source under the AGPL too.
- **Commercial**: for products that can't share their source. Write to support@itulau.com to ask about one.

---

## 🔗 Links

- **Website**: https://itulau.com
- **GitHub**: https://github.com/getitulau

---

<div align="center">

**Built in public by Dima (Dmytro Antonenko)**

*Documents everyone can read.*

</div>
