// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Types of the events document nodes dispatch.
 */

/**
 * Events dispatched by document nodes.
 */
export const NodeEventType = {
  /** A node's content is ready to render, or to render again. */
  RENDERING_READY: 'renderingready',

  /**
   * Occurs when code is about to read the geometry of a node: a long document keeps only
   * the nodes near the view in the DOM, and lays out changes once they are done.
   */
  ATTACH_REQUEST: 'attachrequest',

  /**
   * A branch node gained or lost a child node, so its lines changed without any of its leaf nodes
   * rendering again.
   */
  CHILDREN_CHANGE: 'childrenchange',
} as const;

export type NodeEventType = typeof NodeEventType[keyof typeof NodeEventType];
