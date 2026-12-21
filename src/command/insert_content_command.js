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
/** @import {Node} from '../content/node.ts' */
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
   * Inserts the models at the caret, one after another. With more than one model, the node splits after each
   * inserted piece, so the next one starts a new node.
   * @param {!Document} document Editor document instance
   * @return {boolean} Whether the content went in here, rather than through the commands queued for a selection.
   * @override
   */
  execute(document) {
    const selection = document.getSelection();
    const content = this.content_;
    const splitNodeAfterContentInsertion = content.length > 1;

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
    const modelToUndo = activeNode.toModel();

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
      let loopModel = content[i];

      if (position && loopModel.content != null) {
        const {node, offset} = position;
        const piece = Content.createFromModel(loopModel.content);
        if (splitNodeAfterContentInsertion) {
          // Group consecutive paragraphs. A list model needs its own insertion at the new caret.
          const pieces = [piece];
          while (i + 1 < content.length && content[i + 1].content != null) {
            i++;
            pieces.push(Content.createFromModel(content[i].content));
          }
          const last = this.insertParagraphs_(document, node, offset, pieces);
          position = {node: last, offset: 0};
        } else {
          node.insertContentAt(piece, offset);
          position = {node, offset: offset + piece.getLength()};
        }
        continue;
      }
      moveSelectionToPosition();

      let range = selection.getSelectionRange();
      let startRangeOffsetInfo = range.getStartRangeOffset().getNodeOffsetInfo();
      let activeNode = startRangeOffsetInfo.getRootNode();

      if (activeNode instanceof LeafNode) {
        if (loopModel.content != null) { // A leaf node model
          const content = Content.createFromModel(loopModel.content);
          newRangeOffset = this.insertContent_(document, content, splitNodeAfterContentInsertion);
        } else {
          // A branch node with a single child inserts only its content at the caret. Any other splits the leaf node
          // and goes between the two parts.
          const node = document.nodeFromModel(loopModel);

          if ((/** @type {!BranchNode} */(node)).isSingleChildNode()) {
            newRangeOffset = this.insertContent_(document, node.getContent(), splitNodeAfterContentInsertion);
          } else {
            newRangeOffset = this.insertBranchNodeIntoLeafNode_(document, node);
          }
        }
      } else {
        if (loopModel.content != null) { // A leaf node model
          const content = Content.createFromModel(loopModel.content);
          newRangeOffset = this.insertContentIntoBranchNode_(document, content, splitNodeAfterContentInsertion);
        } else {
          // A branch node with a single child inserts only its content at the caret.
          const node = document.nodeFromModel(loopModel);

          if ((/** @type {!BranchNode} */(node)).isSingleChildNode()) {
            newRangeOffset =
                this.insertContentIntoBranchNode_(document, node.getContent(), splitNodeAfterContentInsertion);
          } else {
            // Insert the branch node at the caret if the target can take it. Otherwise split the target and put the
            // node between the two parts.
            const endPosition =
                (/** @type {!BranchNode} */(activeNode)).insertNodeAt(node, startRangeOffsetInfo.getRootNodeOffset());

            if (endPosition == null) {
              let nodeToAddBelow = activeNode.split(startRangeOffsetInfo);
              document.insertNodeAt(node, document.indexOfNode(activeNode) + 1);
              newRangeOffset = node.getRangeOffsetForOffset(node.getLength());

              if (nodeToAddBelow !== null && nodeToAddBelow.getLength() > 0) {
                document.insertNodeAt(nodeToAddBelow, document.indexOfNode(node) + 1);
              }
            } else {
              newRangeOffset = endPosition;
            }
          }
        }
      }

      // The next model goes in where this one ended.
      if (newRangeOffset) {
        selection.setSelectionRange(new Range(newRangeOffset, newRangeOffset));
        position = leafPosition(newRangeOffset.getNodeOffsetInfo());
      }
    }
    moveSelectionToPosition();

    if (newRangeOffset) {
      const lastNodeIndex = document.indexOfNode(newRangeOffset.getNodeOffsetInfo().getRootNode());
      this.nodesToRemove_ = lastNodeIndex - undoStartIndex + 1;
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
   * @param {number} offset
   * @param {!Array<!Content>} pieces
   * @return {!LeafNode} The new node starting at the caret.
   * @private
   */
  insertParagraphs_(document, node, offset, pieces) {
    const parent = node.getParent();
    const inList = parent instanceof BranchNode;
    let index = inList ? parent.indexOfChild(node) : document.indexOfNode(node);
    let last = node;
    for (const part of node.insertAndSplit(pieces, offset)) {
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
   * Splits the leaf node at the caret and puts the branch node between the two parts.
   * @param {!Document} document Editor document instance
   * @param {!Node} node Branch node to insert
   * @return {?RangeOffset} Range offset at the start of the part after the inserted node
   * @private
   */
  insertBranchNodeIntoLeafNode_(document, node) {
    const range = document.getSelection().getSelectionRange();
    const startRangeOffsetInfo = range.getStartRangeOffset().getNodeOffsetInfo();
    const activeNode = startRangeOffsetInfo.getRootNode();
    const nodeInsertBelow = activeNode.split(startRangeOffsetInfo);
    const activeNodeIndex = document.indexOfNode(activeNode);

    document.insertNodeAt(nodeInsertBelow, activeNodeIndex + 1);
    document.insertNodeAt(node, activeNodeIndex + 1);
    return nodeInsertBelow.getRangeOffsetForOffset(0);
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
