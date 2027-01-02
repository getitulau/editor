// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Tests opening and saving a host's model, loading fonts, rendering in a scroll container, input method
 * composition and when the editor handles Tab or leaves it to the browser.
 */
import {Editor, EditorEventType} from '../src/editor.ts';
import {EditorRenderer} from '../src/editor_renderer.ts';
import {FontLoadError, registerFontFamily} from '../src/index.ts';
import {FontsManager} from '../src/fonts/fonts_manager.ts';
import {InsertTextCommand} from '../src/command/insert_text_command.ts';
import {KeyCodes} from '../src/events/key_codes.ts';
import {Range} from '../src/range/range.ts';
import {TextStyle} from '../src/style/text/text_style.ts';
import {dispose} from '../src/utils/disposable.ts';
import {fireKeySequence} from './test_events.ts';
import {listen, listenOnce} from '../src/events/events.ts';
import {SelectionEventType} from '../src/selection/selection_event_type.ts';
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

  it.each([true, false])('restores both ends across page edits and history in an RTL list, backward %s',
      async backward => {
    const item = {
      ...paragraph('אחד שניים שלושה '.repeat(10)).content,
      nodeStyles: {direction: 'rtl' as const},
    };
    editor = new Editor({
      title: 'Pages', settings: {type: 'pages'},
      content: [paragraph('Introduction'), {nodeType: 'list', childNodes: [{nodeType: 'list-item', content: item}]}],
    });
    editor.render(container);
    await waitFor(() => editor.isReady());
    const doc = editor.getDocument();
    const manager = doc.getCommandManager();
    const selection = doc.getSelection();
    const first = doc.getNodeAt(0)!.getRangeOffsetForOffset(3)!;
    const last = doc.getNodeAt(1)!.getRangeOffsetForOffset(112)!;
    selection.setAndUpdateSelection(backward ? new Range(last, first) : new Range(first, last));
    const snapshot = () => {
      const range = selection.getSelectionRange()!;
      const ends = [range.getStartRangeOffset(), range.getEndRangeOffset()].map(offset => {
        const info = offset.getNodeOffsetInfo();
        return [doc.indexOfNode(info.getRootNode()), info.getRootNodeOffset()];
      });
      return {model: editor.toModel(), ends};
    };
    const states = [snapshot()];
    for (const change of [
      {paperSize: 'A5', margins: {left: 0.75}}, {type: 'pageless' as const},
      {paperSize: {width: 11, height: 8.5}}, {type: 'pages' as const, margins: {right: 0.5}},
    ]) {
      expect(await editor.setPageSettings(change)).toBe(true);
      const current = snapshot();
      expect(current.ends).toEqual(states[0].ends);
      expect(current.model!.content).toEqual(states[0].model!.content);
      states.push(current);
    }
    for (const state of states.slice(0, -1).reverse()) {
      manager.undo();
      await new Promise<void>(resolve => manager.whenIdle(resolve));
      expect(snapshot()).toEqual(state);
    }
    for (const state of states.slice(1)) {
      manager.redo();
      await new Promise<void>(resolve => manager.whenIdle(resolve));
      expect(snapshot()).toEqual(state);
    }
  });

  it('keeps the line at the top when the reader has scrolled away from the caret', async () => {
    container.style.cssText = 'height:300px; overflow:auto';
    editor = new Editor({
      title: 'Pages', settings: {type: 'pages'},
      content: Array.from({length: 400}, (_, i) => paragraph('Line ' + i)),
    });
    editor.render(container);
    await waitFor(() => editor.isReady());
    container.scrollTop = 3400;
    const y = () => container.getBoundingClientRect().top;
    const line = () => [...container.querySelectorAll('.itulau-line')].find(element => {
      const top = element.getBoundingClientRect().top - y();
      return top >= 0 && top < 100;
    });
    await waitFor(() => !!line());
    const anchor = line()!;
    const top = anchor.getBoundingClientRect().top;
    await editor.setPageSettings({margins: {top: 1.5}});
    expect(line()?.textContent).toBe(anchor.textContent);
    expect(line()!.getBoundingClientRect().top).toBeCloseTo(top, 0);
    await editor.setPageSettings({type: 'pageless'});
    expect(line()?.textContent).toBe(anchor.textContent);
    expect(line()!.getBoundingClientRect().top).toBeCloseTo(top, 0);
    const manager = editor.getDocument().getCommandManager();
    manager.undo();
    await new Promise<void>(resolve => manager.whenIdle(resolve));
    expect(line()?.textContent).toBe(anchor.textContent);
    manager.redo();
    await new Promise<void>(resolve => manager.whenIdle(resolve));
    expect(line()?.textContent).toBe(anchor.textContent);
  });

  it('saves only an open editor, including a blank document and its effective page settings', async () => {
    editor = new Editor({title: '', settings: {type: 'pages', paperSize: 'B5', margins: {left: 0.5}}, content: []});
    expect(editor.toModel()).toBeNull();
    expect(await editor.setPageSettings({paperSize: 'A3'})).toBe(false);
    editor.render(container);
    await waitFor(() => editor.isReady());
    const saved = editor.toModel()!;
    expect(saved.title).toBe('');
    expect(saved.settings).toEqual({
      type: 'pages', paperSize: 'Letter', margins: {top: 1, right: 1, bottom: 1, left: 0.5},
    });
    expect(saved.content).toHaveLength(1);
    expect(saved.content[0]).toMatchObject({nodeType: 'paragraph', content: {text: '', defaultStyles: {font: {}}}});
    editor.dispose();
    expect(editor.toModel()).toBeNull();
  });

  it('reopens offscreen text, nested lists, empty items and styled text after a JSON round trip', async () => {
    const first = paragraph('A👩‍💻 لا');
    first.content.styles.font![0].variation = 'DejaVu Sans:n4';
    first.content.styles.underline = [{offsets: [{start: 1, end: 4}]}];
    const model: DocumentModel = {
      title: 'Notes', settings: {type: 'pages', paperSize: 'A4', margins: {top: 0.25, bottom: 1.5}},
      content: [first, ...Array.from({length: 150}, () => paragraph('Next')), {
        nodeType: 'list', nodeStyles: {indent: 100}, childNodes: [
          {nodeType: 'list-item', content: paragraph('One').content},
          {nodeType: 'list', nodeStyles: {indent: 0}, childNodes: [
            {nodeType: 'list-item', content: {...paragraph('שלום').content, nodeStyles: {direction: 'rtl'}}},
            {nodeType: 'list-item', content: {
              text: '', styles: {}, defaultStyles: {font: {variation: 'Liberation Sans:i7', size: '16'}},
            }},
          ]},
        ],
      }],
    };
    editor = new Editor(model);
    container.style.height = '320px';
    editor.render(container);
    await waitFor(() => editor.isReady());
    expect(container.querySelectorAll('.itulau-line').length).toBeLessThan(model.content.length);
    const saved = editor.toModel()!;
    expect(saved.content).toHaveLength(model.content.length);
    expect(saved.content[0]).toMatchObject(first);
    expect(saved.content.at(-1)).toMatchObject(model.content.at(-1)!);

    editor.dispose();
    editor = new Editor(JSON.parse(JSON.stringify(saved)));
    editor.render(container);
    await waitFor(() => editor.isReady());
    expect(editor.toModel()).toEqual(saved);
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
    expect(editor.toModel()).toBeNull();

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

  it('takes the keyboard on opening even if the root had the focus while the fonts loaded', async () => {
    const loading = Promise.withResolvers<void>();
    vi.spyOn(FontsManager.getInstance(), 'preloadFonts').mockReturnValue(loading.promise);
    editor = new Editor({title: 'Spec', settings: {type: 'pages'}, content: [paragraph('Hello')]});
    editor.render(container);
    const root = editor.getElement() as HTMLElement;
    root.focus();
    expect(document.activeElement).toBe(root);

    loading.resolve();
    await waitFor(() => editor.isReady());
    expect(document.activeElement).toBe(container.querySelector('.itulau-input'));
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

  it('keeps snapshots independent of edits and of changes made by the host', async () => {
    const saved = editor.toModel()!;
    const copy = structuredClone(saved);
    const first = saved.content[0];
    assert(first.nodeType === 'paragraph');
    first.content.styles.font![0].offsets[0].end = 1;
    first.content.nodeStyles!.textAlign = 'right';
    saved.settings.margins!.left = 4;
    expect(editor.toModel()).toEqual(copy);
    const before = editor.toModel();
    const commands = editor.getDocument().getCommandManager();
    commands.executeCommand(new InsertTextCommand('X'));
    await waitFor(() => !commands.executionInProgress());
    expect(before).toEqual(copy);
    expect(editor.toModel()!.content[0]).toMatchObject({content: {text: 'XHello world'}});
  });

  it('resizes frames at the same page count and wraps only for a new text width', async () => {
    const sheet = container.querySelector('.itulau-flow-layout')!;
    const initialHeight = sheet.getBoundingClientRect().height;
    const node = editor.getDocument().getNodeAt(0)!;
    const wrap = vi.spyOn(node, 'renderContent');
    const height = () => container.querySelector('.itulau-page')!.getBoundingClientRect().height;
    await editor.setPageSettings({type: 'pages'});
    expect(wrap).toHaveBeenCalledTimes(1);
    expect(height()).toBe(1056);
    await editor.setPageSettings({paperSize: 'Legal', margins: {top: 2}});
    expect(wrap).toHaveBeenCalledTimes(1);
    expect(height()).toBe(1344);
    expect(container.querySelector('.itulau-page-layout')!.getBoundingClientRect().height).toBe(1344);
    await editor.setPageSettings({type: 'pageless'});
    expect(container.querySelector('.itulau-page')).toBeNull();
    expect(container.querySelector('.itulau-flow-layout')).toBe(sheet);
    expect(sheet.getBoundingClientRect().height).toBe(initialHeight);
  });

  it('announces a page change once without moving the selection or replacing the focused field', async () => {
    caretAt(7);
    const field = container.querySelector<HTMLElement>('.itulau-input')!;
    const from = field.getBoundingClientRect().x;
    const changed = vi.fn();
    const moved = vi.fn();
    listen(editor, EditorEventType.PAGE_SETTINGS_CHANGED, changed);
    listen(editor.getDocument().getSelection(), SelectionEventType.SELECTION_CHANGED, moved);
    expect(await editor.setPageSettings({type: 'pages', paperSize: 'A5'})).toBe(true);
    expect(await editor.setPageSettings({paperSize: 'A5'})).toBe(true);
    expect(await editor.setPageSettings({margins: {bottom: 12}})).toBe(false);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(moved).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field);
    expect(field.getBoundingClientRect().x).not.toBe(from);
    const manager = editor.getDocument().getCommandManager();
    manager.undo();
    manager.redo();
    await new Promise<void>(resolve => manager.whenIdle(resolve));
    expect(changed).toHaveBeenCalledTimes(3);
  });

  it('saves the whole document around a replacement, undo and redo, never an intermediate edit', async () => {
    const doc = editor.getDocument();
    const node = doc.getNodeAt(0)!;
    doc.getSelection().setAndUpdateSelection(
        new Range(node.getRangeOffsetForOffset(0)!, node.getRangeOffsetForOffset(5)!));
    const before = editor.toModel()!;
    expect(before.content[0]).toMatchObject(paragraph('Hello world'));
    const commands = doc.getCommandManager();
    commands.executeCommand(new InsertTextCommand('New'));
    expect(editor.toModel()).toBeNull();
    const save = vi.fn(() => editor.toModel());
    commands.whenIdle(save);
    await waitFor(() => !commands.executionInProgress());
    const after = editor.toModel()!;
    expect(save).toHaveReturnedWith(after);
    expect(after.content[0]).toMatchObject({content: {text: 'New world'}});
    expect(container.querySelector('.itulau-input')!.textContent).toBe('New world');
    commands.undo();
    expect(editor.toModel()).toBeNull();
    await waitFor(() => !commands.executionInProgress());
    expect(editor.toModel()).toEqual(before);
    commands.redo();
    await waitFor(() => !commands.executionInProgress());
    expect(editor.toModel()).toEqual(after);
  });

  /** Sends a draft through the editor input and waits for the document to reflect it. */
  async function draft(input: HTMLElement, value: string) {
    input.dispatchEvent(new InputEvent('input', {inputType: 'insertCompositionText', data: value, isComposing: true}));
    await waitFor(() => !editor.getDocument().getCommandManager().executionInProgress());
  }

  it('waits for all the fragments of a native multiline insertion', async () => {
    const input = container.querySelector<HTMLElement>('.itulau-input')!;
    const next = document.createElement('div');
    input.appendChild(next);
    window.getSelection()!.collapse(next, 0);
    input.dispatchEvent(new InputEvent('input', {inputType: 'insertText', data: null}));
    expect(editor.toModel()).toBeNull();
    await waitFor(() => editor.toModel() !== null);
    expect(editor.toModel()!.content).toHaveLength(2);
  });

  it('never saves a composition draft or its temporary underline', async () => {
    const input = container.querySelector<HTMLElement>('.itulau-input')!;
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    await draft(input, 'k');
    expect(editor.toModel()).toBeNull();
    input.dispatchEvent(new CompositionEvent('compositionend', {data: 'か'}));
    await waitFor(() => !editor.getDocument().getCommandManager().executionInProgress());
    const saved = editor.toModel()!.content[0];
    assert(saved.nodeType === 'paragraph');
    expect(saved.content.text).toBe('かHello world');
    expect(saved.content.styles).not.toHaveProperty('ime');
  });

  it.each([
    [5, 5, '今日'], [11, 11, '今日'], [6, 11, '今日'], [5, 5, ''], [6, 11, ''],
  ])('changes the page after a composition at %i to %i ends with "%s"', async (from, to, result) => {
    const doc = editor.getDocument();
    const selection = doc.getSelection();
    const node = doc.getNodeAt(0)!;
    selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(from)!, node.getRangeOffsetForOffset(to)!));
    const input = container.querySelector<HTMLElement>('.itulau-input')!;
    const commands = doc.getCommandManager();
    const idle = () => new Promise<void>(resolve => commands.whenIdle(resolve));
    const before = editor.toModel()!;
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    await idle();
    await draft(input, 'kyou');
    const changes = Promise.all([editor.setPageSettings({type: 'pages'}), editor.setPageSettings({paperSize: 'A5'})]);
    await draft(input, 'きょう');
    expect(container.querySelector('.itulau-page')).toBeNull();
    input.dispatchEvent(new CompositionEvent('compositionend', {data: result}));
    expect(await changes).toEqual([true, true]);
    const changed = 'Hello world'.slice(0, from) + result + 'Hello world'.slice(to);
    expect(text()).toBe(changed);
    expect(document.activeElement).toBe(input);
    const after = editor.toModel()!;
    expect(after.settings).toMatchObject({type: 'pages', paperSize: 'A5'});

    for (const [type, paperSize] of [['pages', 'Letter'], ['pageless', 'Letter']]) {
      commands.undo();
      await idle();
      expect(editor.toModel()!.settings).toMatchObject({type, paperSize});
      expect(text()).toBe(changed);
    }
    if (from !== to || result) {
      // One more Undo takes back the conversion together with the text it replaced.
      commands.undo();
      await idle();
    }
    expect(editor.toModel()).toEqual(before);
    expect(commands.undoStack()).toHaveLength(0);
    const range = selection.getSelectionRange()!;
    expect(range.getStartRangeOffset().getNodeOffsetInfo().getRootNodeOffset()).toBe(from);
    expect(range.getEndRangeOffset().getNodeOffsetInfo().getRootNodeOffset()).toBe(to);
    while (commands.redoStack().length) {
      commands.redo();
      await idle();
    }
    expect(editor.toModel()).toEqual(after);
  });

  it('answers a page change that waits for a composition when the editor closes', async () => {
    const input = container.querySelector<HTMLElement>('.itulau-input')!;
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    await draft(input, 'k');
    const change = editor.setPageSettings({type: 'pages'});
    dispose(editor);
    expect(await change).toBe(false);
  });

  it('saves the original text after cancelling an input method draft at the caret', async () => {
    const before = editor.toModel();
    const input = container.querySelector<HTMLElement>('.itulau-input')!;
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    await draft(input, 'k');
    input.dispatchEvent(new CompositionEvent('compositionend', {data: ''}));
    await waitFor(() => !editor.getDocument().getCommandManager().executionInProgress());
    expect(editor.toModel()).toEqual(before);
  });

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
