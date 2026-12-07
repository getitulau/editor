// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class of every editor command: a change to the document that the command manager executes,
 * undoes and redoes. Subclass it, implement execute, undo and redo, and run it with
 * CommandManager.executeCommand().
 */
import type {Document} from '../document/document.js';

export abstract class Command {
  /** Whether the command is part of the command executed after it: undoing that command undoes this one too. */
  private chainedCommand = false;

  /** Whether the command runs once and stays out of the undo history. */
  private excludedFromHistory = false;

  /**
   * Marks the command as part of the command executed after it.
   */
  setChainedCommand(chained: boolean): void {
    this.chainedCommand = chained;
  }

  /**
   * Keeps the command out of the undo history, or puts it back.
   */
  excludeFromHistory(exclude: boolean): void {
    this.excludedFromHistory = exclude;
  }

  /**
   * @return Whether the command runs once and stays out of the undo history.
   */
  isExcludeFromHistory(): boolean {
    return this.excludedFromHistory;
  }

  /**
   * @return Whether the command is part of the command executed after it.
   */
  isChainedCommand(): boolean {
    return this.chainedCommand;
  }

  /**
   * Applies the change. The command goes on the undo stack only if this returns true.
   * @param document Editor document instance
   */
  abstract execute(document: Document): boolean;

  /**
   * Restores the document to its state before execute().
   * @param document Editor document instance
   */
  abstract undo(document: Document): void;

  /**
   * Applies the change again after undo().
   * @param document Editor document instance
   */
  abstract redo(document: Document): void;
}
