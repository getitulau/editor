// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A paragraph: a leaf node of formatted text, the most common node
 * in a document. Create one with `new Paragraph(content)` or from its JSON model
 * (`nodeType: 'paragraph'`).
 */
import {LeafNode} from './leaf_node.ts';
import {NodeType} from './node_type.ts';
import {setCopiedMargins} from '../style/node/indent_node_style.ts';
import {createElement} from '../utils/dom.ts';
import type {Content} from './content.ts';
import type {NodeOffsetInfo} from '../range/node_offset_info.ts';

/**
 * A paragraph of formatted text.
 */
export class Paragraph extends LeafNode {
  /** CSS class of a paragraph's element. */
  static override readonly CSS_CLASS = 'itulau-paragraph';

  /**
   * @param content The paragraph's text.
   */
  constructor(content: Content) {
    super(content);
  }

  override getCssClass(): string {
    return Paragraph.CSS_CLASS;
  }

  override getNodeType(): typeof NodeType.PARAGRAPH {
    return NodeType.PARAGRAPH;
  }

  /**
   * Splits the paragraph at an offset: this paragraph keeps the text before it.
   * @return A new paragraph with the text after the offset, to go below this one.
   */
  override split(nodeOffsetInfo: NodeOffsetInfo): Paragraph {
    return new Paragraph(this.cut(nodeOffsetInfo.getNodeOffset()));
  }

  /**
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end; the end of the paragraph by default.
   * @return The text in the range as a `<p>` element with the paragraph's styles.
   */
  override getOuterHtml(startOffset: number, endOffset = this.getLength()): string {
    const element = createElement('p');
    const contentRange = this.getContent().getContentAt(startOffset, endOffset);
    element.innerHTML = contentRange.toHtmlString();
    this.setNodeStyles(element);
    setCopiedMargins(element, this.getContent().getNodeStyles().indent ?? 0);
    return element.outerHTML;
  }
}
