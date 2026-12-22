// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/superscript_command.ts.
 */
import {DocumentModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {Range} from '../../src/range/range.ts';
import {SubscriptCommand} from '../../src/command/subscript_command.ts';
import {SuperscriptCommand} from '../../src/command/superscript_command.ts';
import {TextStyle} from '../../src/style/text/text_style.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel} from '../fixtures/command_models.ts';

describe('SuperscriptCommand', () => {
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  let keyHandler: KeyHandler;

  let documentModel: DocumentModel;

  let doc: Document;

  beforeAll(() => {
    document.body.appendChild(fakeEditorContainer);
  });

  afterAll(() => {
    removeNode(fakeEditorContainer);
  });

  beforeEach(() => {
    documentModel = new DocumentModel();
    documentModel.content = [
      getTestParagraphModel()
    ];

    keyHandler = new KeyHandler(document);

    doc = new Document(keyHandler, documentModel);

    doc.render(fakeEditorContainer);
  });

  afterEach(() => {
    dispose(doc);
    removeChildren(fakeEditorContainer);
  });

  describe('test execute', () => {
    it('should apply superscript', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0)!;
      const startRangeOffset = paragraph.getRangeOffsetForOffset(28)!;
      const endRangeOffset = paragraph.getRangeOffsetForOffset(56)!;
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new SuperscriptCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const textStyles = doc.getNodeAt(0)!.getContentAt(28, 56).getTextStyles();
      const expectedDecorationStyles = [
        {
          "offsets": [
            {
              "start": 0,
              "end": 28
            }
          ]
        }
      ];
      expect(textStyles.hasOwnProperty(TextStyle.SUPERSCRIPT)).toBe(true);
      expect(textStyles[TextStyle.SUPERSCRIPT]).toEqual(expectedDecorationStyles);
    });

    it('should clean subscript before apply superscript', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0)!;
      const startRangeOffset = paragraph.getRangeOffsetForOffset(28)!;
      const endRangeOffset = paragraph.getRangeOffsetForOffset(56)!;
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new SubscriptCommand());
      commandManager.executeCommand(new SuperscriptCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const textStyles = doc.getNodeAt(0)!.getContentAt(28, 56).getTextStyles();
      const expectedDecorationStyles = [
        {
          "offsets": [
            {
              "start": 0,
              "end": 28
            }
          ]
        }
      ];
      expect(textStyles.hasOwnProperty(TextStyle.SUBSCRIPT)).toBe(false);
      expect(textStyles.hasOwnProperty(TextStyle.SUPERSCRIPT)).toBe(true);
      expect(textStyles[TextStyle.SUPERSCRIPT]).toEqual(expectedDecorationStyles);
    });

    it('should clean subscript', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0)!;
      const startRangeOffset = paragraph.getRangeOffsetForOffset(28)!;
      const endRangeOffset = paragraph.getRangeOffsetForOffset(56)!;
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new SuperscriptCommand());
      commandManager.executeCommand(new SuperscriptCommand(true));

      await waitFor(() => !commandManager.executionInProgress());
      const textStyles = doc.getNodeAt(0)!.getContentAt(28, 56).getTextStyles();
      expect(textStyles.hasOwnProperty(TextStyle.SUPERSCRIPT)).toBe(false);
    });
  });
});
