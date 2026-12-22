// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The Backspace key. With the caret at the start of an indented paragraph it removes the indent;
 * otherwise it runs RemoveCommand to remove what is before the caret or the selected range.
 */
import {Command} from './command.ts';
import {LeafNode} from '../content/leaf_node.ts';
import {NodeStyle} from '../style/node/node_style.ts';
import {Range} from '../range/range.ts';
import {RemoveCommand} from './remove_command.ts';
import type {Document} from '../document/document.js';

export class BackspaceCommand extends Command {
  /** Indent that undo restores. */
  private previousIndent = 0;

  /** Index of the node whose indent was removed. */
  private undoNodeIndex = 0;

  /** Caret offset in that node, restored by undo and redo. */
  private undoNodeOffset = 0;

  /**
   * Removes the indent, or hands over to RemoveCommand, which then keeps its own history entry.
   * @param document Editor document instance
   * @return Whether the indent was removed.
   */
  override execute(document: Document): boolean {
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
          this.previousIndent = currentIndent;
          this.undoNodeIndex = document.indexOfNode(startNode);
          this.undoNodeOffset = startNodeOffsetInfo.getRootNodeOffset();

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
   * @param document Editor document instance
   */
  override undo(document: Document): void {
    const node = document.getNodeAt(this.undoNodeIndex)!;

    node.applyNodeStyle(NodeStyle.INDENT, this.previousIndent);

    const newRangeOffset = node.getRangeOffsetForOffset(this.undoNodeOffset)!;
    document.getSelection().setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
  }

  /**
   * Puts the caret back and removes the indent again.
   * @param document Editor document instance
   */
  override redo(document: Document): void {
    const node = document.getNodeAt(this.undoNodeIndex)!;
    const newRangeOffset = node.getRangeOffsetForOffset(this.undoNodeOffset)!;
    document.getSelection().setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);

    this.disposeUndo();
    this.execute(document);
  }

  /**
   * Clears the saved undo state.
   */
  private disposeUndo(): void {
    this.previousIndent = 0;
    this.undoNodeIndex = 0;
    this.undoNodeOffset = 0;
  }
}
