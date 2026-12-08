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
/** @import {Document} from '../document/document.js' */

/**
 * The node style this command sets.
 * @const {!NodeStyle}
 */
const NODE_STYLE_NAME = NodeStyle.TEXT_ALIGN;

export class JustifyCommand extends Command {
  /**
   * @param {!TextAlign} textAlign
   */
  constructor(textAlign) {
    super();

    /**
     * Alignment to apply.
     * @const {!TextAlign}
     * @private
     */
    this.textAlign_ = textAlign;

    /**
     * @const {!RuntimeTextStylesConfiguration}
     * @private
     */
    this.runtimeTextStylesConfiguration_ = RuntimeTextStylesConfiguration.getInstance();

    /**
     * Alignment before the change, restored by undo.
     * @type {?TextAlign}
     * @private
     */
    this.prevTextAlign_;

    /**
     * Index of the first selected node.
     * @type {?number}
     * @protected
     */
    this.startUndoIndex_;

    /**
     * Index of the last selected node.
     * @type {?number}
     * @protected
     */
    this.endUndoIndex_;

    /**
     * Offset of the selection start in the first selected node.
     * @type {?number}
     * @protected
     */
    this.undoStartNodeOffset_;

    /**
     * Offset of the selection end in the last selected node.
     * @type {?number}
     * @protected
     */
    this.undoEndNodeOffset_;
  }

  /**
   * Applies the alignment if it differs from the selection's.
   * @param {!Document} document Editor document instance
   * @return {boolean} Whether the alignment changed.
   * @override
   */
  execute(document) {
    const runtime = this.runtimeTextStylesConfiguration_;
    const currentTextAlign =/** @type {?TextAlign} */(runtime.getNodeStyleConfiguration(NODE_STYLE_NAME));
    const textAlign = this.textAlign_;
    let result = false;

    if (currentTextAlign !== textAlign) {
      const selection = document.getSelection();
      const startNodeOffsetInfo = selection.getSelectionRange().getStartRangeOffset().getNodeOffsetInfo();
      const endNodeOffsetInfo = selection.getSelectionRange().getEndRangeOffset().getNodeOffsetInfo();
      result = true;

      // TODO: Default to the alignment of the text direction once right-to-left text is supported.
      this.prevTextAlign_ = currentTextAlign || TextAlign.LEFT;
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
   * @param {!Document} document Editor document instance
   * @override
   */
  undo(document) {
    const prevTextAlign = this.prevTextAlign_;
    const startUndoIndex = this.startUndoIndex_;
    const endUndoIndex = this.endUndoIndex_;
    const undoStartNodeOffset = this.undoStartNodeOffset_;
    const undoEndNodeOffset = this.undoEndNodeOffset_;

    assert(prevTextAlign != null);
    assert(startUndoIndex != null);
    assert(endUndoIndex != null);
    assert(undoStartNodeOffset != null);
    assert(undoEndNodeOffset != null);

    const startNode = document.getNodeAt(startUndoIndex);
    const endNode = document.getNodeAt(endUndoIndex);
    const startRangeOffset = startNode?.getRangeOffsetForOffset(undoStartNodeOffset);
    const endRangeOffset = endNode?.getRangeOffsetForOffset(undoEndNodeOffset);
    if (startRangeOffset && endRangeOffset) {
      document.getSelection().setAndUpdateSelection(
          new Range(startRangeOffset, endRangeOffset), SelectionScroll.RESTORE);
      this.runtimeTextStylesConfiguration_.setNodeStyleConfiguration(NODE_STYLE_NAME, prevTextAlign);
    }
  }

  /**
   * Selects the same range and applies the alignment again.
   * @param {!Document} document Editor document instance
   * @override
   */
  redo(document) {
    const startUndoIndex = this.startUndoIndex_;
    const endUndoIndex = this.endUndoIndex_;
    const undoStartNodeOffset = this.undoStartNodeOffset_;
    const undoEndNodeOffset = this.undoEndNodeOffset_;

    assert(startUndoIndex != null);
    assert(endUndoIndex != null);
    assert(undoStartNodeOffset != null);
    assert(undoEndNodeOffset != null);

    const startNode = document.getNodeAt(startUndoIndex);
    const endNode = document.getNodeAt(endUndoIndex);
    const startRangeOffset = startNode?.getRangeOffsetForOffset(undoStartNodeOffset);
    const endRangeOffset = endNode?.getRangeOffsetForOffset(undoEndNodeOffset);
    if (startRangeOffset && endRangeOffset) {
      document.getSelection().setAndUpdateSelection(
          new Range(startRangeOffset, endRangeOffset), SelectionScroll.RESTORE);
      this.disposeUndo_();
      this.execute(document);
    }
  }

  /**
   * Clears the saved undo state.
   * @private
   */
  disposeUndo_() {
    this.prevTextAlign_ = null;
    this.startUndoIndex_ = null;
    this.endUndoIndex_ = null;
    this.undoStartNodeOffset_ = null;
    this.undoEndNodeOffset_ = null;
  }
}
