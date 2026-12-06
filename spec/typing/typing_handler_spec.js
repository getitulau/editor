// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/typing/typing_handler.js.
 */
import {DocumentModel, NodeModel} from '../../src/typedefs.js';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.js';
import {FontDetails} from '../../src/fonts/font_details.js';
import {KeyHandler} from '../../src/events/key_handler.js';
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

  describe('composition start', () => {
    it('should give the input no font size when the selection has none', () => {
      const input = typingHandler.getElement();
      input.style.fontSize = '12pt';
      vi.spyOn(RuntimeTextStylesConfiguration.getInstance(), 'getFontStyleConfiguration')
          .mockReturnValue(new FontDetails('Liberation Sans'));

      input.dispatchEvent(new CompositionEvent('compositionstart'));

      expect(input.style.fontFamily).toEqual('"Liberation Sans"');
      expect(input.style.fontSize).toEqual('');
    });
  });
});
