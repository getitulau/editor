// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/backspace_command.ts.
 */
import {BackspaceCommand} from '../../src/command/backspace_command.ts';
import {DocumentModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {Range} from '../../src/range/range.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel} from '../fixtures/command_models.ts';

describe('BackspaceCommand', () => {
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  let documentModel: DocumentModel;

  let keyHandler: KeyHandler;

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
    it('should reset indent if cursor position is 0 offset and indent > 0', async () => {
      const firstNode = doc.getNodeAt(0)!;
      // Check initial indent
      expect(firstNode.getNodeStyles().indent).toEqual(100);

      doc.getCommandManager().executeCommand(new BackspaceCommand());

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getNodeStyles().indent).toEqual(0);
    });

    it('should execute RemoveCommand', async () => {
      const firstNode = doc.getNodeAt(0)!;
      let rangeOffset = firstNode.getRangeOffsetForOffset(1)!;
      doc.getSelection().setSelectionRange(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new BackspaceCommand());

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getNodeStyles().indent).toEqual(100);
      expect(firstNode.getLength()).toEqual(1207);
    });
  });

  describe('test undo', () => {
    it('should revert node indent', async () => {
      const firstNode = doc.getNodeAt(0)!;

      doc.getCommandManager().executeCommand(new BackspaceCommand());
      doc.getCommandManager().undo();

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getNodeStyles().indent).toEqual(100);
    });
  });

  describe('test redo', () => {
    it('should execute, undo and redo', async () => {
      const firstNode = doc.getNodeAt(0)!;

      doc.getCommandManager().executeCommand(new BackspaceCommand());
      doc.getCommandManager().undo();
      doc.getCommandManager().redo();

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getNodeStyles().indent).toEqual(0);
    });
  });
});
