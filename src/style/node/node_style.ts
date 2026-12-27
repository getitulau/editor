// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Names of the node styles: styles set on a whole node rather than on a range of text. Each name is a key
 * in a node's styles model and in env['nodeStyles'], which holds its implementation.
 */

export const NodeStyle = {
  TEXT_ALIGN: 'textAlign',
  DIRECTION: 'direction',
  INDENT: 'indent',
  WIDTH: 'width',
} as const;

export type NodeStyle = typeof NodeStyle[keyof typeof NodeStyle];
