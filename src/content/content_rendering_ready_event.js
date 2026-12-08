// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The event a leaf node dispatches (NodeEventType.RENDERING_READY)
 * once its content has been arranged into lines and is ready to render.
 */
import {NodeEventType} from './node_event_type.ts';
import {Event} from '../events/event.ts';
/** @import {Node} from './node.js' */

/**
 * A node's content is ready to render.
 */
export class ContentRenderingReadyEvent extends Event {
  /**
   * @param {!Node} target The node whose content is ready.
   * @param {number=} opt_startLineIndex The first line to render again.
   */
  constructor(target, opt_startLineIndex = 0) {
    super(NodeEventType.RENDERING_READY, target);

    /**
     * @const {number}
     * @private
     */
    this.startLineIndex_ = opt_startLineIndex;
  }

  /**
   * @return {number} The first line to render again.
   */
  getStartLineIndex() {
    return this.startLineIndex_;
  }
}
