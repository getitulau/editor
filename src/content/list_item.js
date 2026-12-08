// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview One item of a list: a leaf node of text that leaves room for its
 * bullet. A List holds list items; in the JSON model they are nodes with
 * `nodeType: 'list-item'`.
 */
import {LeafNode} from './leaf_node.js';
import {NodeType} from './node_type.ts';
import {createElement} from '../utils/dom.ts';
/** @import {Content} from './content.js' */
/** @import {Node} from './node.js' */
/** @import {NodeOffsetInfo} from '../range/node_offset_info.js' */

/**
 * The width a bullet takes before an item's text, in pixels. styles/content.css indents list items by as much.
 * @todo Take it from the list's styles once lists have styles.
 */
const DEFAULT_BULLET_WIDTH_PIXELS = 30;

/**
 * A list item.
 * @extends {LeafNode}
 */
export class ListItem extends LeafNode {
  /**
   * @param {!Content} content The item's text.
   */
  constructor(content) {
    super(content);

    /**
     * The bullet's width in pixels.
     * @const {number}
     * @private
     */
    this.bulletWidth_ = DEFAULT_BULLET_WIDTH_PIXELS;
  }

  /** @override */
  createDom() {
    super.createDom();
  }

  /**
   * The width the text has, less the room for the bullet.
   * @return {number}
   * @override
   */
  getWidth() {
    return super.getWidth() - this.bulletWidth_;
  }

  /** @override */
  getCssClass() {
    return ListItem.CSS_CLASS;
  }

  /** @override */
  getNodeType() {
    return NodeType.LIST_ITEM;
  }

  /**
   * @param {number} startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the item by default.
   * @return {string} The text in the range as an `<li>` element with the item's styles.
   * @override
   */
  getOuterHtml(startOffset, opt_endOffset = this.getLength()) {
    const element = createElement('li');
    const contentRange = this.getContent().getContentAt(startOffset, opt_endOffset);
    element.innerHTML = contentRange.toHtmlString();
    this.setNodeStyles_(element);
    return element.outerHTML;
  }

  /**
   * Splits the item at an offset: this item keeps the text before it.
   * @param {!NodeOffsetInfo} nodeOffsetInfo
   * @return {!Node} A new list item with the text after the offset, to go below this one.
   * @override
   */
  split(nodeOffsetInfo) {
    return new ListItem(this.cut(nodeOffsetInfo.getNodeOffset()));
  }
}

/**
 * CSS class of a list item's element.
 * @type {string}
 * @override
 */
ListItem.CSS_CLASS = 'itulau-list-item';
