// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The Enter key: splits the paragraph at the caret, or starts a new line in a list. On an empty list
 * item it moves a nested item out one level and turns a top-level item into a paragraph. A selection is removed first.
 * Run new ReturnCommand() through the command manager.
 */
import {BranchNode} from '../content/branch_node.ts';
import {Command} from './command.ts';
import {List} from '../content/list.ts';
import {Range} from '../range/range.ts';
import {RemoveCommand} from './remove_command.js';
/** @import {BranchNodeModel, LeafNodeModel, NodeModel} from '../typedefs.ts' */
/** @import {Document} from '../document/document.js' */
/** @import {NodeOffsetInfo} from '../range/node_offset_info.ts' */
/** @import {RangeOffset} from '../range/range_offset.ts' */

export class ReturnCommand extends Command {
  constructor() {
    super();

    /**
     * Index of the node the caret was in.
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
   * Splits the node at the caret, or queues the commands that remove a selection first.
   * @param {!Document} document Editor document instance
   * @return {boolean} Whether the node changed here, rather than through the queued commands.
   * @override
   */
  execute(document) {
    const selection = document.getSelection();
    const range = selection.getSelectionRange();
    const startRangeOffsetInfo = range.getStartRangeOffset().getNodeOffsetInfo();

    // Remove the selection with a RemoveCommand chained to a new ReturnCommand, which carry the history.
    if (!range.isCollapsed()) {
      const commandManager = document.getCommandManager();
      commandManager.executeCommand(RemoveCommand.forReplacement('break'), true);
      commandManager.executeCommand(new ReturnCommand());
      return false;
    }

    let activeNode = startRangeOffsetInfo.getRootNode();
    const activeNodeIndex = document.indexOfNode(activeNode);
    const activeNodeModel = activeNode.toModel();
    const activeNodeOffset = startRangeOffsetInfo.getRootNodeOffset();
    let newRangeOffset, newSelectionRange;

    if (activeNode instanceof BranchNode) {
      if (activeNode instanceof List) {
        const line = startRangeOffsetInfo.getLine();
        const lineLength = startRangeOffsetInfo.getLine().getContent().getLength();
        const parentList = line.getParent()?.getParent();
        const rootList = startRangeOffsetInfo.getRootNode();

        // An empty item moves out one level, or becomes a paragraph if it is at the top level.
        if (lineLength === 0) {
          if (rootList !== parentList) {
            rootList.decreaseIndent(activeNodeOffset, activeNodeOffset);
            newRangeOffset = rootList.getRangeOffsetForOffset(activeNodeOffset);
            this.nodesToRemove_++;
          } else {
            newRangeOffset = this.splitListNodeAndExtractFirstItem_(document, startRangeOffsetInfo);
          }
        }
      }

      if (newRangeOffset === undefined) {
        newRangeOffset = (/** @type {!BranchNode} */(activeNode)).newLine(startRangeOffsetInfo);
        this.nodesToRemove_++;
      }
    } else {
      let nodeToAddBelow = activeNode.split(startRangeOffsetInfo);
      if (nodeToAddBelow != null) {
        document.insertNodeAt(nodeToAddBelow, activeNodeIndex + 1);
        newRangeOffset = nodeToAddBelow.getRangeOffsetForOffset(0);
        this.nodesToRemove_ += 2;
      }
    }

    if (newRangeOffset != null) {
      newSelectionRange = new Range(newRangeOffset, newRangeOffset);
      selection.setAndUpdateSelection(newSelectionRange, true);

      this.undoIndex_ = activeNodeIndex;
      this.modelToUndo_ = activeNodeModel;
      this.undoOffset_ = activeNodeOffset;
      return true;
    }

    return false;
  }

  /**
   * Replaces the nodes the split produced with the saved node and puts the caret back.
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
   * Puts the caret back where it was and splits again.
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
   * Clears the saved undo state.
   * @private
   */
  disposeUndo_() {
    this.undoIndex_ = null;
    this.undoOffset_ = null;
    this.modelToUndo_ = null;
    this.nodesToRemove_ = 0;
  }

  /**
   * Splits the list at the item and turns the item into a paragraph between the two parts.
   * @param {!Document} document Editor document instance
   * @param {!NodeOffsetInfo} nodeOffsetInfo Position of the item
   * @return {?RangeOffset} Range offset at the start of the new paragraph, or null if nothing was extracted.
   * @private
   */
  splitListNodeAndExtractFirstItem_(document, nodeOffsetInfo) {
    const activeNode = nodeOffsetInfo.getRootNode();

    if (activeNode instanceof List) {
      let index = document.indexOfNode(activeNode);
      const rootNodeOffset = nodeOffsetInfo.getRootNodeOffset();
      const nodesToInsert = activeNode.extractListItemsInRange(rootNodeOffset, rootNodeOffset);

      if (activeNode.isInDocument()) {
        index++;
        this.nodesToRemove_++;
      }

      if (nodesToInsert.length > 0) {
        for (const node of nodesToInsert) {
          document.insertNodeAt(node, index++);
          this.nodesToRemove_++;
        }
        return nodesToInsert[0].getRangeOffsetForOffset(0);
      }
    }

    return null;
  }
}
