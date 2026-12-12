// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Increases the indent of the selected paragraphs and list items, saving the nodes it changes for undo.
 * Run new IndentCommand() through the command manager.
 */
import {SimpleCommandBase} from './simple_command_base.ts';
import {setFocusToEditor} from '../base.ts';
import type {Document} from '../document/document.js';

export class IndentCommand extends SimpleCommandBase {
  /**
   * Increases the indent of each selected node that can take the change.
   * @param document Editor document instance
   * @return Whether any node changed.
   */
  override execute(document: Document): boolean {
    const selection = document.getSelection();
    let firstNodeIndex: number | undefined;
    let startNodeOffset: number | undefined;
    let endNodeOffset: number | undefined;

    selection.forEachNodeInSelection((node, nodeIndex, start, end) => {
      const originModel = node.toModel();
      endNodeOffset = end;

      if (firstNodeIndex === undefined) {
        firstNodeIndex = nodeIndex;
        startNodeOffset = start;
      }

      if (node.increaseIndent(start, end)) {
        this.modelsToUndo_.push(originModel);
      }
    });

    if (this.modelsToUndo_.length === 0) {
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
