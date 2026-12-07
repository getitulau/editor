// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The event the typing handler dispatches while an input method composes text: the composed
 * text, styled as composition, and the document range it replaces.
 */
import {Content} from '../content/content.js';
import {InsertTextEvent} from './insert_text_event.ts';
import {TypingEventType} from './typing_event_type.ts';
/** @import {ImeEventType} from './ime_event_type.ts' */
/** @import {SimpleRange} from '../range/simple_range.ts' */

/**
 * Dispatched as TypingEventType.UPDATE_IME.
 * @extends {InsertTextEvent}
 */
export class ImeEvent extends InsertTextEvent {
  /**
   * @param {string|!Content} textOrContent The composed text, or content that carries its styles.
   * @param {!SimpleRange} rangeToReplace The document range the composed text replaces.
   * @param {!ImeEventType} imeEventType The composition phase.
   * @param {?Event=} opt_e The browser event.
   */
  constructor(textOrContent, rangeToReplace, imeEventType, opt_e) {
    super(textOrContent instanceof Content ?  textOrContent.getText() : textOrContent, opt_e);

    /**
     * @type {!TypingEventType}
     * @readonly
     */
    this.type = TypingEventType.UPDATE_IME;

    /**
     * @const {!SimpleRange}
     */
    this.rangeToReplace = rangeToReplace;

    /**
     * The composed text with its styles, when given as content.
     * @type {?Content}
     */
    this.content = textOrContent instanceof Content ?  textOrContent : null;

    /**
     * @type {!ImeEventType}
     */
    this.imeEventType = imeEventType;
  }
}
