// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class for commands that change whole nodes. A subclass implements execute(): it saves the models
 * of the nodes it changes and the selection offsets in the protected fields, then changes them. Undo puts the saved
 * nodes back and restores the selection; redo selects the same range and runs execute() again.
 */
import {Command} from './command.ts';
import {Range} from '../range/range.ts';
import {SelectionScroll} from '../selection/selection_scroll.ts';
import {assert} from '../utils/asserts.ts';
import type {Node} from '../content/node.ts';
import type {Document} from '../document/document.ts';
import type {BranchNodeModel, LeafNodeModel} from '../typedefs.ts';

export abstract class SimpleCommandBase extends Command {
  /** Index of the first changed node, where undo puts the saved nodes back. */
  protected undoIndex: number | null | undefined;

  /** Offset of the selection start in the first changed node. */
  declare protected undoStartNodeOffset?: number | null;

  /** Offset of the selection end in the last changed node. */
  declare protected undoEndNodeOffset?: number | null;

  /** How many nodes undo removes at undoIndex before it puts the saved ones back. */
  declare protected nodesToRemove?: number | null;

  /** Models of the changed nodes as they were before the change. */
  protected readonly modelsToUndo: Array<BranchNodeModel | LeafNodeModel> = [];

  /**
   * Replaces the changed nodes with the saved ones and restores the selection.
   * @param document Editor document instance
   */
  override undo(document: Document): void {
    const undoIndex = this.undoIndex!;
    const modelsToUndo = this.modelsToUndo;
    const nodesToRemove = this.nodesToRemove!;
    let startNode: Node | undefined;
    let endNode: Node | undefined;

    assert(undoIndex != null);
    assert(nodesToRemove != null);
    assert(modelsToUndo.length > 0);
    assert(this.undoStartNodeOffset != null);
    assert(this.undoEndNodeOffset != null);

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
      }

      if (i + 1 === modelsToUndo.length) {
        endNode = node;
      }
    }

    const startRangeOffset = startNode!.getRangeOffsetForOffset(this.undoStartNodeOffset!);
    const endRangeOffset = endNode!.getRangeOffsetForOffset(this.undoEndNodeOffset!);

    if (startRangeOffset && endRangeOffset) {
      document.getSelection().setAndUpdateSelection(
          new Range(startRangeOffset, endRangeOffset), SelectionScroll.RESTORE);
    }
  }

  /**
   * Selects the saved range again and runs execute() on it.
   * @param document Editor document instance
   */
  override redo(document: Document): void {
    assert(this.undoIndex != null);
    assert(this.undoStartNodeOffset != null);
    assert(this.undoEndNodeOffset != null);

    const startNode = document.getNodeAt(this.undoIndex!);
    const endNode = document.getNodeAt(this.undoIndex! + this.modelsToUndo.length - 1);

    if (startNode && endNode) {
      const startRangeOffset = startNode.getRangeOffsetForOffset(this.undoStartNodeOffset!);
      const endRangeOffset = endNode.getRangeOffsetForOffset(this.undoEndNodeOffset!);

      if (startRangeOffset && endRangeOffset) {
        document.getSelection().setSelectionForEdit(
            new Range(startRangeOffset, endRangeOffset), SelectionScroll.RESTORE);

        this.disposeUndo();
        this.execute(document);
      }
    }
  }

  /**
   * Saves the undo state in the protected fields and changes the nodes. The command goes on the undo stack only if
   * this returns true.
   * @param document Editor document instance
   */
  abstract override execute(document: Document): boolean;

  /** Clears the saved undo state. */
  private disposeUndo(): void {
    this.undoIndex = null;
    this.nodesToRemove = 0;
    this.undoStartNodeOffset = 0;
    this.undoEndNodeOffset = 0;
    this.modelsToUndo.length = 0;
  }
}
