// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/tab_command.ts.
 */
import {DocumentModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {IndentCommand} from '../../src/command/indent_command.ts';
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {OutdentCommand} from '../../src/command/outdent_command.ts';
import {Range} from '../../src/range/range.ts';
import {TabCommand} from '../../src/command/tab_command.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel, getTestListModel} from '../fixtures/command_models.ts';

describe('TabCommand', () => {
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
    it('should execute InsertTextCommand', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const startRangeOffset = leadNode.getRangeOffsetForOffset(100)!;
      const endRangeOffset = leadNode.getRangeOffsetForOffset(100)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new TabCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const lastCommand = commandManager.undoStack()[commandManager.undoStack().length - 1];
      expect(lastCommand instanceof InsertTextCommand).toBe(true);
    });

    it('should do nothing on Shift+Tab where Tab inserts a tab character', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const text = leadNode.getContent().getText();
      const rangeOffset = leadNode.getRangeOffsetForOffset(100)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      commandManager.executeCommand(new TabCommand(true));

      await waitFor(() => !commandManager.executionInProgress());
      expect(commandManager.undoStack().length).toEqual(0);
      expect(doc.getNodeAt(0)!.getContent().getText()).toEqual(text);
    });

    it('should execute IndentCommand', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const startRangeOffset = leadNode.getRangeOffsetForOffset(0)!;
      const endRangeOffset = leadNode.getRangeOffsetForOffset(0)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new TabCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const lastCommand = commandManager.undoStack()[commandManager.undoStack().length - 1];
      expect(lastCommand instanceof IndentCommand).toBe(true);
    });

    it('should execute OutdentCommand for a non-collapsed selection in a BranchNode', async () => {
      const commandManager = doc.getCommandManager();
      const branchNode = doc.getNodeAt(1)!;
      const startRangeOffset = branchNode.getRangeOffsetForOffset(10)!;
      const endRangeOffset = branchNode.getRangeOffsetForOffset(100)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new TabCommand(true));

      await waitFor(() => !commandManager.executionInProgress());
      const lastCommand = commandManager.undoStack()[commandManager.undoStack().length - 1];
      expect(lastCommand instanceof OutdentCommand).toBe(true);
    });

    it('should execute IndentCommand for multi-node selection', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const branchNode = doc.getNodeAt(1)!;
      const startRangeOffset = leadNode.getRangeOffsetForOffset(100)!;
      const endRangeOffset = branchNode.getRangeOffsetForOffset(100)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new TabCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const lastCommand = commandManager.undoStack()[commandManager.undoStack().length - 1];
      expect(lastCommand instanceof IndentCommand).toBe(true);
    });

    it('should execute IndentCommand for BranchNode item for 0 offset selection', async () => {
      const commandManager = doc.getCommandManager();
      const branchNode = doc.getNodeAt(1)!;
      const startRangeOffset = branchNode.getRangeOffsetForOffset(0)!;
      const endRangeOffset = branchNode.getRangeOffsetForOffset(0)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new TabCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const lastCommand = commandManager.undoStack()[commandManager.undoStack().length - 1];
      expect(lastCommand instanceof IndentCommand).toBe(true);
    });
  });
});
