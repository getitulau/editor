// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/return_command.ts.
 */
import {DocumentModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {ListItem} from '../../src/content/list_item.ts';
import {List} from '../../src/content/list.ts';
import {Paragraph} from '../../src/content/paragraph.ts';
import {Range} from '../../src/range/range.ts';
import {ReturnCommand} from '../../src/command/return_command.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel, getTestListModel} from '../fixtures/command_models.ts';

describe('ReturnCommand', () => {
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
    it('should execute RemoveCommand', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const startRangeOffset = leadNode.getRangeOffsetForOffset(100)!;
      const endRangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ReturnCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1)!;
      expect(firstNode.getLength()).toEqual(100);
      expect(secondNode.getLength()).toEqual(708);
    });

    it('should split leaf node', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const startRangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      const endRangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ReturnCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1)!;
      expect(firstNode.getLength()).toEqual(500);
      expect(secondNode.getLength()).toEqual(708);
    });

    it('should split current list item', async () => {
      const selection = doc.getSelection();
      const commandManager = doc.getCommandManager();
      const branchNode = doc.getNodeAt(1)!;
      const startRangeOffset = branchNode.getRangeOffsetForOffset(500)!;
      const endRangeOffset = branchNode.getRangeOffsetForOffset(500)!;
      const originLine = startRangeOffset.getNodeOffsetInfo().getLine();
      selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ReturnCommand());

      await waitFor(() => !commandManager.executionInProgress());
      expect(branchNode.getLength()).toEqual(800);
      expect(selection.getSelectionRange()!.getStartRangeOffset().getNodeOffsetInfo().getLine()).not.toEqual(
          originLine);
    });

    it('splits a fully selected nested item at its own depth, including on redo', async () => {
      const commands = doc.getCommandManager();
      const list = doc.getNodeAt(1) as List;
      const before = list.toModel();
      const sublist = list.getChildNodeAt(1) as List;
      const start = list.getChildNodeAt(0)!.getLength() + 1;
      const end = start + sublist.getChildNodeAt(0)!.getLength();
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(
          new Range(list.getRangeOffsetForOffset(end)!, list.getRangeOffsetForOffset(start)!));

      const check = () => {
        const nested = (doc.getNodeAt(1) as List).getChildNodeAt(1) as List;
        expect(nested).toBeInstanceOf(List);
        expect(nested.getChildNodeAt(0)!.getLength()).toBe(0);
        expect(nested.getChildNodeAt(1)!.getLength()).toBe(0);
        const caret = selection.getSelectionRange()!.getStartRangeOffset().getNodeOffsetInfo();
        expect(caret.getNode()).toBe(nested.getChildNodeAt(1));
      };
      commands.executeCommand(new ReturnCommand());
      await waitFor(() => !commands.executionInProgress());
      check();
      commands.undo();
      await waitFor(() => !commands.executionInProgress());
      expect(doc.getNodeAt(1)!.toModel()).toEqual(before);
      commands.redo();
      await waitFor(() => !commands.executionInProgress());
      check();
    });

    /** Places the caret on the empty bullet in a nested list. */
    function placeCaretInEmptyNestedItem() {
      const list = doc.getNodeAt(1) as List;
      (list.getChildNodeAt(1) as List).getChildNodeAt(0)!.removeAt(0);
      const caret = list.getRangeOffsetForOffset(list.getChildNodeAt(0)!.getLength() + 1)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      return list;
    }

    it('moves an already empty item out one level', async () => {
      const commandManager = doc.getCommandManager();
      const list = placeCaretInEmptyNestedItem();

      commandManager.executeCommand(new ReturnCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const updatedListItem = doc.getSelection().getSelectionRange()!.getStartRangeOffset().getNode();

      expect(updatedListItem instanceof ListItem).toBe(true);
      expect(updatedListItem.getParent()).toBe(list);
    });

    it('leaves the list on the next Enter in the empty item', async () => {
      const commandManager = doc.getCommandManager();
      const list = placeCaretInEmptyNestedItem()!;

      commandManager.executeCommand(new ReturnCommand());
      commandManager.executeCommand(new ReturnCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const extractedNode = doc.getNodeAt(2)!;
      const extractedList = doc.getNodeAt(3)!;
      expect(list.getLength()).toEqual(19);
      expect(extractedNode instanceof Paragraph).toBe(true);
      expect(extractedNode.getLength()).toEqual(0);
      expect(extractedList instanceof List).toBe(true);
      expect(extractedList.getLength()).toEqual(759);
    });
  });

  describe('test undo', () => {
    it('should revert leaf node split', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const startRangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      const endRangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ReturnCommand());
      commandManager.undo();

      await waitFor(() => !commandManager.executionInProgress());
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1);
      expect(firstNode.getLength()).toEqual(1208);
      expect(secondNode instanceof List).toBe(true);
    });
  });

  describe('test redo', () => {
    it('should redo leaf node split', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const startRangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      const endRangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ReturnCommand());
      commandManager.undo();
      commandManager.redo();

      await waitFor(() => !commandManager.executionInProgress());
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1)!;
      expect(firstNode.getLength()).toEqual(500);
      expect(secondNode.getLength()).toEqual(708);
    });
  });
});
