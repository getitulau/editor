// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview IME composition phases, from the composition events of the typing handler's input
 * element.
 */

export const ImeEventType = {
  /** compositionstart: the IME started composing text. */
  START: 'startIme',
  /** compositionupdate: the composed text changed. */
  UPDATE: 'updateIme',
  /** compositionend: the text was committed or the composition cancelled. */
  END: 'endIme',
} as const;

export type ImeEventType = typeof ImeEventType[keyof typeof ImeEventType];
