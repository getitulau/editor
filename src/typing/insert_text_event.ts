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
 */
export class InsertTextEvent extends BrowserEvent {
  declare readonly type: TypingEventType;

  /** The typed text, without variation selectors. */
  readonly text: string;

  /**
   * @param text The typed text.
   * @param browserEvent The browser event.
   */
  constructor(text: string, browserEvent: globalThis.Event | null = null) {
    super(browserEvent);

    this.type = TypingEventType.INSERT_TEXT;
    this.text = clearVariationSelectors(text);
  }
}
