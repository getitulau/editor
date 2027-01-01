// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Checks when undo and redo are available and that commands chained through executeCommand()
 * undo and redo as one group, leaving the edits around them alone. An idle update sees the whole group.
 */
import {Command} from '../../src/command/command.ts';
import {CommandManager} from '../../src/command/command_manager.ts';
import {waitFor} from '../helpers.ts';
import type {Document} from '../../src/document/document.ts';

/**
 * A command that changes nothing and records each call in a shared log.
 */
class RecordingCommand extends Command {
  readonly name: string;
  private readonly log: string[];

  /**
   * Records each call with the supplied name.
   * @param name Name in the log.
   * @param log Receives 'execute <name>', 'undo <name>' and 'redo <name>'.
   */
  constructor(name: string, log: string[]) {
    super();
    this.name = name;
    this.log = log;
  }

  /** Records execution and adds the command to history. */
  override execute() {
    this.log.push(`execute ${this.name}`);
    return true;
  }

  /** Records one undo. */
  override undo() {
    this.log.push(`undo ${this.name}`);
  }

  /** Records one redo. */
  override redo() {
    this.log.push(`redo ${this.name}`);
  }
}

describe('CommandManager', () => {
  let log: string[];

  let manager: CommandManager;

  const command = (name: string) => new RecordingCommand(name, log);

  /** The names of the commands on a stack, bottom first. */
  const names = (stack: Command[]) => stack.map(item => (item as RecordingCommand).name);

  const settle = () => waitFor(() => !manager.executionInProgress());

  /**
   * Executes an edit, a group of three commands chained through executeCommand(), and another edit, then clears the
   * log.
   */
  async function executeGroupBetweenEdits() {
    manager.executeCommand(command('before'));
    manager.executeCommand(command('a'), true);
    manager.executeCommand(command('b'), true);
    manager.executeCommand(command('c'));
    manager.executeCommand(command('after'));
    await settle();
    log.length = 0;
  }

  beforeEach(() => {
    log = [];
    // Undo clears the selection; nothing else of the document is used.
    const documentStub = {getSelection: () => ({unselectDocument: () => {}})};
    manager = new CommandManager(documentStub as Document);
  });

  it('runs an update once after the whole edit and each grouped undo or redo', async () => {
    const snapshots: string[][] = [];
    const update = () => snapshots.push(names(manager.undoStack()));
    manager.whenIdle(update);
    manager.executeCommand(command('remove'), true);
    manager.whenIdle(update);
    manager.executeCommand(command('insert'));
    manager.whenIdle(update);
    await settle();
    manager.undo();
    manager.whenIdle(update);
    await settle();
    manager.redo();
    manager.whenIdle(update);
    await settle();
    expect(snapshots).toEqual([[], ['remove', 'insert'], [], ['remove', 'insert']]);
  });

  it('runs every waiting update, each after the edits started by the one before', async () => {
    manager.executeCommand(command('edit'));
    manager.whenIdle(() => {
      log.push('first');
      manager.executeCommand(command('finish'));
    });
    manager.whenIdle(() => log.push(manager.executionInProgress() ? 'busy' : 'second'));
    await settle();
    expect(log).toEqual(['execute edit', 'first', 'execute finish', 'second']);
  });

  it('drops a pending update on disposal', async () => {
    manager.executeCommand(command('edit'));
    manager.whenIdle(() => log.push('update'));
    manager.dispose();
    await Promise.resolve();
    expect(log).toEqual(['execute edit']);
  });

  it('only announces changes in undo and redo availability, with both stacks up to date', async () => {
    const changes: [string[], string[]][] = [];
    manager.listen(CommandManager.HISTORY_CHANGE, () => {
      changes.push([names(manager.undoStack()), names(manager.redoStack())]);
    });
    manager.executeCommand(command('a'));
    manager.executeCommand(command('b'));
    manager.undo();
    manager.executeCommand(command('c'));
    await settle();

    expect(changes).toEqual([
      [['a'], []],
      [['a'], ['b']],
      [['a', 'c'], []],
    ]);
  });

  it('undoes a chained pair together', async () => {
    manager.executeCommand(command('before'));
    manager.executeCommand(command('a'), true);
    manager.executeCommand(command('b'));
    await settle();
    log.length = 0;

    manager.undo();
    await settle();

    expect(log).toEqual(['undo b', 'undo a']);
    expect(names(manager.undoStack())).toEqual(['before']);
  });

  it('undoes a group of three and leaves the edits around it', async () => {
    await executeGroupBetweenEdits();

    manager.undo();
    await settle();
    expect(log).toEqual(['undo after']);

    manager.undo();
    await settle();
    expect(log).toEqual(['undo after', 'undo c', 'undo b', 'undo a']);
    expect(names(manager.undoStack())).toEqual(['before']);
    expect(names(manager.redoStack())).toEqual(['after', 'c', 'b', 'a']);
  });

  it('redoes a group of three and leaves the edit undone before it', async () => {
    await executeGroupBetweenEdits();
    manager.undo();
    await settle();
    manager.undo();
    await settle();
    log.length = 0;

    manager.redo();
    await settle();
    expect(log).toEqual(['redo a', 'redo b', 'redo c']);
    expect(names(manager.undoStack())).toEqual(['before', 'a', 'b', 'c']);
    expect(names(manager.redoStack())).toEqual(['after']);

    manager.redo();
    await settle();
    expect(log).toEqual(['redo a', 'redo b', 'redo c', 'redo after']);
  });

  it('finishes undoing a group before it runs the next request', async () => {
    await executeGroupBetweenEdits();
    manager.undo();
    await settle();
    log.length = 0;

    manager.undo();
    manager.redo();
    await settle();

    expect(log).toEqual(['undo c', 'undo b', 'undo a', 'redo a', 'redo b', 'redo c']);
    expect(names(manager.undoStack())).toEqual(['before', 'a', 'b', 'c']);
    expect(names(manager.redoStack())).toEqual(['after']);
  });
});
