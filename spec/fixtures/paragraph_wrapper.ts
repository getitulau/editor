// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Paragraph for specs that render nodes without a document. It renders its content when the
 * content is ready, as the document column would, and measures its own width, as there are no document
 * settings to take the width from.
 */
import {Paragraph} from '../../src/content/paragraph.ts';
import {NodeEventType} from '../../src/content/node_event_type.ts';
import {getSize} from '../../src/utils/style.ts';

export class ParagraphWrapper extends Paragraph {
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

  /** Render without a document column. */
  private renderContentOnReady(): void {
    this.renderContent();
  }
}
