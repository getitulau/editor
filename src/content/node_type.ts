// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Types of document nodes. The values are the `nodeType` field of
 * nodes in the JSON document model.
 */

/**
 * Node types.
 */
export const NodeType = {
  PARAGRAPH: 'paragraph',
  LIST: 'list',
  LIST_ITEM: 'list-item',
} as const;

export type NodeType = typeof NodeType[keyof typeof NodeType];
