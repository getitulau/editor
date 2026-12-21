// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Inserts node models at the caret, as pasting does: their content goes into the node at the caret, and
 * a branch node such as a list splits the node it lands in. A selection is removed first. Run
 * new InsertContentCommand(models) through the command manager.
 */
import {BranchNode} from '../content/branch_node.ts';
import {Command} from './command.ts';
import {Content} from '../content/content.ts';
import {LeafNode} from '../content/leaf_node.ts';
import {ListItem} from '../content/list_item.ts';
import {Paragraph} from '../content/paragraph.ts';
import {Range} from '../range/range.ts';
import {RemoveCommand} from './remove_command.js';
/** @import {BranchNodeModel, LeafNodeModel, NodeModel} from '../typedefs.ts' */
/** @import {Document} from '../document/document.js' */
/** @import {List} from '../content/list.ts' */
/** @import {Node} from '../content/node.ts' */
/** @import {NodeOffsetInfo} from '../range/node_offset_info.ts' */
/** @import {RangeOffset} from '../range/range_offset.ts' */

export class InsertContentCommand extends Command {
  /**
   * @param {!Array<!LeafNodeModel>|!Array<!BranchNodeModel>} content Models to insert, in order
   */
  constructor(content) {
    super();

    /**
     * @const {!Array<!LeafNodeModel>|!Array<!BranchNodeModel>}
     * @private
     */
    this.content_ = content;

    /**
     * Index of the node the content went into.
     * @type {?number}
     */
    this.undoIndex_;

    /**
     * Caret offset in that node before the change.
     * @type {?number}
     */
    this.undoOffset_;

    /**
     * How many nodes undo removes at undoIndex_ before it puts the saved one back.
     * @type {number}
     * @private
     */
    this.nodesToRemove_ = 0;

    /**
     * Model of that node before the change.
     * @type {?NodeModel}
     * @private
     */
    this.modelToUndo_ = null;
  }

  /**
   * Inserts the models at the caret. Each paragraph break starts a new node, so the last piece of text
   * shares a node with the text after the caret.
   * @param {!Document} document Editor document instance
   * @return {boolean} Whether the content went in here, rather than through the commands queued for a selection.
   * @override
   */
  execute(document) {
    const selection = document.getSelection();
    const content = this.content_;

    if (this.content_.length === 0) {
      return false;
    }

    // Remove the selection with a RemoveCommand chained to a new InsertContentCommand, which carry the history.
    if (!selection.getSelectionRange().isCollapsed()) {
      const commandManager = document.getCommandManager();
      commandManager.executeCommand(RemoveCommand.forReplacement(), true);
      commandManager.executeCommand(new InsertContentCommand(content));
      return false;
    }

    const nodeOffsetInfo = selection.getSelectionRange().getStartRangeOffset().getNodeOffsetInfo();
    const activeNode = nodeOffsetInfo.getRootNode();
    const undoOffset = nodeOffsetInfo.getRootNodeOffset();
    const undoStartIndex = document.indexOfNode(activeNode);
    const nodeCount = document.getNodeCount();
    const modelToUndo = activeNode.toModel();
    // A preceding piece of the paste can split the item before the list itself goes in.
    const start = nodeOffsetInfo.getNode();
    const atItemEnd = start instanceof ListItem && nodeOffsetInfo.getNodeOffset() === start.getLength();

    let /** @type {?RangeOffset} */ newRangeOffset;
    // Where the next model goes while leaf models go into leaf nodes, paragraphs or list items. Measuring a range
    // offset lays the page out, and a list as a whole, so the selection moves only once the insertion is done, or
    // before a model that goes in another way.
    let /** @type {?{node: !LeafNode, offset: number}} */ position = leafPosition(nodeOffsetInfo);
    const moveSelectionToPosition = () => {
      if (position) {
        newRangeOffset = rangeOffsetAt(position.node, position.offset);
        selection.setSelectionRange(new Range(newRangeOffset, newRangeOffset));
        position = null;
      }
    };

    for (let i = 0; i < content.length; i++) {
      const loopModel = content[i];
      const hasNext = i + 1 < content.length;

      if (position && loopModel.content != null) {
        const {node, offset} = position;
        const piece = Content.createFromModel(loopModel.content);
        if (hasNext) {
          // Group consecutive paragraphs. A list model needs its own insertion at the new caret.
          const pieces = [piece];
          while (i + 1 < content.length && content[i + 1].content != null) {
            i++;
            pieces.push(Content.createFromModel(content[i].content));
          }
          const listFollows = i + 1 < content.length;
          const parts = node.insertAndSplit(pieces, offset, listFollows);
          const last = this.insertParagraphs_(document, node, parts);
          position = {node: last, offset: listFollows ? 0 : pieces[pieces.length - 1].getLength()};
        } else {
          node.insertContentAt(piece, offset);
          position = {node, offset: offset + piece.getLength()};
        }
        continue;
      }
      moveSelectionToPosition();

      const info = selection.getSelectionRange().getStartRangeOffset().getNodeOffsetInfo();
      const branch = loopModel.content == null ? /** @type {!BranchNode} */(document.nodeFromModel(loopModel)) : null;
      if (branch && !branch.isSingleChildNode()) {
        newRangeOffset = this.insertBranchNode_(document, branch, info, hasNext, atItemEnd);
      } else {
        // A list with a single item inserts just the item's text.
        const piece = branch ? branch.getContent() : Content.createFromModel(loopModel.content);
        newRangeOffset = info.getRootNode() instanceof LeafNode ?
            this.insertContent_(document, piece, hasNext) :
            this.insertContentIntoBranchNode_(document, piece, hasNext);
      }

      // The next model goes in where this one ended.
      if (newRangeOffset) {
        selection.setSelectionRange(new Range(newRangeOffset, newRangeOffset));
        position = leafPosition(newRangeOffset.getNodeOffsetInfo());
      }
    }
    moveSelectionToPosition();

    if (newRangeOffset) {
      // Undo replaces the original node and every node added, even those after the caret.
      this.nodesToRemove_ = 1 + document.getNodeCount() - nodeCount;
      selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
    }

    this.undoIndex_ = undoStartIndex;
    this.modelToUndo_ = modelToUndo;
    this.undoOffset_ = undoOffset;

    return true;
  }

  /**
   * Replaces the nodes the insertion produced with the saved node and puts the caret back.
   * @param {!Document} document Editor document instance
   * @override
   */
  undo(document) {
    const undoStartIndex = this.undoIndex_;
    const nodesToRemove = this.nodesToRemove_;
    const modelToUndo = this.modelToUndo_;
    const undoOffset = this.undoOffset_;

    if (undoStartIndex != null && modelToUndo != null && undoOffset != null) {
      for (let i = nodesToRemove; i !== 0; i--) {
        document.removeNodeAt(undoStartIndex);
      }

      const node = document.nodeFromModel(/** @type {!BranchNodeModel|!LeafNodeModel} */(modelToUndo));
      document.insertNodeAt(node, undoStartIndex);

      const newRangeOffset = /** @type {!RangeOffset} */(node.getRangeOffsetForOffset(undoOffset));
      document.getSelection().setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
    }
  }

  /**
   * Puts the caret back where the content went in and inserts it again.
   * @param {!Document} document Editor document instance
   * @override
   */
  redo(document) {
    const undoIndex = this.undoIndex_;
    const undoOffset = this.undoOffset_;

    if (undoIndex != null && undoOffset != null) {
      const node = document.getNodeAt(undoIndex);

      const newRangeOffset = /** @type {!RangeOffset} */(node.getRangeOffsetForOffset(undoOffset));
      document.getSelection().setSelectionForEdit(new Range(newRangeOffset, newRangeOffset), true);

      this.disposeUndo_();
      this.execute(document);
    }
  }

  /**
   * New nodes take the kind of the destination, including inside a nested list.
   * @param {!Document} document
   * @param {!LeafNode} node
   * @param {!Array<!Content>} parts Content of the nodes below the split.
   * @return {!LeafNode} The last inserted node.
   * @private
   */
  insertParagraphs_(document, node, parts) {
    const parent = node.getParent();
    const inList = parent instanceof BranchNode;
    let index = inList ? parent.indexOfChild(node) : document.indexOfNode(node);
    let last = node;
    for (const part of parts) {
      index++;
      if (inList) {
        last = new ListItem(part);
        parent.addChildAt(last, index, true);
      } else {
        last = new Paragraph(part);
        document.insertNodeAt(last, index);
      }
    }
    return last;
  }

  /**
   * Inserts content at the caret in a branch node.
   * @param {!Document} document Editor document instance
   * @param {!Content} content Content to insert
   * @param {boolean} callNewLine Whether to start a new line in the branch node after the content
   * @return {?RangeOffset} Range offset at the end of the inserted content
   * @private
   */
  insertContentIntoBranchNode_(document, content, callNewLine) {
    const selection = document.getSelection();
    const startRangeOffsetInfo = selection.getSelectionRange().getStartRangeOffset().getNodeOffsetInfo();
    const activeNode = startRangeOffsetInfo.getRootNode();
    let newRangeOffset = this.insertContent_(document, content, false);

    if (callNewLine && newRangeOffset) {
      newRangeOffset = (/** @type {!BranchNode} */(activeNode)).newLine(newRangeOffset.getNodeOffsetInfo());
    }

    return newRangeOffset;
  }

  /**
   * Inserts content at the caret.
   * @param {!Document} document Editor document instance
   * @param {!Content} content Content to insert
   * @param {boolean} splitCurrentNode Whether to split the node after the content
   * @return {?RangeOffset} Range offset at the end of the inserted content, at the start of the new node after a split
   * @private
   */
  insertContent_(document, content, splitCurrentNode) {
    const range = document.getSelection().getSelectionRange();
    const startRangeOffsetInfo = range.getStartRangeOffset().getNodeOffsetInfo();
    const startNodeOffset = startRangeOffsetInfo.getRootNodeOffset();
    const activeNode = startRangeOffsetInfo.getRootNode();
    const insertedContentLength = content.getLength();
    let newRangeOffset;

    activeNode.insertContentAt(content, startNodeOffset);

    if (splitCurrentNode) {
      newRangeOffset = activeNode.getRangeOffsetForOffset(startNodeOffset + insertedContentLength);
      let nodeToAddBelow = activeNode.split(newRangeOffset.getNodeOffsetInfo());

      if (nodeToAddBelow !== null) {
        document.insertNodeAt(/** @type {!Node} */(nodeToAddBelow), document.indexOfNode(activeNode) + 1);
        newRangeOffset = nodeToAddBelow.getRangeOffsetForOffset(0);
      }
    } else {
      newRangeOffset = activeNode.getRangeOffsetForOffset(startNodeOffset + insertedContentLength);
    }

    return newRangeOffset;
  }

  /**
   * Places a branch between the parts of the destination.
   * @param {!Document} document Editor document instance
   * @param {!Node} node Branch node to insert
   * @param {!NodeOffsetInfo} info Insertion point
   * @param {boolean} hasNext Whether another piece needs a place after the branch
   * @param {boolean} atItemEnd Whether the paste started at the end of a list item, including an empty one
   * @return {?RangeOffset} The start of the remaining text, or the end of the branch if no text remains.
   * @private
   */
  insertBranchNode_(document, node, info, hasNext, atItemEnd) {
    const target = info.getRootNode();
    const index = document.indexOfNode(target);
    const atStart = info.getRootNodeOffset() === 0;
    // At the start the whole destination follows the break. Splitting a list here would detach it.
    const below = atStart ? target : target.split(info);

    const keepBelow = hasNext || below.getLength() > 0;
    if (atStart && !keepBelow) {
      document.replaceNode(target, node);
    } else {
      document.insertNodeAt(node, atStart ? index : index + 1);
      if (!atStart && keepBelow) {
        document.insertNodeAt(below, index + 2);
      }
    }

    if (keepBelow) {
      if (hasNext || !atItemEnd) {
        return below.getRangeOffsetForOffset(0);
      }
      // The first item is the empty destination or the empty half of a split item. Keep any empty items after it.
      (/** @type {!List} */(below)).shiftLine();
    }
    return node.getRangeOffsetForOffset(node.getLength());
  }

  /**
   * Clears the saved undo state.
   * @private
   */
  disposeUndo_() {
    this.undoIndex_ = null;
    this.undoOffset_ = null;
    this.nodesToRemove_ = 0;
    this.modelToUndo_ = null;
  }
}

/**
 * @param {!NodeOffsetInfo} info
 * @return {?{node: !LeafNode, offset: number}} The leaf node, a paragraph or a list item, and the offset in it, or
 *     null for a place that isn't in a leaf node.
 */
function leafPosition(info) {
  const node = info.getNode();
  return node instanceof LeafNode ? {node, offset: info.getNodeOffset()} : null;
}

/**
 * @param {!LeafNode} node A paragraph, or a list item at any depth.
 * @param {number} offset Offset in the node.
 * @return {!RangeOffset} The range offset there, in the terms of the top-level node that holds it.
 */
function rangeOffsetAt(node, offset) {
  const rangeOffset = /** @type {!RangeOffset} */(node.getRangeOffsetForOffset(offset));
  let root = node;
  while (root.getParent() instanceof BranchNode) {
    root = /** @type {!BranchNode} */(root.getParent());
  }
  return root === node ? rangeOffset : /** @type {!BranchNode} */(root).getRangeOffsetForChildRangeOffset(rangeOffset);
}
