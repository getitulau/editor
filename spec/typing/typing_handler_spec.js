// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/typing/typing_handler.js.
 */
import {DocumentModel, NodeModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {FontDetails} from '../../src/fonts/font_details.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {Range} from '../../src/range/range.ts';
import {RuntimeTextStylesConfiguration} from '../../src/text/runtime_text_styles_configuration.js';
import {TypingHandler} from '../../src/typing/typing_handler.js';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.js';

describe('TypingHandler', () => {
  /** @const {!Element} */
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  /** @type {!Document} */
  let doc;

  /** @type {!TypingHandler} */
  let typingHandler;

  beforeAll(() => {
    document.body.appendChild(fakeEditorContainer);
  });

  afterAll(() => {
    removeNode(fakeEditorContainer);
  });

  beforeEach(() => {
    const documentModel = new DocumentModel();
    documentModel.content = [Object.assign(new NodeModel, {
      'nodeType': 'paragraph',
      'content': {
        'text': 'Lorem ipsum dolor sit amet.',
        'styles': {'font': [{'variation': 'Liberation Sans:n4', 'size': '12', 'offsets': [{'start': 0, 'end': 27}]}]},
      },
    })];

    doc = new Document(new KeyHandler(document), documentModel);
    doc.render(fakeEditorContainer);
    typingHandler = new TypingHandler(doc);
    typingHandler.render(fakeEditorContainer);
  });

  afterEach(() => {
    dispose(typingHandler);
    dispose(doc);
    removeChildren(fakeEditorContainer);
  });

  it('focuses an empty input with the native caret at the start', () => {
    typingHandler.focus();
    const input = typingHandler.getElement();
    const selection = window.getSelection();
    expect(input.textContent).toBe('');
    expect(selection.isCollapsed).toBe(true);
    expect(selection.focusNode).toBe(input);
    expect(selection.focusOffset).toBe(0);
  });

  it('keeps zero-width spaces in typed text, including at its edges', () => {
    const text = '\u200ba\u200bb\u200b';
    typingHandler.getElement().textContent = text;
    expect(typingHandler.getTypedText()).toBe(text);
  });

  it('leaves the removal unchained when only a variation selector is composed', () => {
    const node = doc.getNodeAt(0);
    doc.getSelection().setAndUpdateSelection(new Range(
        node.getRangeOffsetForOffset(0), node.getRangeOffsetForOffset(5)));
    const input = typingHandler.getElement();
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    input.textContent = '\ufe0f';
    input.dispatchEvent(new CompositionEvent('compositionend'));

    expect(doc.getCommandManager().undoStack()[0].isChainedCommand()).toBe(false);
  });

  async function paste(nodes) {
    const event = new ClipboardEvent('paste', {clipboardData: new DataTransfer(), cancelable: true});
    event.clipboardData.setData('application/vnd.itulau-document-slice', JSON.stringify(nodes));
    typingHandler.getElement().dispatchEvent(event);
    await waitFor(() => !doc.getCommandManager().executionInProgress());
  }

  it('keeps loaded fonts and replaces missing ones even in an empty nested list item', async () => {
    const caret = doc.getNodeAt(0).getRangeOffsetForOffset(5);
    doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
    doc.getRuntimeTextStylesConfiguration().setFontStyleConfiguration(new FontDetails('Liberation Serif'));
    const font = [
      {variation: 'roboto:i3', size: 14, offsets: [{start: 0, end: 1}]},
      {variation: 'Guest:n7', size: 16, offsets: [{start: 1, end: 2}]},
    ];
    const item = {nodeType: 'list-item', content: {text: 'Ab', styles: {font}}};
    const empty = {
      nodeType: 'list-item',
      content: {text: '', styles: {}, defaultStyles: {font: {variation: 'Other:i4', size: 18}}},
    };

    await paste([{nodeType: 'list', childNodes: [item, {nodeType: 'list', childNodes: [empty]}]}]);
    const [first, nested] = doc.getNodeAt(1).toModel().childNodes;
    expect(first.content.styles.font).toEqual([font[0], {...font[1], variation: 'Liberation Serif:n7'}]);
    expect(nested.childNodes[0].content.defaultStyles.font).toEqual({variation: 'Liberation Serif:i4', size: 18});
  });

  it('uses the insertion point for a missing family over a backward selection with mixed fonts', async () => {
    const node = doc.getNodeAt(0);
    const selection = doc.getSelection();
    const styles = doc.getRuntimeTextStylesConfiguration();
    selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(0), node.getRangeOffsetForOffset(5)));
    styles.setFontStyleConfiguration(new FontDetails('Liberation Serif'));
    selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(8), node.getRangeOffsetForOffset(2)));
    expect(styles.getFontStyleConfiguration().fontName).toBeNull();

    const font = [{variation: 'Guest:i7', size: 17, offsets: [{start: 0, end: 1}]}];
    await paste([{nodeType: 'paragraph', content: {text: 'X', styles: {font}}}]);
    const inserted = doc.getNodeAt(0).getContentAt(2, 3);
    expect(inserted.getText()).toBe('X');
    expect(inserted.getDefaultStyles().font).toEqual({variation: 'Liberation Serif:i7', size: 17});
  });

  describe('composition start', () => {
    it('should give the input no font size when the selection has none', () => {
      const input = typingHandler.getElement();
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
