// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The event the typing handler dispatches while an input method composes text: the composed
 * text, styled as composition, and the document range it replaces.
 */
import {Content} from '../content/content.ts';
import {InsertTextEvent} from './insert_text_event.ts';
import {TypingEventType} from './typing_event_type.ts';
import type {ImeEventType} from './ime_event_type.ts';
import type {SimpleRange} from '../range/simple_range.ts';

export class ImeEvent extends InsertTextEvent {
  override readonly type = TypingEventType.UPDATE_IME;
  readonly rangeToReplace: SimpleRange;
  readonly content: Content | null;
  readonly imeEventType: ImeEventType;

  /** Pairs composed text or styled content with the document range it replaces in this composition phase. */
  constructor(textOrContent: string | Content, rangeToReplace: SimpleRange, imeEventType: ImeEventType,
      browserEvent?: globalThis.Event | null) {
    super(textOrContent instanceof Content ? textOrContent.getText() : textOrContent, browserEvent);
    this.rangeToReplace = rangeToReplace;
    this.content = textOrContent instanceof Content ? textOrContent : null;
    this.imeEventType = imeEventType;
  }
}
