// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/justify_command.ts.
 */
import {DocumentModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {JustifyCommand} from '../../src/command/justify_command.ts';
import {NodeStyle} from '../../src/style/node/node_style.ts';
import {Range} from '../../src/range/range.ts';
import {TextAlign} from '../../src/typedefs.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel} from '../fixtures/command_models.ts';
import type {List} from '../../src/content/list.ts';

describe('JustifyCommand', () => {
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
    it('should align text to center', async () => {
      const firstNode = doc.getNodeAt(0)!;
      // Check initial alignment
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.JUSTIFY);

      doc.getCommandManager().executeCommand(new JustifyCommand(TextAlign.CENTER));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.CENTER);
    });
  });

  describe('test undo', () => {
    /** Text with the given paragraph alignment. */
    function content(text: string, textAlign: TextAlign) {
      const font = {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]};
      return {text, nodeStyles: {textAlign}, styles: {font: [font]}};
    }

    it('restores both paragraph alignments and centers the paragraphs again on redo', async () => {
      doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph', content: content('alpha', TextAlign.JUSTIFY)}), 0);
      doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph', content: content('beta', TextAlign.RIGHT)}), 1);
      const alignments = () => [0, 1].map(i => doc.getNodeAt(i)!.getNodeStyles().textAlign);
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(new Range(
          doc.getNodeAt(0)!.getRangeOffsetForOffset(1)!, doc.getNodeAt(1)!.getRangeOffsetForOffset(2)!));
      const manager = doc.getCommandManager();
      manager.executeCommand(new JustifyCommand(TextAlign.CENTER));
      await waitFor(() => !manager.executionInProgress());
      expect(alignments()).toEqual([TextAlign.CENTER, TextAlign.CENTER]);

      manager.undo();
      await waitFor(() => !manager.executionInProgress());
      expect(alignments()).toEqual([TextAlign.JUSTIFY, TextAlign.RIGHT]);
      expect(selection.toPlainText()).toBe('lpha\nbe');
      expect(doc.getRuntimeTextStylesConfiguration().getNodeStyleConfiguration(NodeStyle.TEXT_ALIGN)).toBeNull();

      manager.redo();
      await waitFor(() => !manager.executionInProgress());
      expect(alignments()).toEqual([TextAlign.CENTER, TextAlign.CENTER]);
    });

    it('restores the individual alignments of list items selected backwards', async () => {
      doc.insertNodeAt(doc.nodeFromModel({nodeType: 'list' as const, childNodes: [
        {nodeType: 'list-item' as const, content: content('alpha', TextAlign.JUSTIFY)},
        {nodeType: 'list-item' as const, content: content('beta', TextAlign.RIGHT)},
        {nodeType: 'list-item' as const, content: content('gamma', TextAlign.LEFT)},
      ]}), 0);
      const alignments = () =>
          [0, 1, 2].map(i => (doc.getNodeAt(0) as List).getChildNodeAt(i)!.getNodeStyles().textAlign);
      const selection = doc.getSelection();
      const list = doc.getNodeAt(0)!;
      selection.setAndUpdateSelection(new Range(list.getRangeOffsetForOffset(8)!, list.getRangeOffsetForOffset(1)!));
      const manager = doc.getCommandManager();
      manager.executeCommand(new JustifyCommand(TextAlign.CENTER));
      await waitFor(() => !manager.executionInProgress());
      expect(alignments()).toEqual([TextAlign.CENTER, TextAlign.CENTER, TextAlign.LEFT]);

      manager.undo();
      await waitFor(() => !manager.executionInProgress());
      expect(alignments()).toEqual([TextAlign.JUSTIFY, TextAlign.RIGHT, TextAlign.LEFT]);
      expect(selection.getRangeOffsetsInfo()!.isReversed).toBe(true);
    });

    it('should revert text align configuration', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;

      // Check initial alignment
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.JUSTIFY);

      commandManager.executeCommand(new JustifyCommand(TextAlign.CENTER));
      commandManager.undo();

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.JUSTIFY);
    });
  });

  describe('test redo', () => {
    it('should execute, undo and redo', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;

      // Check initial alignment
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.JUSTIFY);

      commandManager.executeCommand(new JustifyCommand(TextAlign.CENTER));
      commandManager.undo();
      commandManager.redo();

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.CENTER);
    });
  });
});
