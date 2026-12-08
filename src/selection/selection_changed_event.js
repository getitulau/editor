// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The event a Selection dispatches when its range changes, and where the change came from.
 * Listen for SelectionEventType.SELECTION_CHANGED on the selection to read the new range.
 */
import {SelectionEventType} from './selection_event_type.ts';
import {Event} from '../events/event.ts';
/** @import {Range} from '../range/range.js' */
/** @import {Selection} from './selection.js' */

/**
 * Where a selection change came from. KEYBOARD covers every range set through
 * Selection#setAndUpdateSelection: by keys, commands, and the press that starts a mouse selection. MOUSE
 * is a mouse selection that has just ended.
 * @enum {number}
 */
export const SelectionSource = {
  KEYBOARD: 0,
  MOUSE: 1
};

/**
 * Dispatched by a Selection after its range changes.
 * @extends {Event}
 */
export class SelectionChangedEvent extends Event {
  /**
   * @param {!Selection} target The selection that changed.
   * @param {!Range} selectionRange The new range.
   * @param {!SelectionSource} source Where the change came from.
   */
  constructor(target, selectionRange, source) {
    super(SelectionEventType.SELECTION_CHANGED, target);

    /**
     * @type {!Selection}
     * @private
     */
    this.selection_ = target;

    /**
     * @const {!Range}
     * @private
     */
    this.selectionRange_ = selectionRange;

    /**
     * @const {!SelectionSource}
     * @private
     */
    this.source_ = source;
  }

  /**
   * @return {!Range} The new range.
   */
  getSelectionRange() {
    return this.selectionRange_;
  }

  /**
   * @return {!Selection} The selection that changed.
   */
  getSelection() {
    return this.selection_;
  }

  /**
   * @return {!SelectionSource} Where the change came from.
   */
  getSource() {
    return this.source_;
  }
}
