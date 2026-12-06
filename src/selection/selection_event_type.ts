// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The event types a Selection dispatches.
 */

export const SelectionEventType = {
  /** Occurs when the selection range changes. */
  SELECTION_CHANGED: 'selectionchanged',
} as const;

export type SelectionEventType = typeof SelectionEventType[keyof typeof SelectionEventType];
