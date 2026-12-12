// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A list: a branch node of list items and nested lists. A nested
 * list is one indent level deeper; indent and outdent move items between levels.
 * In the JSON model it is a node with `nodeType: 'list'` and child nodes.
 */
import {APPLICABLE_AREA} from '../style/node/base_node_style.ts';
import {BranchNode} from './branch_node.js';
import {Content} from './content.js';
import {DEFAULT_INDENT_STEP} from '../style/node/indent_node_style.ts';
import {LeafNode} from './leaf_node.js';
import {ListItem} from './list_item.js';
import {NodeStyle} from '../style/node/node_style.ts';
import {NodeType} from './node_type.ts';
import {Paragraph} from './paragraph.js';
import {env} from '../env.js';
import {unsafeClone} from '../utils/object.ts';
import {NumberRange} from '../utils/math.ts';
import {createElement} from '../utils/dom.ts';
/** @import {BranchNodeModel, NodeStylesModel} from '../typedefs.ts' */
/** @import {Component} from '../ui/component.ts' */
/** @import {NodeOffsetInfo} from '../range/node_offset_info.js' */
/** @import {Node} from './node.js' */
/** @import {Range} from '../range/range.js' */
/** @import {RangeOffset} from '../range/range_offset.js' */

/**
 * A list of items and nested lists.
 * @extends {BranchNode}
 */
export class List extends BranchNode {
  /**
   * @param {!Array<!List|!ListItem>=} opt_items The list's items and nested lists.
   * @param {?Partial<NodeStylesModel>=} opt_nodeStyles The list's own styles, such as its indent.
   */
  constructor(opt_items, opt_nodeStyles) {
    super(opt_items, opt_nodeStyles);
  }

  /** @override */
  getCssClass() {
    return List.CSS_CLASS;
  }

  /** @override */
  getNodeType() {
    return NodeType.LIST;
  }

  /**
   * @param {number} startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the list by default.
   * @return {string} The items in the range as a `<ul>` element with the list's styles.
   * @override
   */
  getOuterHtml(startOffset, opt_endOffset = this.getLength()) {
    const element = createElement('ul');
    const htmlList = [];

    this.forEachChildInOffset((child, start, end) => {
      htmlList.push(child.getOuterHtml(start, end));
    }, false, startOffset, opt_endOffset);

    element.innerHTML = htmlList.join('');
    this.applyNodeStyles_(element);
    return element.outerHTML;
  }

  /**
   * @return {boolean} Whether the list holds a single item, directly or through nested lists of one.
   * @override
   */
  isSingleChildNode() {
    if (this.getChildCount() !== 1) {
      return false;
    }

    const firstNode = this.getChildNodeAt(0);
    return firstNode instanceof LeafNode ? true : (/** @type {!BranchNode} */(firstNode)).isSingleChildNode();
  }

  /**
   * Splits the item at an offset into two items, as Enter does in a list.
   * @param {!NodeOffsetInfo} nodeOffsetInfo
   * @return {?RangeOffset} The offset at the start of the new item.
   * @override
   */
  newLine(nodeOffsetInfo) {
    const activeItem = nodeOffsetInfo.getNode();
    const parentList = /** @type {!List} */ (activeItem.getParent());
    const activeItemIndex = parentList.indexOfChild(activeItem);
    const contentToMove = activeItem.split(nodeOffsetInfo);
    parentList.addChildAt(contentToMove, activeItemIndex + 1, true);

    return this.getRangeOffsetForOffset(nodeOffsetInfo.getRootNodeOffset() + 1);
  }

  /**
   * Removes a range across items. Items wholly in the range go, and the items where it starts and ends
   * are joined. A list left with no items keeps one empty item.
   * @param {number} startOffset The zero-based offset at which to begin removing.
   * @param {number=} opt_endOffset The zero-based offset before which to end removing.
   * @param {?Range=} opt_currentSelectionRange The document's current selection.
   * @override
   */
  removeAt(startOffset, opt_endOffset = this.getLength(), opt_currentSelectionRange) {
    const nodesToRemove = [];
    let loopStartOffset = 0;
    let childCount = this.getChildCount();
    let contentRange = new NumberRange(startOffset, opt_endOffset);
    let startNode = /** @type {?Node} */ (this.getRangeOffsetForOffset(startOffset, true)?.getNode());
    let endNode = /** @type {?Node} */ (this.getRangeOffsetForOffset(opt_endOffset, true)?.getNode());

    for (let i = 0; i < childCount && (loopStartOffset < opt_endOffset || loopStartOffset === 0); i++) {
      if (i > 0) {
        loopStartOffset++;
      }

      const child = this.getChildNodeAt(i);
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
              opt_currentSelectionRange?.getStartRangeOffset().getNode() === child &&
              opt_currentSelectionRange?.getEndRangeOffset().getNode() === child) {
            child.removeAt(start, end);
          } else {
            nodesToRemove.push(child);
          }
        } else {
          child.removeAt(start, end, opt_currentSelectionRange);
        }
      }

      loopStartOffset = loopEndOffset;
    }

    for (let child of nodesToRemove) {
      this.removeChild(child, true);
    }

    // Join the items where the range started and ended.
    if (startNode !== endNode && startNode?.isInDocument() && endNode?.isInDocument()) {
      const endNodeParent = endNode.getParent();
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
   * @param {number=} opt_startOffset
   * @param {number=} opt_endOffset
   * @return {boolean} Whether any item moved.
   * @override
   */
  increaseIndent(opt_startOffset = 0, opt_endOffset = this.getLength()) {
    const nodesToModify = [];
    let loopStartOffset = 0;
    let childCount = this.getChildCount();
    let contentRange = new NumberRange(opt_startOffset, opt_endOffset);
    let result = false;
    let nodesNotModified = false;

    for (let i = 0; i < childCount && (loopStartOffset < opt_endOffset || loopStartOffset === 0); i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i);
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
        loopNode = loopNode.getChildNodeAt(0);
      }

      if (loopNode.getWidth() - DEFAULT_INDENT_STEP < DEFAULT_INDENT_STEP) {
        nodesNotModified = true;
        break;
      }

      const parentList = /** @type {!List} */(item.getParent());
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
          const item = /** @type {!List} */(neighborBelow).getChildNodeAt(0);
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
          parentListNodeStyles.indent =
              env['nodeStyles'].indent.getDefaultConfiguration(APPLICABLE_AREA.BRANCH_NODE, this.getNodeType());
        }

        parentList.addChildAt(new List([item], parentListNodeStyles), index, true);
      }
    }

    return result || (nodesToModify.length > 0 && !nodesNotModified);
  }

  /**
   * Outdents the items in a range one level.
   * @param {number=} opt_startOffset
   * @param {number=} opt_endOffset
   * @return {boolean} Whether any item moved or lost its indent.
   * @override
   */
  decreaseIndent(opt_startOffset = 0, opt_endOffset = this.getLength()) {
    let result = false;
    let loopStartOffset = 0;
    let childCount = this.getChildCount();
    const contentRange = new NumberRange(opt_startOffset, opt_endOffset);
    /** @type {!Array<?Node>} */
    const itemsToDecrease = [];

    for (let i = 0; i < childCount && (loopStartOffset < opt_endOffset || loopStartOffset === 0); i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i);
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
      result = this.decreaseItemIndent_(/** @type {!ListItem} */(item)) || result;
    }

    return result;
  }

  /**
   * Moves an item out of its nested list to the level above. For an item of a top-level list, it
   * clears the list's indent instead.
   * @param {!ListItem} item
   * @return {boolean} Whether anything changed.
   * @private
   */
  decreaseItemIndent_(item) {
    const parent = item.getParent();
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
        const itemsToMove = [];
        let child;

        while(child = parent.getChildAt(index + 1)) {
          itemsToMove.push(parent.removeChild(child, true));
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
   * @param {!NodeOffsetInfo} nodeOffsetInfo
   * @return {!Node} A new list with the items after the offset. At offset 0, this list itself,
   *    removed from its parent.
   * @override
   */
  split(nodeOffsetInfo) {
    const offset = nodeOffsetInfo.getRootNodeOffset();

    if (offset === 0) {
      return /** @type {!List} */(this.getParent().removeChild(this, true));
    }

    /**
     * @type {!Array<{child: !Node, move: boolean}>}
     */
    const nodesToInsert = [];

    /**
     * @type {!Array<!Node>}
     */
    const nodes = [];

    this.forEachChildInOffset((child, start, end) => {
      if (start === 0 && child.getLength() === end) {
        nodesToInsert.push({child, move: true});
      } else {
        const childToInsert = child.split(child.getRangeOffsetForOffset(start).getNodeOffsetInfo());
        nodesToInsert.push({child: childToInsert, move: false});
      }
    }, true, offset);

    for (let nodeInfo of nodesToInsert) {
      if (nodeInfo.move) {
        let parent = nodeInfo.child.getParent();
        parent.removeChild(nodeInfo.child, true);
      }
      nodes.push(nodeInfo.child);
    }

    return new List(/** @type {!Array<!List|!ListItem>} */(nodes), unsafeClone(this.getBranchNodeStyles()));
  }

  /**
   * Appends the content to the list's last item.
   * @param {!Content} content The content to append.
   * @override
   */
  appendText(content) {
    this.insertContentAt(content, this.getLength());
  }

  /**
   * Removes the list's first item, from a nested list too, and returns it. Lists left empty go.
   * @return {?ListItem} The item, or null for a list with no items.
   */
  shiftLine() {
    if (this.getChildCount() > 0) {
      const firstListItem = /** @type {!ListItem} */ (this.getRangeOffsetForOffset(0).getNodeOffsetInfo().getNode());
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
   * @param {number} startOffset
   * @param {number=} opt_endOffset
   * @return {!Array<!Node>} The paragraphs, then a list of the items after the range, if any. None of
   *    them is in the document yet.
   */
  extractListItemsInRange(startOffset, opt_endOffset = this.getLength()) {
    let startRangeOffset = this.getRangeOffsetForOffset(startOffset, true);
    const endRangeOffset = this.getRangeOffsetForOffset(opt_endOffset, true);
    const startInnerNodeOffset = startRangeOffset.getNodeOffsetInfo().getNodeOffset();
    const listItems = [];
    const result = [];

    if (startInnerNodeOffset !== 0) {
      startRangeOffset = this.getRangeOffsetForOffset(startOffset - startInnerNodeOffset, true);
    }

    const nodeBelow = /** @type {!List} */(this.split(startRangeOffset.getNodeOffsetInfo()));

    // Take every item from the first in the range to the last.
    if (startRangeOffset.getNodeOffsetInfo().getLine() !== endRangeOffset.getNodeOffsetInfo().getLine()) {
      const endRangeNode = endRangeOffset.getNodeOffsetInfo().getNode();
      while (nodeBelow.getRangeOffsetForOffset(0, true).getNodeOffsetInfo().getNode() !== endRangeNode) {
        listItems.push(nodeBelow.shiftLine());
      }
      listItems.push(nodeBelow.shiftLine());
    } else {
      // The range is within one item.
      listItems.push(nodeBelow.shiftLine());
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
   * @param {?NodeStylesModel|?Object|undefined} model
   * @return {!NodeStylesModel}
   * @override
   */
  initializeNodeStyles_(model) {
    model = /** @type {!NodeStylesModel} */(model || {});
    const isFirstLevel = !(this.getParent() instanceof List);
    if (isFirstLevel && (model == null || model.indent == null)) {
      model.indent = 0;
    }

    return super.initializeNodeStyles_(model);
  }

  /**
   * @param {boolean=} selectedContentOnly Whether to include only the selected children.
   * @return {!BranchNodeModel}
   * @override
   */
  toModel(selectedContentOnly) {
    const model = super.toModel(selectedContentOnly);
    // The model leaves out an indent of 0, the indent style's default, but a nested list without one loads
    // one indent step in.
    if (this.getParent() instanceof List && this.getBranchNodeStyles().indent === 0) {
      model.nodeStyles.indent = 0;
    }

    return model;
  }

  /**
   * A list takes no nodes other than its items: it inserts nothing.
   * @param {!Node} node The node to insert.
   * @param {number} offset The offset to insert the node at.
   * @return {?RangeOffset} Always null.
   * @override
   */
  insertNodeAt(node, offset) {
    return null;
  }

  /**
   * Removes a list left with no items, and each enclosing list that becomes empty in turn.
   * @param {?List|?Component} parent The list to check.
   */
  static removeParentEmptyList(parent) {
    while (parent instanceof List && parent.getChildCount() === 0) {
      let child = parent;
      parent = parent.getParent();

      if (parent) {
        parent.removeChild(child, true);
      }
    }
  }
}

/**
 * CSS class of a list's element.
 * @type {string}
 * @override
 */
List.CSS_CLASS = 'itulau-list';
