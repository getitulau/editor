// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Sets the text alignment of the selected paragraphs and list items. Run
 * new JustifyCommand(TextAlign.CENTER) through the command manager.
 */
import {Command} from './command.ts';
import {NodeStyle} from '../style/node/node_style.ts';
import {Range} from '../range/range.js';
import {SelectionScroll} from '../selection/selection_scroll.ts';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.js';
import {TextAlign} from '../typedefs.ts';
import {setFocusToEditor} from '../base.ts';
import {assert} from '../utils/asserts.ts';
import type {Document} from '../document/document.js';

/** The node style this command sets. */
const NODE_STYLE_NAME = NodeStyle.TEXT_ALIGN;

export class JustifyCommand extends Command {
  /** Alignment to apply. */
  private readonly textAlign: TextAlign;

  private readonly runtimeTextStylesConfiguration: RuntimeTextStylesConfiguration;

  /** Alignment before the change, restored by undo. */
  declare private prevTextAlign?: TextAlign | null;

  /** Index of the first selected node. */
  declare protected startUndoIndex_?: number | null;

  /** Index of the last selected node. */
  declare protected endUndoIndex_?: number | null;

  /** Offset of the selection start in the first selected node. */
  declare protected undoStartNodeOffset_?: number | null;

  /** Offset of the selection end in the last selected node. */
  declare protected undoEndNodeOffset_?: number | null;

  constructor(textAlign: TextAlign) {
    super();

    this.textAlign = textAlign;
    this.runtimeTextStylesConfiguration = RuntimeTextStylesConfiguration.getInstance();
  }

  /**
   * Applies the alignment if it differs from the selection's.
   * @param document Editor document instance
   * @return Whether the alignment changed.
   */
  override execute(document: Document): boolean {
    const runtime = this.runtimeTextStylesConfiguration;
    const currentTextAlign: TextAlign | null = runtime.getNodeStyleConfiguration(NODE_STYLE_NAME);
    const textAlign = this.textAlign;
    let result = false;

    if (currentTextAlign !== textAlign) {
      const range = document.getSelection().getSelectionRange()!;
      const startNodeOffsetInfo = range.getStartRangeOffset().getNodeOffsetInfo();
      const endNodeOffsetInfo = range.getEndRangeOffset().getNodeOffsetInfo();
      result = true;

      // TODO: Default to the alignment of the text direction once right-to-left text is supported.
      this.prevTextAlign = currentTextAlign || TextAlign.LEFT;
      this.startUndoIndex_ = document.indexOfNode(startNodeOffsetInfo.getRootNode());
      this.endUndoIndex_ = document.indexOfNode(endNodeOffsetInfo.getRootNode());
      this.undoStartNodeOffset_ = startNodeOffsetInfo.getRootNodeOffset();
      this.undoEndNodeOffset_ = endNodeOffsetInfo.getRootNodeOffset();

      runtime.setNodeStyleConfiguration(NODE_STYLE_NAME, textAlign);
    }

    setFocusToEditor();
    return result;
  }

  /**
   * Selects the same range and restores the previous alignment.
   * @param document Editor document instance
   */
  override undo(document: Document): void {
    const prevTextAlign = this.prevTextAlign;
    assert(prevTextAlign != null);

    if (this.restoreSelection(document)) {
      this.runtimeTextStylesConfiguration.setNodeStyleConfiguration(NODE_STYLE_NAME, prevTextAlign!);
    }
  }

  /**
   * Selects the same range and applies the alignment again.
   * @param document Editor document instance
   */
  override redo(document: Document): void {
    if (this.restoreSelection(document)) {
      this.disposeUndo();
      this.execute(document);
    }
  }

  private restoreSelection(document: Document): boolean {
    const startUndoIndex = this.startUndoIndex_;
    const endUndoIndex = this.endUndoIndex_;
    const undoStartNodeOffset = this.undoStartNodeOffset_;
    const undoEndNodeOffset = this.undoEndNodeOffset_;

    assert(startUndoIndex != null);
    assert(endUndoIndex != null);
    assert(undoStartNodeOffset != null);
    assert(undoEndNodeOffset != null);

    const startNode = document.getNodeAt(startUndoIndex!);
    const endNode = document.getNodeAt(endUndoIndex!);
    const startRangeOffset = startNode?.getRangeOffsetForOffset(undoStartNodeOffset!);
    const endRangeOffset = endNode?.getRangeOffsetForOffset(undoEndNodeOffset!);
    if (startRangeOffset && endRangeOffset) {
      document.getSelection().setAndUpdateSelection(
          new Range(startRangeOffset, endRangeOffset), SelectionScroll.RESTORE);
      return true;
    }
    return false;
  }

  /** Clears the saved undo state. */
  private disposeUndo(): void {
    this.prevTextAlign = null;
    this.startUndoIndex_ = null;
    this.endUndoIndex_ = null;
    this.undoStartNodeOffset_ = null;
    this.undoEndNodeOffset_ = null;
  }
}
