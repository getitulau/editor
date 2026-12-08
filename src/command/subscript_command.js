// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Sets the selection in subscript, replacing any superscript, or removes subscript.
 * TextStyleCommand does the work, so those commands carry the history and this one stays out of it. Run
 * new SubscriptCommand(clean) through the command manager.
 */
import {TextStyle} from '../style/text/text_style.ts';
import {Command} from './command.ts';
import {TextStyleCommand} from './text_style_command.js';
/** @import {Document} from '../document/document.js' */

export class SubscriptCommand extends Command {
  /**
   * @param {boolean=} opt_clean Whether to remove subscript instead of setting it
   */
  constructor(opt_clean = false) {
    super();

    /**
     * Whether to remove subscript instead of setting it.
     * @const {boolean}
     * @private
     */
    this.clean_ = opt_clean;
  }

  /**
   * Queues the text style commands that do the work: removing superscript as part of setting subscript.
   * @param {!Document} document Editor document instance
   * @return {boolean} Always false: the queued commands carry the history.
   * @override
   */
  execute(document) {
    const commandManager = document.getCommandManager();

    if (this.clean_) {
      commandManager.executeCommand(new TextStyleCommand(TextStyle.SUBSCRIPT, null));
    } else {
      commandManager.executeCommand(new TextStyleCommand(TextStyle.SUPERSCRIPT, null), true);
      commandManager.executeCommand(new TextStyleCommand(TextStyle.SUBSCRIPT, {}));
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
