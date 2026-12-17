# Integration

How to put the editor on a page, load a document, change it and follow its state. The editor isn't published to
npm yet. Build it from this repository: `npm run build` writes `dist/editor.js` and `dist/react.js`, which the
package exports as `@itulau/editor` and `@itulau/editor/react`, with the stylesheets as `@itulau/editor/styles/*`.
The build has no type declarations yet.

## The page

1. **Styles.** Load `src/styles/page.css` on the host page, `src/styles/editor.css`, and the fonts:
   `src/styles/fonts.css` for the bundled ones, or your own `@font-face` rules.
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

Call `editor.dispose()` to remove the editor. You can do this while fonts are loading. In that case the editor
won't take focus or fire `EditorEventType.READY` when they finish loading.

## Configuring fonts

Set `env.fonts` before opening a document. Each group lists families and their variations. For example,
`n4` is regular and `i7` is bold italic. A host can replace the map between documents.

- `Custom` holds fonts the page provides through CSS or the browser's `document.fonts`. The defaults are bundled.
- `LoadOnly` loads fonts such as Adobe NotDef without offering them in the picker.
- `Google` requests fonts from Google Fonts. Leave this group out to keep the editor's font requests local.

The picker combines the weights from `Custom` and `Google` for a family in both. Switching between pages and
flow reuses Google faces registered on the page. A failed request can be retried on the next open.

If the host supplies fonts on demand, load and register the faces before using a family for the first time.
The editor caches text measurements. For a saved document, make its fonts available before rendering it.

## Changing the document

Every change is a command, run by the document's command manager, which also keeps undo and redo.

```js
import {FontDetails, FontStylesCommand, JustifyCommand, TextAlign} from '@itulau/editor';

const commands = editor.getDocument().getCommandManager();
commands.executeCommand(new FontStylesCommand(new FontDetails(undefined, undefined, undefined, '700'))); // bold
commands.executeCommand(new JustifyCommand(TextAlign.CENTER));
commands.undo();
```

A command applies to the selection. The commands in the public entry point are `FontStylesCommand` (font family,
size, weight and style), `TextStyleCommand` (color, highlight, underline, strikethrough), `SubscriptCommand`,
`SuperscriptCommand`, `JustifyCommand`, `IndentCommand`, `OutdentCommand` and `ListCommand`.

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

Tab indents or inserts a tab in the document. After Escape, the next Tab or Shift+Tab moves the keyboard to the
next or previous control instead; tell keyboard users so, as the ready-made editor's shortcuts dialog does.

## The React component

`@itulau/editor/react` has a ready-made editor: a title bar with the document's title and a theme switch, a menu
bar, a toolbar (font, weight, size, colors, alignment, lists and indent), a side panel with the layout, the paper and
the pages as thumbnails, the pages, and a status bar, in a light or dark theme. It needs React and React DOM 19.

```tsx
import {DocumentEditor} from '@itulau/editor/react';
import '@itulau/editor/styles/page.css';
import '@itulau/editor/styles/editor.css';
import '@itulau/editor/styles/fonts.css';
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
- **The toolbar's width.** `Toolbar` takes the width its container gives it, as a block does, and never sizes itself
  to its controls. When that width is too narrow for all of them on one row, alignment folds into one menu, and
  subscript, superscript and the indents into a More menu.
- **Styles.** The interface is styled with Tailwind CSS v4, and `styles/ui.css` is already compiled: a host needs no
  Tailwind of its own. Its utilities have an `iu:` prefix and it has no reset, so it doesn't clash with a host's
  Tailwind. Its colors are CSS variables on `.itulau-ui` (`--itulau-ui-surface`, `--itulau-ui-accent` and the rest);
  set them to theme it. The pages look like paper in both themes, as they print: the theme never changes the
  document's colors.
- **Your own controls.** `useFormat(...fields)` reads the formatting of the selection, and re-renders only when one
  of those fields changes. `useOutline()` and `useDocumentInfo()` read the document's counts and layout. The session
  (`useEditorSession()`) runs the changes, such as `toggleBold()` or `setLayout(true)`.
- **Next.js.** The component needs the browser, so load it in a client component that's rendered only in the
  browser.

## Constraints

- **One editor per page.** The scroll container is found by its id.
- **The page's text styles.** Text is measured in a span under `<body>`, so the inherited text properties of
  `html` and `body` reach the measurement. `page.css` sets them. Set your own interface's fonts on your app's
  root element, not on `html` or `body`.
- **Cascade layers.** The editor's styles are unlayered, so styles a host puts in cascade layers, such as
  Tailwind's base, utilities and components, can't override how the document is set. `page.css` is unlayered too,
  so it also wins over a reset like Tailwind's preflight for `html` and `body`.
- **The browser only.** The editor needs the DOM when a document initializes. In a framework that renders on the
  server, such as Next.js, load it only in the browser.
- **Grapheme and word boundaries.** The editor requires `Intl.Segmenter`. Differences in browser dictionaries
  can affect word movement and double clicks. Differences in Unicode versions can affect caret movement and
  wrapping inside long words.
