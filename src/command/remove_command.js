// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Removes content: the selected range, or with a collapsed selection one character or one paragraph
 * break before the caret (Backspace) or after it (Delete). Backspace at the start of a list item turns the item into
 * a paragraph. Run new RemoveCommand(isBackspace) through the command manager.
 */
import {Command} from './command.ts';
import {DIRECTIONS} from '../base.ts';
import {List} from '../content/list.ts';
import {isEmojiSequence} from '../i18n/graphemes.ts';
import {Range} from '../range/range.ts';
/** @import {NodeModel, BranchNodeModel, LeafNodeModel} from '../typedefs.ts' */
/** @import {Document} from '../document/document.js' */
/** @import {Node} from '../content/node.ts' */

// TODO: Keep less than whole node models for undo. Every removal saves a full copy of each node it touches.

/**
 * Where undo puts the selection back: collapsed in the first restored node, collapsed in the last one, or across
 * them.
 * @enum {number}
 */
const SelectionType = {
  COLLAPSED_START: 0,
  COLLAPSED_END: 1,
  FULL: 2,
};

export class RemoveCommand extends Command {
  /**
   * @param {boolean=} isBackspace Whether to remove before the caret (Backspace) rather than after it (Delete).
   */
  constructor(isBackspace = false) {
    super();

    /**
     * @const {boolean}
     * @private
     */
    this.isBackspace_ = isBackspace;

    /**
     * Whether the next edit needs the precise offset where the selected text started.
     * @type {boolean}
     * @private
     */
    this.forReplacement_ = false;

    /**
     * A text replacement needs an item of its own. Redo keeps that item even if composition was cancelled.
     * @type {boolean}
     * @private
     */
    this.keepListItem_ = false;

    /**
     * Index where undo puts the saved nodes back.
     * @type {?number}
     * @private
     */
    this.undoIndex_;

    /**
     * Models of the changed nodes as they were before the change.
     * @const {!Array<!NodeModel>}
     * @private
     */
    this.modelsToUndo_ = [];

    /**
     * How many nodes undo removes at undoIndex_ before it puts the saved ones back.
     * @type {number}
     * @private
     */
    this.nodesToRemove_ = 0;

    /**
     * Offset of the selection start that undo restores, within its node.
     * @type {number}
     * @private
     */
    this.undoStartNodeOffset_ = 0;

    /**
     * Offset of the selection end that undo restores, within its node.
     * @type {number}
     * @private
     */
    this.undoEndNodeOffset_ = 0;

    /**
     * Index of the first node undo restored. Redo selects from there again and repeats the removal.
     * @type {?number}
     * @private
     */
    this.redoStartNodeIndex_;

    /**
     * Index of the last node undo restored.
     * @type {?number}
     * @private
     */
    this.redoEndNodeIndex_;

    /**
     * Where undo puts the selection back.
     * @type {?SelectionType}
     * @private
     */
    this.undoSelectionType_;
  }

  /**
   * @param {('content'|'break')=} kind A break creates its own item. Content needs an item to go into.
   * @return {!RemoveCommand} A removal that leaves the insertion point between the surrounding code points.
   */
  static forReplacement(kind = 'content') {
    const command = new RemoveCommand();
    command.forReplacement_ = true;
    command.keepListItem_ = kind === 'content';
    return command;
  }

  /**
   * A replacement needs its exact insertion point again on redo. With no text there is no insertion
   * to chain to, so redo leaves the caret at a grapheme boundary.
   * @param {boolean} hasText Whether the replacement inserts text.
   */
  finishReplacement(hasText) {
    this.forReplacement_ = hasText;
    this.setChainedCommand(hasText);
  }

  /**
   * Applies the first removal that fits the selection: a list item into a paragraph, a merge with the node above or
   * below, one character back or forward, or the selected range.
   * @param {!Document} document Editor document instance
   * @param {!Range=} opt_range Range to remove instead of the selection
   * @return {boolean}
   * @override
   */
  execute(document, opt_range) {
    return this.splitListNodeAndExtractFirstItem_(document, opt_range) ||
        this.mergeActiveNodeToNodeAbove_(document, opt_range) ||
        this.removeOneContentItemBack_(document, opt_range) ||
        this.mergeActiveNodeToNodeBelow_(document, opt_range) ||
        this.removeOneContentItemForward_(document, opt_range) ||
        this.removeSelectedRange_(document, opt_range);
  }

  /**
   * Replaces the nodes the change left with the saved ones and restores the selection.
   * @param {!Document} document Editor document instance
   * @override
   */
  undo(document) {
    const undoIndex = this.undoIndex_;
    const modelsToUndo = this.modelsToUndo_;
    const nodesToRemove = this.nodesToRemove_;
    let startNode, endNode;

    if (undoIndex != null && modelsToUndo.length > 0) {
      for (let i = nodesToRemove; i !== 0; i--) {
        document.removeNodeAt(undoIndex);
      }

      for (let i = 0; i < modelsToUndo.length; i++) {
        const model = modelsToUndo[i];
        const node = document.nodeFromModel(/** @type {!BranchNodeModel|!LeafNodeModel} */(model));
        const index =  undoIndex + i;

        document.insertNodeAt(node, index);

        if (i === 0) {
          startNode = node;
          this.redoStartNodeIndex_ = index;
        }

        if (i + 1 === modelsToUndo.length) {
          endNode = node;
          this.redoEndNodeIndex_ = index;
        }
      }

      const range = this.getUndoSelectionRange_(/** @type {!Node} */(startNode), /** @type {!Node} */(endNode));
      if (range) {
        document.getSelection().setAndUpdateSelection(range, true);
      }
    }
  }

  /**
   * Selects the restored nodes again and repeats the removal on that range.
   * @param {!Document} document Editor document instance
   * @override
   */
  redo(document) {
    if (this.redoStartNodeIndex_ != null && this.redoEndNodeIndex_ != null) {
      const startNode = document.getNodeAt(this.redoStartNodeIndex_);
      const endNode = document.getNodeAt(this.redoEndNodeIndex_);

      if (startNode && endNode) {
        const range = this.getUndoSelectionRange_(startNode, endNode);

        if (range) {
          this.disposeUndo_();
          this.execute(document, range);
        }
      }
    }
  }

  /**
   * Clears the saved undo state.
   * @private
   */
  disposeUndo_() {
    this.undoIndex_ = null;
    this.redoStartNodeIndex_ = null;
    this.redoEndNodeIndex_ = null;
    this.undoSelectionType_ = null;
    this.nodesToRemove_ = 0;
    this.undoStartNodeOffset_ = 0;
    this.undoEndNodeOffset_ = 0;
    this.modelsToUndo_.length = 0;
  }

  /**
   * @param {!Node} startRecoveredNode First node undo restored
   * @param {!Node} endRecoveredNode Last node undo restored
   * @return {?Range} The selection to restore, or null if a saved offset is out of its node.
   * @private
   */
  getUndoSelectionRange_(startRecoveredNode, endRecoveredNode) {
    let startNode;
    let endNode;

    switch (this.undoSelectionType_) {
      case SelectionType.COLLAPSED_START:
        startNode = startRecoveredNode;
        endNode = startRecoveredNode;
        break;

      case SelectionType.COLLAPSED_END:
        startNode = endRecoveredNode;
        endNode = endRecoveredNode;
        break;

      default:
        startNode = startRecoveredNode;
        endNode = endRecoveredNode;
    }

    const startRangeOffset = startNode.getRangeOffsetForOffset(this.undoStartNodeOffset_);
    const endRangeOffset = endNode.getRangeOffsetForOffset(this.undoEndNodeOffset_);
    return startRangeOffset && endRangeOffset ? new Range(startRangeOffset, endRangeOffset) : null;
  }

  /**
   * Backspace at the start of a list item: splits the list there and turns the item into a paragraph between the two
   * parts.
   * @param {!Document} document Editor document instance
   * @param {!Range=} opt_range Range to use instead of the selection
   * @return {boolean}
   * @private
   */
  splitListNodeAndExtractFirstItem_(document, opt_range) {
    const selection = document.getSelection();
    const range = opt_range || selection.getSelectionRange();
    const rangeOffset = range.getStartRangeOffset();
    const rangeOffsetInfo = rangeOffset.getNodeOffsetInfo();
    const rangeNodeOffset = rangeOffsetInfo.getRootNodeOffset();
    const activeNode = rangeOffsetInfo.getRootNode();
    let newRangeOffset;

    if (!range.isCollapsed() ||
        !this.isBackspace_ ||
        rangeOffsetInfo.getNodeOffset() !== 0 ||
        !(activeNode instanceof List)) {
      return false;
    }

    this.undoIndex_ = document.indexOfNode(activeNode);
    this.modelsToUndo_.push(activeNode.toModel());
    this.undoStartNodeOffset_ = rangeNodeOffset;
    this.undoEndNodeOffset_ = rangeNodeOffset;
    this.undoSelectionType_ = SelectionType.COLLAPSED_START;

    let index = document.indexOfNode(activeNode);
    const nodesToInsert = activeNode.extractListItemsInRange(rangeNodeOffset, rangeNodeOffset);

    if (activeNode.isInDocument()) {
      index++;
      this.nodesToRemove_++;
    }

    if (nodesToInsert.length > 0) {
      for (const node of nodesToInsert) {
        document.insertNodeAt(node, index++);
        this.nodesToRemove_++;
      }
      newRangeOffset = nodesToInsert[0].getRangeOffsetForOffset(0);

      if (newRangeOffset) {
        selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
      }
    }

    return true;
  }

  /**
   * Backspace at the start of a node that isn't the first: merges the node into the one above.
   * @param {!Document} document Editor document instance
   * @param {!Range=} opt_range Range to use instead of the selection
   * @return {boolean}
   * @private
   */
  mergeActiveNodeToNodeAbove_(document, opt_range) {
    const selection = document.getSelection();
    const range = opt_range || selection.getSelectionRange();
    const rangeOffset = range.getStartRangeOffset();
    const rangeOffsetInfo = rangeOffset.getNodeOffsetInfo();
    const rangeNodeOffset = rangeOffsetInfo.getRootNodeOffset();
    const currentNode = rangeOffsetInfo.getRootNode();
    const rangeNodeIndex = document.indexOfNode(currentNode);

    if (!range.isCollapsed() || !this.isBackspace_ || rangeNodeOffset !== 0 || rangeNodeIndex === 0) {
      return false;
    }

    const nodeAbove = /** @type {!Node} */(document.getNodeAt(rangeNodeIndex - 1));
    const originNodeAboveLength = nodeAbove.getLength();
    const nodeAboveModel = nodeAbove.toModel();
    const nodeBelowModel = currentNode.toModel();

    if (document.mergeNodes(nodeAbove, currentNode)) {
      this.undoIndex_ = document.indexOfNode(nodeAbove);
      this.nodesToRemove_++;
      this.modelsToUndo_.push(nodeAboveModel, nodeBelowModel);
      this.undoStartNodeOffset_ = rangeNodeOffset;
      this.undoEndNodeOffset_ = rangeNodeOffset;
      this.undoSelectionType_ = SelectionType.COLLAPSED_END;

      const newRangeOffset = nodeAbove.getRangeOffsetForOffset(originNodeAboveLength);

      if (newRangeOffset) {
        selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
      }
      return true;
    }

    return false;
  }

  /**
   * Delete at the end of a node that isn't the last: merges the node below into it.
   * @param {!Document} document Editor document instance
   * @param {!Range=} opt_range Range to use instead of the selection
   * @return {boolean}
   * @private
   */
  mergeActiveNodeToNodeBelow_(document, opt_range) {
    const selection = document.getSelection();
    const range = opt_range || selection.getSelectionRange();
    const rangeOffset = range.getStartRangeOffset();
    const rangeOffsetInfo = rangeOffset.getNodeOffsetInfo();
    const currentNode = rangeOffsetInfo.getRootNode();
    const rangeNodeOffset = rangeOffsetInfo.getRootNodeOffset();

    if (!range.isCollapsed() || this.isBackspace_ || rangeNodeOffset !== currentNode.getLength()) {
      return false;
    }

    const rangeNodeIndex = document.indexOfNode(currentNode);
    const lastNodeIndex = document.getNodeCount() - 1;
    const lastNode = document.getNodeAt(lastNodeIndex);

    if (lastNode !== currentNode) {
      const nodeBelow = /** @type {!Node} */(document.getNodeAt(rangeNodeIndex + 1));
      const originCurrentNodeLength = currentNode.getLength();
      const currentNodeModel = currentNode.toModel();
      const nodeBelowModel = nodeBelow.toModel();

      if (document.mergeNodes(currentNode, nodeBelow)) {
        this.undoIndex_ = document.indexOfNode(currentNode);
        // A paragraph takes only the first item of a list. Undo replaces the remaining list too.
        this.nodesToRemove_ = nodeBelow.isInDocument() ? 2 : 1;
        this.modelsToUndo_.push(currentNodeModel, nodeBelowModel);
        this.undoStartNodeOffset_ = rangeNodeOffset;
        this.undoEndNodeOffset_ = rangeNodeOffset;
        this.undoSelectionType_ = SelectionType.COLLAPSED_START;

        const newRangeOffset = currentNode.getRangeOffsetForOffset(originCurrentNodeLength);

        if (newRangeOffset) {
          selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
        }
        return true;
      }
    }
    return false;
  }

  /**
   * Backspace removes the last code point so a vowel mark can be corrected on its own.
   * An emoji sequence goes as a whole.
   * @param {!Document} document Editor document instance
   * @param {!Range=} opt_range Range to use instead of the selection
   * @return {boolean}
   * @private
   */
  removeOneContentItemBack_(document, opt_range) {
    const selection = document.getSelection();
    const range = opt_range || selection.getSelectionRange();

    if (!range.isCollapsed() || !this.isBackspace_) {
      return false;
    }

    const rangeOffset = range.getStartRangeOffset();
    const rangeOffsetInfo = rangeOffset.getNodeOffsetInfo();
    const rangeNodeOffset = rangeOffsetInfo.getRootNodeOffset();
    const activeNode = rangeOffsetInfo.getRootNode();

    // At the start of the document, or of a node that can't join the one above, nothing goes.
    if (rangeNodeOffset === 0) {
      return false;
    }

    const node = rangeOffsetInfo.getNode();
    const content = node.getContent();
    const end = rangeOffsetInfo.getNodeOffset();
    const start = content.getGraphemeBoundary(end - 1, DIRECTIONS.BACKWARD);
    const length = start < end - 1 && isEmojiSequence(content.getTextAt(start, end)) ? end - start : 1;

    this.undoIndex_ = document.indexOfNode(activeNode);
    this.modelsToUndo_.push(activeNode.toModel());
    this.undoStartNodeOffset_ = rangeNodeOffset;
    this.undoEndNodeOffset_ = rangeNodeOffset;
    this.undoSelectionType_ = SelectionType.COLLAPSED_START;
    this.nodesToRemove_ = 1;

    node.removeAt(end - length, end);

    const newRangeOffset = activeNode.getRangeOffsetForOffset(rangeNodeOffset - length);
    if (newRangeOffset) {
      selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
    }

    return true;
  }

  /**
   * Delete removes the next grapheme or the break between items. An empty item gives way to the next one.
   * @param {!Document} document Editor document instance
   * @param {!Range=} opt_range Range to use instead of the selection
   * @return {boolean}
   * @private
   */
  removeOneContentItemForward_(document, opt_range) {
    const selection = document.getSelection();
    const range = opt_range || selection.getSelectionRange();

    if (!range.isCollapsed() || this.isBackspace_) {
      return false;
    }

    const rangeOffset = range.getStartRangeOffset();
    const rangeOffsetInfo = rangeOffset.getNodeOffsetInfo();
    const rangeNodeOffset = rangeOffsetInfo.getRootNodeOffset();
    const activeNode = rangeOffsetInfo.getRootNode();

    // At the end of the document, or of a node that can't take the one below, nothing goes.
    if (rangeNodeOffset >= activeNode.getLength()) {
      return false;
    }

    this.undoIndex_ = document.indexOfNode(activeNode);
    this.modelsToUndo_.push(activeNode.toModel());
    this.undoStartNodeOffset_ = rangeNodeOffset;
    this.undoEndNodeOffset_ = rangeNodeOffset;
    this.undoSelectionType_ = SelectionType.COLLAPSED_START;
    this.nodesToRemove_ = 1;

    const node = rangeOffsetInfo.getNode();
    const content = node.getContent();
    const start = rangeOffsetInfo.getNodeOffset();
    const length = content.getLength();
    if (start < length) {
      node.removeAt(start, content.getGraphemeBoundary(start + 1));
    } else if (length === 0) {
      // The next item keeps its depth, even when both items are empty.
      List.removeItem(node);
    } else {
      // The break between items occupies one offset in the list.
      activeNode.removeAt(rangeNodeOffset, rangeNodeOffset + 1);
    }

    const newRangeOffset = activeNode.getRangeOffsetForOffset(rangeNodeOffset);
    if (newRangeOffset) {
      selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
    }

    return true;
  }

  /**
   * Removes the given range, or the current selection by default.
   * Removes whole nodes between the endpoints and joins the remaining content where the range began.
   * @param {!Document} document Editor document instance
   * @param {!Range=} opt_range Range to remove instead of the selection
   * @return {boolean}
   * @private
   */
  removeSelectedRange_(document, opt_range) {
    const selection = document.getSelection();
    const range = opt_range || selection.getSelectionRange();

    if (range.isCollapsed()) {
      return false;
    }

    const {topOffset, bottomNodeIndex, bottomOffset, topNodeIndex} = selection.getRangeOffsetsInfo(opt_range);
    const topInfo = topOffset.getNodeOffsetInfo();
    const bottomInfo = bottomOffset.getNodeOffsetInfo();
    const topNode = topInfo.getRootNode();
    const bottomNode = bottomInfo.getRootNode();
    const start = topInfo.getRootNodeOffset();
    const end = bottomInfo.getRootNodeOffset();

    this.undoIndex_ = topNodeIndex;
    this.undoStartNodeOffset_ = start;
    this.undoEndNodeOffset_ = end;
    this.undoSelectionType_ = SelectionType.FULL;

    // Save both ends before moving any items between them.
    for (let i = topNodeIndex; i <= bottomNodeIndex; i++) {
      this.modelsToUndo_.push(document.getNodeAt(i).toModel());
    }
    for (let i = bottomNodeIndex - 1; i > topNodeIndex; i--) {
      document.removeNodeAt(i);
    }

    topNode.unselect();
    if (bottomNode !== topNode) {
      bottomNode.unselect();
    }

    const topLeaf = topInfo.getNode();
    if (topLeaf === bottomInfo.getNode()) {
      // Clearing a single item leaves the caret in it, even when it becomes empty.
      topLeaf.removeAt(topInfo.getNodeOffset(), bottomInfo.getNodeOffset());
    } else if (topNode instanceof List && bottomNode instanceof List) {
      // Remove the range as one list. Merging after removal could join two items outside the selection.
      let listEnd = end;
      if (topNode !== bottomNode) {
        listEnd += topNode.getLength() + 1; // One break between the lists.
        topNode.merge(bottomNode);
        document.removeNode(bottomNode);
      }
      topNode.removeAt(start, listEnd, this.keepListItem_);
    } else {
      if (topNode instanceof List) {
        // Any text left in the paragraph belongs in the item where the selection began.
        topNode.removeAt(start, undefined, this.keepListItem_ || end < bottomNode.getLength());
      } else {
        topNode.removeAt(start);
      }

      if (bottomNode instanceof List) {
        // The paragraph takes the first item, even when the selection cleared all its text.
        bottomNode.removeAt(0, end, true);
      } else {
        bottomNode.removeAt(0, end);
      }
      document.mergeNodes(topNode, bottomNode);
    }
    this.nodesToRemove_ = topNode !== bottomNode && bottomNode.isInDocument() ? 2 : 1;

    // Removing the last items of a list can leave it shorter than the original start offset.
    const newRangeOffset = topNode.getRangeOffsetForOffset(Math.min(start, topNode.getLength()));
    if (newRangeOffset) {
      const caret = new Range(newRangeOffset, newRangeOffset);
      if (this.forReplacement_) {
        selection.setSelectionForEdit(caret, true);
      } else {
        selection.setAndUpdateSelection(caret, true);
      }
    }

    return true;
  }
}
