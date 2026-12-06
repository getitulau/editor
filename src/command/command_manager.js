// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Runs commands on a document and keeps the undo and redo history. Commands and undo or redo requests
 * run one at a time, in order: a command that executes other commands from execute() queues them after itself. Get
 * the manager with Document.getCommandManager() and call executeCommand(), undo() and redo().
 */
import {Command} from './command.js';
import {Document} from '../document/document.js';

/**
 * @enum {number}
 */
const ActionType = {
  UNDO: 0,
  REDO: 1,
};

export class CommandManager {
  /**
   * @param {!Document} document Editor document instance
   * @param {number=} opt_maxUndoDepth The maximum number of states on the undo stack at any time
   */
  constructor(document, opt_maxUndoDepth = 100) {
    /**
     * @const {!Document}
     * @private
     */
    this.document_ = document;

    /**
     * The maximum number of states on the undo stack at any time. Used to limit
     * the memory footprint of the undo-redo stack.
     * @const {number}
     * @private
     */
    this.maxUndoDepth_ = opt_maxUndoDepth;

    /**
     * The undo stack.
     * @const {!Array<!Command>}
     * @private
     */
    this.undoStack_ = [];

    /**
     * The redo stack.
     * @const {!Array<!Command>}
     * @private
     */
    this.redoStack_ = [];

    /**
     * Commands and undo or redo requests waiting to run, in order.
     * @const {!Array<!ActionType|!Command>}
     * @private
     */
    this.pendingCommands_ = [];

    /**
     * The command or request running now.
     * @type {?ActionType|?Command}
     * @private
     */
    this.activePendingCommand_ = null;
  }

  /**
   * @return {!Array<!Command>} The undo stack, the last executed command on top.
   */
  undoStack() {
    return this.undoStack_;
  }

  /**
   * @return {!Array<!Command>} The redo stack, the last undone command on top.
   */
  redoStack() {
    return this.redoStack_;
  }

  /**
   * Queues a command and runs it once everything queued before it has run.
   * @param {!Command} command Command to execute
   * @param {boolean=} opt_chainedCommand Whether the command is part of the command executed after it
   * @param {boolean=} opt_excludeFromHistory Whether the command runs once and stays out of the undo history
   */
  executeCommand(command, opt_chainedCommand = false, opt_excludeFromHistory = false) {
    command.setChainedCommand(opt_chainedCommand);
    command.excludeFromHistory(opt_excludeFromHistory);
    this.pendingCommands_.push(command);
    this.executePendingCommands_();
  }

  /**
   * Undoes the last command in the history, together with the commands chained to it.
   */
  undo() {
    this.pendingCommands_.push(ActionType.UNDO);
    this.executePendingCommands_();
  }

  /**
   * Redoes the last undone command, together with the commands chained to it.
   */
  redo() {
    this.pendingCommands_.push(ActionType.REDO);
    this.executePendingCommands_();
  }

  /**
   * Clears the history and the queue.
   */
  dispose() {
    this.undoStack_.length = 0;
    this.redoStack_.length = 0;
    this.pendingCommands_.length = 0;
    this.activePendingCommand_ = null;
  }

  /**
   * @return {boolean} Whether a command or an undo or redo request is running or waiting.
   */
  executionInProgress() {
    return !(this.activePendingCommand_ === null && this.pendingCommands_.length === 0);
  }

  /**
   * Runs the next queued command or request, unless one is running.
   * @private
   */
  executePendingCommands_() {
    if (this.activePendingCommand_ == null && this.pendingCommands_.length > 0) {
      this.activePendingCommand_ = this.pendingCommands_.shift();

      new Promise(resolve => {
        let commandToExecute;
        let fnToExecute;

        if (this.activePendingCommand_ instanceof Command) {
          commandToExecute = this.activePendingCommand_;

          fnToExecute = commandToExecute.execute.bind(commandToExecute);
        } else if (this.activePendingCommand_ === ActionType.UNDO) {
          this.addChainedUndoCommandsIfAny_();
          commandToExecute = this.undoStack_.pop();

          if (commandToExecute) {
            this.redoStack_.push(commandToExecute);
            fnToExecute = commandToExecute.undo.bind(commandToExecute);
            this.document_.getSelection().unselectDocument();
          }
        } else if (this.activePendingCommand_ === ActionType.REDO) {
          this.addChainedRedoCommandsIfAny_();
          commandToExecute = this.redoStack_.pop();

          if (commandToExecute) {
            this.undoStack_.push(commandToExecute);
            fnToExecute = commandToExecute.redo.bind(commandToExecute);
          }
        }

        if (fnToExecute) {
          const result = fnToExecute(this.document_);

          // Only an executed command that changed something goes into the history. Undo and redo don't.
          if (!commandToExecute.isExcludeFromHistory() &&
              result === true && this.activePendingCommand_ instanceof Command) {
            this.undoStack_.push(commandToExecute);

            if (this.undoStack_.length > this.maxUndoDepth_) {
              this.undoStack_.shift();
            }

            // A new change drops what was undone.
            this.redoStack_.length = 0;
          }
        }

        resolve();
      }).then(() => {
        this.handleResult_();
      }).catch((e) => {
        console.error(e);
        this.handleResult_();
      });
    }
  }

  /**
   * Runs the next queued command or request once the current one has finished.
   * @private
   */
  handleResult_() {
    this.activePendingCommand_ = null;
    this.executePendingCommands_();
  }

  /**
   * Queues one more undo for each chained command under the top of the undo stack.
   * @private
   */
  addChainedUndoCommandsIfAny_() {
    const undoStack = this.undoStack_;

    for (let i = 1; i < undoStack.length; i++) {
      if (undoStack[undoStack.length - 1 - i].isChainedCommand()) {
        this.pendingCommands_.push(ActionType.UNDO);
      } else {
        break;
      }
    }
  }

  /**
   * Queues one more redo for each chained command on top of the redo stack.
   * @private
   */
  addChainedRedoCommandsIfAny_() {
    const redoStack = this.redoStack_;
    const redoStackLength = redoStack.length;

    for (let i = 0; i < redoStackLength; i++) {
      if (redoStack[redoStackLength - i - 1].isChainedCommand()) {
        this.pendingCommands_.push(ActionType.REDO);
      } else {
        break;
      }
    }
  }
}
