// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/list_command.ts.
 */
import {DocumentModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {ListCommand} from '../../src/command/list_command.ts';
import {List} from '../../src/content/list.ts';
import {Paragraph} from '../../src/content/paragraph.ts';
import {Range} from '../../src/range/range.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel, getTestListModel} from '../fixtures/command_models.ts';
import type {BranchNodeModel, LeafNodeModel} from '../../src/typedefs.ts';

describe('ListCommand', () => {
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
      getTestParagraphModel(),
      getTestListModel()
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
    it('should apply list to first node only', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0)!;
      const list = doc.getNodeAt(1)!;

      const startRangeOffset = paragraph.getRangeOffsetForOffset(0)!;
      const endRangeOffset = list.getRangeOffsetForOffset(100)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ListCommand());

      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0) instanceof List).toBe(true);
      expect(doc.getNodeAt(1) instanceof List).toBe(true);
      expect(doc.getNodeCount()).toEqual(2);
    });

    it('should convert selected list items to paragraphs', async () => {
      const commandManager = doc.getCommandManager();
      const list = doc.getNodeAt(1)!;

      const startRangeOffset = list.getRangeOffsetForOffset(0)!;
      const endRangeOffset = list.getRangeOffsetForOffset(100)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ListCommand());

      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0) instanceof Paragraph).toBe(true);
      expect(doc.getNodeAt(1) instanceof Paragraph).toBe(true);
      expect(doc.getNodeAt(2) instanceof Paragraph).toBe(true);
      expect(doc.getNodeAt(3) instanceof Paragraph).toBe(true);
      expect(doc.getNodeAt(4) instanceof Paragraph).toBe(true);
      expect(doc.getNodeAt(5) instanceof Paragraph).toBe(true);
      expect(doc.getNodeAt(6) instanceof List).toBe(true);
      expect(doc.getNodeCount()).toEqual(7);
    });
  });

  describe('test undo', () => {
    /** The models of every node in the document. */
    function getNodeModels() {
      const models: Array<BranchNodeModel | LeafNodeModel> = [];
      for (let i = 0; i < doc.getNodeCount(); i++) {
        models.push(doc.getNodeAt(i)!.toModel());
      }
      return models;
    }

    /**
     * Selects a range, toggles the list, undoes and redoes it, and checks that undo puts back the nodes and the
     * selection as they were and that redo makes the same nodes as the command did.
     */
    async function expectUndoAndRedo(startNodeIndex: number, startOffset: number,
        endNodeIndex: number, endOffset: number) {
      const commandManager = doc.getCommandManager();
      const startRangeOffset = doc.getNodeAt(startNodeIndex)!.getRangeOffsetForOffset(startOffset)!;
      const endRangeOffset = doc.getNodeAt(endNodeIndex)!.getRangeOffsetForOffset(endOffset)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));
      const modelsBefore = getNodeModels();

      commandManager.executeCommand(new ListCommand());
      await waitFor(() => !commandManager.executionInProgress());
      const modelsAfter = getNodeModels();
      expect(modelsAfter).not.toEqual(modelsBefore);

      commandManager.undo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(getNodeModels()).toEqual(modelsBefore);

      const range = doc.getSelection().getSelectionRange()!;
      const rangeStart = range.getStartRangeOffset().getNodeOffsetInfo();
      const rangeEnd = range.getEndRangeOffset().getNodeOffsetInfo();
      expect(rangeStart.getRootNode()).toBe(doc.getNodeAt(startNodeIndex));
      expect(rangeStart.getRootNodeOffset()).toEqual(startOffset);
      expect(rangeEnd.getRootNode()).toBe(doc.getNodeAt(endNodeIndex));
      expect(rangeEnd.getRootNodeOffset()).toEqual(endOffset);

      commandManager.redo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(getNodeModels()).toEqual(modelsAfter);
    }

    it('should restore a list split by taking items out of its middle', async () => {
      await expectUndoAndRedo(1, 25, 1, 60);
    });

    it('should restore a list split by taking out the item with the caret', async () => {
      await expectUndoAndRedo(1, 30, 1, 30);
    });

    it('should restore a paragraph with the caret turned into a list', async () => {
      await expectUndoAndRedo(0, 10, 0, 10);
    });

    it('should restore a list whose first items became paragraphs', async () => {
      await expectUndoAndRedo(1, 0, 1, 100);
    });

    it('should restore a list whose items all became paragraphs', async () => {
      await expectUndoAndRedo(1, 0, 1, doc.getNodeAt(1)!.getLength());
    });

    it('should restore a paragraph turned into a list next to a list', async () => {
      await expectUndoAndRedo(0, 10, 1, 60);
    });

    it('should restore two lists that both lost items', async () => {
      doc.insertNodeAt(doc.nodeFromModel(getTestListModel()), 2);
      await expectUndoAndRedo(1, 25, 2, 60);
    });
  });
});
