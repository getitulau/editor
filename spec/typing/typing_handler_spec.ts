// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/typing/typing_handler.ts.
 */
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {FontDetails} from '../../src/fonts/font_details.ts';
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {Range} from '../../src/range/range.ts';
import {RuntimeTextStylesConfiguration} from '../../src/text/runtime_text_styles_configuration.ts';
import {TypingEventType} from '../../src/typing/typing_event_type.ts';
import type {InsertTextEvent} from '../../src/typing/insert_text_event.ts';
import {TypingHandler} from '../../src/typing/typing_handler.ts';
import {createElement, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {flowDocument} from '../fixtures/editing.ts';
import type {BranchNodeModel} from '../../src/typedefs.ts';

describe('TypingHandler', () => {
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  let doc: Document;

  let typingHandler: TypingHandler;

  beforeAll(() => {
    document.body.appendChild(fakeEditorContainer);
  });

  afterAll(() => {
    removeNode(fakeEditorContainer);
  });

  beforeEach(() => {
    const documentModel = flowDocument([{
      'nodeType': 'paragraph',
      'content': {
        'text': 'Lorem ipsum dolor sit amet.',
        'styles': {'font': [{'variation': 'Liberation Sans:n4', 'size': '12', 'offsets': [{'start': 0, 'end': 27}]}]},
      },
    }]);

    doc = new Document(new KeyHandler(document), documentModel);
    doc.render(fakeEditorContainer);
    typingHandler = new TypingHandler(doc);
    typingHandler.render(fakeEditorContainer);
  });

  afterEach(() => {
    dispose(typingHandler);
    dispose(doc);
    fakeEditorContainer.replaceChildren();
  });

  it('focuses the first paragraph with the native caret at the start', () => {
    typingHandler.focus();
    const input = typingHandler.getElement()!;
    const selection = window.getSelection()!;
    expect(document.activeElement).toBe(input);
    expect(input.textContent).toBe('Lorem ipsum dolor sit amet.');
    expect(selection.isCollapsed).toBe(true);
    expect(selection.focusNode).toBe(input.firstChild!.firstChild);
    expect(selection.focusOffset).toBe(0);
  });

  it('keeps zero-width spaces in typed text, including at its edges', () => {
    const text = '\u200ba\u200bb\u200b';
    typingHandler.focus();
    const typed: string[] = [];
    typingHandler.listen(TypingEventType.INSERT_TEXT, (event: InsertTextEvent) => typed.push(event.text));
    typingHandler.getElement()!.dispatchEvent(new InputEvent('input', {inputType: 'insertText', data: text}));
    expect(typed).toEqual([text]);
  });

  it('replaces the native range once when beforeinput supplies all the lines', async () => {
    typingHandler.focus();
    const input = typingHandler.getElement()!;
    const text = input.firstChild!.firstChild!;
    window.getSelection()!.setBaseAndExtent(text, 6, text, 11);
    const event = new InputEvent('beforeinput', {
      inputType: 'insertReplacementText', data: 'first\r\nsecond', cancelable: true,
    });
    input.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    const commands = doc.getCommandManager();
    await waitFor(() => !commands.executionInProgress());
    expect(doc.getNodeCount()).toBe(2);
    expect(doc.getNodeAt(0)!.toPlainText()).toBe('Lorem first');
    expect(doc.getNodeAt(1)!.toPlainText()).toBe('second dolor sit amet.');
    commands.undo();
    await waitFor(() => !commands.executionInProgress());
    expect(doc.getSelection().toPlainText()).toBe('ipsum');
  });

  it('leaves the removal unchained when only a variation selector is composed', () => {
    const node = doc.getNodeAt(0)!;
    doc.getSelection().setAndUpdateSelection(new Range(
        node.getRangeOffsetForOffset(0)!, node.getRangeOffsetForOffset(5)!));
    const input = typingHandler.getElement()!;
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    input.dispatchEvent(new CompositionEvent('compositionend', {data: '\ufe0f'}));

    expect(doc.getCommandManager().undoStack()[0].isChainedCommand()).toBe(false);
  });

  /** Dispatches a paste with the supplied clipboard data. */
  async function paste(nodes: unknown, text = '') {
    const event = new ClipboardEvent('paste', {clipboardData: new DataTransfer(), cancelable: true});
    if (nodes) {
      event.clipboardData!.setData('application/vnd.itulau-document-slice', JSON.stringify(nodes));
    }
    event.clipboardData!.setData('text/plain', text);
    typingHandler.getElement()!.dispatchEvent(event);
    await waitFor(() => !doc.getCommandManager().executionInProgress());
  }

  it.each([
    ['missing', {}],
    ['incomplete', {font: [{variation: 'Roboto:n4', size: 12, offsets: [{start: 0, end: 2}]}]}],
  ])('pastes plain text when a middle paragraph has %s font ranges, through undo and redo', async (_, styles) => {
    const caret = doc.getNodeAt(0)!.getRangeOffsetForOffset(5)!;
    doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
    const font = [{variation: 'Roboto:n4', size: 12, offsets: [{start: 0, end: 3}]}];
    const paragraph = {nodeType: 'paragraph' as const, content: {text: 'one', styles: {font}}};
    const middle = {nodeType: 'paragraph' as const, content: {text: 'two', styles}};
    const commands = doc.getCommandManager();
    const lines = () => Array.from({length: doc.getNodeCount()}, (_, i) => doc.getNodeAt(i)!.toPlainText());
    const result = ['Loremone', 'two', 'one ipsum dolor sit amet.'];

    await paste([paragraph, middle, paragraph], 'one\ntwo\none');
    expect(lines()).toEqual(result);
    expect(doc.getNodeAt(1)!.getContent().getDefaultStyles().font).toMatchObject({variation: 'Liberation Sans:n4'});
    commands.undo();
    await waitFor(() => !commands.executionInProgress());
    expect(lines()).toEqual(['Lorem ipsum dolor sit amet.']);
    commands.redo();
    await waitFor(() => !commands.executionInProgress());
    expect(lines()).toEqual(result);
  });

  it.each([
    ['a gap in the font ranges', {
      text: 'abc',
      styles: {font: [{variation: 'Roboto:n4', size: 12, offsets: [{start: 0, end: 1}, {start: 2, end: 3}]}]},
    }],
    ['an empty fragment', {text: '', styles: {}, defaultStyles: {font: {variation: 'Roboto:n4', size: 12}}}],
  ])('leaves the selection and history intact with %s and no plain text', async (_, content) => {
    const node = doc.getNodeAt(0)!;
    const selection = doc.getSelection();
    selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(1)!, node.getRangeOffsetForOffset(4)!));
    await paste([{nodeType: 'paragraph' as const, content}]);
    expect(doc.getNodeAt(0)!.toPlainText()).toBe('Lorem ipsum dolor sit amet.');
    expect(selection.toPlainText()).toBe('ore');
    expect(doc.getCommandManager().undoStack()).toHaveLength(0);
  });

  it('keeps rich text with font ranges grouped by style and counted in code points', async () => {
    const caret = doc.getNodeAt(0)!.getRangeOffsetForOffset(0)!;
    doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
    const font = [
      {variation: 'Roboto:n4', size: 12, offsets: [{start: 0, end: 1}, {start: 2, end: 3}]},
      {variation: 'Liberation Serif:i7', size: 17, offsets: [{start: 1, end: 2}]},
    ];
    await paste([{nodeType: 'paragraph' as const, content: {text: 'a𐐀b', styles: {font}}}], 'a𐐀b');
    expect(doc.getNodeAt(0)!.getContentAt(1, 2).getDefaultStyles().font)
        .toEqual({variation: 'Liberation Serif:i7', size: 17});
  });

  it('keeps formatting when a copy starts at the end of a paragraph', async () => {
    const first = doc.getNodeAt(0)!;
    const second = doc.nodeFromModel(first.toModel());
    doc.insertNodeAt(second, 1);
    const selection = doc.getSelection();
    selection.setAndUpdateSelection(new Range(second.getRangeOffsetForOffset(0)!, second.getRangeOffsetForOffset(5)!));
    doc.getRuntimeTextStylesConfiguration().setFontStyleConfiguration(new FontDetails('Liberation Serif'));
    const end = first.getRangeOffsetForOffset(first.getLength())!;
    selection.setAndUpdateSelection(new Range(end, second.getRangeOffsetForOffset(5)!));
    const copy = selection.toModelList();
    selection.setAndUpdateSelection(new Range(end, end));

    await paste(copy, '\nLorem');
    expect(doc.getNodeAt(1)!.toPlainText()).toBe('Lorem');
    expect(doc.getNodeAt(1)!.getContent().getDefaultStyles().font).toMatchObject({variation: 'Liberation Serif:n4'});
  });

  describe('copying part of a list', () => {
    const first = {variation: 'Roboto:n4', size: 14};
    const last = {variation: 'Liberation Serif:i7', size: 17};

    /** A two-letter item with a different font on each letter. */
    function item(text: string) {
      const font = [
        {...first, offsets: [{start: 0, end: 1}]},
        {...last, offsets: [{start: 1, end: 2}]},
      ];
      return {nodeType: 'list-item' as const, content: {text, styles: {font}}};
    }

    /** Copies a list range and pastes it into the first paragraph. */
    async function copyAndPaste(childNodes: BranchNodeModel['childNodes'], start: number, end: number) {
      const list = doc.nodeFromModel({nodeType: 'list' as const, childNodes});
      doc.appendNode(list);
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(new Range(
          list.getRangeOffsetForOffset(start)!, list.getRangeOffsetForOffset(end)!));
      const copy = selection.toModelList();
      const plain = selection.toPlainText();
      const caret = doc.getNodeAt(0)!.getRangeOffsetForOffset(5)!;
      selection.setAndUpdateSelection(new Range(caret, caret));

      await paste(copy, plain);
      const pasted = doc.getNodeAt(1)!.toModel() as BranchNodeModel;
      expect(pasted).toEqual(copy[0]);
      const commands = doc.getCommandManager();
      commands.undo();
      await waitFor(() => !commands.executionInProgress());
      expect(doc.getNodeCount()).toBe(2);
      expect(doc.getNodeAt(0)!.toPlainText()).toBe('Lorem ipsum dolor sit amet.');
      commands.redo();
      await waitFor(() => !commands.executionInProgress());
      expect(doc.getNodeAt(1)!.toModel()).toEqual(pasted);
      return pasted.childNodes;
    }

    /** Types into a pasted item to change its style ranges. */
    async function editPastedItem() {
      const list = doc.getNodeAt(1)!;
      const caret = list.getRangeOffsetForOffset(4)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      const commands = doc.getCommandManager();
      commands.executeCommand(new InsertTextCommand('X'));
      await waitFor(() => !commands.executionInProgress());
      expect(list.toPlainText()).toBe('ab\ncXd');
    }

    it('keeps the copied list intact when pasting again from matching HTML after typing', async () => {
      const list = doc.nodeFromModel({nodeType: 'list' as const, childNodes: [item('ab'), item('cd')]});
      doc.appendNode(list);
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(new Range(
          list.getRangeOffsetForOffset(0)!, list.getRangeOffsetForOffset(list.getLength())!));
      const copy = new ClipboardEvent('copy', {clipboardData: new DataTransfer(), cancelable: true});
      typingHandler.getElement()!.dispatchEvent(copy);
      const html = copy.clipboardData!.getData('text/html');
      const pasteHtml = async (offset: number) => {
        const caret = doc.getNodeAt(0)!.getRangeOffsetForOffset(offset)!;
        selection.setAndUpdateSelection(new Range(caret, caret));
        const event = new ClipboardEvent('paste', {clipboardData: new DataTransfer(), cancelable: true});
        event.clipboardData!.setData('text/html', html);
        typingHandler.getElement()!.dispatchEvent(event);
        await waitFor(() => !doc.getCommandManager().executionInProgress());
      };

      await pasteHtml(5);
      const original = doc.getNodeAt(1)!.toModel();
      await editPastedItem();
      await pasteHtml(2);
      expect(doc.getNodeAt(1)!.toModel()).toEqual(original);
    });

    it('restores the original list styles when redoing a JSON paste after typing', async () => {
      const caret = doc.getNodeAt(0)!.getRangeOffsetForOffset(5)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      await paste([{nodeType: 'list' as const, childNodes: [item('ab'), item('cd')]}]);
      const original = doc.getNodeAt(1)!.toModel();
      await editPastedItem();

      const commands = doc.getCommandManager();
      commands.undo();
      commands.undo();
      await waitFor(() => !commands.executionInProgress());
      expect(doc.getNodeCount()).toBe(1);
      commands.redo();
      await waitFor(() => !commands.executionInProgress());
      expect(doc.getNodeAt(1)!.toModel()).toEqual(original);
    });

    it('keeps breaks at both ends of a nested list and around an empty item in plain text and HTML', () => {
      const empty = {nodeType: 'list-item' as const, content: {text: '', styles: {}, defaultStyles: {font: first}}};
      const nested = {nodeType: 'list' as const, childNodes: [empty, item('cd')]};
      const list = doc.nodeFromModel({nodeType: 'list' as const, childNodes: [item('ab'), nested, item('ef')]});
      doc.appendNode(list);
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(new Range(list.getRangeOffsetForOffset(7)!, list.getRangeOffsetForOffset(2)!));

      expect(selection.toPlainText()).toBe('\n\ncd\n');
      const html = document.createElement('div');
      html.innerHTML = selection.toHtml();
      const items = Array.from(html.querySelectorAll('li'), (li) => li.textContent.replaceAll('\u200b', ''));
      expect(items).toEqual(['', '', 'cd', '']);
    });

    it('keeps the font of the last character when a copy starts at the end of an item', async () => {
      const [empty, text] = await copyAndPaste([item('ab'), item('cd')], 2, 4);
      assert(empty.nodeType === 'list-item' && text.nodeType === 'list-item');
      expect(empty.content).toMatchObject({text: '', defaultStyles: {font: last}});
      expect(text.content.text).toBe('c');
    });

    it('keeps the font of the first character when a copy ends at the start of an item', async () => {
      const [text, empty] = await copyAndPaste([item('ab'), item('cd')], 1, 3);
      assert(empty.nodeType === 'list-item' && text.nodeType === 'list-item');
      expect(text.content.text).toBe('b');
      expect(empty.content).toMatchObject({text: '', defaultStyles: {font: first}});
    });

    it('keeps the styles of an empty nested item inside a backward selection', async () => {
      const defaultStyles = {font: {variation: 'Liberation Mono:n4', size: 18}, underline: {}};
      const empty = {nodeType: 'list-item' as const, content: {text: '', styles: {}, defaultStyles}};
      const nested = {nodeType: 'list' as const, childNodes: [empty, item('cd')]};
      const [, pasted] = await copyAndPaste([item('ab'), nested], 5, 1);
      assert(pasted.nodeType === 'list' && pasted.childNodes[0].nodeType === 'list-item');
      expect(pasted.childNodes[0].content.defaultStyles).toEqual(defaultStyles);
    });

    it('uses plain text if an incoming list starts with an empty item without a font', async () => {
      const empty = {nodeType: 'list-item' as const, content: {text: '', styles: {}, defaultStyles: {}}};
      const caret = doc.getNodeAt(0)!.getRangeOffsetForOffset(5)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));

      await paste([{nodeType: 'list' as const, childNodes: [empty, item('cd')]}], 'cd');
      expect(doc.getNodeCount()).toBe(1);
      expect(doc.getNodeAt(0)!.toPlainText()).toBe('Loremcd ipsum dolor sit amet.');
    });

    it('copies only the break when a selection ends at the start of a multi-item list', async () => {
      const list = doc.nodeFromModel({nodeType: 'list' as const, childNodes: [item('ab'), item('cd')]});
      doc.appendNode(list);
      const paragraph = doc.getNodeAt(0)!;
      const end = paragraph.getRangeOffsetForOffset(paragraph.getLength())!;
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(new Range(end, list.getRangeOffsetForOffset(0)!));
      const copy = selection.toModelList();
      assert(copy[1].nodeType === 'list');
      expect(copy[1].childNodes).toHaveLength(1);
      assert(copy[1].childNodes[0].nodeType === 'list-item');
      expect(copy[1].childNodes[0].content.text).toBe('');
      expect(copy[1].childNodes[0].content.defaultStyles!.font).toEqual(first);
    });
  });

  it.each(['Liberation Serif', 'Liberation Sans'])(
      'pastes plain text at the start of a mixed selection in %s italic, through undo and redo', async (family) => {
        const node = doc.getNodeAt(0)!;
        const selection = doc.getSelection();
        const commands = doc.getCommandManager();
        selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(0)!, node.getRangeOffsetForOffset(5)!));
        doc.getRuntimeTextStylesConfiguration().setFontStyleConfiguration(new FontDetails(family, 17, 'italic'));
        selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(8)!, node.getRangeOffsetForOffset(2)!));
        const checkPaste = () => {
          expect(doc.getNodeAt(0)!.toPlainText()).toBe('LoXsum dolor sit amet.');
          expect(doc.getNodeAt(0)!.getContentAt(2, 3).getDefaultStyles().font)
              .toEqual({variation: family + ':i4', size: 17});
        };

        await paste(null, 'X');
        checkPaste();
        commands.undo();
        await waitFor(() => !commands.executionInProgress());
        expect(doc.getNodeAt(0)!.toPlainText()).toBe('Lorem ipsum dolor sit amet.');
        commands.redo();
        await waitFor(() => !commands.executionInProgress());
        checkPaste();
      });

  it('keeps loaded fonts and replaces missing ones even in an empty nested list item', async () => {
    const caret = doc.getNodeAt(0)!.getRangeOffsetForOffset(5)!;
    doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
    doc.getRuntimeTextStylesConfiguration().setFontStyleConfiguration(new FontDetails('Liberation Serif'));
    const font = [
      {variation: 'roboto:i3', size: 14, offsets: [{start: 0, end: 1}]},
      {variation: 'Guest:n7', size: 16, offsets: [{start: 1, end: 2}]},
    ];
    const item = {nodeType: 'list-item' as const, content: {text: 'Ab', styles: {font}}};
    const empty = {
      nodeType: 'list-item' as const,
      content: {text: '', styles: {}, defaultStyles: {font: {variation: 'Other:i4', size: 18}}},
    };

    await paste([{nodeType: 'list' as const, childNodes: [item, {nodeType: 'list' as const, childNodes: [empty]}]}]);
    const pasted = doc.getNodeAt(1)!.toModel();
    assert(pasted.nodeType === 'list');
    const [first, nested] = pasted.childNodes;
    assert(first.nodeType === 'list-item' && nested.nodeType === 'list');
    assert(nested.childNodes[0].nodeType === 'list-item');
    expect(first.content.styles.font).toEqual([font[0], {...font[1], variation: 'Liberation Serif:n7'}]);
    expect(nested.childNodes[0].content.defaultStyles!.font).toEqual({variation: 'Liberation Serif:i4', size: 18});
  });

  it('uses the insertion point for a missing family over a backward selection with mixed fonts', async () => {
    const node = doc.getNodeAt(0)!;
    const selection = doc.getSelection();
    const styles = doc.getRuntimeTextStylesConfiguration();
    selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(0)!, node.getRangeOffsetForOffset(5)!));
    styles.setFontStyleConfiguration(new FontDetails('Liberation Serif'));
    selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(8)!, node.getRangeOffsetForOffset(2)!));
    expect(styles.getFontStyleConfiguration()!.fontName).toBeNull();

    const font = [{variation: 'Guest:i7', size: 17, offsets: [{start: 0, end: 1}]}];
    await paste([{nodeType: 'paragraph' as const, content: {text: 'X', styles: {font}}}]);
    const inserted = doc.getNodeAt(0)!.getContentAt(2, 3);
    expect(inserted.getText()).toBe('X');
    expect(inserted.getDefaultStyles().font).toEqual({variation: 'Liberation Serif:i7', size: 17});
  });

  describe('composition start', () => {
    it('should give the input no font size when the selection has none', () => {
      const input = typingHandler.getElement()!;
      typingHandler.focus();
      input.style.fontSize = '12pt';
      vi.spyOn(RuntimeTextStylesConfiguration.getInstance(), 'getFontStyleConfiguration')
          .mockReturnValue(new FontDetails('Liberation Sans'));

      input.dispatchEvent(new CompositionEvent('compositionstart'));

      // CSS serializes this family as a string or as a sequence of identifiers.
      expect(['Liberation Sans', '"Liberation Sans"']).toContain(input.style.fontFamily);
      expect(input.style.fontSize).toEqual('');
    });
  });
});
