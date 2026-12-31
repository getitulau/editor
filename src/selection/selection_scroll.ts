// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview How setting a selection scrolls the document, for Selection#setAndUpdateSelection.
 * Passing `true` instead keeps the end of the selection, where the caret is, in view.
 */

export const SelectionScroll = {
  /** Show the whole caret immediately after typing, without moving a view that already contains it. */
  TYPING: 'typing',
  /**
   * For a selection a command puts back, as undo does: the view stays while some of the
   * selection is in it, and goes to the start of the selection otherwise.
   */
  RESTORE: 'restore',
} as const;

export type SelectionScroll = typeof SelectionScroll[keyof typeof SelectionScroll];
