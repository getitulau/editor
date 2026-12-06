// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The event types RuntimeTextStylesConfiguration dispatches.
 */

export const RuntimeTextStylesConfigurationEventType = {
  /** The font of the selection was set. */
  FONT_CONFIGURATION_CHANGE: 'runtime_text_configuration_changed',
  /** A node style of the selection was set. */
  NODE_STYLE_CONFIGURATION_CHANGE: 'runtime_node_style_configuration_changed',
  /** The selection changed, and with it the styles read from it. */
  SELECTION_CHANGE: 'runtime_selection_changed',
  /** A text style of the selection was set or cleared. */
  TEXT_STYLE_CONFIGURATION_CHANGE: 'runtime_text_style_configuration_changed',
} as const;

export type RuntimeTextStylesConfigurationEventType =
    typeof RuntimeTextStylesConfigurationEventType[keyof typeof RuntimeTextStylesConfigurationEventType];
