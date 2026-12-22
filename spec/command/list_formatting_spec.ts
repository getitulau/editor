// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Check the styles new text inherits when a selection includes empty list items.
 */
import {FontStylesCommand} from '../../src/command/font_styles_command.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {FontDetails} from '../../src/fonts/font_details.ts';
import {Range} from '../../src/range/range.ts';
import {TextStyle} from '../../src/style/text/text_style.ts';
import {TextStyleCommand} from '../../src/command/text_style_command.ts';
import {sansText} from '../fixtures/editing.ts';
import {waitFor} from '../helpers.ts';
import type {BranchNodeModel, ListItemModel} from '../../src/typedefs.ts';

/** A list item with a font even when it has no text. */
function item(text: string, size = 12): ListItemModel {
  return {nodeType: 'list-item', content: sansText(text, size)};
}

/** Wraps the items at one nesting level. */
function list(...childNodes: BranchNodeModel['childNodes']): BranchNodeModel {
  return {nodeType: 'list', childNodes};
}

describe('Formatting empty list items', () => {
  const container = document.createElement('div');
  container.id = EditorRenderer.EDITOR_CONTENT_ID;
  let doc: Document;

  /** Opens one list and selects a range in its outer offsets. */
  function select(model: BranchNodeModel, start: number, end: number) {
    document.body.appendChild(container);
    doc = new Document(new KeyHandler(), {title: 'List', settings: {type: 'pages'}, content: [model]});
    doc.render(container);
    const at = (offset: number) => doc.getNodeAt(0)!.getRangeOffsetForOffset(offset)!;
    doc.getSelection().setAndUpdateSelection(new Range(at(start), at(end)));
    return doc.getCommandManager();
  }

  /** Reads the defaults of the item at an offset in the outer list. */
  function stylesAt(offset: number) {
    return doc.getNodeAt(0)!.getRangeOffsetForOffset(offset)!.getNode().getContent().getDefaultStyles();
  }

  afterEach(() => {
    doc.dispose();
    container.remove();
  });

  it.each([
    ['underline', () => new TextStyleCommand(TextStyle.UNDERLINE, {}), {underline: {}}],
    ['bold', () => new FontStylesCommand(new FontDetails(null, null, null, '700')),
      {font: {variation: 'Liberation Sans:n7'}}],
    ['italic', () => new FontStylesCommand(new FontDetails(null, null, 'italic')),
      {font: {variation: 'Liberation Sans:i4'}}],
    ['family', () => new FontStylesCommand(new FontDetails('Liberation Serif')),
      {font: {variation: 'Liberation Serif:n4'}}],
    ['size', () => new FontStylesCommand(new FontDetails(null, 24)), {font: {size: 24}}],
  ] as const)('applies %s to empty items at both ends and inside a backward selection', async (_, make, expected) => {
    // The empty items at offsets 2 and 8 share a level with text outside the selection.
    const model = list(list(item('X'), item('')), item('A'), list(item('')), item('B'), list(item(''), item('Y')));
    const commands = select(model, 8, 2);
    const before = doc.getNodeAt(0)!.toModel();
    commands.executeCommand(make());
    await waitFor(() => !commands.executionInProgress());
    const after = doc.getNodeAt(0)!.toModel();
    expect([2, 5, 8].map(stylesAt)).toMatchObject([expected, expected, expected]);
    for (const offset of [0, 9]) {
      expect(stylesAt(offset)).toEqual({font: {variation: 'Liberation Sans:n4', size: 12}});
    }

    commands.undo();
    await waitFor(() => !commands.executionInProgress());
    expect(doc.getNodeAt(0)!.toModel()).toEqual(before);
    commands.redo();
    await waitFor(() => !commands.executionInProgress());
    expect(doc.getNodeAt(0)!.toModel()).toEqual(after);
  });

  it('can match the size of an empty item to the surrounding selected text', async () => {
    const commands = select(list(item('A', 24), item(''), item('B', 24)), 0, 4);
    expect(doc.getSelection().getTextStyles().fontDetails.fontSize).toBeNull();
    commands.executeCommand(new FontStylesCommand(new FontDetails(null, 24)));
    await waitFor(() => !commands.executionInProgress());
    expect(stylesAt(2).font).toMatchObject({size: 24});
  });

  it('changes the font of an empty last item without taking its size for replacement text', async () => {
    const commands = select(list(item('A'), list(item('', 18))), 0, 2);
    commands.executeCommand(new FontStylesCommand(new FontDetails('Liberation Serif')));
    await waitFor(() => !commands.executionInProgress());
    expect(stylesAt(2).font).toEqual({variation: 'Liberation Serif:n4', size: 18});
    expect(doc.getRuntimeTextStylesConfiguration().getTextStyleConfiguration(TextStyle.FONT))
        .toEqual({variation: 'Liberation Serif:n4', size: 12});
  });

  it('underlines and clears an empty item between two unselected words', async () => {
    const commands = select(list(item('A'), list(item('')), item('B')), 1, 3);
    commands.executeCommand(new TextStyleCommand(TextStyle.UNDERLINE, {}));
    await waitFor(() => !commands.executionInProgress());
    expect([0, 2, 3].map((offset) => stylesAt(offset).underline)).toEqual([undefined, {}, undefined]);
    commands.executeCommand(new TextStyleCommand(TextStyle.UNDERLINE, null));
    await waitFor(() => !commands.executionInProgress());
    expect(stylesAt(2).underline).toBeUndefined();
  });
});
