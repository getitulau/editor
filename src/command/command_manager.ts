// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Runs commands on a document and keeps the undo and redo history. Commands and undo or redo requests
 * run one at a time, in order: a command that executes other commands from execute() queues them after itself, and
 * an undo or redo of commands chained together finishes before the next request. Get the manager with
 * Document.getCommandManager() and call executeCommand(), undo() and redo().
 */
import {Command} from './command.ts';
import {EventTarget} from '../events/event_target.ts';
import type {Document} from '../document/document.ts';

const ActionType = {
  UNDO: 0,
  REDO: 1,
} as const;

type ActionType = typeof ActionType[keyof typeof ActionType];

export class CommandManager extends EventTarget {
  /** Fires when undo or redo becomes available or unavailable. */
  static readonly HISTORY_CHANGE = 'historychange';

  private readonly document: Document;

  /**
   * The maximum number of states on the undo stack at any time. Used to limit
   * the memory footprint of the undo-redo stack.
   */
  private readonly maxUndoDepth: number;

  /** The undo stack. */
  private readonly undoCommands: Command[] = [];

  /** The redo stack. */
  private readonly redoCommands: Command[] = [];

  /** Commands and undo or redo requests waiting to run, in order. */
  private readonly pendingCommands: Array<ActionType | Command> = [];

  /** The command or request running now. */
  private activePendingCommand: ActionType | Command | null = null;

  /** Functions that wait for the final state of a chain of commands. */
  private readonly pendingUpdates = new Set<() => void>();

  /**
   * @param document Editor document instance
   * @param maxUndoDepth The maximum number of states on the undo stack at any time
   */
  constructor(document: Document, maxUndoDepth = 100) {
    super();
    this.document = document;
    this.maxUndoDepth = maxUndoDepth;
  }

  /**
   * @return The undo stack, the last executed command on top.
   */
  undoStack(): Command[] {
    return this.undoCommands;
  }

  /**
   * @return The redo stack, the last undone command on top.
   */
  redoStack(): Command[] {
    return this.redoCommands;
  }

  /**
   * Queues a command and runs it once everything queued before it has run.
   * @param command Command to execute
   * @param chainedCommand Whether the command is part of the command executed after it
   * @param excludeFromHistory Whether the command runs once and stays out of the undo history
   */
  executeCommand(command: Command, chainedCommand = false, excludeFromHistory = false): void {
    command.setChainedCommand(chainedCommand);
    command.excludeFromHistory(excludeFromHistory);
    this.pendingCommands.push(command);
    this.executePendingCommands();
  }

  /**
   * Undoes the last command in the history, together with the commands chained to it.
   */
  undo(): void {
    this.pendingCommands.push(ActionType.UNDO);
    this.executePendingCommands();
  }

  /**
   * Redoes the last undone command, together with the commands chained to it.
   */
  redo(): void {
    this.pendingCommands.push(ActionType.REDO);
    this.executePendingCommands();
  }

  /**
   * @return Whether a command or an undo or redo request is running or waiting.
   */
  executionInProgress(): boolean {
    return !(this.activePendingCommand === null && this.pendingCommands.length === 0);
  }

  /** Runs a function once the queue drains, or immediately if it is empty. Repeated requests run it once. */
  whenIdle(update: () => void): void {
    if (this.executionInProgress()) {
      this.pendingUpdates.add(update);
    } else {
      update();
    }
  }

  /** Drops the history, queued commands and any pending update. */
  protected override disposeInternal(): void {
    super.disposeInternal();
    this.undoCommands.length = 0;
    this.redoCommands.length = 0;
    this.pendingCommands.length = 0;
    this.activePendingCommand = null;
    this.pendingUpdates.clear();
  }

  /**
   * Runs the next queued command or request, unless one is running.
   */
  private executePendingCommands(): void {
    if (this.activePendingCommand == null && this.pendingCommands.length > 0) {
      this.activePendingCommand = this.pendingCommands.shift() ?? null;

      new Promise<void>(resolve => {
        const couldUndo = this.undoCommands.length > 0;
        const couldRedo = this.redoCommands.length > 0;
        let commandToExecute: Command | undefined;
        let fnToExecute: ((document: Document) => boolean | void) | undefined;

        if (this.activePendingCommand instanceof Command) {
          commandToExecute = this.activePendingCommand;

          fnToExecute = commandToExecute.execute.bind(commandToExecute);
        } else if (this.activePendingCommand === ActionType.UNDO) {
          commandToExecute = this.undoCommands.pop();

          if (commandToExecute) {
            this.redoCommands.push(commandToExecute);
            fnToExecute = commandToExecute.undo.bind(commandToExecute);
            this.document.getSelection().unselectDocument();

            // A chained command below is part of this one: undo it next, before any other request.
            if (this.undoCommands.at(-1)?.isChainedCommand()) {
              this.pendingCommands.unshift(ActionType.UNDO);
            }
          }
        } else if (this.activePendingCommand === ActionType.REDO) {
          commandToExecute = this.redoCommands.pop();

          if (commandToExecute) {
            this.undoCommands.push(commandToExecute);
            fnToExecute = commandToExecute.redo.bind(commandToExecute);

            // A chained command is part of the next one on the redo stack: redo that next, before any other request.
            if (commandToExecute.isChainedCommand() && this.redoCommands.length > 0) {
              this.pendingCommands.unshift(ActionType.REDO);
            }
          }
        }

        if (commandToExecute && fnToExecute) {
          const result = fnToExecute(this.document);

          // Only an executed command that changed something goes into the history. Undo and redo don't.
          if (!commandToExecute.isExcludeFromHistory() &&
              result === true && this.activePendingCommand instanceof Command) {
            this.undoCommands.push(commandToExecute);

            if (this.undoCommands.length > this.maxUndoDepth) {
              this.undoCommands.shift();
            }

            // A new change drops what was undone.
            this.redoCommands.length = 0;
          }
        }

        // A command can announce a style or selection change before it enters the history.
        if (couldUndo !== (this.undoCommands.length > 0) || couldRedo !== (this.redoCommands.length > 0)) {
          this.dispatchEvent(CommandManager.HISTORY_CHANGE);
        }
        resolve();
      }).then(() => {
        this.handleResult();
      }).catch((e) => {
        console.error(e);
        this.handleResult();
      });
    }
  }

  /**
   * Runs the next queued command or request once the current one has finished.
   */
  private handleResult(): void {
    this.activePendingCommand = null;
    if (this.pendingCommands.length) {
      this.executePendingCommands();
    } else {
      for (const update of this.pendingUpdates) {
        this.pendingUpdates.delete(update);
        update();
        if (this.executionInProgress()) {
          break;
        }
      }
    }
  }
}
