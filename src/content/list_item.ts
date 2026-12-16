// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview One item of a list: a leaf node of text that leaves room for its
 * bullet. A List holds list items; in the JSON model they are nodes with
 * `nodeType: 'list-item'`.
 */
import {LeafNode} from './leaf_node.ts';
import {NodeType} from './node_type.ts';
import {createElement} from '../utils/dom.ts';
import type {Content} from './content.ts';
import type {NodeOffsetInfo} from '../range/node_offset_info.ts';

/**
 * The width a bullet takes before an item's text, in pixels. styles/content.css indents list items by as much.
 * @todo Take it from the list's styles once lists have styles.
 */
const DEFAULT_BULLET_WIDTH_PIXELS = 30;

/**
 * A list item.
 */
export class ListItem extends LeafNode {
  /** CSS class of a list item's element. */
  static override readonly CSS_CLASS = 'itulau-list-item';

  /** The bullet's width in pixels. */
  private readonly bulletWidth: number;

  /**
   * @param content The item's text.
   */
  constructor(content: Content) {
    super(content);

    this.bulletWidth = DEFAULT_BULLET_WIDTH_PIXELS;
  }

  override createDom(): void {
    super.createDom();
  }

  /**
   * The width the text has, less the room for the bullet.
   */
  override getWidth(): number {
    return super.getWidth() - this.bulletWidth;
  }

  override getCssClass(): string {
    return ListItem.CSS_CLASS;
  }

  override getNodeType(): typeof NodeType.LIST_ITEM {
    return NodeType.LIST_ITEM;
  }

  /**
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end; the end of the item by default.
   * @return The text in the range as an `<li>` element with the item's styles.
   */
  override getOuterHtml(startOffset: number, endOffset = this.getLength()): string {
    const element = createElement('li');
    const contentRange = this.getContent().getContentAt(startOffset, endOffset);
    element.innerHTML = contentRange.toHtmlString();
    this.setNodeStyles(element);
    return element.outerHTML;
  }

  /**
   * Splits the item at an offset: this item keeps the text before it.
   * @return A new list item with the text after the offset, to go below this one.
   */
  override split(nodeOffsetInfo: NodeOffsetInfo): ListItem {
    return new ListItem(this.cut(nodeOffsetInfo.getNodeOffset()));
  }
}
