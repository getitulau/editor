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
import {SelectionScroll} from '../selection/selection_scroll.ts';
import type {BranchNodeModel, LeafNodeModel} from '../typedefs.ts';
import type {Document} from '../document/document.ts';
import type {ListItem} from '../content/list_item.ts';
import type {Node} from '../content/node.ts';

/**
 * Where undo puts the selection back: collapsed in the first restored node, collapsed in the last one, or across
 * them.
 */
const SelectionType = {
  COLLAPSED_START: 0,
  COLLAPSED_END: 1,
  FULL: 2,
} as const;

type SelectionType = typeof SelectionType[keyof typeof SelectionType];

export class RemoveCommand extends Command {
  private readonly isBackspace: boolean;

  /** A replacement keeps the precise offset where the new text goes, even inside a grapheme. */
  private isReplacement = false;

  /** A replacement keeps the first item. Redo keeps it even if composition was cancelled. */
  private keepListItem = false;

  /** Index where undo puts the saved nodes back. */
  private undoIndex?: number | null;

  /**
   * Undo restores each affected top-level node in full, including its nesting and styles.
   * @todo Reduce the memory needed to undo small edits in long lists.
   */
  private readonly modelsToUndo: Array<BranchNodeModel | LeafNodeModel> = [];

  /** How many nodes undo removes at undoIndex before it puts the saved ones back. */
  private nodesToRemove = 0;

  /** Offset of the selection start that undo restores, within its node. */
  private undoStartNodeOffset = 0;

  /** Offset of the selection end that undo restores, within its node. */
  private undoEndNodeOffset = 0;

  /** Index of the first node undo restored. Redo selects from there again and repeats the removal. */
  private redoStartNodeIndex?: number | null;

  /** Index of the last node undo restored. */
  private redoEndNodeIndex?: number | null;

  /** Where undo puts the selection back. */
  private undoSelectionType?: SelectionType | null;

  /**
   * @param isBackspace Whether to remove before the caret (Backspace) or after it (Delete).
   */
  constructor(isBackspace = false) {
    super();
    this.isBackspace = isBackspace;
  }

  /**
   * Creates a command to clear a selection before typing, pasting or inserting a break in its place.
   * The next edit needs the exact start of the selection, even if the text on either side forms one grapheme
   * after removal. When whole list items are selected, the first stays at its original depth so the replacement
   * doesn't become part of a neighbouring item.
   */
  static forReplacement(): RemoveCommand {
    const command = new RemoveCommand();
    command.isReplacement = true;
    command.keepListItem = true;
    return command;
  }

  /**
   * A replacement needs its exact insertion point again on redo. With no text there is no insertion
   * to chain to, so redo leaves the caret at a grapheme boundary.
   * @param hasText Whether the replacement inserts text.
   */
  finishReplacement(hasText: boolean): void {
    this.isReplacement = hasText;
    this.setChainedCommand(hasText);
  }

  /**
   * Applies the first removal that fits the selection: a list item into a paragraph, a merge with the node above or
   * below, one character back or forward, or the selected range.
   * @param document Editor document instance
   * @param requestedRange Range to remove instead of the selection
   */
  override execute(document: Document, requestedRange?: Range): boolean {
    const range = requestedRange || document.getSelection().getSelectionRange()!;
    return this.splitListNodeAndExtractFirstItem(document, range) ||
        this.mergeActiveNodeToNodeAbove(document, range) ||
        this.removeOneContentItemBack(document, range) ||
        this.mergeActiveNodeToNodeBelow(document, range) ||
        this.removeOneContentItemForward(document, range) ||
        this.removeSelectedRange(document, range);
  }

  /**
   * Replaces the nodes the change left with the saved ones and restores the selection.
   * @param document Editor document instance
   */
  override undo(document: Document): void {
    const undoIndex = this.undoIndex;
    const modelsToUndo = this.modelsToUndo;
    const nodesToRemove = this.nodesToRemove;
    let startNode: Node | undefined;
    let endNode: Node | undefined;

    if (undoIndex != null && modelsToUndo.length > 0) {
      for (let i = nodesToRemove; i !== 0; i--) {
        document.removeNodeAt(undoIndex);
      }

      for (let i = 0; i < modelsToUndo.length; i++) {
        const model = modelsToUndo[i];
        const node = document.nodeFromModel(model);
        const index = undoIndex + i;

        document.insertNodeAt(node, index);

        if (i === 0) {
          startNode = node;
          this.redoStartNodeIndex = index;
        }

        if (i + 1 === modelsToUndo.length) {
          endNode = node;
          this.redoEndNodeIndex = index;
        }
      }

      const range = this.getUndoSelectionRange(startNode!, endNode!);
      if (range) {
        document.getSelection().setAndUpdateSelection(range, SelectionScroll.RESTORE);
      }
    }
  }

  /**
   * Selects the restored nodes again and repeats the removal on that range.
   * @param document Editor document instance
   */
  override redo(document: Document): void {
    if (this.redoStartNodeIndex != null && this.redoEndNodeIndex != null) {
      const startNode = document.getNodeAt(this.redoStartNodeIndex);
      const endNode = document.getNodeAt(this.redoEndNodeIndex);

      if (startNode && endNode) {
        const range = this.getUndoSelectionRange(startNode, endNode);

        if (range) {
          this.disposeUndo();
          this.execute(document, range);
        }
      }
    }
  }

  /**
   * Clears the saved undo state.
   */
  private disposeUndo(): void {
    this.undoIndex = null;
    this.redoStartNodeIndex = null;
    this.redoEndNodeIndex = null;
    this.undoSelectionType = null;
    this.nodesToRemove = 0;
    this.undoStartNodeOffset = 0;
    this.undoEndNodeOffset = 0;
    this.modelsToUndo.length = 0;
  }

  /**
   * @param startRecoveredNode First node undo restored
   * @param endRecoveredNode Last node undo restored
   * @return The selection to restore, or null if a saved offset is out of its node.
   */
  private getUndoSelectionRange(startRecoveredNode: Node, endRecoveredNode: Node): Range | null {
    let startNode: Node;
    let endNode: Node;

    switch (this.undoSelectionType) {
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

    const startRangeOffset = startNode.getRangeOffsetForOffset(this.undoStartNodeOffset);
    const endRangeOffset = endNode.getRangeOffsetForOffset(this.undoEndNodeOffset);
    return startRangeOffset && endRangeOffset ? new Range(startRangeOffset, endRangeOffset) : null;
  }

  /**
   * Backspace at the start of a list item: splits the list there and turns the item into a paragraph between the two
   * parts.
   * @param document Editor document instance
   */
  private splitListNodeAndExtractFirstItem(document: Document, range: Range): boolean {
    const selection = document.getSelection();
    const rangeOffset = range.getStartRangeOffset();
    const rangeOffsetInfo = rangeOffset.getNodeOffsetInfo();
    const rangeNodeOffset = rangeOffsetInfo.getRootNodeOffset();
    const activeNode = rangeOffsetInfo.getRootNode();

    if (!range.isCollapsed() ||
        !this.isBackspace ||
        rangeOffsetInfo.getNodeOffset() !== 0 ||
        !(activeNode instanceof List)) {
      return false;
    }

    this.undoIndex = document.indexOfNode(activeNode);
    this.modelsToUndo.push(activeNode.toModel());
    this.undoStartNodeOffset = rangeNodeOffset;
    this.undoEndNodeOffset = rangeNodeOffset;
    this.undoSelectionType = SelectionType.COLLAPSED_START;

    let index = document.indexOfNode(activeNode);
    const nodesToInsert = activeNode.extractListItemsInRange(rangeNodeOffset, rangeNodeOffset);

    if (activeNode.isInDocument()) {
      index++;
      this.nodesToRemove++;
    }

    if (nodesToInsert.length > 0) {
      for (const node of nodesToInsert) {
        document.insertNodeAt(node, index++);
        this.nodesToRemove++;
      }
      const newRangeOffset = nodesToInsert[0].getRangeOffsetForOffset(0);

      if (newRangeOffset) {
        selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
      }
    }

    return true;
  }

  /**
   * Backspace at the start of a node that isn't the first: merges the node into the one above.
   * @param document Editor document instance
   */
  private mergeActiveNodeToNodeAbove(document: Document, range: Range): boolean {
    const selection = document.getSelection();
    const rangeOffset = range.getStartRangeOffset();
    const rangeOffsetInfo = rangeOffset.getNodeOffsetInfo();
    const rangeNodeOffset = rangeOffsetInfo.getRootNodeOffset();
    const currentNode = rangeOffsetInfo.getRootNode();
    const rangeNodeIndex = document.indexOfNode(currentNode);

    if (!range.isCollapsed() || !this.isBackspace || rangeNodeOffset !== 0 || rangeNodeIndex === 0) {
      return false;
    }

    const nodeAbove = document.getNodeAt(rangeNodeIndex - 1)!;
    const originNodeAboveLength = nodeAbove.getLength();
    const nodeAboveModel = nodeAbove.toModel();
    const nodeBelowModel = currentNode.toModel();

    if (document.mergeNodes(nodeAbove, currentNode)) {
      this.undoIndex = document.indexOfNode(nodeAbove);
      this.nodesToRemove++;
      this.modelsToUndo.push(nodeAboveModel, nodeBelowModel);
      this.undoStartNodeOffset = rangeNodeOffset;
      this.undoEndNodeOffset = rangeNodeOffset;
      this.undoSelectionType = SelectionType.COLLAPSED_END;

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
   * @param document Editor document instance
   */
  private mergeActiveNodeToNodeBelow(document: Document, range: Range): boolean {
    const selection = document.getSelection();
    const rangeOffset = range.getStartRangeOffset();
    const rangeOffsetInfo = rangeOffset.getNodeOffsetInfo();
    const currentNode = rangeOffsetInfo.getRootNode();
    const rangeNodeOffset = rangeOffsetInfo.getRootNodeOffset();

    if (!range.isCollapsed() || this.isBackspace || rangeNodeOffset !== currentNode.getLength()) {
      return false;
    }

    const rangeNodeIndex = document.indexOfNode(currentNode);
    const lastNodeIndex = document.getNodeCount() - 1;
    const lastNode = document.getNodeAt(lastNodeIndex);

    if (lastNode !== currentNode) {
      const nodeBelow = document.getNodeAt(rangeNodeIndex + 1)!;
      const originCurrentNodeLength = currentNode.getLength();
      const currentNodeModel = currentNode.toModel();
      const nodeBelowModel = nodeBelow.toModel();

      if (document.mergeNodes(currentNode, nodeBelow)) {
        this.undoIndex = document.indexOfNode(currentNode);
        // A paragraph takes only the first item of a list. Undo replaces the remaining list too.
        this.nodesToRemove = nodeBelow.isInDocument() ? 2 : 1;
        this.modelsToUndo.push(currentNodeModel, nodeBelowModel);
        this.undoStartNodeOffset = rangeNodeOffset;
        this.undoEndNodeOffset = rangeNodeOffset;
        this.undoSelectionType = SelectionType.COLLAPSED_START;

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
   * @param document Editor document instance
   */
  private removeOneContentItemBack(document: Document, range: Range): boolean {
    const selection = document.getSelection();

    if (!range.isCollapsed() || !this.isBackspace) {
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

    this.undoIndex = document.indexOfNode(activeNode);
    this.modelsToUndo.push(activeNode.toModel());
    this.undoStartNodeOffset = rangeNodeOffset;
    this.undoEndNodeOffset = rangeNodeOffset;
    this.undoSelectionType = SelectionType.COLLAPSED_START;
    this.nodesToRemove = 1;

    node.removeAt(end - length, end);

    const newRangeOffset = activeNode.getRangeOffsetForOffset(rangeNodeOffset - length);
    if (newRangeOffset) {
      selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
    }

    return true;
  }

  /**
   * Delete removes the next grapheme or the break between items. An empty item gives way to the next one.
   * @param document Editor document instance
   */
  private removeOneContentItemForward(document: Document, range: Range): boolean {
    const selection = document.getSelection();

    if (!range.isCollapsed() || this.isBackspace) {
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

    this.undoIndex = document.indexOfNode(activeNode);
    this.modelsToUndo.push(activeNode.toModel());
    this.undoStartNodeOffset = rangeNodeOffset;
    this.undoEndNodeOffset = rangeNodeOffset;
    this.undoSelectionType = SelectionType.COLLAPSED_START;
    this.nodesToRemove = 1;

    const node = rangeOffsetInfo.getNode();
    const content = node.getContent();
    const start = rangeOffsetInfo.getNodeOffset();
    const length = content.getLength();
    if (start < length) {
      node.removeAt(start, content.getGraphemeBoundary(start + 1));
    } else if (length === 0) {
      // The next item keeps its depth, even when both items are empty.
      List.removeItem(node as ListItem);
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
   * Removes whole nodes between the endpoints and joins the remaining content where the range began.
   * @param document Editor document instance
   */
  private removeSelectedRange(document: Document, range: Range): boolean {
    const selection = document.getSelection();

    if (range.isCollapsed()) {
      return false;
    }

    const {topOffset, bottomNodeIndex, bottomOffset, topNodeIndex} = selection.getRangeOffsetsInfo(range)!;
    const topInfo = topOffset.getNodeOffsetInfo();
    const bottomInfo = bottomOffset.getNodeOffsetInfo();
    const topNode = topInfo.getRootNode();
    const bottomNode = bottomInfo.getRootNode();
    const start = topInfo.getRootNodeOffset();
    const end = bottomInfo.getRootNodeOffset();

    if (!this.isExcludeFromHistory()) {
      this.undoIndex = topNodeIndex;
      this.undoStartNodeOffset = start;
      this.undoEndNodeOffset = end;
      this.undoSelectionType = SelectionType.FULL;

      // Save both ends before moving any items between them.
      for (let i = topNodeIndex; i <= bottomNodeIndex; i++) {
        this.modelsToUndo.push(document.getNodeAt(i)!.toModel());
      }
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
      topNode.removeAt(start, listEnd, this.keepListItem);
    } else {
      if (topNode instanceof List) {
        // Any text left in the paragraph belongs in the item where the selection began.
        topNode.removeAt(start, undefined, this.keepListItem || end < bottomNode.getLength());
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
    this.nodesToRemove = topNode !== bottomNode && bottomNode.isInDocument() ? 2 : 1;

    // Removing the last items of a list can leave it shorter than the original start offset.
    const newRangeOffset = topNode.getRangeOffsetForOffset(Math.min(start, topNode.getLength()));
    if (newRangeOffset) {
      const caret = new Range(newRangeOffset, newRangeOffset);
      if (this.isReplacement) {
        selection.setSelectionForEdit(caret, true);
      } else {
        selection.setAndUpdateSelection(caret, true);
      }
    }

    return true;
  }
}
