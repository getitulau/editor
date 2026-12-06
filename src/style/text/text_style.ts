// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Names of the text styles: styles set on ranges of text. Each name is a key in a content's styles
 * model and in env['textStyles'], which holds its implementation.
 */

export const TextStyle = {
  BACKGROUND_COLOR: 'backgroundColor',
  COLOR: 'color',
  FONT: 'font',
  IME: 'ime',
  STRIKETHROUGH: 'strikethrough',
  SUBSCRIPT: 'subscript',
  SUPERSCRIPT: 'superscript',
  UNDERLINE: 'underline',
} as const;

export type TextStyle = typeof TextStyle[keyof typeof TextStyle];
