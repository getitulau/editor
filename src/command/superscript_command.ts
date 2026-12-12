// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Sets the selection in superscript, replacing any subscript, or removes superscript.
 * TextStyleCommand does the work, so those commands carry the history and this one stays out of it. Run
 * new SuperscriptCommand(clean) through the command manager.
 */
import {TextStyle} from '../style/text/text_style.ts';
import {Command} from './command.ts';
import {TextStyleCommand} from './text_style_command.js';
import type {Document} from '../document/document.js';

export class SuperscriptCommand extends Command {
  /** Whether to remove superscript instead of setting it. */
  private readonly clean: boolean;

  /**
   * @param opt_clean Whether to remove superscript instead of setting it
   */
  constructor(opt_clean = false) {
    super();

    this.clean = opt_clean;
  }

  /**
   * Queues the text style commands that do the work: removing subscript as part of setting superscript.
   * @param document Editor document instance
   * @return Always false: the queued commands carry the history.
   */
  override execute(document: Document): boolean {
    const commandManager = document.getCommandManager();

    if (this.clean) {
      commandManager.executeCommand(new TextStyleCommand(TextStyle.SUPERSCRIPT, null));
    } else {
      commandManager.executeCommand(new TextStyleCommand(TextStyle.SUBSCRIPT, null), true);
      commandManager.executeCommand(new TextStyleCommand(TextStyle.SUPERSCRIPT, {}));
    }

    return false;
  }

  /**
   * Never called: the command stays out of the history.
   * @param document Editor document instance
   */
  override undo(document: Document): void {}

  /**
   * Never called: the command stays out of the history.
   * @param document Editor document instance
   */
  override redo(document: Document): void {}
}
