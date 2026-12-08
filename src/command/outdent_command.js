// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Decreases the indent of the selected paragraphs and list items, saving the nodes it changes for undo.
 * Run new OutdentCommand() through the command manager.
 */
import {SimpleCommandBase} from './simple_command_base.js';
import {setFocusToEditor} from '../base.ts';
/** @import {Document} from '../document/document.js' */

export class OutdentCommand extends SimpleCommandBase {
  constructor() {
    super();
  }

  /**
   * Decreases the indent of each selected node that can take the change.
   * @param {!Document} document Editor document instance
   * @return {boolean} Whether any node changed.
   * @override
   */
  execute(document) {
    const selection = document.getSelection();
    let firstNodeIndex, startNodeOffset, endNodeOffset;

    selection.forEachNodeInSelection((node, nodeIndex, start, end) => {
      const nodeModel = node.toModel();

      if (firstNodeIndex === undefined) {
        firstNodeIndex = nodeIndex;
        startNodeOffset = start;
      }
      endNodeOffset = end;

      if (node.decreaseIndent(start, end)) {
        this.modelsToUndo_.push(nodeModel);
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
