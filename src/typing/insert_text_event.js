// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The event the typing handler dispatches with text typed into its input, for the editor to
 * insert at the selection.
 */
import {TypingEventType} from './typing_event_type.ts';
import {clearVariationSelectors} from '../i18n/uchar.ts';
import {BrowserEvent} from '../events/browser_event.ts';

/**
 * Dispatched as TypingEventType.INSERT_TEXT.
 * @extends {BrowserEvent}
 */
export class InsertTextEvent extends BrowserEvent {
  /**
   * @param {string} text The typed text.
   * @param {?Event=} opt_e The browser event.
   */
  constructor(text, opt_e) {
    super(opt_e);

    /**
     * @type {!TypingEventType}
     * @readonly
     */
    this.type = TypingEventType.INSERT_TEXT;

    /**
     * The typed text, without variation selectors.
     * @const {string}
     */
    this.text = clearVariationSelectors(text);
  }
}
