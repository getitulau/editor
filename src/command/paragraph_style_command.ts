// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Sets paragraph alignment or direction, preserving the selection and each item's own style on undo.
 */
import {Command} from './command.ts';
import {NodeStyle} from '../style/node/node_style.ts';
import {Range} from '../range/range.ts';
import {SelectionScroll} from '../selection/selection_scroll.ts';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.ts';
import {RuntimeTextStylesConfigurationEventType} from '../text/runtime_text_styles_configuration_event_type.ts';
import {setFocusToEditor} from '../base.ts';
import type {Document} from '../document/document.ts';
import type {NodeStylesModel, ParagraphDirection, TextAlign} from '../typedefs.ts';

type ParagraphStyle = typeof NodeStyle.TEXT_ALIGN | typeof NodeStyle.DIRECTION;

/** A paragraph style change saves one value per leaf and the two ends of the selection. */
abstract class ParagraphStyleCommand<K extends ParagraphStyle> extends Command {
  private readonly runtime = RuntimeTextStylesConfiguration.getInstance();
  private readonly previous: NodeStylesModel[K][] = [];
  private readonly style: K;
  private readonly value: NodeStylesModel[K];
  private startUndoIndex!: number;
  private endUndoIndex!: number;
  private undoStartNodeOffset!: number;
  private undoEndNodeOffset!: number;

  /** Records the property and the value to apply to every selected leaf. */
  protected constructor(style: K, value: NodeStylesModel[K]) {
    super();
    this.style = style;
    this.value = value;
  }

  /** Applies the style once and leaves the history alone when it is already in effect. */
  override execute(document: Document): boolean {
    const changed = this.runtime.getNodeStyleConfiguration(this.style) !== this.value;
    if (changed) {
      const selection = document.getSelection();
      const range = selection.getSelectionRange()!;
      const start = range.getStartRangeOffset().getNodeOffsetInfo();
      const end = range.getEndRangeOffset().getNodeOffsetInfo();
      this.previous.length = 0;
      selection.forEachLeafInSelection(node => this.previous.push(node.getContent().getNodeStyles()[this.style]));
      this.startUndoIndex = document.indexOfNode(start.getRootNode());
      this.endUndoIndex = document.indexOfNode(end.getRootNode());
      this.undoStartNodeOffset = start.getRootNodeOffset();
      this.undoEndNodeOffset = end.getRootNodeOffset();
      this.runtime.setNodeStyleConfiguration(this.style, this.value);
    }
    setFocusToEditor();
    return changed;
  }

  /** Restores each paragraph's specified value, including an unset alignment. */
  override undo(document: Document): void {
    const range = this.getSavedRange(document);
    if (!range) {
      return;
    }

    const selection = document.getSelection();
    // Draw the selection only after its styles are back, so listeners see the restored styles.
    selection.setSelectionRange(range, SelectionScroll.RESTORE);
    let index = 0;
    selection.forEachLeafInSelection(node => node.applyNodeStyle(this.style, this.previous[index++]));
    selection.refreshSelectionRange(true);
    this.runtime.dispatchEvent(
        RuntimeTextStylesConfigurationEventType.NODE_STYLE_CONFIGURATION_CHANGE);
  }

  /** Selects the same range and applies the style again. */
  override redo(document: Document): void {
    const range = this.getSavedRange(document);
    if (range) {
      document.getSelection().setAndUpdateSelection(range, SelectionScroll.RESTORE);
      this.execute(document);
    }
  }

  /** Finds the original endpoints even if the nodes have been rebuilt. */
  private getSavedRange(document: Document): Range | null {
    const startNode = document.getNodeAt(this.startUndoIndex);
    const endNode = document.getNodeAt(this.endUndoIndex);
    const startRangeOffset = startNode?.getRangeOffsetForOffset(this.undoStartNodeOffset);
    const endRangeOffset = endNode?.getRangeOffsetForOffset(this.undoEndNodeOffset);
    return startRangeOffset && endRangeOffset ? new Range(startRangeOffset, endRangeOffset) : null;
  }
}

/** Sets alignment independently of reading direction. */
export class JustifyCommand extends ParagraphStyleCommand<typeof NodeStyle.TEXT_ALIGN> {
  /** Sets the alignment of the selected paragraphs and list items. */
  constructor(alignment: TextAlign) {
    super(NodeStyle.TEXT_ALIGN, alignment);
  }
}

/** Sets the base direction of each selected paragraph or list item. */
export class DirectionCommand extends ParagraphStyleCommand<typeof NodeStyle.DIRECTION> {
  /** Changes reading order without moving or rewriting any text. */
  constructor(direction: ParagraphDirection) {
    super(NodeStyle.DIRECTION, direction);
  }
}
