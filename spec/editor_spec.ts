// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Tests opening a host's model, loading fonts, rendering in a scroll container, input method
 * composition and when the editor handles Tab or leaves it to the browser.
 */
import {Editor, EditorEventType} from '../src/editor.ts';
import {EditorRenderer} from '../src/editor_renderer.ts';
import {FontLoadError, registerFontFamily} from '../src/index.ts';
import {FontsManager} from '../src/fonts/fonts_manager.ts';
import {KeyCodes} from '../src/events/key_codes.ts';
import {Range} from '../src/range/range.ts';
import {TextStyle} from '../src/style/text/text_style.ts';
import {dispose} from '../src/utils/disposable.ts';
import {fireKeySequence} from './test_events.ts';
import {listenOnce} from '../src/events/events.ts';
import {waitFor} from './helpers.ts';
import regular from '../assets/fonts/liberation_sans/LiberationSans-Regular.ttf?no-inline';
import type {Event} from '../src/events/event.ts';
import type {DocumentModel, ParagraphModel} from '../src/typedefs.ts';

/** Model of a paragraph set in 12pt Liberation Sans. */
function paragraph(text: string): ParagraphModel {
  const end = Array.from(text).length;
  return {
    nodeType: 'paragraph' as const,
    content: {
      text,
      nodeStyles: {textAlign: 'left' as const},
      styles: {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end}]}]},
    },
  };
}

type FontFailure = Event & {error: Error};

/** Wait for the editor to report why a document could not open. */
function fontFailure(editor: Editor): Promise<FontFailure> {
  return new Promise(resolve => listenOnce<Editor, FontFailure>(editor, EditorEventType.FONT_LOAD_ERROR, resolve));
}

describe('Opening an editor', () => {
  let container: HTMLElement;
  let editor: Editor;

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
    const model = {title: 'Spec', settings: {type: 'pages'}, content: [node, node]} satisfies DocumentModel;
    const original = structuredClone(model);
    editor = new Editor(model);
    editor.render(container);
    await waitFor(() => editor.isReady());

    const doc = editor.getDocument();
    const caret = doc.getNodeAt(0)!.getRangeOffsetForOffset(4)!;
    doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
    const event = new ClipboardEvent('paste', {clipboardData: new DataTransfer(), cancelable: true});
    event.clipboardData!.setData('text/plain', 'X');
    container.querySelector('.itulau-input')!.dispatchEvent(event);
    await waitFor(() => !doc.getCommandManager().executionInProgress());

    expect(doc.getNodeAt(0)!.toPlainText()).toBe('KyivX city');
    expect(model).toEqual(original);
    expect(doc.getNodeAt(1)!.getContent().getTextStyles()).toEqual(original.content[1].content.styles);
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
      nodeType: 'list-item' as const,
      content: {text: '', styles: {}, defaultStyles: {font: {variation: 'Notes:n4', size: 12}}},
    };
    const list = {
      nodeType: 'list' as const,
      childNodes: [
          {...paragraph('Item'), nodeType: 'list-item' as const}, {nodeType: 'list' as const, childNodes: [empty]}],
    };
    editor = new Editor({title: 'Spec', settings: {type: 'pages'}, content: [first, list]});
    const opened = new Promise<Event>((resolve) => listenOnce(editor, EditorEventType.READY, resolve));
    const failed = fontFailure(editor);
    editor.render(container);
    const event = await Promise.race([opened, failed]);
    assert('error' in event);
    const {error} = event;
    assert.instanceOf(error, FontLoadError);
    expect(error.families).toEqual(['Book', 'Notes']);
    expect(container.querySelector('.itulau-line')).toBeNull();
    expect(editor.isReady()).toBe(false);

    const bytes = await (await fetch(regular)).arrayBuffer();
    await Promise.all(error.families.map((name) => registerFontFamily(name, [{source: bytes}])));
    editor.retryFontLoad();
    await opened;
    expect(editor.getFontLoadError()).toBeNull();
    expect(editor.getDocument().getNodeAt(0)!.getContent().getText()).toBe('Hello');
    expect(container.querySelector('[role=alert]')).toBeNull();
  });

  it('loads a bundled family outside the menu under its saved spelling', async () => {
    const node = paragraph('Book');
    node.content.styles.font![0].variation = 'atkinson hyperlegible next:n4';
    editor = new Editor({title: 'Spec', settings: {type: 'pages'}, content: [node]});
    const ready = new Promise((resolve) => listenOnce(editor, EditorEventType.READY, resolve));
    editor.render(container);
    await ready;
    const run = container.querySelector<HTMLElement>('.itulau-line [style*="font-family"]')!;
    expect(run.style.fontFamily.toLowerCase()).toContain('atkinson hyperlegible next');
  });

  it('reports a missing font without opening the document with other metrics', async () => {
    const error = new Error('Missing font');
    vi.spyOn(FontsManager.getInstance(), 'preloadFonts').mockRejectedValue(error);
    editor = new Editor();
    const failed = fontFailure(editor);
    editor.render(container);
    expect((await failed).error).toBe(error);
    expect(editor.getElement()!.getAttribute('role')).toBe('alert');
    expect(editor.isReady()).toBe(false);
  });

  it('leaves the document detached if the editor closes before the fonts finish loading', async () => {
    let finishLoading!: () => void;
    const loading = new Promise<void>((resolve) => {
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
  let container: HTMLElement;
  let editor: Editor;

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

  /** Whether a key press on the editor's input kept its default action. */
  function press(key: string, keyCode: number, shiftKey = false) {
    return fireKeySequence(document.querySelector('.itulau-input')!, keyCode, {key, shiftKey});
  }

  /** Puts the caret at an offset of the first paragraph. */
  function caretAt(offset: number) {
    const rangeOffset = editor.getDocument().getNodeAt(0)!.getRangeOffsetForOffset(offset)!;
    editor.getDocument().getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));
  }

  const text = () => editor.getDocument().getNodeAt(0)!.getContent().getText();

  it('renders the document and becomes ready', () => {
    expect(editor.isReady()).toBe(true);
    expect(container.querySelector('.itulau-line')!.textContent).toContain('Hello world');
  });

  /** Sends a draft through the editor input and waits for the document to reflect it. */
  async function draft(input: HTMLElement, value: string) {
    input.dispatchEvent(new InputEvent('input', {inputType: 'insertCompositionText', data: value, isComposing: true}));
    await waitFor(() => !editor.getDocument().getCommandManager().executionInProgress());
  }

  it('takes one undo snapshot for a composition, only when it is committed', async () => {
    caretAt(5);
    const doc = editor.getDocument();
    const snapshot = vi.spyOn(doc.getNodeAt(0)!, 'toModel');
    const input = container.querySelector<HTMLElement>('.itulau-input')!;
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    await draft(input, 'k');
    expect(text()).toBe('Hellok world');
    await draft(input, 'か');
    expect(text()).toBe('Helloか world');
    expect(snapshot).not.toHaveBeenCalled();
    expect(doc.getCommandManager().undoStack()).toHaveLength(0);

    input.dispatchEvent(new CompositionEvent('compositionend', {data: 'か'}));
    await waitFor(() => !doc.getCommandManager().executionInProgress());
    expect(snapshot).toHaveBeenCalledTimes(1);
    expect(doc.getCommandManager().undoStack()).toHaveLength(1);
  });

  it.each([[5, 5], [0, 11]])('commits several lines over %i–%i in the chosen style', async (start, end) => {
    const doc = editor.getDocument();
    const commands = doc.getCommandManager();
    const node = doc.getNodeAt(0)!;
    const [before, after] = ['Hello world'.slice(0, start), 'Hello world'.slice(end)];
    const range = new Range(node.getRangeOffsetForOffset(start)!, node.getRangeOffsetForOffset(end)!);
    doc.getSelection().setAndUpdateSelection(range);
    doc.getRuntimeTextStylesConfiguration().setTextStyleConfiguration(TextStyle.UNDERLINE, {});
    const input = container.querySelector<HTMLElement>('.itulau-input')!;
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    await draft(input, 'draft');
    expect(text()).toBe(before + 'draft' + after);
    input.dispatchEvent(new CompositionEvent('compositionend', {data: 'first\r\nsecond'}));
    await waitFor(() => !commands.executionInProgress());
    expect(doc.getNodeCount()).toBe(2);
    const [first, second] = [0, 1].map((index) => doc.getNodeAt(index)!.getContent());
    expect([first.getText(), second.getText()]).toEqual([before + 'first', 'second' + after]);
    // Removing the draft must neither lose the chosen underline nor leave the draft's own.
    const styles = {font: {variation: 'Liberation Sans:n4', size: 12}, underline: {}};
    expect(first.getContentAt(start).getDefaultStyles()).toEqual(styles);
    expect(second.getDefaultStyles()).toEqual(styles);
    commands.undo();
    await waitFor(() => !commands.executionInProgress());
    expect(doc.getNodeCount()).toBe(1);
    expect(text()).toBe('Hello world');
    expect(commands.undoStack()).toHaveLength(0);
  });

  it.each(['é', ''])('keeps an accent draft out of redo when composition ends with "%s"', async (result) => {
    caretAt(5);
    const input = container.querySelector<HTMLElement>('.itulau-input')!;
    const commands = editor.getDocument().getCommandManager();
    expect(document.execCommand('insertText', false, 'x')).toBe(true);
    await waitFor(() => !commands.executionInProgress());
    expect(text()).toBe('Hellox world');
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    await draft(input, '´');
    input.dispatchEvent(new CompositionEvent('compositionend', {data: result}));
    await waitFor(() => !commands.executionInProgress());
    expect(text()).toBe('Hellox' + result + ' world');

    if (result) {
      commands.undo();
      await waitFor(() => !commands.executionInProgress());
      expect(text()).toBe('Hellox world');
    }
    commands.undo();
    await waitFor(() => !commands.executionInProgress());
    expect(text()).toBe('Hello world');
    commands.redo();
    await waitFor(() => !commands.executionInProgress());
    expect(text()).toBe('Hellox world');
    if (result) {
      commands.redo();
      await waitFor(() => !commands.executionInProgress());
      expect(text()).toBe('Helloxé world');
    }
  });

  it('places the caret after a joined flag when composition ends without a draft', async () => {
    const doc = editor.getDocument();
    const node = doc.nodeFromModel(paragraph('🇺x🇦'));
    doc.insertNodeAt(node, 0);
    const selection = doc.getSelection();
    selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(1)!, node.getRangeOffsetForOffset(2)!));

    const input = container.querySelector<HTMLElement>('.itulau-input')!;
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    input.dispatchEvent(new CompositionEvent('compositionend'));
    await waitFor(() => !doc.getCommandManager().executionInProgress());

    expect(text()).toBe('🇺🇦');
    expect(selection.getRangeOffsetsInfo()!.topOffset.getNodeOffsetInfo().getNodeOffset()).toBe(2);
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
