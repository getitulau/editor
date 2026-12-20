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

  describe('composition start', () => {
    it('uses the displayed family for a composition when the saved family is unavailable', () => {
      const input = typingHandler.getElement();
      vi.spyOn(RuntimeTextStylesConfiguration.getInstance(), 'getFontStyleConfiguration')
          .mockReturnValue(new FontDetails('Missing Book'));
      input.dispatchEvent(new CompositionEvent('compositionstart'));

      expect(input.style.fontFamily).toContain('Liberation Sans');
    });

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
