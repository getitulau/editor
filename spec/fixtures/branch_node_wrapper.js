// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview BranchNode for specs that render nodes without a document. It renders its content when the
 * content is ready, as the document column would, and measures its own width, as there are no document
 * settings to take the width from.
 */
import {BranchNode} from '../../src/content/branch_node.js';
import {NodeEventType} from '../../src/content/node_event_type.js';
import {getSize} from '../../src/utils/style.js';


export class BranchNodeWrapper extends BranchNode {
  /** @override */
  enterDocument() {
    this.listen(NodeEventType.RENDERING_READY, this.renderingReadyEventHandler_, false, this);
    super.enterDocument();
  }

  /** @override */
  exitDocument() {
    this.unlisten(NodeEventType.RENDERING_READY, this.renderingReadyEventHandler_, false, this);
    super.exitDocument();
  }

  /**
   * Renders the content once it is ready.
   * @private
   */
  renderingReadyEventHandler_() {
    this.renderContent();
  }

  /**
   * @return {number} Width of the element as rendered, in pixels.
   * @override
   */
  getWidth() {
    return getSize(this.getElement()).width;
  }
}
