# Architecture

The Itulau editor lays out and draws documents itself: its own document model, line breaking, pagination,
caret and selection. The browser's editing engine sets nothing in the document. A hidden `contenteditable`
element only receives the keyboard, input methods and the clipboard.

The code is plain ES modules. New code is TypeScript with `strict` on. Older code is JavaScript with JSDoc
types, which `tsc` doesn't check yet. The public entry point is [`src/index.ts`](../src/index.ts).

## The pipeline

```
JSON model ──► nodes ──► lines ──► column ──► DOM
(document)    (content,   (measured   (pages or one
               styles)     line breaks) sheet; only the
                                         part in view)
```

1. **Model.** `Document` turns the [JSON model](DOCUMENT_FORMAT.md) into nodes (`nodeFromModel`).
2. **Nodes and content.** A leaf node (`Paragraph`, `ListItem`) holds a `Content`: its text, as Unicode code
   points, and the text styles over ranges of it. A branch node (`List`) holds other nodes.
3. **Lines.** A leaf node breaks its content into `Line`s. It wraps at whitespace except for no-break spaces
   (U+00A0), figure spaces (U+2007) and narrow no-break spaces (U+202F). A word wider than the line breaks
   between graphemes. A single grapheme wider than the line stays intact. A line renders its runs of text as
   HTML, maps offsets to x positions and back, and draws its part of the selection.
4. **Column.** `DocumentColumn` places the top-level nodes in one column, with or without pages. On pages,
   `pagination.ts` decides where each line goes.
5. **View.** Only the nodes near the view are in the DOM.

## Folders

| Folder                                         | What it holds                                                                                                                                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/editor.js`                                | `Editor`, the root component. It creates the document, takes keyboard and text input, and fires `EditorEventType.READY`.                                                                         |
| `src/document/`                                | `Document` (the nodes, the selection and the command history), `DocumentSettings` and `PaperSize`, the two layouts (`PagelessDocumentContent`, `PaginatedDocumentContent`) and `DocumentColumn`. |
| `src/layout/`                                  | `pagination.ts`: places lines on pages from their heights alone.                                                                                                                                 |
| `src/content/`                                 | The nodes (`Node`, `LeafNode`, `BranchNode`, `Paragraph`, `List`, `ListItem`), `Content`, `Line`, and characters the editor draws itself, such as tabs (`char/`).                                |
| `src/style/`                                   | Text styles (font, color, highlight, underline, strikethrough, subscript, superscript, input method) and node styles (alignment, indent, width).                                                 |
| `src/text/`                                    | The styles that new text takes at the caret.                                                                                                                                                     |
| `src/selection/`, `src/range/`, `src/caret.ts` | The selection, its ranges and offsets, the caret, the selection overlay and how the view scrolls to the selection.                                                                               |
| `src/command/`                                 | Commands, and `CommandManager`, which runs them and keeps undo and redo.                                                                                                                         |
| `src/typing/`, `src/internal_clipboard.ts`     | The hidden input: typing, input methods, copy, cut and paste.                                                                                                                                    |
| `src/fonts/`                                   | `FontsManager` loads fonts; `FontWidthCalculator` and `CharSizeProvider` measure them.                                                                                                           |
| `src/events/`, `src/ui/`                       | The event system and the `Component` base class (`createDom`, `enterDocument`, `exitDocument`).                                                                                                  |
| `src/i18n/`                                    | Unicode helpers for code points, surrogate pairs and grapheme boundaries.                                                                                                                        |
| `src/utils/`                                   | Small helpers: arrays, objects, strings, the DOM, geometry, user agent.                                                                                                                          |
| `src/react/`                                   | The ready-made editor for React: `EditorSession`, which connects React to the editor, the hooks, and the components. See [Integration](INTEGRATION.md#the-react-component).                      |
| `src/styles/`                                  | The stylesheets; see [Styles](#styles).                                                                                                                                                          |
| `src/env.ts`                                   | The configuration: the text and node styles, the custom character renderers and the fonts. Change it before a document initializes.                                                              |

## Layout and pages

- **Pure pagination.** `pagination.ts` places lines on pages from their heights alone. It never touches the DOM, so
  the screen and print can share it. Line heights come from text measurement (`Content.getHeight()`).
- **One column.** `DocumentColumn` keeps the nodes in one column, with or without pages. A line that starts a page
  gets the top margin that moves it there, over the page frames. Nodes are never split across pages, so the
  selection and the caret work as they do without pages.
- **One pass per change.** A change is laid out once it is done, so a change to every node costs one pass: from
  the first node that changed to the first line after the last one that lands where it was. Without pages, the
  nodes after the last one that changed keep their lines where they are in them and only move, so the pass moves
  them without placing their lines again.
- **Pages stack vertically.** Selection, hit testing and scrolling assume one vertical column. Side-by-side pages
  would come later, as a view over the layout.

## The virtual column

Only the top-level nodes near the view, and the ones asked for, are in the DOM. The others keep their components
and lines out of the document, and spacers hold their place, so a long document costs the browser what a few
pages do.

- Lines of a node out of the DOM keep their content but leave its HTML unbuilt until the node comes in
  (`showContent()`).
- When nodes come in or go out, the nodes that stay keep their elements where they are: an element taken out and
  put back is styled and laid out again, with all its lines.
- Code that reads the geometry of a node or its lines calls `node.requestAttach()` first: an element out of the
  document measures as zero, and lines not laid out yet stand where they were.
- Code outside the engine that reads the DOM, such as a spec, waits until a change is done
  (`await Promise.resolve()`).
- Layout keeps the first line that starts in view where it was: the column scrolls by as much as a change above
  it moved it. The browser's scroll anchoring is off for the column.

## Input and the selection

- The document counts code points. The caret moves between graphemes, such as a letter with its accents or a flag
  emoji. Arrow keys, word movement, clicks and dragging respect those boundaries even across changes of style.
  A click in the first half of a grapheme goes before it. A click in the second half goes after it.
- Hold Option on macOS or Ctrl elsewhere to move by word. Left goes to a word's start. Right goes to the
  next word's start on Windows and to a word's end elsewhere. Hold Shift to extend the selection to the same
  stop. Both arrows skip spaces and punctuation between words and stop at emoji. A double click selects the
  word or separator under the pointer. These actions use `Intl.Segmenter` on the paragraph or list item, so a
  decimal such as `3.14` stays together even across a change of style.
- Delete removes the next grapheme. Backspace removes one code point, so a typist can correct a vowel mark
  without retyping the letter. Flags, keycaps, emoji with skin tones and joined emoji go in one Backspace.
- A replacement keeps the exact insertion point between removal and insertion. The two sides can briefly
  form a single grapheme, so moving the caret to its edge would put the replacement in the wrong place.
  If composition ends without inserting text, the caret goes after any grapheme formed by the deletion.
  Redo puts it there too.
- The hidden input (`TypingHandler`) stays inside the visible part of the scroll container, even when the caret
  is out of view, because the browser scrolls a focused input into view when its content changes. It follows the
  caret so input method windows open next to it.
- Focus editor elements with `preventScroll`: the selection scrolls the caret into view itself.
- The view follows the caret as little as it can: it stays while the caret is more than a line inside its top and
  bottom edges, and otherwise scrolls just far enough to keep it there. Short scrolls are instant, so a key pressed
  again right away sees where the view is; a jump longer than the view scrolls its last part smoothly. The selection
  measures the scroll container each time, as the page around the editor can move it.
- Tab indents or inserts a tab. After Escape, the next Tab or Shift+Tab moves the keyboard out of the editor, so the
  keyboard is never trapped in the document.
- A command that puts a selection back, as undo and redo do, passes `SelectionScroll.RESTORE`: the view stays
  while some of the selection is in it.
- Copying inside the editor puts the selected nodes on the clipboard as JSON, under the type
  `application/vnd.itulau-document-slice`, next to the text and HTML. Pasting takes the editor's own nodes when the
  clipboard has them, and the plain text otherwise, a paragraph for each line: the formatting of HTML from other
  apps isn't kept yet.

## Commands and history

Every change to the document is a command. `CommandManager` runs commands one at a time, in order, and keeps the
undo and redo history. A command that runs other commands from its `execute()` queues them after itself. Get the
manager with `getCommandManager()` on the document.

A command can be chained to the next one so that a single undo or redo covers both. When you type, paste or
press Enter over a selection, the editor chains the removal of the selected text to the command that replaces it.
An input method removes the selection when composition starts. If the composition ends without inserting text,
the removal stays a separate undo step.

## Fonts

- Each editor passes the current `env.fonts` to `FontsManager` before laying out the document.
  The manager loads `Custom` and `LoadOnly` through the CSS Font Loading API. The picker combines the weights
  of each family in `Custom` and `Google`, leaving out `LoadOnly`.
- Google Fonts is optional. When the editor reopens on the same page, it reuses pending and completed
  Google Fonts requests by family, style and weight. A request covers all new variations. Their subsets load
  before registration, so a failed request can be retried without adding the same face twice.
- The editor bundles open fonts in `assets/fonts`, declared in `src/styles/fonts.css`: Adobe NotDef, Atkinson
  Hyperlegible Next, DejaVu Sans, DejaVu Sans Mono, Liberation Sans, Liberation Serif, Liberation Mono and Roboto.
  They are the defaults and what the specs measure with.
- Every font falls back to Adobe NotDef, which draws a visible box for any character no other font has.
- `FontWidthCalculator` implements `CharSizeProvider` and measures each code point separately.
  The editor adds those widths to place the caret and break lines. The result can differ from what the
  browser draws for a letter with marks or a joined emoji.
- Text is measured in a span under `<body>`, so inherited text properties on `html` and `body` reach the
  measurement. `styles/page.css` sets them.

Text measurement is planned to come from the font files (HarfBuzz compiled to WebAssembly), so that line and page
breaks match on screen, in the PDF and in every browser.

## Styles

The stylesheets are plain CSS in `src/styles/`:

| File              | What it styles                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `page.css`        | The host page's defaults that text measurement depends on.                                                                                    |
| `editor.css`      | The editor root, which pins every inherited property that changes how text is set, and the theme variables. It imports the three files below. |
| `layout.css`      | The flow layout and the page layout: pages, frames and the column.                                                                            |
| `content.css`     | Lines, runs, characters the editor draws, and lists.                                                                                          |
| `interaction.css` | The caret, the selection and the hidden input.                                                                                                |
| `fonts.css`       | The bundled document fonts.                                                                                                                   |
| `ui.css`          | The React interface around the editor, styled with Tailwind CSS: this file is Tailwind's input, which the build compiles into `dist/ui.css`.  |
| `ui-fonts.css`    | The interface's own font, Atkinson Hyperlegible Mono; its text is set in Atkinson Hyperlegible Next, a document font.                         |

- **Unlayered.** The rules are unlayered: a host that keeps its own styles in cascade layers can never override
  how the document is set.
- **Theme variables.** Colors and shadows are variables on `:root`, such as `--itulau-paper`, `--itulau-caret` and
  `--itulau-selection`. None of them changes where text goes. The interface's dark theme leaves the pages as paper,
  as they print.
- **Class names.** They start with `itulau-` and name what the element is: `itulau-editor`, `itulau-page`,
  `itulau-line`, `itulau-line-content`, `itulau-selection`. A state is a modifier, such as
  `itulau-editor--focused`.

## Performance

Work per keystroke, mouse move or scroll frame grows with what changed or what is in view, never with the length
of the document. The virtual column, one layout pass per change and building a line's HTML only when its node
comes into the DOM are what keep typing fast in long documents.

## Known limits

- One editor per page: the scroll container is found by its id, `itulau-viewport`, and `setFocusToEditor` focuses
  the first `.itulau-editor` on the page.
- Text measurement depends on the page's `html` and `body` text styles.
- Paragraphs and bulleted lists are the only nodes so far.
- Only the top-level nodes near the view are in the DOM, so a single list with thousands of items puts all of its
  lines in the DOM.
- There is no single method yet that returns a whole document as JSON; each node has `toModel()`.
- The library build has no type declarations yet.

## Third-party code

Parts of `src/events/`, `src/ui/`, `src/utils/`, `src/i18n/uchar.ts` and `src/fonts/font.ts` are derived from
Closure Library and Web Font Loader, under the Apache License 2.0. Each such file says so in its header, and
[NOTICE](../NOTICE) lists them.
