# Integration

The package exports the engine as `@itulau/editor`, the React interface as `@itulau/editor/react` and the styles
under `@itulau/editor/styles/`. Both entry points include TypeScript declarations. Use `bundler`, `node16` or
`nodenext` module resolution so TypeScript reads the package exports.

For a released version, install `@itulau/editor` from npm in the host project. To try a local checkout,
run `npm run build` and `npm pack` in this repository, then install the resulting `.tgz` file in the host project.

The editor measures text with HarfBuzz. The host's bundler must resolve the `harfbuzzjs` dependency and serve
its WebAssembly file with the module. Serve `.wasm` as `application/wasm`.

## The page

1. **Styles.** Load `@itulau/editor/styles/page.css` and `@itulau/editor/styles/editor.css` on the page.
2. **The scroll container.** Give the page one element with the id `itulau-viewport`
   (`EditorRenderer.EDITOR_CONTENT_ID`) and a height. The editor scrolls it to keep the caret in view, and the
   column keeps only the part of the document in it in the DOM.
3. **The mount element.** Render the editor into an element inside the scroll container.

```html
<div id="itulau-viewport" style="height: 100vh">
  <div id="editor"></div>
</div>
```

## Loading a document

```js
import {Editor, EditorEventType, listen} from '@itulau/editor';

const editor = new Editor(model); // a document in the JSON format, see DOCUMENT_FORMAT.md
listen(editor, EditorEventType.READY, () => {
  // The fonts are loaded and the document is laid out: it's ready to edit.
});
editor.render(document.getElementById('editor'));
```

Keep the model unchanged until `EditorEventType.READY`. The editor reads the font names first and
builds the document once the fonts load. Each node gets its own styles, so opening and editing leave
your model unchanged and you can reuse it to open the original document.

Use `listen` or `listenOnce` from `@itulau/editor` for editor events. To stop listening, call `unlisten` with
the same arguments, including the original callback.

Call `editor.dispose()` to remove the editor. You can do this while fonts are loading. In that case the editor
won't take focus or fire `EditorEventType.READY` when they finish loading.

## Saving a document

Call `editor.toModel()` to take an independent copy of the [document](DOCUMENT_FORMAT.md). In a React control,
get the session with `useEditorSession()` and call `session.toModel()` when the user saves. Both methods return
`DocumentModel | null`. The copy includes offscreen text, styles, lists and page settings. Later edits leave it
unchanged. Taking a copy reads the whole document, so do it only when you need one.

```ts
import type {Editor} from '@itulau/editor';

function documentText(editor: Editor): string | null {
  const model = editor.toModel();
  return model === null ? null : JSON.stringify(model);
}
```

Keep the last saved copy if you get `null`. This happens before opening finishes, after disposal, during input
method composition and while an edit is incomplete. Try again after the edit finishes. For a group of commands,
call `editor.getDocument().getCommandManager().whenIdle(callback)` to run your callback after the group.
A function you pass several times before the group finishes runs once.

To reopen, parse the JSON and pass the model to a new editor or React session. Replacing a mounted React
component's `model` starts a new session and clears its history. Keep the saved copy separate while editing.

## Changing the page

Call `setPageSettings()` on the editor or the React session. Give it any combination of layout, paper and
margins. Supply dimensions and margins in inches. This sets a landscape sheet and changes two margins in
one undoable edit.

```ts
const accepted = await session.setPageSettings({
  type: 'pages',
  paperSize: {width: 11, height: 8.5},
  margins: {left: 0.75, right: 0.75},
});
```

Use a name such as `'A4'` for a preset or `{type: 'pageless'}` to switch to Flow. Omitted fields and
margin sides keep the values in effect when the request runs. Consecutive requests run in order.
A request made while an input method composes text runs once the text is committed or cancelled.
Switching layouts keeps the document, selection and history. Changing settings leaves keyboard focus
where it is. Call `session.focus()` if a control should return the keyboard to the document.

The promise resolves to `true` after queued edits finish, including when the settings already match.
It returns `false` if the document is unavailable or the [settings](DOCUMENT_FORMAT.md#settings) do
not fit. An invalid request changes nothing. To follow changes including Undo and Redo, listen for
`EditorEventType.PAGE_SETTINGS_CHANGED` or read `useDocumentInfo()` in React. The info includes
`pageWidth` and `pageHeight` in inches. Its `paperName` gives the preset name in either orientation,
or `'Custom'` when the dimensions match no preset.

The display unit belongs to the session. Read `pageUnit` from the info and call
`session.setPageUnit('mm')` for millimeters or `session.setPageUnit('in')` for inches, the default.
The unit does not affect the saved model or undo history.

## Configuring fonts

The editor loads its bundled fonts automatically. To supply your own, register each family once on the page,
before opening a document that uses it. Give each face a TTF or OTF file as a URL or an `ArrayBuffer`. A host
can fetch the bytes itself, for example when the request needs credentials.

For Hebrew, choose a font with Hebrew letters and marks, such as the bundled DejaVu Sans or Liberation Sans.
A missing letter appears as a box. The editor uses the same family throughout a font range, including when
the direction changes.

```js
import {env, registerFontFamily} from '@itulau/editor';

await registerFontFamily('Book', [
  {source: '/fonts/book.ttf', weight: [100, 900]},
  {source: '/fonts/book-italic.ttf', style: 'italic', weight: [100, 900]},
]);
env.fonts = {Custom: {Book: ['n4', 'i4', 'n7', 'i7']}};
```

- Omit `style` and `weight` for a regular 400 face. Use a single weight for a static face and a range for a
  variable face. Weights run from 1 to 1000. Styles are `normal`, `italic` or `oblique`. Weights of the same
  style must not overlap.
- Register all faces together. A duplicate family rejects the promise. If a file fails, none of the family's
  faces are installed and you can retry. Use a distinct name without commas, quotes or colons. Avoid CSS
  declarations under the same name. Measurements depend on the exact files.
- Set `env.fonts` before mounting the editor. The picker offers `Custom` families and their listed variations
  (`n4` is regular and `i7` is bold italic). Use `LoadOnly` for families the picker should omit. The picker
  shows a saved font outside the menu by name. Choosing a font never starts a download.
- Replace the map to omit bundled families as in the example above. Opening loads all faces of the listed
  families plus Liberation Sans for unstyled text and Adobe NotDef for missing glyphs. The editor also loads
  any bundled family the document uses, even if the picker omits it. A different font file can change the layout.
- The browser and HarfBuzz use the same files. Document text disables synthetic bold and italic and optical
  sizing. Supply a bold face or a range covering bold to display it. With only a regular face, bold and italic
  requests show that face. A missing glyph in the displayed font appears as a box.
- After an interrupted transfer or HTTP 408, 500, 502, 503 or 504, the editor waits one second and retries
  once within the original 60 seconds. It skips the automatic retry if the server sends `Retry-After`,
  the file is missing or the font is invalid.
- If a font fails, the document stays closed. The editor names the family and dispatches
  `EditorEventType.FONT_LOAD_ERROR`. For a `FontLoadError`, `event.error.families` lists the family names.
  For a shared document with fonts outside your list, supply any missing files with `registerFontFamily`.
  Await registration before calling `editor.retryFontLoad()`. Families that loaded successfully stay available.
- In React, `loadFailed` ends the busy state and the session logs the cause. The page view offers **Try again**.
  Custom controls can read `session.getFontLoadError()` and call `session.retryFontLoad()`.
  If HarfBuzz itself failed to initialize, reload the page. The browser remembers the failed module on that page.

Rich text pasted from another Itulau editor keeps each loaded family, including families outside the menu.
Where a family is missing, the text takes the selected family. A selection with mixed families uses the
font at the insertion point. Size, weight, italic and other formatting stay as copied.
If the clipboard data is unreadable or font ranges leave a gap, the editor pastes the plain text instead.
With no usable text, it leaves the selection untouched. Plain text takes the styles at the start of
the range when the selection mixes fonts.

Serve the font files alongside the built modules. Enable Brotli or gzip for TTF, OTF and WebAssembly.
If the page has a Content Security Policy, allow the requests in `connect-src` and allow WebAssembly
compilation in `script-src`. Cross-origin files need CORS permission.

### Adding a family while editing

Register the files first, then pass the complete menu to the open React session. Every family in the menu
must be loaded. Otherwise `setFontFamilies` throws a `FontLoadError` and leaves the menu and `env.fonts` unchanged.

```js
await registerFontFamily('Headings', [{source: '/fonts/headings.ttf'}]);
session.setFontFamilies({...env.fonts.Custom, Headings: ['n4']});
```

The session updates the family and weight pickers, even if a menu is open. It sets `env.fonts.Custom` so
new sessions on this page use the same list. `LoadOnly` stays unchanged. On a new page, register the files
again before opening the first document. A longer list costs more time and memory at startup.

## Changing the document

Every change is a command, run by the document's command manager, which also keeps undo and redo.

```js
import {
  DirectionCommand, FontDetails, FontStylesCommand, JustifyCommand, ParagraphDirection, TextAlign,
} from '@itulau/editor';

const commands = editor.getDocument().getCommandManager();
commands.executeCommand(new FontStylesCommand(new FontDetails(undefined, undefined, undefined, '700'))); // bold
commands.executeCommand(new DirectionCommand(ParagraphDirection.RTL));
commands.executeCommand(new JustifyCommand(TextAlign.CENTER));
commands.undo();
```

A command applies to the selection. The commands in the public entry point are `FontStylesCommand` (font family,
size, weight and style), `TextStyleCommand` (color, highlight, underline, strikethrough), `SubscriptCommand`,
`SuperscriptCommand`, `DirectionCommand`, `JustifyCommand`, `IndentCommand`, `OutdentCommand` and `ListCommand`.

`DirectionCommand` takes `ParagraphDirection.LTR` (`'ltr'`) or `ParagraphDirection.RTL` (`'rtl'`). It changes the
paragraphs and list items the selection touches. With a caret it changes just the current paragraph or item.
It preserves explicit alignment.

Load a family before applying it. If a font command requests an unloaded family, the document stays
unchanged. The command manager logs the `FontLoadError`. A `try` block around `executeCommand()` won't catch it.

## Following the state

- `EditorEventType.READY` fires once the document is laid out.
- The styles at the caret, which new text takes, are in `editor.getDocument().getRuntimeTextStylesConfiguration()`.
  Listen to its `RuntimeTextStylesConfigurationEventType` events to update a toolbar: `SELECTION_CHANGE` fires
  when the selection moves.
- The selection is `editor.getDocument().getSelection()`.

## Keyboard shortcuts

The editor registers the shortcuts that `Identifiers` names, and handles undo, redo and select all itself. For
the others, such as bold and italic, the host runs the command when the shortcut fires:

```js
const shortcuts = editor.getKeyboardShortcutHandler();
listen(shortcuts, shortcuts.getEventType(Identifiers.BOLD), () => {
  // Run a FontStylesCommand that makes the selection bold.
});
```

`getReadableShortcut(identifier)` returns the keys to show in a menu: `⌘+B` on a Mac, `CTRL+B` elsewhere.

The **Document text** field exposes the selection and nearby paragraphs to assistive technology. Keep the
visible pages available too, so people can point at text outside the field and hear it. The status bar's
**Read document** button opens the full text, including pages outside the view.

Tab indents or inserts a tab in the document. After Escape, the next Tab or Shift+Tab moves the keyboard to the
next or previous control. Tell keyboard users so, as the ready-made editor's shortcuts dialog does.

## The React component

`@itulau/editor/react` has a ready-made editor: a title bar with the document's title and a theme switch, a menu
bar, a toolbar (fonts, colors, alignment, direction, lists and indent), a side panel with the layout, the paper and
the pages as thumbnails, the pages, and a status bar, in a light or dark theme. It needs React and React DOM 19.

```tsx
import {DocumentEditor} from '@itulau/editor/react';
import '@itulau/editor/styles/page.css';
import '@itulau/editor/styles/editor.css';
import '@itulau/editor/styles/ui-fonts.css';
import '@itulau/editor/styles/ui.css';

export function SyllabusEditor({model}) {
  return (
    <div style={{height: '100vh'}}>
      <DocumentEditor model={model} defaultTheme="light" brand={<YourLogo/>}/>
    </div>
  );
}
```

- **A new model starts a new session.** Keep the model object the same between renders.
- **Your brand.** `brand` is shown in the title bar, before the document's title.
- **Your own layout.** `TitleBar`, `MenuBar`, `Toolbar`, `SidePanel`, `PageView` and `StatusBar`, and the controls
  `FontFamilyPicker`, `FontWeightPicker`, `FontSizeField` and `ColorPicker`, work inside an
  `EditorSessionContext.Provider`, with a `ThemeContext.Provider` for the theme of menus and dialogs.
  Put `.itulau-ui` on the container for these controls. The controls mark their labels as English. Their
  arrow keys follow their left-to-right layout, even on a right-to-left page. The text in the editor and
  reader keeps the page language. Each paragraph keeps its own direction.
- **Page setup.** Open the dialog from the Document panel or **View → Page size → Page setup…**.
  In your own layout, render `<PageSetupDialog onClose={close}/>` when the document is ready and the user
  opens the dialog. Remove it in `close` and return focus to the control or the document. Apply or Enter
  saves all changes in one step. Escape, Cancel and Close discard the draft. Clicking outside leaves it open.
- **Reading.** The status bar includes `ReadDocumentButton`. In a layout without the status bar, render this
  button when `useFormat('ready').ready` is true. It opens a read-only dialog with the full text. Escape and
  **Back to editing** return to the original selection and scroll position.
  To build a reader of your own, call `session.readingText()` when it opens. A `ReadingBlock` is
  `{text, direction}` for a paragraph or list item, or an array of blocks for a list. Put `direction`
  on the element's `dir` attribute. The snapshot preserves spacing and nesting and omits visual styles.
- **Small windows.** When the editor is narrower than 640 px or shorter than 420 px, open **Tools** to reach
  the title bar, menus, toolbar and page controls. Scroll inside the panel or use the keyboard. Returning to
  the document closes the panel. The status bar and **Read document** stay beside **Tools**.
- **The toolbar's width.** `Toolbar` takes the width its container gives it, as a block does, and never sizes itself
  to its controls. When that width is too narrow for all of them on one row, alignment folds into one menu, and
  subscript, superscript, paragraph direction and the indents go into **More formatting**.
- **Styles.** The interface is styled with Tailwind CSS v4, and `styles/ui.css` is already compiled: a host needs no
  Tailwind of its own. Its utilities have an `iu:` prefix and it has no reset, so it doesn't clash with a host's
  Tailwind. Its colors are CSS variables on `.itulau-ui` (`--itulau-ui-surface`, `--itulau-ui-accent` and the rest);
  set them to theme it. The pages look like paper in both themes, as they print: the theme never changes the
  document's colors.
- **Your own controls.** `useFormat(...fields)` reads the formatting of the selection, and re-renders only when one
  of those fields changes. `useOutline()` and `useDocumentInfo()` read the document's counts and layout.
  `useOutline().items` gives the text of each top-level paragraph or list. With
  `useFormat('currentNode', 'collapsed')`, `currentNode` is the zero-based index of the item where the selection
  starts, or `-1` if there is no such item. `collapsed` is `true` for a caret and `false` for a selected range.
  The session (`useEditorSession()`) runs the changes, such as `toggleBold()` or `setPageSettings({type: 'pages'})`.
  Read `useFormat('direction', 'align')` to show reading direction and effective alignment. Either field
  is `null` when the selected paragraphs disagree on that value. Call `session.setDirection(ParagraphDirection.RTL)`
  or `session.setDirection(ParagraphDirection.LTR)` to change direction. Use `session.setAlignment('center')`
  to center the text.
- **Counts.** `useOutline().words` counts words and numbers with the browser's word segmenter. Punctuation on
  its own and emoji add no words. `characters` counts graphemes, including each typed space. A letter with
  combining marks or a joined emoji counts once. Neither count includes paragraph breaks or the separators
  between list items in the outline.
- **Next.js.** In a Client Component, use `next/dynamic` with `ssr: false` to load the component that imports
  the editor. With Turbopack, the browser build also tries to resolve Node's `module` in a branch of
  `harfbuzzjs` that runs only in Node. Create `empty.ts` beside `next.config.ts` with just `export {};`.
  Add the following browser alias to the config. It leaves the server's `module` import alone.

  ```ts
  import type {NextConfig} from 'next';

  const config: NextConfig = {
    turbopack: {resolveAlias: {module: {browser: './empty.ts'}}},
  };
  export default config;
  ```

## Constraints

- **One editor per page.** The scroll container is found by its id.
- **Line heights.** The editor reads vertical metrics from the same font files it uses for widths. Replacing
  a font file can change line heights and page breaks even if the character widths stay the same.
- **Cascade layers.** The editor's styles are unlayered, so styles a host puts in cascade layers, such as
  Tailwind's base, utilities and components, can't override how the document is set. `page.css` is unlayered too,
  so it also wins over a reset like Tailwind's preflight for `html` and `body`.
- **The browser only.** The editor needs the DOM when a document initializes. In a framework that renders on the
  server, such as Next.js, load it only in the browser.
- **Grapheme and word boundaries.** The editor requires `Intl.Segmenter`. Differences in browser dictionaries
  can affect word movement and double clicks. Differences in Unicode versions can affect caret movement and
  wrapping inside long words.
