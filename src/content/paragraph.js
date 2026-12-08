// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A paragraph: a leaf node of formatted text, the most common node
 * in a document. Create one with `new Paragraph(content)` or from its JSON model
 * (`nodeType: 'paragraph'`).
 */
import {LeafNode} from './leaf_node.js';
import {NodeType} from './node_type.ts';
import {createElement} from '../utils/dom.ts';
/** @import {Content} from './content.js' */
/** @import {NodeOffsetInfo} from '../range/node_offset_info.js' */
/** @import {Node} from './node.js' */

/**
 * A paragraph of formatted text.
 * @extends {LeafNode}
 */
export class Paragraph extends LeafNode {
  /**
   * @param {!Content} content The paragraph's text.
   */
  constructor(content) {
    super(content);
  }

  /** @override */
  getCssClass() {
    return Paragraph.CSS_CLASS;
  }

  /** @override */
  getNodeType() {
    return NodeType.PARAGRAPH;
  }

  /**
   * Splits the paragraph at an offset: this paragraph keeps the text before it.
   * @param {!NodeOffsetInfo} nodeOffsetInfo
   * @return {!Node} A new paragraph with the text after the offset, to go below this one.
   * @override
   */
  split(nodeOffsetInfo) {
    return new Paragraph(this.cut(nodeOffsetInfo.getNodeOffset()));
  }

  /**
   * @param {number} startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the paragraph by default.
   * @return {string} The text in the range as a `<p>` element with the paragraph's styles.
   * @override
   */
  getOuterHtml(startOffset, opt_endOffset = this.getLength()) {
    const element = createElement('p');
    const contentRange = this.getContent().getContentAt(startOffset, opt_endOffset);
    element.innerHTML = contentRange.toHtmlString();
    this.setNodeStyles_(element);
    return element.outerHTML;
  }
}

/**
 * CSS class of a paragraph's element.
 * @type {string}
 * @override
 */
Paragraph.CSS_CLASS = 'itulau-paragraph';
