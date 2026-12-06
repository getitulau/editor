// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The event types the typing handler dispatches.
 */

export const TypingEventType = {
  INSERT_TEXT: 'insertText',
  UPDATE_IME: 'updateIme',
} as const;

export type TypingEventType = typeof TypingEventType[keyof typeof TypingEventType];
