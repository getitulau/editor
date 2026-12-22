// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Enter splits a paragraph or list item at the caret or in place of a selection.
 * With the caret in an already empty item, Enter outdents it or leaves the list at the top level.
 * Run new ReturnCommand() through the command manager.
 */
import {BranchNode} from '../content/branch_node.ts';
import {Command} from './command.ts';
import {List} from '../content/list.ts';
import {Range} from '../range/range.ts';
import {RemoveCommand} from './remove_command.ts';
import type {BranchNodeModel, LeafNodeModel} from '../typedefs.ts';
import type {Document} from '../document/document.js';
import type {NodeOffsetInfo} from '../range/node_offset_info.ts';
import type {RangeOffset} from '../range/range_offset.ts';

export class ReturnCommand extends Command {
  /** The split must keep an item emptied by the selection at its original depth, including on redo. */
  private replacesSelection = false;

  /** Index of the node the caret was in. */
  private undoIndex?: number | null;

  /** Caret offset in that node before the change. */
  private undoOffset?: number | null;

  /** How many nodes undo removes at undoIndex before it puts the saved one back. */
  private nodesToRemove = 0;

  /** Model of that node before the change. */
  private modelToUndo: BranchNodeModel | LeafNodeModel | null = null;

  /**
   * Splits the node at the caret, or queues the commands that remove a selection first.
   * @param document Editor document instance
   * @return True if the node changed here. A queued replacement carries its own history.
   */
  override execute(document: Document): boolean {
    const selection = document.getSelection();
    const range = selection.getSelectionRange()!;

    // Chaining the removal and the break makes replacement one undo step.
    if (!range.isCollapsed()) {
      const commandManager = document.getCommandManager();
      const split = new ReturnCommand();
      split.replacesSelection = true;
      commandManager.executeCommand(RemoveCommand.forReplacement(), true);
      commandManager.executeCommand(split);
      return false;
    }

    const startRangeOffsetInfo = range.getStartRangeOffset().getNodeOffsetInfo();
    const activeNode = startRangeOffsetInfo.getRootNode();
    const activeNodeIndex = document.indexOfNode(activeNode);
    const activeNodeModel = activeNode.toModel();
    const activeNodeOffset = startRangeOffsetInfo.getRootNodeOffset();
    let newRangeOffset: RangeOffset | null | undefined;

    if (activeNode instanceof BranchNode) {
      if (activeNode instanceof List && !this.replacesSelection) {
        const line = startRangeOffsetInfo.getLine();
        const lineLength = line.getContent().getLength();
        const parentList = line.getParent()?.getParent();

        // An empty item moves out one level, or becomes a paragraph if it is at the top level.
        if (lineLength === 0) {
          if (activeNode !== parentList) {
            activeNode.decreaseIndent(activeNodeOffset, activeNodeOffset);
            newRangeOffset = activeNode.getRangeOffsetForOffset(activeNodeOffset);
            this.nodesToRemove++;
          } else {
            newRangeOffset = this.splitListNodeAndExtractFirstItem(document, startRangeOffsetInfo);
          }
        }
      }

      if (newRangeOffset === undefined) {
        newRangeOffset = activeNode.newLine(startRangeOffsetInfo);
        this.nodesToRemove++;
      }
    } else {
      const nodeToAddBelow = activeNode.split(startRangeOffsetInfo);
      if (nodeToAddBelow != null) {
        document.insertNodeAt(nodeToAddBelow, activeNodeIndex + 1);
        newRangeOffset = nodeToAddBelow.getRangeOffsetForOffset(0);
        this.nodesToRemove += 2;
      }
    }

    if (newRangeOffset != null) {
      selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);

      this.undoIndex = activeNodeIndex;
      this.modelToUndo = activeNodeModel;
      this.undoOffset = activeNodeOffset;
      return true;
    }

    return false;
  }

  /**
   * Replaces the nodes the split produced with the saved node and puts the caret back.
   * @param document Editor document instance
   */
  override undo(document: Document): void {
    const undoStartIndex = this.undoIndex;
    const nodesToRemove = this.nodesToRemove;
    const modelToUndo = this.modelToUndo;
    const undoOffset = this.undoOffset;

    if (undoStartIndex != null && modelToUndo != null && undoOffset != null) {
      for (let i = nodesToRemove; i !== 0; i--) {
        document.removeNodeAt(undoStartIndex);
      }

      const node = document.nodeFromModel(modelToUndo);
      document.insertNodeAt(node, undoStartIndex);

      const newRangeOffset = node.getRangeOffsetForOffset(undoOffset)!;
      document.getSelection().setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
    }
  }

  /**
   * Puts the caret back where it was and splits again.
   * @param document Editor document instance
   */
  override redo(document: Document): void {
    const undoIndex = this.undoIndex;
    const undoOffset = this.undoOffset;

    if (undoIndex != null && undoOffset != null) {
      const node = document.getNodeAt(undoIndex)!;

      const newRangeOffset = node.getRangeOffsetForOffset(undoOffset)!;
      document.getSelection().setSelectionForEdit(new Range(newRangeOffset, newRangeOffset), true);

      this.disposeUndo();
      this.execute(document);
    }
  }

  /**
   * Clears the saved undo state.
   */
  private disposeUndo(): void {
    this.undoIndex = null;
    this.undoOffset = null;
    this.modelToUndo = null;
    this.nodesToRemove = 0;
  }

  /**
   * Splits the list at the item and turns the item into a paragraph between the two parts.
   * @param document Editor document instance
   * @param nodeOffsetInfo Position of the item
   * @return Range offset at the start of the new paragraph, or null if nothing was extracted.
   */
  private splitListNodeAndExtractFirstItem(document: Document, nodeOffsetInfo: NodeOffsetInfo): RangeOffset | null {
    const activeNode = nodeOffsetInfo.getRootNode();

    if (activeNode instanceof List) {
      let index = document.indexOfNode(activeNode);
      const rootNodeOffset = nodeOffsetInfo.getRootNodeOffset();
      const nodesToInsert = activeNode.extractListItemsInRange(rootNodeOffset, rootNodeOffset);

      if (activeNode.isInDocument()) {
        index++;
        this.nodesToRemove++;
      }

      if (nodesToInsert.length > 0) {
        for (const node of nodesToInsert) {
          document.insertNodeAt(node, index++);
          this.nodesToRemove++;
        }
        return nodesToInsert[0].getRangeOffsetForOffset(0);
      }
    }

    return null;
  }
}
