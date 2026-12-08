// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The Backspace key. With the caret at the start of an indented paragraph it removes the indent;
 * otherwise it runs RemoveCommand to remove what is before the caret or the selected range.
 */
import {Command} from './command.ts';
import {LeafNode} from '../content/leaf_node.js';
import {NodeStyle} from '../style/node/node_style.ts';
import {Range} from '../range/range.js';
import {RemoveCommand} from './remove_command.js';
/** @import {Document} from '../document/document.js' */
/** @import {RangeOffset} from '../range/range_offset.js' */

export class BackspaceCommand extends Command {
  constructor() {
    super();

    /**
     * Indent that undo restores.
     * @type {number}
     * @private
     */
    this.previousIndent_ = 0;

    /**
     * Index of the node whose indent was removed.
     * @type {number}
     * @private
     */
    this.undoNodeIndex_ = 0;

    /**
     * Caret offset in that node, restored by undo and redo.
     * @type {number}
     * @private
     */
    this.undoNodeOffset_ = 0;
  }

  /**
   * Removes the indent, or hands over to RemoveCommand, which then keeps its own history entry.
   * @param {!Document} document Editor document instance
   * @return {boolean} Whether the indent was removed.
   * @override
   */
  execute(document) {
    const selection = document.getSelection();
    const selectionRange = selection.getSelectionRange();

    if (selectionRange) {
      const startRangeOffset = selectionRange.getStartRangeOffset();
      const startNodeOffsetInfo = startRangeOffset.getNodeOffsetInfo();
      const startNode = startNodeOffsetInfo.getRootNode();

      if (selectionRange.isCollapsed() &&
          startNode instanceof LeafNode &&
          startNodeOffsetInfo.getNodeOffset() === 0) {
        const nodeStyles = startNode.getContent().getNodeStyles();
        const currentIndent = nodeStyles.indent ?? 0;

        if (currentIndent > 0) {
          this.previousIndent_ = currentIndent;
          this.undoNodeIndex_ = document.indexOfNode(startNode);
          this.undoNodeOffset_ = startNodeOffsetInfo.getRootNodeOffset();

          startNode.applyNodeStyle(NodeStyle.INDENT, 0);
          selection.refreshSelectionRange(true);

          return true;
        }
      }
    }

    document.getCommandManager().executeCommand(new RemoveCommand(true));
    return false;
  }

  /**
   * Restores the indent and the caret.
   * @param {!Document} document Editor document instance
   * @override
   */
  undo(document) {
    const node = document.getNodeAt(this.undoNodeIndex_);

    node.applyNodeStyle(NodeStyle.INDENT, this.previousIndent_);

    const newRangeOffset = /** @type {!RangeOffset} */(node.getRangeOffsetForOffset(this.undoNodeOffset_));
    document.getSelection().setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
  }

  /**
   * Puts the caret back and removes the indent again.
   * @param {!Document} document Editor document instance
   * @override
   */
  redo(document) {
    const node = document.getNodeAt(this.undoNodeIndex_);
    const newRangeOffset = /** @type {!RangeOffset} */(node.getRangeOffsetForOffset(this.undoNodeOffset_));
    document.getSelection().setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);

    this.disposeUndo_();
    this.execute(document);
  }

  /**
   * Clears the saved undo state.
   * @private
   */
  disposeUndo_() {
    this.previousIndent_ = 0;
    this.undoNodeIndex_ = 0;
    this.undoNodeOffset_ = 0;
  }
}
