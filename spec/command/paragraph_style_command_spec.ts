// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/paragraph_style_command.ts.
 */
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {DirectionCommand, JustifyCommand} from '../../src/command/paragraph_style_command.ts';
import {NodeStyle} from '../../src/style/node/node_style.ts';
import {Range} from '../../src/range/range.ts';
import {ParagraphDirection, TextAlign} from '../../src/typedefs.ts';
import {createElement, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel} from '../fixtures/command_models.ts';
import {flowDocument, sansText} from '../fixtures/editing.ts';
import type {List} from '../../src/content/list.ts';

describe('Paragraph style commands', () => {
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  let keyHandler: KeyHandler;

  let doc: Document;

  beforeAll(() => {
    document.body.appendChild(fakeEditorContainer);
  });

  afterAll(() => {
    removeNode(fakeEditorContainer);
  });

  beforeEach(() => {
    keyHandler = new KeyHandler(document);
    doc = new Document(keyHandler, flowDocument([getTestParagraphModel()]));

    doc.render(fakeEditorContainer);
  });

  afterEach(() => {
    dispose(doc);
    fakeEditorContainer.replaceChildren();
  });

  it('changes only the item containing the caret and keeps its direction when the model is reopened', async () => {
    const list = doc.nodeFromModel({nodeType: 'list', childNodes: [
      {nodeType: 'list-item', content: sansText('one')},
      {nodeType: 'list-item', content: {...sansText('שתיים'), nodeStyles: {}}},
      {nodeType: 'list-item', content: sansText('three')},
    ]});
    doc.insertNodeAt(list, 0);
    const caret = list.getRangeOffsetForOffset(5)!;
    doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
    const manager = doc.getCommandManager();
    manager.executeCommand(new DirectionCommand(ParagraphDirection.RTL));
    await waitFor(() => !manager.executionInProgress());
    const saved = list.toModel(false);
    const reopened = doc.nodeFromModel(saved) as List;
    expect(reopened.getChildNodeAt(0)!.getNodeStyles()).toMatchObject({direction: 'ltr', textAlign: 'left'});
    expect(reopened.getChildNodeAt(1)!.getNodeStyles()).toMatchObject({direction: 'rtl', textAlign: 'right'});
    expect(reopened.getChildNodeAt(2)!.getNodeStyles()).toMatchObject({direction: 'ltr', textAlign: 'left'});
    dispose(reopened);
    manager.undo();
    await waitFor(() => !manager.executionInProgress());
    expect(list.getNodeStyles().direction).toBe('ltr');
    manager.redo();
    await waitFor(() => !manager.executionInProgress());
    expect(list.toModel(false)).toEqual(saved);
  });

  it('keeps a selected paragraph break visible at the new reading edge', async () => {
    doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph', content: {...sansText('אב'), nodeStyles: {}}}), 0);
    const first = doc.getNodeAt(0)!;
    const start = first.getRangeOffsetForOffset(2)!;
    const next = doc.getNodeAt(1)!.getRangeOffsetForOffset(0)!;
    const selection = doc.getSelection();
    selection.setAndUpdateSelection(new Range(start, next));
    const marker = () => first.getElementStrict().querySelector('.itulau-selection')?.getBoundingClientRect();
    const manager = doc.getCommandManager();
    expect(marker()?.width).toBe(10);
    manager.executeCommand(new DirectionCommand(ParagraphDirection.RTL));
    await waitFor(() => !manager.executionInProgress());
    expect(selection.toPlainText()).toBe('\n');
    expect(marker()?.width).toBe(10);
    const end = selection.getSelectionRange()!.getStartRangeOffset().getViewportBounds().left;
    expect(Math.abs(marker()!.right - end)).toBeLessThan(1);
    manager.undo();
    await waitFor(() => !manager.executionInProgress());
    expect(marker()?.width).toBe(10);
  });

  it('keeps explicit alignment and each selected direction on undo across nested lists', async () => {
    const list = doc.nodeFromModel({nodeType: 'list', childNodes: [
      {nodeType: 'list-item', content: {...sansText('one'), nodeStyles: {textAlign: 'left'}}},
      {nodeType: 'list', childNodes: [
        {nodeType: 'list-item', content: {...sansText('אב'), nodeStyles: {direction: 'rtl'}}},
      ]},
      {nodeType: 'list-item', content: sansText('three')},
    ]}) as List;
    doc.insertNodeAt(list, 0);
    const original = list.toModel(false);
    const selection = doc.getSelection();
    selection.setAndUpdateSelection(new Range(list.getRangeOffsetForOffset(5)!, list.getRangeOffsetForOffset(0)!));
    expect(selection.getNodeStyles()!.direction).toBeNull();
    const manager = doc.getCommandManager();
    manager.executeCommand(new DirectionCommand(ParagraphDirection.RTL));
    await waitFor(() => !manager.executionInProgress());
    expect(selection.getNodeStyles()!).toMatchObject({direction: 'rtl', textAlign: null});
    expect(list.getChildNodeAt(0)!.getNodeStyles().textAlign).toBe('left');
    expect(list.getChildNodeAt(2)!.getNodeStyles().direction).toBe('ltr');
    const copy = document.createElement('div');
    copy.innerHTML = selection.toHtml();
    expect([...copy.querySelectorAll('li')].map(li => [li.dir, li.style.textAlign])).toEqual([
      ['rtl', 'left'], ['rtl', 'right'],
    ]);
    manager.undo();
    await waitFor(() => !manager.executionInProgress());
    expect(list.toModel(false)).toEqual(original);
    expect(selection.getRangeOffsetsInfo()!.isReversed).toBe(true);
    manager.redo();
    await waitFor(() => !manager.executionInProgress());
    expect(selection.getNodeStyles()!.direction).toBe('rtl');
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
