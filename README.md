<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/getitulau/editor/main/docs/assets/editor-banner-dark.svg">
  <img src="https://raw.githubusercontent.com/getitulau/editor/main/docs/assets/editor-banner-light.svg" width="100%" alt="The Itulau editor: a syllabus where a sentence runs from page 1 onto page 2, with page setup and page thumbnails beside it.">
</picture>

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

**This repository** is the open-source editor at its core. It has its own document model, line breaking,
pagination, caret and selection. A native editing field keeps the selection and nearby paragraphs available
to screen readers and input methods.

If you use Safari, you need version 26.2 or newer. The editor relies on
[text shaping across inline boxes](https://webkit.org/blog/17640/webkit-features-for-safari-26-2/)
to keep Arabic letters connected when their formatting changes.

The editor began as part of Pubwebkit, a platform for digital publications. In 2026 it moved from Google Closure Library to TypeScript and Vite.

---

## ✨ Key Features

### Documents
- **Own document model**: paragraphs and lists, stored as JSON
- **Text styles**: font, weight, size, bold, italic, underline, strikethrough, subscript, superscript, color and highlight
- **Paragraphs and list items** can read left to right or right to left. Set their alignment and indent separately.
- **Undo and redo** for every change

### Layout
- **Line breaking** uses text widths and line heights measured by HarfBuzz from the document's fonts
- **Mixed text** keeps Hebrew words, English and numbers in reading order in either paragraph direction
- **Real pages**: Letter, Legal, Pocket Book, A3, A4, A5 or custom paper with margins, or one continuous page
- **Pure pagination**: lines are placed on pages from their heights alone, without the DOM, so the screen and print can share it

### Interface
- **A ready-made editor for React**: title bar, menu bar, toolbar with font, weight, size, colors, alignment, direction, lists and indent that folds into menus when narrow, a side panel with the layout, paper and page thumbnails, and a status bar, in light and dark themes, built on React Aria Components
- **Page setup** lets you choose a paper size, turn the sheet and set margins in inches or millimeters.
  Open it from the Document panel or **View → Page size**. One Undo restores the previous settings.
- **Read document** opens the full text and nested lists in a dialog. Close it to return to your editing position.
- **Parts and hooks** for a layout of your own

### Long documents
- **One layout pass per change**: a change is laid out once it is done, from the first part it touched
- **Virtual column** keeps only the parts near the view in the DOM while you edit, even in a long document

---

## 🗺️ Roadmap

Planned, and not built yet:

- **Accessible structure** in the model: headings, tables with header rows, figures with descriptions, the language of each part and the reading order
- **An accessibility checker** whose rules are code
- **Exports** that keep the structure: tagged PDF, HTML, EPUB 3, Word and Markdown

---

## 🚀 Tech Stack

- **[TypeScript](https://www.typescriptlang.org/)**: the editor engine and React interface use strict TypeScript
- **[Vite](https://vite.dev/)**: development server and production build
- **[Vitest](https://vitest.dev/)** in browser mode, with **[Playwright](https://playwright.dev/)**: specs run in a real browser
- **[React](https://react.dev/)** and **[React Aria Components](https://react-spectrum.adobe.com/react-aria/)** for the ready-made editor. The core doesn't need them.
- **Plain CSS** for the document styles, with theme variables a host can restyle
- **[Tailwind CSS](https://tailwindcss.com/)** v4 for the ready-made editor's interface, compiled into plain CSS with an `iu:` prefix, so hosts need no Tailwind
- **Open fonts** bundled for the defaults and the specs: Atkinson Hyperlegible Next, Liberation, DejaVu, Roboto and Adobe NotDef, plus Atkinson Hyperlegible Mono for the interface
- **[HarfBuzz](https://harfbuzz.github.io/)** measures text through harfbuzzjs and WebAssembly.
- **[bidi-js](https://github.com/lojjic/bidi-js)** supplies the direction algorithm, adapted for Unicode 18 and code point offsets.
  [NOTICE](NOTICE) also lists the modules derived from Closure Library and Web Font Loader.

---

## 📦 Quick Start

### In your project

```bash
npm install @itulau/editor react react-dom
```

For the engine alone, install just `@itulau/editor`. The
[integration guide](https://github.com/getitulau/editor/blob/main/docs/INTEGRATION.md) shows how to put the React
editor or the engine on a page.

### Working on the editor

- **Node.js 24**, pinned in `.nvmrc`: with nvm, run `nvm use` in the repository
- **Google Chrome**, for the specs. They run in a real browser.

```bash
git clone git@github.com:getitulau/editor.git
cd editor
npm ci
```

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Serves the example site at http://localhost:5173: the editor on the showcase, a tour of what it renders. `?doc=syllabus` opens a short course syllabus instead. `?copies=N` repeats the document to try long documents (up to 1000 times), `?layout=flow` opens it as one sheet, and `?paper=A4` sets it on another paper size. |
| `npm test` | Runs every spec once, headless |
| `npm run test:watch` | Runs the specs and reruns them on every change |
| `npm run test:coverage` | Runs the specs and reports which lines of the engine they run, in the terminal and as HTML in `coverage/` |
| `npm run test:e2e` | Builds the example site and runs the interface tests. The input tests also run in Firefox and WebKit. Install them first with `npx playwright install firefox webkit`. |
| `npm run lint` | Checks the editor, example, tests and build scripts with Oxlint |
| `npm run typecheck` | Type-checks the TypeScript code |
| `npm run build` | Builds `dist/editor.js`, `dist/react.js` and `dist/ui.css`, and checks both entry points' types |
| `npm run build:site` | Builds the example site into `example/dist` |
| `npm run preview:site` | Serves the built example site |
| `npm run bench` | Builds the example site, serves it on a free port and times opening, typing, pressing Enter, typing until a line wraps, pasting, selecting all, formatting and scrolling on long documents, in Chrome. `-- --copies 1,10,55` sets the sizes, `--runs 3` the runs, `--layout flow` opens the documents in the flow layout, and `--url name=http://...` compares sites already running, such as a build of an earlier revision. See [Testing](docs/TESTING.md). |

---

## 📚 Documentation

- **[Architecture](docs/ARCHITECTURE.md)**: how the editor lays out and draws a document, folder by folder
- **[Document format](docs/DOCUMENT_FORMAT.md)**: the JSON a document is stored in
- **[Integration](docs/INTEGRATION.md)**: putting the editor on a page, changing documents and following their state
- **[Testing](docs/TESTING.md)**: how the specs run and how to write one
- **[Releasing](docs/RELEASING.md)**: publishing the package and deploying the example site
- **[AGENTS.md](AGENTS.md)**: the rules for working on this repository

---

## 🏗️ Project Structure

```
editor/
├── src/              # The editor: index.ts is its public entry point
│   ├── content/      # Nodes, lines and the text they hold
│   ├── document/     # The document, its settings and its two layouts
│   ├── layout/       # Pagination
│   ├── selection/    # The selection, the caret and how the view follows them
│   ├── command/      # Commands, undo and redo
│   ├── typing/       # Native text selection, keyboard input, input methods and the clipboard
│   ├── fonts/        # Loading and measuring fonts
│   ├── style/        # Text styles and node styles
│   ├── react/        # The ready-made editor for React: react/index.ts is its entry point
│   └── styles/       # The stylesheets
├── example/          # The example site
├── spec/             # The specs, folder by folder as in src/
├── assets/fonts/     # The bundled open fonts, each with its license
├── docs/             # The documentation
├── LICENSE           # AGPL-3.0
└── NOTICE            # Third-party code and fonts, and their licenses
```

---

## 🤝 Contributing

Contributions aren't open yet. A contributor license agreement comes first, so the editor can keep its two licenses.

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
