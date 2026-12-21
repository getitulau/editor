// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A list: a branch node of list items and nested lists. A nested
 * list is one indent level deeper; indent and outdent move items between levels.
 * In the JSON model it is a node with `nodeType: 'list'` and child nodes.
 */
import {APPLICABLE_AREA} from '../style/node/base_node_style.ts';
import {BranchNode} from './branch_node.ts';
import {Content} from './content.ts';
import {DEFAULT_INDENT_STEP} from '../style/node/indent_node_style.ts';
import {LeafNode} from './leaf_node.ts';
import {ListItem} from './list_item.ts';
import {NodeStyle} from '../style/node/node_style.ts';
import {NodeType} from './node_type.ts';
import {Paragraph} from './paragraph.ts';
import {env} from '../env.ts';
import {unsafeClone} from '../utils/object.ts';
import {NumberRange} from '../utils/math.ts';
import {createElement} from '../utils/dom.ts';
import type {BranchNodeModel, NodeStylesModel} from '../typedefs.ts';
import type {Component} from '../ui/component.ts';
import type {NodeOffsetInfo} from '../range/node_offset_info.ts';
import type {Node} from './node.ts';
import type {Range} from '../range/range.ts';
import type {RangeOffset} from '../range/range_offset.ts';

/**
 * A list of items and nested lists.
 */
export class List extends BranchNode {
  /** CSS class of a list's element. */
  static override readonly CSS_CLASS = 'itulau-list';

  /** A list contains list items and nested lists. */
  declare getChildNodeAt: (index: number) => List | ListItem | null;

  /**
   * @param items The list's items and nested lists.
   * @param nodeStyles The list's own styles, such as its indent.
   */
  constructor(items?: Array<List | ListItem>, nodeStyles?: Partial<NodeStylesModel> | null) {
    super(items, nodeStyles);
  }

  override getCssClass(): string {
    return List.CSS_CLASS;
  }

  override getNodeType(): typeof NodeType.LIST {
    return NodeType.LIST;
  }

  /**
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end; the end of the list by default.
   * @return A `<ul>` with the list's styles. It includes empty items within the range and empty
   *    parts of items at either end.
   */
  override getOuterHtml(startOffset: number, endOffset = this.getLength()): string {
    const element = createElement('ul');
    const htmlList: string[] = [];

    this.forEachChildInOffset((child, start, end) => {
      htmlList.push(child.getOuterHtml(start, end));
    }, true, startOffset, endOffset);

    element.innerHTML = htmlList.join('');
    this.applyNodeStyles(element);
    return element.outerHTML;
  }

  /**
   * @return Whether the list holds a single item, directly or through nested lists of one.
   */
  override isSingleChildNode(): boolean {
    if (this.getChildCount() !== 1) {
      return false;
    }

    const firstNode = this.getChildNodeAt(0)!;
    return firstNode instanceof LeafNode ? true : firstNode.isSingleChildNode();
  }

  /**
   * Splits the item at an offset into two items, as Enter does in a list.
   * @return The offset at the start of the new item.
   */
  override newLine(nodeOffsetInfo: NodeOffsetInfo): RangeOffset | null {
    const activeItem = nodeOffsetInfo.getNode();
    const parentList = activeItem.getParent() as List;
    const activeItemIndex = parentList.indexOfChild(activeItem);
    const contentToMove = activeItem.split(nodeOffsetInfo);
    parentList.addChildAt(contentToMove, activeItemIndex + 1, true);

    return this.getRangeOffsetForOffset(nodeOffsetInfo.getRootNodeOffset() + 1);
  }

  /**
   * Removes a range across items. Items wholly in the range go, and the items where it starts and ends
   * are joined. A list left with no items keeps one empty item.
   * @param startOffset The zero-based offset at which to begin removing.
   * @param endOffset The zero-based offset before which to end removing.
   * @param currentSelectionRange The document's current selection.
   */
  override removeAt(startOffset: number, endOffset = this.getLength(), currentSelectionRange?: Range | null): void {
    const nodesToRemove: Array<List | ListItem> = [];
    let loopStartOffset = 0;
    let childCount = this.getChildCount();
    let contentRange = new NumberRange(startOffset, endOffset);
    let startNode = this.getRangeOffsetForOffset(startOffset, true)?.getNode();
    let endNode = this.getRangeOffsetForOffset(endOffset, true)?.getNode();

    for (let i = 0; i < childCount && (loopStartOffset < endOffset || loopStartOffset === 0); i++) {
      if (i > 0) {
        loopStartOffset++;
      }

      const child = this.getChildNodeAt(i)!;
      const childLength = child.getLength();
      const loopEndOffset = loopStartOffset + childLength;
      const loopRange = new NumberRange(loopStartOffset, loopEndOffset);
      const intersection = NumberRange.intersection(contentRange, loopRange);

      if (intersection != null) {
        const start = intersection.start - loopStartOffset;
        const end = intersection.end - loopStartOffset;

        if (start === 0 && end === child.getLength()) {
          // A selection within this one item clears its text but keeps the item.
          if (child instanceof ListItem &&
              currentSelectionRange?.getStartRangeOffset().getNode() === child &&
              currentSelectionRange?.getEndRangeOffset().getNode() === child) {
            child.removeAt(start, end);
          } else {
            nodesToRemove.push(child);
          }
        } else {
          child.removeAt(start, end, currentSelectionRange);
        }
      }

      loopStartOffset = loopEndOffset;
    }

    for (let child of nodesToRemove) {
      this.removeChild(child, true);
    }

    // Join the items where the range started and ended.
    if (startNode !== endNode && startNode?.isInDocument() && endNode?.isInDocument()) {
      const endNodeParent = endNode.getParent()!;
      startNode.appendText(endNode.getContent());
      endNodeParent.removeChild(endNode, true);
      List.removeParentEmptyList(endNodeParent);
    }

    if (this.getChildCount() === 0) {
      const content = nodesToRemove[0].getContent();
      this.addChild(new ListItem(new Content('', {}, content.getNodeStyles(), content.getDefaultStyles())), true);
    }
  }

  /**
   * Indents the items in a range one level. Each item moves into a nested list, joining a nested list
   * next to it when there is one. It stops at an item that would get too narrow.
   * @return Whether any item moved.
   */
  override increaseIndent(startOffset = 0, endOffset = this.getLength()): boolean {
    const nodesToModify: Array<List | ListItem> = [];
    let loopStartOffset = 0;
    let childCount = this.getChildCount();
    let contentRange = new NumberRange(startOffset, endOffset);
    let result = false;
    let nodesNotModified = false;

    for (let i = 0; i < childCount && (loopStartOffset < endOffset || loopStartOffset === 0); i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i)!;
      let loopEndOffset = loopStartOffset + child.getLength();
      let loopRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(contentRange, loopRange);

      if (intersection != null) {
        const start = intersection.start - loopStartOffset;
        const end = intersection.end - loopStartOffset;

        if (child instanceof List) {
          result = child.increaseIndent(start, end) || result;
        } else {
          nodesToModify.push(child);
        }
      }

      loopStartOffset = loopEndOffset;
    }

    for (let item of nodesToModify) {
      let loopNode = item;
      while (!(loopNode instanceof ListItem)) {
        loopNode = loopNode.getChildNodeAt(0)!;
      }

      if (loopNode.getWidth() - DEFAULT_INDENT_STEP < DEFAULT_INDENT_STEP) {
        nodesNotModified = true;
        break;
      }

      const parentList = item.getParent() as List;
      const index = parentList.indexOfChild(item);
      const neighborAbove = parentList.getChildNodeAt(index - 1);
      const neighborBelow = parentList.getChildNodeAt(index + 1);
      const isNeighborAboveList = neighborAbove instanceof List;
      const isNeighborBelowList = neighborBelow instanceof List;

      parentList.removeChild(item, true);

      if (isNeighborAboveList && isNeighborBelowList) {
        neighborAbove.addChild(item, true);
        let neighborBelowChildCount = neighborBelow.getChildCount();
        while (neighborBelowChildCount-- > 0) {
          const item = neighborBelow.getChildNodeAt(0);
          neighborAbove.addChild(neighborBelow.removeChild(item, true), true);
        }
        parentList.removeChild(neighborBelow, true);

      } else if (isNeighborAboveList) {
        neighborAbove.addChild(item, true);
      } else if (isNeighborBelowList) {
        neighborBelow.addChildAt(item, 0, true);
      } else {
        // A new nested list copies this list's styles. With no indent, it takes the default one.
        const parentListNodeStyles = unsafeClone(this.getBranchNodeStyles());
        if (parentListNodeStyles?.indent === 0) {
          parentListNodeStyles.indent = env['nodeStyles'].indent.getDefaultConfiguration(
              APPLICABLE_AREA.BRANCH_NODE, this.getNodeType()) as number;
        }

        parentList.addChildAt(new List([item], parentListNodeStyles), index, true);
      }
    }

    return result || (nodesToModify.length > 0 && !nodesNotModified);
  }

  /**
   * Outdents the items in a range one level.
   * @return Whether any item moved or lost its indent.
   */
  override decreaseIndent(startOffset = 0, endOffset = this.getLength()): boolean {
    let result = false;
    let loopStartOffset = 0;
    let childCount = this.getChildCount();
    const contentRange = new NumberRange(startOffset, endOffset);
    const itemsToDecrease: ListItem[] = [];

    for (let i = 0; i < childCount && (loopStartOffset < endOffset || loopStartOffset === 0); i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i)!;
      let loopEndOffset = loopStartOffset + child.getLength();
      let loopRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(contentRange, loopRange);

      if (intersection != null) {
        const start = intersection.start - loopStartOffset;
        const end = intersection.end - loopStartOffset;

        if (child instanceof List) {
          result = child.decreaseIndent(start, end) || result;
          // Outdenting in a nested list adds items to this list: skip past them.
          const delta = this.getChildCount() - childCount;
          childCount = this.getChildCount();
          i += delta;
        } else {
          itemsToDecrease.push(child);
        }
      }
      loopStartOffset = loopEndOffset;
    }

    for (let item of itemsToDecrease) {
      result = this.decreaseItemIndent(item) || result;
    }

    return result;
  }

  /**
   * Moves an item out of its nested list to the level above. For an item of a top-level list, it
   * clears the list's indent instead.
   * @return Whether anything changed.
   */
  private decreaseItemIndent(item: ListItem): boolean {
    const parent = item.getParent() as List;
    const parentParent = parent.getParent();

    if (parentParent instanceof List) {
      const index = parent.indexOfChild(item);
      const parentIndex = parentParent.indexOfChild(parent);

      if (index === 0) {
        // At the top of its list, the item goes before the list.
        parentParent.addChildAt(parent.removeChild(item, true), parentIndex, true);
      } else if (index === parent.getChildCount() - 1) {
        // At the end, it goes after the list.
        parentParent.addChildAt(parent.removeChild(item, true), parentIndex + 1, true);
      } else {
        // In the middle, the list splits around it.
        const itemsToMove: Array<List | ListItem> = [];
        let child: Component | null;

        while (child = parent.getChildAt(index + 1)) {
          itemsToMove.push(parent.removeChild(child, true) as List | ListItem);
        }

        parentParent.addChildAt(parent.removeChild(item, true), parentIndex + 1, true);
        parentParent.addChildAt(
            new List(itemsToMove, unsafeClone(this.getBranchNodeStyles())), parentIndex + 2, true);
      }

      List.removeParentEmptyList(parent);
    } else { // An item of a top-level list: clear the list's indent.
      const nodeStyles = this.getBranchNodeStyles();

      if (nodeStyles.indent != null && nodeStyles.indent > 0) {
        this.setBranchNodeStyle(NodeStyle.INDENT, 0);
      } else {
        return false;
      }
    }

    return true;
  }

  /**
   * Splits the list at an offset: this list keeps the items before it.
   * @return A new list with the items after the offset. At offset 0, this list itself,
   *    removed from its parent.
   */
  override split(nodeOffsetInfo: NodeOffsetInfo): List {
    const offset = nodeOffsetInfo.getRootNodeOffset();

    if (offset === 0) {
      return this.getParent()!.removeChild(this, true) as List;
    }

    const nodesToInsert: Array<{child: Node, move: boolean}> = [];

    const nodes: Node[] = [];

    this.forEachChildInOffset((child, start, end) => {
      if (start === 0 && child.getLength() === end) {
        nodesToInsert.push({child, move: true});
      } else {
        const childToInsert = child.split(child.getRangeOffsetForOffset(start)!.getNodeOffsetInfo());
        nodesToInsert.push({child: childToInsert, move: false});
      }
    }, true, offset);

    for (let nodeInfo of nodesToInsert) {
      if (nodeInfo.move) {
        let parent = nodeInfo.child.getParent()!;
        parent.removeChild(nodeInfo.child, true);
      }
      nodes.push(nodeInfo.child);
    }

    return new List(nodes as Array<List | ListItem>, unsafeClone(this.getBranchNodeStyles()));
  }

  /**
   * Appends the content to the list's last item.
   * @param content The content to append.
   */
  override appendText(content: Content): void {
    this.insertContentAt(content, this.getLength());
  }

  /**
   * Removes the list's first item, from a nested list too, and returns it. Lists left empty go.
   * @return The item, or null for a list with no items.
   */
  shiftLine(): ListItem | null {
    if (this.getChildCount() > 0) {
      const firstListItem = this.getRangeOffsetForOffset(0)!.getNodeOffsetInfo().getNode() as ListItem;
      let parent = firstListItem.getParent();

      if (parent != null) {
        parent.removeChild(firstListItem, true);
        List.removeParentEmptyList(parent);
      }

      return firstListItem;
    }

    return null;
  }

  /**
   * Takes the items in a range out of the list as paragraphs, as turning a list off does.
   * @return The paragraphs, then a list of the items after the range, if any. None of
   *    them is in the document yet.
   */
  extractListItemsInRange(startOffset: number, endOffset = this.getLength()): Node[] {
    let startRangeOffset = this.getRangeOffsetForOffset(startOffset, true)!;
    const endRangeOffset = this.getRangeOffsetForOffset(endOffset, true)!;
    const startInnerNodeOffset = startRangeOffset.getNodeOffsetInfo().getNodeOffset();
    const listItems: ListItem[] = [];
    const result: Node[] = [];

    if (startInnerNodeOffset !== 0) {
      startRangeOffset = this.getRangeOffsetForOffset(startOffset - startInnerNodeOffset, true)!;
    }

    const nodeBelow = this.split(startRangeOffset.getNodeOffsetInfo());

    // Take every item from the first in the range to the last.
    if (startRangeOffset.getNodeOffsetInfo().getLine() !== endRangeOffset.getNodeOffsetInfo().getLine()) {
      const endRangeNode = endRangeOffset.getNodeOffsetInfo().getNode();
      while (nodeBelow.getRangeOffsetForOffset(0, true)!.getNodeOffsetInfo().getNode() !== endRangeNode) {
        listItems.push(nodeBelow.shiftLine()!);
      }
      listItems.push(nodeBelow.shiftLine()!);
    } else {
      // The range is within one item.
      listItems.push(nodeBelow.shiftLine()!);
    }

    for (const item of listItems) {
      result.push(new Paragraph(item.getContent()));
    }

    if (nodeBelow.getChildCount() > 0) {
      result.push(nodeBelow);
    }

    return result;
  }

  /**
   * Fills in the default configuration of the styles a model leaves out. A top-level list has no
   * indent by default.
   */
  protected override initializeNodeStyles(model?: Partial<NodeStylesModel> | null): Partial<NodeStylesModel> {
    model = model || {};
    const isFirstLevel = !(this.getParent() instanceof List);
    if (isFirstLevel && (model == null || model.indent == null)) {
      model.indent = 0;
    }

    return super.initializeNodeStyles(model);
  }

  /**
   * @param selectedContentOnly Whether to include only the selected children.
   */
  override toModel(selectedContentOnly?: boolean): BranchNodeModel {
    const model = super.toModel(selectedContentOnly);
    // The model leaves out an indent of 0, the indent style's default, but a nested list without one loads
    // one indent step in.
    if (this.getParent() instanceof List && this.getBranchNodeStyles().indent === 0) {
      model.nodeStyles!.indent = 0;
    }

    return model;
  }

  /**
   * A list takes no nodes other than its items: it inserts nothing.
   * @param node The node to insert.
   * @param offset The offset to insert the node at.
   * @return Always null.
   */
  override insertNodeAt(node: Node, offset: number): null {
    return null;
  }

  /**
   * Removes a list left with no items, and each enclosing list that becomes empty in turn.
   * @param parent The list to check.
   */
  static removeParentEmptyList(parent: Component | null): void {
    while (parent instanceof List && parent.getChildCount() === 0) {
      let child = parent;
      parent = parent.getParent();

      if (parent) {
        parent.removeChild(child, true);
      }
    }
  }
}
