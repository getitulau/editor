// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview BranchNode for specs that render nodes without a document. It renders its content when the
 * content is ready, as the document column would, and measures its own width, as there are no document
 * settings to take the width from.
 */
import {BranchNode} from '../../src/content/branch_node.ts';
import {NodeEventType} from '../../src/content/node_event_type.ts';
import {getSize} from '../../src/utils/style.ts';

export class BranchNodeWrapper extends BranchNode {
  /** Starts rendering as soon as the content is ready. */
  override enterDocument(): void {
    this.listen(NodeEventType.RENDERING_READY, this.renderContentOnReady, false, this);
    super.enterDocument();
  }

  /** Stops listening while the node is detached. */
  override exitDocument(): void {
    this.unlisten(NodeEventType.RENDERING_READY, this.renderContentOnReady, false, this);
    super.exitDocument();
  }

  /** Measures the rendered element in pixels. */
  override getWidth(): number {
    return getSize(this.getElement()!).width;
  }

  /** The standalone branch has no indentation. */
  override increaseIndent(): boolean {
    return false;
  }

  /** The standalone branch has no indentation. */
  override decreaseIndent(): boolean {
    return false;
  }

  /** Removing text requires a concrete branch with an editing policy. */
  override removeAt(): never {
    throw new Error('Cannot edit a standalone branch');
  }

  /** Render without a document column. */
  private renderContentOnReady(): void {
    this.renderContent();
  }
}
