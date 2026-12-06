// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class of every editor command: a change to the document that the command manager executes,
 * undoes and redoes. Subclass it, implement execute, undo and redo, and run it with
 * CommandManager.executeCommand().
 */
import {Document} from '../document/document.js';

/**
 * @abstract
 */
export class Command {
  constructor() {
    /**
     * Whether the command is part of the command executed after it: undoing that command undoes this one too.
     * @type {boolean}
     * @private
     */
    this.chainedCommand_ = false;


    /**
     * Whether the command runs once and stays out of the undo history.
     * @type {boolean}
     * @private
     */
    this.excludeFromHistory_ = false;
  }

  /**
   * Marks the command as part of the command executed after it.
   * @param {boolean} chained
   */
  setChainedCommand(chained) {
    this.chainedCommand_ = chained;
  }

  /**
   * Keeps the command out of the undo history, or puts it back.
   * @param {boolean} exclude
   */
  excludeFromHistory(exclude) {
    this.excludeFromHistory_ = exclude;
  }

  /**
   * @return {boolean} Whether the command runs once and stays out of the undo history.
   */
  isExcludeFromHistory() {
    return this.excludeFromHistory_;
  }

  /**
   * @return {boolean} Whether the command is part of the command executed after it.
   */
  isChainedCommand() {
    return this.chainedCommand_;
  }

  /**
   * Applies the change. The command goes on the undo stack only if this returns true.
   * @param {!Document} document Editor document instance
   * @return {boolean}
   * @abstract
   */
  execute(document) {}

  /**
   * Restores the document to its state before execute().
   * @param {!Document} document Editor document instance
   * @abstract
   */
  undo(document) {}

  /**
   * Applies the change again after undo().
   * @param {!Document} document Editor document instance
   * @abstract
   */
  redo(document) {}
}
