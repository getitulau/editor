// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview One item of a list: a leaf node of text that leaves room for its
 * bullet. A List holds list items; in the JSON model they are nodes with
 * `nodeType: 'list-item'`.
 */
import {BranchNode} from './branch_node.ts';
import {LeafNode} from './leaf_node.ts';
import {NodeType} from './node_type.ts';
import {setCopiedMargins} from '../style/node/indent_node_style.ts';
import {createElement} from '../utils/dom.ts';
import {setStyle} from '../utils/style.ts';
import type {NodeOffsetInfo} from '../range/node_offset_info.ts';

/** Space before the text for the list marker. */
const BULLET_WIDTH = 30;

/**
 * A list item.
 */
export class ListItem extends LeafNode {
  /** CSS class of a list item's element. */
  static override readonly CSS_CLASS = 'itulau-list-item';

  /**
   * The width the text has, less the room for the bullet.
   */
  override getWidth(): number {
    return super.getWidth() - BULLET_WIDTH;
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
    setCopiedMargins(element);
    return element.outerHTML;
  }

  /**
   * Splits the item at an offset: this item keeps the text before it.
   * @return A new list item with the text after the offset, to go below this one.
   */
  override split(nodeOffsetInfo: NodeOffsetInfo): ListItem {
    return new ListItem(this.cut(nodeOffsetInfo.getNodeOffset()));
  }

  /** Indents the item from its reading side, including the space taken by enclosing lists. */
  protected override setNodeStyles(target?: Element): void {
    super.setNodeStyles(target);
    if (!target) {
      let indent = BULLET_WIDTH;
      let parent = this.getParent();
      while (parent instanceof BranchNode) {
        indent += parent.getBranchNodeStyles().indent ?? 0;
        parent = parent.getParent();
      }
      setStyle(this.getElementStrict(), {marginInlineStart: indent + 'px'});
    }
  }
}
