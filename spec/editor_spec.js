// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Tests opening a host's model, loading fonts, rendering in a scroll container, the caret after an
 * input method cancels a composition, and when the editor handles Tab or leaves it to the browser.
 */
import {Editor, EditorEventType} from '../src/editor.js';
import {EditorRenderer} from '../src/editor_renderer.ts';
import {FontLoadError, registerFontFamily} from '../src/index.ts';
import {FontsManager} from '../src/fonts/fonts_manager.ts';
import {KeyCodes} from '../src/events/key_codes.ts';
import {Range} from '../src/range/range.ts';
import {dispose} from '../src/utils/disposable.ts';
import {fireKeySequence} from './test_events.js';
import {listenOnce} from '../src/events/events.ts';
import {waitFor} from './helpers.js';
import regular from '../assets/fonts/liberation_sans/LiberationSans-Regular.ttf?no-inline';

/** @return {!Object} Model of a paragraph set in 12pt Liberation Sans. */
function paragraph(text) {
  const end = Array.from(text).length;
  return {
    nodeType: 'paragraph',
    content: {
      text,
      nodeStyles: {textAlign: 'left'},
      styles: {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end}]}]},
    },
  };
}

describe('Opening an editor', () => {
  let container;
  let editor;

  beforeEach(() => {
    container = document.createElement('div');
    container.id = EditorRenderer.EDITOR_CONTENT_ID;
    document.body.appendChild(container);
  });

  afterEach(() => {
    editor.dispose();
    container.remove();
  });

  it('keeps the host model and repeated paragraphs independent when pasting', async () => {
    const node = paragraph('Kyiv city');
    const model = {content: [node, node]};
    const original = structuredClone(model);
    editor = new Editor(model);
    editor.render(container);
    await waitFor(() => editor.isReady());

    const doc = editor.getDocument();
    const caret = doc.getNodeAt(0).getRangeOffsetForOffset(4);
    doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
    const event = new ClipboardEvent('paste', {clipboardData: new DataTransfer(), cancelable: true});
    event.clipboardData.setData('text/plain', 'X');
    container.querySelector('.itulau-input').dispatchEvent(event);
    await waitFor(() => !doc.getCommandManager().executionInProgress());

    expect(doc.getNodeAt(0).toPlainText()).toBe('KyivX city');
    expect(model).toEqual(original);
    expect(doc.getNodeAt(1).getContent().getTextStyles()).toEqual(original.content[1].content.styles);
  });

  it('names all missing families before layout and opens once the host supplies them', async () => {
    const first = paragraph('Hello');
    first.content.styles.font = [
      {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 2}]},
      {variation: 'Book:n4', size: 12, offsets: [{start: 2, end: 4}]},
      {variation: 'book:i4', size: 12, offsets: [{start: 4, end: 5}]},
    ];
    first.content.defaultStyles = {font: {variation: 'Ignored:n4', size: 12}};
    const empty = {
      nodeType: 'list-item',
      content: {text: '', styles: {}, defaultStyles: {font: {variation: 'Notes:n4', size: 12}}},
    };
    const list = {
      nodeType: 'list',
      childNodes: [{...paragraph('Item'), nodeType: 'list-item'}, {nodeType: 'list', childNodes: [empty]}],
    };
    editor = new Editor({content: [first, list]});
    const opened = new Promise((resolve) => listenOnce(editor, EditorEventType.READY, resolve));
    const failed = new Promise((resolve) => listenOnce(editor, EditorEventType.FONT_LOAD_ERROR, resolve));
    editor.render(container);
    const event = await Promise.race([opened, failed]);
    expect(event.error).toBeInstanceOf(FontLoadError);
    expect(event.error.families).toEqual(['Book', 'Notes']);
    expect(container.querySelector('.itulau-line')).toBeNull();
    expect(editor.isReady()).toBe(false);

    const bytes = await (await fetch(regular)).arrayBuffer();
    await Promise.all(event.error.families.map((name) => registerFontFamily(name, [{source: bytes}])));
    editor.retryFontLoad();
    await opened;
    expect(editor.getFontLoadError()).toBeNull();
    expect(editor.getDocument().getNodeAt(0).getContent().getText()).toBe('Hello');
    expect(container.querySelector('[role=alert]')).toBeNull();
  });

  it('loads a bundled family outside the menu under its saved spelling', async () => {
    const node = paragraph('Book');
    node.content.styles.font[0].variation = 'atkinson hyperlegible next:n4';
    editor = new Editor({content: [node]});
    const ready = new Promise((resolve) => listenOnce(editor, EditorEventType.READY, resolve));
    editor.render(container);
    await ready;
    const run = container.querySelector('.itulau-line [style*="font-family"]');
    expect(run.style.fontFamily.toLowerCase()).toContain('atkinson hyperlegible next');
  });

  it('reports a missing font without opening the document with other metrics', async () => {
    const error = new Error('Missing font');
    vi.spyOn(FontsManager.getInstance(), 'preloadFonts').mockRejectedValue(error);
    editor = new Editor();
    const failed = new Promise((resolve) => listenOnce(editor, EditorEventType.FONT_LOAD_ERROR, resolve));
    editor.render(container);
    expect((await failed).error).toBe(error);
    expect(editor.getElement().getAttribute('role')).toBe('alert');
    expect(editor.isReady()).toBe(false);
  });

  it('leaves the document detached if the editor closes before the fonts finish loading', async () => {
    let finishLoading;
    const loading = new Promise((resolve) => {
      finishLoading = resolve;
    });
    vi.spyOn(FontsManager.getInstance(), 'preloadFonts').mockReturnValue(loading);
    editor = new Editor();
    editor.render(container);
    editor.dispose();

    finishLoading();
    await loading;

    expect(editor.getChildCount()).toBe(0);
    expect(editor.isReady()).toBe(false);
  });
});

describe('Editor', () => {
  /** @type {!HTMLElement} */
  let container;
  /** @type {!Editor} */
  let editor;

  beforeEach(async () => {
    container = document.createElement('div');
    container.id = EditorRenderer.EDITOR_CONTENT_ID;
    container.style.height = '600px';
    document.body.appendChild(container);
    editor = new Editor({title: 'Spec', settings: {type: 'pageless'}, content: [paragraph('Hello world')]});
    const ready = new Promise((resolve) => listenOnce(editor, EditorEventType.READY, resolve));
    editor.render(container);
    await ready;
  });

  afterEach(() => {
    dispose(editor);
    container.remove();
  });

  /** @return {boolean} Whether a key press on the editor's input kept its default action. */
  function press(key, keyCode, shiftKey = false) {
    return fireKeySequence(document.querySelector('.itulau-input'), keyCode, {key, shiftKey});
  }

  /** Puts the caret at an offset of the first paragraph. */
  function caretAt(offset) {
    const rangeOffset = editor.getDocument().getNodeAt(0).getRangeOffsetForOffset(offset);
    editor.getDocument().getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));
  }

  const text = () => editor.getDocument().getNodeAt(0).getContent().getText();

  it('renders the document and becomes ready', () => {
    expect(editor.isReady()).toBe(true);
    expect(container.querySelector('.itulau-line').textContent).toContain('Hello world');
  });

  it('places the caret after a joined flag when composition ends without a draft', async () => {
    const doc = editor.getDocument();
    const node = doc.nodeFromModel(paragraph('🇺x🇦'));
    doc.insertNodeAt(node, 0);
    const selection = doc.getSelection();
    selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(1), node.getRangeOffsetForOffset(2)));

    const input = editor.getTypingHandler().getElement();
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    input.dispatchEvent(new CompositionEvent('compositionend'));
    await waitFor(() => !doc.getCommandManager().executionInProgress());

    expect(text()).toBe('🇺🇦');
    expect(selection.getRangeOffsetsInfo().topOffset.getNodeOffsetInfo().getNodeOffset()).toBe(2);
  });

  it('keeps Tab in the document', () => {
    caretAt(5);

    expect(press('Tab', KeyCodes.TAB)).toBe(false);
  });

  it('leaves the next Tab and Shift+Tab to the browser after Escape', () => {
    caretAt(5);
    press('Escape', KeyCodes.ESC);
    expect(press('Tab', KeyCodes.TAB)).toBe(true);
    expect(text()).toBe('Hello world');

    press('Escape', KeyCodes.ESC);
    press('Shift', KeyCodes.SHIFT, true);
    expect(press('Tab', KeyCodes.TAB, true)).toBe(true);
  });

  it('keeps Tab in the document again after another key follows Escape', () => {
    caretAt(5);
    press('Escape', KeyCodes.ESC);
    press('ArrowLeft', KeyCodes.LEFT);

    expect(press('Tab', KeyCodes.TAB)).toBe(false);
  });
});
