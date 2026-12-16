// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The event a leaf node dispatches (NodeEventType.RENDERING_READY)
 * once its content has been arranged into lines and is ready to render.
 */
import {NodeEventType} from './node_event_type.ts';
import {Event} from '../events/event.ts';
import type {Node} from './node.js';

/**
 * A node's content is ready to render.
 */
export class ContentRenderingReadyEvent extends Event {
  private readonly startLineIndex: number;

  /**
   * @param target The node whose content is ready.
   * @param startLineIndex The first line to render again.
   */
  constructor(target: Node, startLineIndex = 0) {
    super(NodeEventType.RENDERING_READY, target);

    this.startLineIndex = startLineIndex;
  }

  /**
   * @return The first line to render again.
   */
  getStartLineIndex(): number {
    return this.startLineIndex;
  }
}
