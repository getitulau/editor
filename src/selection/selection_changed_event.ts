// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Listen for SelectionEventType.SELECTION_CHANGED to find out which selection changed
 * and where the change came from.
 */
import {SelectionEventType} from './selection_event_type.ts';
import {Event} from '../events/event.ts';
import type {Selection} from './selection.ts';

/**
 * Where a selection change came from. KEYBOARD covers every range set through
 * Selection#setAndUpdateSelection: by keys, commands, and the press that starts a mouse selection. MOUSE
 * is a mouse selection that has just ended.
 */
export const SelectionSource = {
  KEYBOARD: 0,
  MOUSE: 1
} as const;

export type SelectionSource = typeof SelectionSource[keyof typeof SelectionSource];

/**
 * Dispatched by a Selection after its range changes.
 */
export class SelectionChangedEvent extends Event {
  private readonly selection: Selection;
  private readonly source: SelectionSource;

  /**
   * @param target The selection that changed.
   * @param source Where the change came from.
   */
  constructor(target: Selection, source: SelectionSource) {
    super(SelectionEventType.SELECTION_CHANGED, target);

    this.selection = target;
    this.source = source;
  }

  /**
   * @return The selection that changed.
   */
  getSelection(): Selection {
    return this.selection;
  }

  /**
   * @return Where the change came from.
   */
  getSource(): SelectionSource {
    return this.source;
  }
}
