// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The Tab key. It indents the selected nodes, or outdents them with Shift, when the selection spans
 * nodes, covers part of a list or starts at the beginning of a line. Otherwise Tab inserts a tab character and
 * Shift+Tab does nothing. IndentCommand, OutdentCommand or InsertTextCommand does the work and carries the history.
 * Run new TabCommand(shift) through the command manager.
 */
import {BranchNode} from '../content/branch_node.js';
import {Command} from './command.ts';
import {IndentCommand} from './indent_command.js';
import {InsertTextCommand} from './insert_text_command.js';
import {LeafNode} from '../content/leaf_node.js';
import {OutdentCommand} from './outdent_command.js';
/** @import {Document} from '../document/document.js' */

export class TabCommand extends Command {
  /**
   * @param {boolean=} shiftKey Whether Shift is pressed, to outdent instead of indenting
   */
  constructor(shiftKey = false) {
    super();

    /**
     * @const {boolean}
     * @private
     */
    this.shiftKey_ = shiftKey;
  }

  /**
   * Queues the indent, outdent or tab insertion that fits the selection.
   * @param {!Document} document Editor document instance
   * @return {boolean} Always false: the queued command carries the history.
   * @override
   */
  execute(document) {
    const commandManager = document.getCommandManager();
    const selection = document.getSelection();
    const selectionRange = selection.getSelectionRange();
    const startOffsetInfo = selectionRange.getStartRangeOffset().getNodeOffsetInfo();
    const endOffsetInfo = selectionRange.getEndRangeOffset().getNodeOffsetInfo();
    let requestHandled = false;

    if (startOffsetInfo.getRootNode() !== endOffsetInfo.getRootNode()) {
      requestHandled = true;
    } else {
      selection.forEachNodeInSelection((node, nodeIndex, start, end) => {
        if (node instanceof LeafNode) {
          // A paragraph indents when the caret is at the start of a line, or when the selection covers it while
          // it's empty.
          if ((selectionRange.isCollapsed() && startOffsetInfo.getLineOffset() === 0) ||
              (!selectionRange.isCollapsed() && node.getLength() === 0 && node.getSelectionRange() != null)) {
            requestHandled = true;
          }
        } else if (node instanceof BranchNode) {
          if (start === end) {
            if (!selectionRange.isCollapsed() ||
                node.getRangeOffsetForOffset(start).getNodeOffsetInfo().getLineOffset() === 0) {
              requestHandled = true;
            }
          } else if (end - start > 0) {
            requestHandled = true;
          }
        }
      });
    }

    if (requestHandled) {
      if (this.shiftKey_) {
        commandManager.executeCommand(new OutdentCommand());
      } else {
        commandManager.executeCommand(new IndentCommand());
      }
    } else if (!this.shiftKey_) {
      commandManager.executeCommand(new InsertTextCommand('\t'));
    }

    return false;
  }

  /**
   * Never called: the command stays out of the history.
   * @param {!Document} document Editor document instance
   * @override
   */
  undo(document) {}

  /**
   * Never called: the command stays out of the history.
   * @param {!Document} document Editor document instance
   * @override
   */
  redo(document) {}
}
