// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/indent_command.ts.
 */
import {DocumentModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {IndentCommand} from '../../src/command/indent_command.ts';
import {LeafNode} from '../../src/content/leaf_node.ts';
import {Range} from '../../src/range/range.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel, getTestListModel} from '../fixtures/command_models.ts';
import type {List} from '../../src/content/list.ts';

describe('IndentCommand', () => {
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

  it('undoes indent across a paragraph too narrow to indent further', async () => {
    const limit = doc.getDocumentSettings().getContentWidthPixel() - 80;
    const paragraphs: [string, number][] = [['alpha', 0], ['beta', limit], ['gamma', 0]];
    paragraphs.forEach(([text, indent], index) => {
      const font = {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]};
      const content = {text, nodeStyles: {indent}, styles: {font: [font]}};
      doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph' as const, content}), index);
    });
    const selection = doc.getSelection();
    selection.setAndUpdateSelection(new Range(
        doc.getNodeAt(0)!.getRangeOffsetForOffset(1)!, doc.getNodeAt(2)!.getRangeOffsetForOffset(2)!));
    const manager = doc.getCommandManager();
    manager.executeCommand(new IndentCommand());
    await waitFor(() => !manager.executionInProgress());
    expect(paragraphs.map((_, i) => doc.getNodeAt(i)!.getNodeStyles().indent)).toEqual([50, limit, 50]);

    manager.undo();
    await waitFor(() => !manager.executionInProgress());
    expect(paragraphs.map((_, i) => {
      const node = doc.getNodeAt(i)!;
      return [node.getContent().getText(), node.getNodeStyles().indent];
    })).toEqual(paragraphs);
    expect(selection.toPlainText()).toBe('lpha\nbeta\nga');
  });

  describe('test execute', () => {
    it('should increase indent for leaf and branch nodes in selection', async () => {
      const leadNode = doc.getNodeAt(0)!;
      const branchNode =  doc.getNodeAt(1)!;
      const startRangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      const endRangeOffset = branchNode.getRangeOffsetForOffset(78)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      doc.getCommandManager().executeCommand(new IndentCommand());

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const nested = branchNode.getChildAt(0) as List;
      const inner = nested.getChildAt(1) as List;
      const firstItemContent = nested.getChildNodeAt(0)!.getContent();
      const secondItemContent = inner.getChildNodeAt(0)!.getContent();
      const thirdItemContent = inner.getChildNodeAt(1)!.getContent();
      const fourthItemContent = inner.getChildNodeAt(2)!.getContent();

      expect(leadNode.getNodeStyles().indent).toEqual(150);
      expect(firstItemContent.getText()).toEqual('1. First list item.');
      expect(secondItemContent.getText()).toEqual('2. First list item.');
      expect(thirdItemContent.getText()).toEqual('3. Second list item.');
      expect(fourthItemContent.getText()).toEqual('4. Third list item.');
    });

    it('should do nothing if no nodes were indented in the selection', async () => {
      const branchNode =  doc.getNodeAt(1)!;
      const rangeOffset = branchNode.getRangeOffsetForOffset(2)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));
      vi.spyOn(doc.getSelection(), 'forEachNodeInSelection').mockImplementation(() => false);

      doc.getCommandManager().executeCommand(new IndentCommand());

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(branchNode.getChildAt(0) instanceof LeafNode).toBe(true);
    });
  });
});
