// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Changes the page settings as one edit, preserving the two ends of the selection across reflow.
 */
import {Command} from './command.ts';
import {PAGE_SETTINGS_CHANGED} from '../document/document_settings.ts';
import {Range} from '../range/range.ts';
import {SimpleRange} from '../range/simple_range.ts';
import {SelectionScroll} from '../selection/selection_scroll.ts';
import type {Document} from '../document/document.ts';
import type {DocumentSettings} from '../document/document_settings.ts';
import type {DocumentSettingsModel} from '../typedefs.ts';

export class PageSettingsCommand extends Command {
  private readonly changes: Partial<DocumentSettingsModel>;
  private before!: DocumentSettings;
  private after: DocumentSettings | null = null;
  private range!: SimpleRange;

  /** Keep the supplied values until the commands ahead of this change have run. */
  constructor(changes: Partial<DocumentSettingsModel>) {
    super();
    this.changes = structuredClone(changes);
  }

  /** An unchanged request succeeds without entering the undo history. */
  get accepted(): boolean {
    return this.after !== null;
  }

  /** Apply all sides together without announcing a selection change or resetting the next letter's style. */
  override execute(document: Document): boolean {
    this.before = document.getDocumentSettings();
    this.after = this.before.withChanges(this.changes);
    if (!this.after || this.before === this.after) {
      return false;
    }
    const selection = document.getSelection();
    const range = selection.getSelectionRange()!;
    this.range = SimpleRange.fromRange(document, range);
    const scroll = selection.isInView(range) ? SelectionScroll.RESTORE : false;
    document.applyPageSettings(this.after);
    selection.refreshSelectionRange(false, scroll);
    selection.getCaret().updateCaretPositionFromRangeOffset(selection.getSelectionRange()!.getEndRangeOffset());
    document.dispatchEvent(PAGE_SETTINGS_CHANGED);
    return true;
  }

  /** Restore the sheet and selection from before the change. */
  override undo(document: Document): void {
    this.restore(document, this.before);
  }

  /** Reapply the same settings and selection. */
  override redo(document: Document): void {
    this.restore(document, this.after!);
  }

  /** The reader may have scrolled away from the saved selection before undoing the change. */
  private restore(document: Document, settings: DocumentSettings): void {
    const selection = document.getSelection();
    const scroll = selection.isInView(this.savedRange(document)) ? SelectionScroll.RESTORE : false;
    document.applyPageSettings(settings);
    selection.setAndUpdateSelection(this.savedRange(document), scroll);
    document.dispatchEvent(PAGE_SETTINGS_CHANGED);
  }

  /** Other edits can replace the nodes, so find both ends by their saved indexes and offsets. */
  private savedRange(document: Document): Range {
    const {startNodeIndex, endNodeIndex, startNodeOffset, endNodeOffset} = this.range;
    const start = document.getNodeAt(startNodeIndex)!.getRangeOffsetForOffset(startNodeOffset)!;
    const end = document.getNodeAt(endNodeIndex)!.getRangeOffsetForOffset(endNodeOffset)!;
    return new Range(start, end);
  }
}
