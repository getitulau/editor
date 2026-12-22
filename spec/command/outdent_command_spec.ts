// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/outdent_command.ts.
 */
import {DocumentModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {OutdentCommand} from '../../src/command/outdent_command.ts';
import {Range} from '../../src/range/range.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel, getTestListModel} from '../fixtures/command_models.ts';
import type {List} from '../../src/content/list.ts';

describe('OutdentCommand', () => {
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

  it('undoes outdent when the first selected paragraph has no indent', async () => {
    const paragraphs: [string, number][] = [['alpha', 0], ['beta', 30], ['gamma', 0]];
    paragraphs.forEach(([text, indent], index) => {
      const font = {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]};
      const content = {text, nodeStyles: {indent}, styles: {font: [font]}};
      doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph' as const, content}), index);
    });
    const selection = doc.getSelection();
    selection.setAndUpdateSelection(new Range(
        doc.getNodeAt(0)!.getRangeOffsetForOffset(1)!, doc.getNodeAt(1)!.getRangeOffsetForOffset(2)!));
    const manager = doc.getCommandManager();
    manager.executeCommand(new OutdentCommand());
    await waitFor(() => !manager.executionInProgress());
    expect(doc.getNodeAt(1)!.getNodeStyles().indent).toBe(0);

    // A second outdent can't move either paragraph and mustn't add another undo step.
    manager.executeCommand(new OutdentCommand());
    await waitFor(() => !manager.executionInProgress());
    expect(manager.undoStack()).toHaveLength(1);

    manager.undo();
    await waitFor(() => !manager.executionInProgress());
    expect(paragraphs.map((_, i) => {
      const node = doc.getNodeAt(i)!;
      return [node.getContent().getText(), node.getNodeStyles().indent];
    })).toEqual(paragraphs);
    expect(selection.toPlainText()).toBe('lpha\nbe');
  });

  describe('test execute', () => {
    it('should increase indent for leaf and branch nodes in selection', async () => {
      const leadNode = doc.getNodeAt(0)!;
      const branchNode =  doc.getNodeAt(1)!;
      const startRangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      const endRangeOffset = branchNode.getRangeOffsetForOffset(78)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      doc.getCommandManager().executeCommand(new OutdentCommand());

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const firstItemContent = (branchNode as List).getChildNodeAt(0)!.getContent();
      const secondItemContent = (branchNode as List).getChildNodeAt(1)!.getContent();
      const thirdItemContent = (branchNode as List).getChildNodeAt(2)!.getContent();
      const fourthItemContent = (branchNode as List).getChildNodeAt(3)!.getContent();

      expect(leadNode.getNodeStyles().indent).toEqual(50);
      expect(firstItemContent.getText()).toEqual('1. First list item.');
      expect(secondItemContent.getText()).toEqual('2. First list item.');
      expect(thirdItemContent.getText()).toEqual('3. Second list item.');
      expect(fourthItemContent.getText()).toEqual('4. Third list item.');
    });

    it('should do nothing if nodes indented in the selection equals 0', async () => {
      const branchNode =  doc.getNodeAt(1)!;
      const rangeOffset = branchNode.getRangeOffsetForOffset(2)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new OutdentCommand());

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(branchNode.getNodeStyles().indent).toEqual(0);
    });
  });
});
