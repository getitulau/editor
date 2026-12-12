// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Decreases the indent of the selected paragraphs and list items. Undo replaces one continuous
 * range, including nodes that kept their indent. Run new OutdentCommand() through the command manager.
 */
import {SimpleCommandBase} from './simple_command_base.ts';
import {setFocusToEditor} from '../base.ts';
import type {Document} from '../document/document.js';

export class OutdentCommand extends SimpleCommandBase {
  /**
   * Decreases the indent of each selected node that can take the change.
   * @param document Editor document instance
   * @return Whether any node changed.
   */
  override execute(document: Document): boolean {
    const selection = document.getSelection();
    let firstNodeIndex: number | undefined;
    let startNodeOffset: number | undefined;
    let endNodeOffset: number | undefined;
    let changed = false;

    selection.forEachNodeInSelection((node, nodeIndex, start, end) => {
      if (firstNodeIndex === undefined) {
        firstNodeIndex = nodeIndex;
        startNodeOffset = start;
      }
      endNodeOffset = end;
      this.modelsToUndo_.push(node.toModel());

      if (node.decreaseIndent(start, end)) {
        changed = true;
      }
    });

    if (!changed) {
      this.modelsToUndo_.length = 0;
      setFocusToEditor();
      return false;
    }

    this.undoIndex_ = firstNodeIndex;
    this.undoStartNodeOffset_ = startNodeOffset;
    this.undoEndNodeOffset_ = endNodeOffset;
    this.nodesToRemove_ = this.modelsToUndo_.length;

    setFocusToEditor();
    selection.refreshSelectionRange(true);
    return true;
  }
}
