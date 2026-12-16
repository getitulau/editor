// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The base class of nodes made of other nodes, such as List. A
 * branch node has no content of its own: it passes each operation on to the
 * children in the range, and it can have node styles of its own, such as an
 * indent.
 *
 * Offsets run through the children in order, with one extra offset between each
 * pair of children, so the end of one child and the start of the next are
 * different offsets:
 *  - the first child's offsets are its own;
 *  - each next child starts at the sum of the lengths of the children before it
 *    plus their count;
 *  - the node's length is the sum of its children's lengths plus the number of
 *    children, less one.
 */
import {APPLICABLE_AREA, BaseNodeStyle, type NodeStyleConfiguration} from '../style/node/base_node_style.ts';
import {BranchNodeModel, NodeStylesModel} from '../typedefs.ts';
import {ContentRenderingReadyEvent} from './content_rendering_ready_event.ts';
import {Content} from './content.ts';
import {DEFAULT_WIDTH_VALUE} from '../style/node/width_node_style.ts';
import {DIRECTIONS} from '../base.ts';
import {NodeOffsetInfo} from '../range/node_offset_info.ts';
import {NodeRange} from '../range/node_range.ts';
import {Node, type StylePreprocessor, type TextStyleRange} from './node.ts';
import {NodeEventType} from './node_event_type.ts';
import {RangeOffset} from '../range/range_offset.ts';
import {Range} from '../range/range.ts';
import {env} from '../env.ts';
import {getActiveDocumentSettings} from '../document/document_settings.ts';
import {getBounds, setStyle} from '../utils/style.ts';
import {unsafeClone} from '../utils/object.ts';
import {NumberRange, type Rect} from '../utils/math.ts';
import type {NodeStyle} from '../style/node/node_style.ts';
import type {GRANULARITY} from '../base.ts';
import type {TextStyle} from '../style/text/text_style.ts';
import type {Component} from '../ui/component.ts';

/**
 * A node made of other nodes.
 */
export abstract class BranchNode extends Node {
  /** CSS class every branch node's element has. */
  static override readonly CSS_CLASS: string = 'itulau-branch-node';

  /** The child nodes the node starts with. */
  private readonly nodes: Node[];

  /** The node's own styles. */
  private nodeStyles: Partial<NodeStylesModel> | null | undefined;

  /** The node's selected range. */
  private selectionRange: NodeRange | null;

  /**
   * Arguments of the select() call that drew the current selection, so the same
   * call again leaves the children alone.
   */
  private selectionKey: string | null;

  /** The same arguments, to draw the selection again. */
  private selectionArgs: Parameters<Node['select']> | null;

  /**
   * @param nodes The child nodes.
   * @param nodeStyles The node's own styles, such as its indent.
   */
  constructor(nodes?: Node[], nodeStyles?: Partial<NodeStylesModel> | null) {
    super();

    this.nodes = nodes || [];
    this.nodeStyles = nodeStyles;
    this.selectionRange = null;
    this.selectionKey = null;
    this.selectionArgs = null;

    this.initialize();
  }

  override enterDocument(): void {
    // Styles get their defaults here rather than in the constructor: a default can depend on the
    // parent node, which a node has once it is in the document.
    this.nodeStyles = this.initializeNodeStyles(this.nodeStyles);
    this.applyNodeStyles();
    super.enterDocument();
  }

  /**
   * Fills in the default configuration of the branch node styles a model leaves out.
   */
  protected initializeNodeStyles(model?: Partial<NodeStylesModel> | null): Partial<NodeStylesModel> {
    model = model || {};
    const styles: Record<string, NodeStyleConfiguration | null> = model;
    const nodeStyles = env['nodeStyles'];

    for (let nodeStyle in nodeStyles) {
      const area = APPLICABLE_AREA.BRANCH_NODE;

      if (!model.hasOwnProperty(nodeStyle) && nodeStyles[nodeStyle].applicableFor().has(area)) {
        styles[nodeStyle] = nodeStyles[nodeStyle].getDefaultConfiguration(area, this.getNodeType());
      }
    }

    return model;
  }

  /**
   * Adds the child nodes the node starts with.
   */
  private initialize(): void {
    this.nodes.forEach(node => {
      this.addChild(node, true);
    });
  }

  override addChildAt(child: Component | null, index: number, render = false): void {
    super.addChildAt(child, index, render);
    this.dispatchEvent(NodeEventType.CHILDREN_CHANGE);
  }

  override removeChild(child: string | Component | null, unrender = false): Component | null {
    const removed = super.removeChild(child, unrender);
    if (removed) {
      this.dispatchEvent(NodeEventType.CHILDREN_CHANGE);
    }
    return removed;
  }

  /**
   * Renders every child again, as after a change to the branch node that affects them.
   */
  override renderContent(): void {
    this.forEachChild((child) => {
      (child as Node).renderContent();
    });
  }

  /**
   * Sets the branch node's styles, as inline styles, on its element or on another element.
   * @param target The element to style; the node's own element by default.
   */
  protected applyNodeStyles(target?: Element): void {
    // TODO: Skip the update when the element already has these styles.
    const element = target || this.getElement();
    if (element) {
      const nodeStyles = BaseNodeStyle.getStylesheetsMapFor(
          env['nodeStyles'], this.getBranchNodeStyles(), APPLICABLE_AREA.BRANCH_NODE, this.getNodeType());
      setStyle(element, nodeStyles);
    }
  }

  override getCssClass(): string {
    return BranchNode.CSS_CLASS;
  }

  /**
   * The length follows the offset rules for branch nodes.
   */
  override getLength(): number {
    let length = 0;
    this.forEachChild((child) => {
      length += (child as Node).getLength();
    });

    return length + Math.max(this.getChildCount() - 1, 0);
  }

  /**
   * @return The sum of the children's heights.
   */
  override getHeight(): number {
    let height = 0;

    this.forEachChild((child) => {
      height += (child as Node).getHeight();
    });

    // TODO: Add the height that branch node styles add, if any.

    return height;
  }

  /**
   * The width the node has: the parent branch node's width, or the document's content width for a
   * top-level node, less the indents.
   */
  override getWidth(): number {
    let width = 0;
    const parent = this.getParent();

    if (parent instanceof BranchNode) {
      const parentWidth = parent.getBranchNodeStyles().width;
      const parentIndent = parent.getBranchNodeStyles().indent ?? 0;
      width += parentWidth !== DEFAULT_WIDTH_VALUE ? parentWidth as number : parent.getWidth();
      width -= parentIndent;
    } else {
      const documentSettings = getActiveDocumentSettings();
      width += documentSettings?.getContentWidthPixel() ?? 0;
    }

    width -= this.getNodeStyles().indent ?? 0;

    return width;
  }

  override hasContent(): boolean {
    const length = this.getChildCount();
    let loopChild: Node;

    for (let i = 0; i < length; i++) {

      loopChild = this.getChildNodeAt(i)!;
      if (loopChild.hasContent()) {
        return true;
      }
    }
    return false;
  }

  override applyTextStyle(textStyle: TextStyle, configuration: Record<string, unknown>, startOffset = 0,
      endOffset = this.getLength()): void {
    if (startOffset === endOffset) { return; }

    let loopOffset = 0;
    let childCount = this.getChildCount();

    for (let i = 0; i < childCount; i++) {
      if (i > 0) { loopOffset++; }
      if (loopOffset > endOffset) { break; }

      let loopNode = this.getChildNodeAt(i)!;
      let loopNodeLength = loopNode.getLength();
      let endLoopOffset = loopOffset + loopNodeLength;
      let isStartOffsetInRange = startOffset >= loopOffset && startOffset < endLoopOffset;
      let isEndOffsetInRange = endOffset > loopOffset && endOffset <= endLoopOffset;
      let isInRange = startOffset < loopOffset && endOffset > endLoopOffset;

      // The range starts in this child, ends in it, or covers it.
      if (isStartOffsetInRange || isEndOffsetInRange || isInRange) {
        let childStart = isStartOffsetInRange ? startOffset - loopOffset : 0;
        let childEnd = isEndOffsetInRange ? endOffset - loopOffset : loopNodeLength;

        loopNode.applyTextStyle(textStyle, configuration, childStart, childEnd);
      }

      loopOffset += loopNodeLength;
    }
  }

  override clearTextStyles(textStyle: TextStyle, startOffset?: number, endOffset?: number): void {
    this.forEachChildInOffset((child, start, end) => {
      child.clearTextStyles(textStyle, start, end);
    }, true, startOffset, endOffset);
  }

  override applyTextStyles(styles: TextStyleRange[]): void {
    const stylesLength = styles.length;

    if (stylesLength > 0) {
      let loopStartOffset = 0;
      let childCount = this.getChildCount();

      for (let i = 0; i < childCount; i++) {
        if (i > 0) { loopStartOffset++; }
        let child = this.getChildNodeAt(i)!;
        let loopEndOffset = loopStartOffset + child.getLength();
        let loopRange = new NumberRange(loopStartOffset, loopEndOffset);
        let loopStyles: TextStyleRange[] = [];

        for (let i = 0; i < stylesLength; i++) {
          let style = styles[i];
          let styleRange = new NumberRange(style.startOffset, style.endOffset);
          let intersection = NumberRange.intersection(styleRange, loopRange);

          if (intersection != null && intersection.start !== intersection.end) {
            let styleCopy = unsafeClone(style);
            styleCopy.startOffset = intersection.start - loopStartOffset;
            styleCopy.endOffset = intersection.end - loopStartOffset;

            loopStyles.push(styleCopy);
          }
        }

        child.applyTextStyles(loopStyles);
        loopStartOffset = loopEndOffset;
      }
    }
  }

  /**
   * Combines the node styles of the children in a range: a style the children differ in is null.
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end.
   */
  override getNodeStyles(startOffset = 0, endOffset = this.getLength()): NodeStylesModel {
    const childCount = this.getChildCount();
    const extractionRange = new NumberRange(startOffset, endOffset);
    let loopStartOffset = 0;
    const nodeStyles = new NodeStylesModel();
    const common: Record<NodeStyle, NodeStylesModel[NodeStyle]> = nodeStyles;
    let initialized = false;
    let loopStyles: NodeStylesModel;

    for (let i = 0; i < childCount && loopStartOffset <= endOffset; i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i)!;
      let loopEndOffset = loopStartOffset + child.getLength();
      let loopRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(extractionRange, loopRange);

      if (intersection != null) {
        const start = intersection.start - loopStartOffset;
        const end = intersection.end - loopStartOffset;
        loopStyles = child.getNodeStyles(start, end);

        if (initialized) {
          for (const name in nodeStyles) {
            const key = name as NodeStyle;
            if (nodeStyles[key] !== loopStyles[key]) {
              common[key] = null;
            } else {
              common[key] = unsafeClone(loopStyles[key]);
            }
          }
        } else {
          Object.assign(nodeStyles, unsafeClone(loopStyles));
          initialized = true;
        }
      }

      loopStartOffset = loopEndOffset;
    }

    return nodeStyles;
  }

  /**
   * @return The branch node's own styles.
   */
  getBranchNodeStyles(): Partial<NodeStylesModel> {
    return this.nodeStyles || {};
  }

  /**
   * Sets one of the branch node's own styles and renders the node again.
   */
  setBranchNodeStyle<K extends NodeStyle>(nodeStyle: K, configuration: NodeStylesModel[K]): void {
    const model = this.nodeStyles!;
    model[nodeStyle] = configuration;

    this.applyNodeStyles();
    this.dispatchEvent(new ContentRenderingReadyEvent(this));
  }

  /**
   * @return A new Content with the content of all the children, one after another.
   */
  override getContent(): Content {
    const content = new Content('', {});
    this.forEachChild((child) => {
      content.appendText((child as Node).getContent());
    });

    // Empty content takes its default text styles from the first child.
    if (content.getLength() === 0) {
      content.setDefaultStyles(this.getChildNodeAt(0)!.getContent().getDefaultStyles());
    }

    return content;
  }

  /**
   * The offsets follow the offset rules for branch nodes.
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end; the end of the node by default.
   */
  override getContentAt(startOffset: number, endOffset = this.getLength()): Content {
    let content = new Content('', {});

    this.forEachChildInOffset((child, start, end) => {
      let loopContent = child.getContentAt(start, end);
      content.appendText(loopContent);
    }, false, startOffset, endOffset);

    return content;
  }

  override modifyTextStylesAndUpdate(startOffset: number, endOffset: number | undefined, textStyle: TextStyle,
      configuration: Record<string, unknown>, stylePreprocessor: StylePreprocessor, data?: object,
      thisArg?: object): void {
    this.forEachChildInOffset((child, start, end) => {
      child.modifyTextStylesAndUpdate(start, end, textStyle, configuration, stylePreprocessor, data, thisArg);
    }, false, startOffset, endOffset);
  }

  /**
   * Inserts content into the child at an offset, which follows the offset rules for branch nodes.
   * @param content The content to insert.
   * @param offset The offset to insert at. Can't be negative.
   */
  override insertContentAt(content: Content, offset: number): void {
    if (content.getLength() === 0) { return; }

    let childCount = this.getChildCount();
    let loopOffset = 0;

    for (let i = 0; i < childCount && loopOffset <= offset; i++) {
      if (i > 0) { loopOffset++; }

      let child = this.getChildNodeAt(i)!;
      let childLength = child.getLength();

      if (offset >= loopOffset && offset <= loopOffset + childLength) {
        child.insertContentAt(content, offset - loopOffset);
        break;
      }

      loopOffset += childLength;
    }
  }

  /**
   * Selects the range in each child it covers. Every child but the last in the range selects an extra
   * space at its end, which shows the selection going on to the next child.
   * @param startOffset The start of the selection; the start of the node by default.
   * @param endOffset The end of the selection; the end of the node by default.
   * @param addExtraSpace Whether to draw an extra space at the end of the node.
   * @param isDocumentSelectionCollapsed Whether the document's selection is collapsed.
   */
  override select(startOffset = 0, endOffset = this.getLength(), addExtraSpace?: boolean,
      isDocumentSelectionCollapsed?: boolean): void {
    // Extending a selection selects every node in it again; only the changed ones redraw.
    const key = `${startOffset}:${endOffset}:${!!addExtraSpace}:${!!isDocumentSelectionCollapsed}`;
    if (this.selectionRange && key === this.selectionKey) {
      return;
    }
    this.unselect();

    let loopStartOffset = 0;
    let childCount = this.getChildCount();
    let rangeToSelect = new NumberRange(startOffset, endOffset);
    let startNodeOffsetInfo: NodeOffsetInfo | undefined;
    let endNodeOffsetInfo: NodeOffsetInfo;
    let loopOffsetInfo: NodeOffsetInfo;
    let child: Node;
    let endChildInSelection: Node | undefined;

    for (let i = 0; i < childCount && (loopStartOffset < endOffset || loopStartOffset === 0); i++) {
      if (i > 0) { loopStartOffset++; }

      child = this.getChildNodeAt(i)!;
      let childLength = child.getLength();
      let loopEndOffset = loopStartOffset + childLength;
      let loopRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(rangeToSelect, loopRange);

      if (intersection) {
        let startSelection = intersection.start - loopStartOffset;
        let endSelection = intersection.end - loopStartOffset;
        child.select(startSelection, endSelection, addExtraSpace || loopEndOffset < endOffset,
            isDocumentSelectionCollapsed);
        endChildInSelection = child;

        if (startNodeOffsetInfo === undefined) {
          loopOffsetInfo = child.getSelectionRange()!.getStartOffset();
          startNodeOffsetInfo =
              new NodeOffsetInfo(loopOffsetInfo.getNode(),
                  loopOffsetInfo.getLine(),
                  loopOffsetInfo.getLineIndex(),
                  loopOffsetInfo.getLineOffset(),
                  loopOffsetInfo.getNodeOffset(),
                  this,
                  startOffset);
        }
      }

      loopStartOffset = loopEndOffset;
    }

    if (endChildInSelection && startNodeOffsetInfo) {
      loopOffsetInfo = endChildInSelection.getSelectionRange()!.getEndOffset();
      endNodeOffsetInfo =
          new NodeOffsetInfo(loopOffsetInfo.getNode(), loopOffsetInfo.getLine(),
              loopOffsetInfo.getLineIndex(), loopOffsetInfo.getLineOffset(),
              loopOffsetInfo.getNodeOffset(), this, endOffset);

      this.selectionRange =
          new NodeRange(startNodeOffsetInfo, endNodeOffsetInfo);
      this.selectionKey = key;
      this.selectionArgs = [startOffset, endOffset, addExtraSpace, isDocumentSelectionCollapsed];
    }
  }

  override refreshSelection(): void {
    const args = this.selectionArgs;
    if (args) {
      this.unselect();
      this.select(...args);
    }
  }

  override showContent(): void {
    this.forEachChild((child) => (child as Node).showContent());
  }

  override unselect(): void {
    this.selectionKey = null;
    this.selectionArgs = null;
    if (this.selectionRange) {
      let selectionRange = this.selectionRange;
      let startOffset = selectionRange.getStartOffset().getBranchNodeOffset()!;
      let endOffset = selectionRange.getEndOffset().getBranchNodeOffset()!;

      this.forEachChildInOffset((child) => {
        child.unselect();
      }, true, startOffset, endOffset);

      this.selectionRange = null;
    }
  }

  override getSelectionRange(): NodeRange | null {
    return this.selectionRange;
  }

  override isSelectedEntirely(): boolean {
    const selectionRange = this.selectionRange;

    return selectionRange != null &&
        selectionRange.getStartOffset().getBranchNodeOffset() === 0 &&
        selectionRange.getEndOffset().getBranchNodeOffset() === this.getLength();
  }

  override getSelectedContent(): Content | null {
    let selectedContent: Content | null = null;
    const selectionRange = this.selectionRange;

    if (selectionRange != null) {
      const startOffset =
          selectionRange.getStartOffset().getBranchNodeOffset()!;
      const endOffset = selectionRange.getEndOffset().getBranchNodeOffset()!;
      selectedContent = this.getContentAt(startOffset, endOffset);
    }

    return selectedContent;
  }

  /**
   * Applies a node style to the selected children, or to every child when the node has no selection.
   * @param nodeStyle Node style.
   * @param configuration The style's configuration.
   */
  override applyNodeStyle<K extends NodeStyle>(nodeStyle: K, configuration: NodeStylesModel[K]): void {
    const selectionRange = this.selectionRange;
    let startOffset: number, endOffset: number;

    if (selectionRange) {
      startOffset = selectionRange.getStartOffset().getBranchNodeOffset()!;
      endOffset = selectionRange.getEndOffset().getBranchNodeOffset()!;
    } else {
      startOffset = 0;
      endOffset = this.getLength();
    }

    const childCount = this.getChildCount();
    const contentRange = new NumberRange(startOffset, endOffset);
    let loopStartOffset = 0;

    for (let i = 0; i < childCount && loopStartOffset <= endOffset; i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i)!;
      let loopEndOffset = loopStartOffset + child.getLength();
      let loopContentRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(contentRange, loopContentRange);

      if (intersection) {
        child.applyNodeStyle(nodeStyle, configuration);
      }

      loopStartOffset = loopEndOffset;
    }
  }

  /**
   * @param selectedContentOnly Whether to include only the selected children. A node without
   *    a selection gives its whole model.
   */
  override toModel(selectedContentOnly?: boolean): BranchNodeModel {
    const selectionRange = this.selectionRange;
    const startNodeOffset = selectionRange?.getStartOffset().getBranchNodeOffset();
    const endNodeOffset = selectionRange?.getEndOffset().getBranchNodeOffset();
    const startOffset = selectedContentOnly && startNodeOffset ? startNodeOffset : 0;
    const endOffset = selectedContentOnly && endNodeOffset ? endNodeOffset : this.getLength();
    const childCount = this.getChildCount();
    const contentRange = new NumberRange(startOffset, endOffset);
    const model = new BranchNodeModel();
    model.nodeType = this.getNodeType();
    model.childNodes = [];
    model.nodeStyles = BaseNodeStyle.getModifiedNodeStyles(env['nodeStyles'], this.getBranchNodeStyles());

    for (let i = 0, loopStartOffset = 0; i < childCount && loopStartOffset <= endOffset; i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i)!;
      let loopEndOffset = loopStartOffset + child.getLength();
      let loopContentRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(contentRange, loopContentRange);

      if (intersection) {
        model.childNodes.push(child.toModel(selectedContentOnly) as BranchNodeModel['childNodes'][number]);
      }

      loopStartOffset = loopEndOffset;
    }

    return model;
  }

  /**
   * Converts an offset in a descendant node to an offset in this node.
   * @param offsetInfo The offset in the descendant.
   * @return The offset in this node.
   */
  getOffsetForInnerNode(offsetInfo: NodeOffsetInfo): number {
    let child = offsetInfo.getNode();
    let offset = offsetInfo.getNodeOffset();
    let parent: Component | null;

    while (parent = child.getParent()) {
      // TODO: indexOfChild searches the children one by one; a map from child to index would not.
      if (parent instanceof BranchNode) {
        let childIndex = parent.indexOfChild(child);

        for (let i = childIndex - 1; i >= 0; i--) {
          offset += parent.getChildNodeAt(i)!.getLength() + 1;
        }

        child = parent;
      } else {
        break;
      }
    }

    return offset;
  }

  override getRangeOffsetForOffset(offset: number, considerEndOfLineOffset?: boolean): RangeOffset | null {
    let length = this.getLength();
    let rangeOffset: RangeOffset | null = null;

    if (offset >= 0 && offset <= length) {
      let childCount = this.getChildCount();
      let loopOffset = 0;

      for (let i = 0; i < childCount && loopOffset <= offset; i++) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i)!;
        let childLength = child.getLength();

        if (offset >= loopOffset && offset <= loopOffset + childLength) {
          let loopRangeOffset = child.getRangeOffsetForOffset(offset - loopOffset, considerEndOfLineOffset)!;
          let loopOffsetInfo = loopRangeOffset.getNodeOffsetInfo();
          let nodeOffsetInfo = new NodeOffsetInfo(
              loopOffsetInfo.getNode(), loopOffsetInfo.getLine(),
              loopOffsetInfo.getLineIndex(), loopOffsetInfo.getLineOffset(),
              loopOffsetInfo.getNodeOffset(), this, offset);
          rangeOffset = new RangeOffset(loopRangeOffset.getNode(), nodeOffsetInfo, loopRangeOffset.getNodeBounds());
          break;
        }

        loopOffset += childLength;
      }
    }

    return rangeOffset;
  }

  override getWordRangeOffsetFromOffset(offset: number): Range | null {
    let length = this.getLength();
    let range: Range | null = null;

    if (offset >= 0 && offset < length) {
      let childCount = this.getChildCount();
      let loopOffset = 0;

      for (let i = 0; i < childCount && loopOffset <= offset; i++) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i)!;
        let childLength = child.getLength();

        if (offset >= loopOffset && offset <= loopOffset + childLength) {
          range = child.getWordRangeOffsetFromOffset(offset - loopOffset);
          break;
        }

        loopOffset += childLength;
      }
    }

    // Express the child's offsets as offsets in this node.
    if (range) {
      let startRangeOffset = this.getRangeOffsetForChildRangeOffset(range.getStartRangeOffset());
      let endRangeOffset = this.getRangeOffsetForChildRangeOffset(range.getEndRangeOffset());
      range = new Range(startRangeOffset, endRangeOffset);
    }

    return range;
  }

  override getBottommostOffsetByX(x: number): RangeOffset {
    const lastNode = this.getChildNodeAt(this.getChildCount() - 1)!;
    const lastNodeBottommostOffsetByX = lastNode.getBottommostOffsetByX(x);
    return this.getRangeOffsetForChildRangeOffset(lastNodeBottommostOffsetByX);
  }

  override getTopmostOffsetByX(x: number): RangeOffset {
    const firstNode = this.getChildNodeAt(0)!;
    const firstNodeTopmostOffsetByX = firstNode.getTopmostOffsetByX(x);
    return this.getRangeOffsetForChildRangeOffset(firstNodeTopmostOffsetByX);
  }

  /**
   * Gets the start of the last leaf node in the tree. A branch node has at least one leaf node.
   */
  getBottommostLeafNodeOffset(): RangeOffset {
    let bottomNode = this.getChildNodeAt(this.getChildCount() - 1)!;

    while (bottomNode instanceof BranchNode) {
      bottomNode = bottomNode.getChildNodeAt(bottomNode.getChildCount() - 1)!;
    }

    return this.getRangeOffsetForChildRangeOffset(
        bottomNode.getRangeOffsetForOffset(0)!);
  }

  /**
   * Gets the start of the leaf node above the node at an offset, in this node's tree.
   * @return Undefined when no leaf node is above.
   */
  getInnerNodeAboveNodeInOffset(offset: RangeOffset): RangeOffset | undefined {
    let currentNode = offset.getNode();
    let parent = currentNode.getParent();
    let currentNodeIndex: number;
    let nodeAbove: Node | null | undefined;
    let rangeOffset: RangeOffset | undefined;

    while (parent instanceof BranchNode && !nodeAbove) {
      currentNodeIndex = parent.indexOfChild(currentNode);

      if (currentNodeIndex > 0) {
        nodeAbove = parent.getChildNodeAt(currentNodeIndex - 1);

        // A branch node above: go down to its last leaf node.
        while (nodeAbove instanceof BranchNode) {
          nodeAbove = nodeAbove.getChildNodeAt(nodeAbove.getChildCount() - 1);
        }
      } else {
        currentNode = parent;
        parent = currentNode.getParent();
      }
    }

    if (nodeAbove) {
      rangeOffset =
          this.getRangeOffsetForChildRangeOffset(
              nodeAbove.getRangeOffsetForOffset(0)!);
    }

    return rangeOffset;
  }

  /**
   * Gets the start, or the end, of the leaf node below the node at an offset, in this node's tree.
   * @param endNodeOffset Whether to get the end of the node below instead of its start.
   * @return Undefined when no leaf node is below.
   */
  getInnerNodeBelowNodeInOffset(offset: RangeOffset, endNodeOffset = false): RangeOffset | undefined {
    let currentNode = offset.getNode();
    let parent = currentNode.getParent();
    let currentNodeIndex = parent!.indexOfChild(currentNode);
    let nodeBelow: Node | null | undefined;
    let rangeOffset: RangeOffset | undefined;

    while (!nodeBelow && parent instanceof BranchNode) {
      if (currentNodeIndex < parent.getChildCount() - 1) {
        nodeBelow = parent.getChildNodeAt(currentNodeIndex + 1);

        // A branch node below: go down to its first leaf node.
        while (nodeBelow instanceof BranchNode) {
          nodeBelow = nodeBelow.getChildNodeAt(0);
        }
      } else {
        currentNode = parent;
        parent = parent.getParent();
        currentNodeIndex = parent!.indexOfChild(currentNode);
      }
    }

    if (nodeBelow) {
      let nodeBelowOffset = endNodeOffset ? nodeBelow.getLength() : 0;
      rangeOffset =
          this.getRangeOffsetForChildRangeOffset(
              nodeBelow.getRangeOffsetForOffset(nodeBelowOffset)!);
    }

    return rangeOffset;
  }

  /**
   * Converts a range offset in a descendant node to one that also carries the offset in this node.
   */
  getRangeOffsetForChildRangeOffset(childRangeOffset: RangeOffset): RangeOffset {
    const firstNodeOffsetInfo = childRangeOffset.getNodeOffsetInfo();
    const nodeOffsetInfo = new NodeOffsetInfo(
        firstNodeOffsetInfo.getNode(), firstNodeOffsetInfo.getLine(),
        firstNodeOffsetInfo.getLineIndex(), firstNodeOffsetInfo.getLineOffset(),
        firstNodeOffsetInfo.getNodeOffset(), this,
        this.getOffsetForInnerNode(childRangeOffset.getNodeOffsetInfo()));

    return new RangeOffset(childRangeOffset.getNode(), nodeOffsetInfo,
        childRangeOffset.getNodeBounds());
  }

  override getOffsetBelow(startOffset: RangeOffset, x: number): RangeOffset | undefined {
    const offset =
        startOffset.getNodeOffsetInfo().getBranchNodeOffset()!;
    let childCount = this.getChildCount();
    let length = this.getLength();
    let loopOffset = 0;
    let i = 0;
    let rangeOffset: RangeOffset | undefined;

    // Ask the child at the offset.
    if (offset >= 0 && offset <= length) {
      while (i < childCount && loopOffset <= offset) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i)!;
        let childLength = child.getLength();

        if (offset >= loopOffset && offset <= loopOffset + childLength) {
          if (child instanceof BranchNode) {
            let currentOffsetInfo = startOffset.getNodeOffsetInfo();
            let startOffsetBranchNodeOffset =
                startOffset.getNodeOffsetInfo().getBranchNodeOffset()!;
            let nodeOffsetInfo = new NodeOffsetInfo(
                currentOffsetInfo.getNode(), currentOffsetInfo.getLine(),
                currentOffsetInfo.getLineIndex(), currentOffsetInfo.getLineOffset(),
                currentOffsetInfo.getNodeOffset(), child,
                startOffsetBranchNodeOffset - loopOffset);
            let newStartOffset = new RangeOffset(startOffset.getNode(),
                nodeOffsetInfo, startOffset.getNodeBounds());

            rangeOffset = child.getOffsetBelow(newStartOffset, x);
          } else {
            rangeOffset = child.getOffsetBelow(startOffset, x);
          }
          break;
        }

        loopOffset += childLength;
        i++;
      }
    }

    // On the child's last line: the first line of the next child.
    if (!rangeOffset && i + 1 < childCount) {
      rangeOffset = this.getChildNodeAt(i + 1)!.getTopmostOffsetByX(x);
    }

    if (rangeOffset) {
      rangeOffset = this.getRangeOffsetForChildRangeOffset(rangeOffset);
    }

    return rangeOffset;
  }

  override getOffsetAbove(startOffset: RangeOffset, x: number): RangeOffset | undefined {
    const offset =
        startOffset.getNodeOffsetInfo().getBranchNodeOffset()!;
    let childCount = this.getChildCount();
    let length = this.getLength();
    let loopOffset = 0;
    let i = 0;
    let rangeOffset: RangeOffset | undefined;

    // Ask the child at the offset.
    if (offset >= 0 && offset <= length) {
      while (i < childCount && loopOffset <= offset) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i)!;
        let childLength = child.getLength();

        if (offset >= loopOffset && offset <= loopOffset + childLength) {
          if (child instanceof BranchNode) {
            let currentOffsetInfo = startOffset.getNodeOffsetInfo();
            let startBranchNodeOffset =
                startOffset.getNodeOffsetInfo().getBranchNodeOffset()!;
            let nodeOffsetInfo = new NodeOffsetInfo(
                currentOffsetInfo.getNode(), currentOffsetInfo.getLine(),
                currentOffsetInfo.getLineIndex(), currentOffsetInfo.getLineOffset(),
                currentOffsetInfo.getNodeOffset(), child,
                startBranchNodeOffset - loopOffset);
            let newStartOffset = new RangeOffset(startOffset.getNode(),
                nodeOffsetInfo, startOffset.getNodeBounds());

            rangeOffset = child.getOffsetAbove(newStartOffset, x);
          } else {
            rangeOffset = child.getOffsetAbove(startOffset, x);
          }
          break;
        }

        loopOffset += childLength;
        i++;
      }
    }

    // On the child's first line: the last line of the child before.
    if (!rangeOffset && i - 1 >= 0) {
      rangeOffset = this.getChildNodeAt(i - 1)!.getBottommostOffsetByX(x);
    }

    if (rangeOffset) {
      rangeOffset = this.getRangeOffsetForChildRangeOffset(rangeOffset);
    }

    return rangeOffset;
  }

  /**
   * Moving back from the start of a child goes to the end of the child before; moving forward from
   * the end of a child goes to the start of the next.
   * @param offset Zero-based node offset.
   * @param direction The direction in which to move.
   * @param granularity The size of the step: GRANULARITY.CHAR or GRANULARITY.WORD only.
   */
  override getRangeOffsetAround(offset: number, direction: DIRECTIONS, granularity: GRANULARITY): RangeOffset | null {
    let childCount = this.getChildCount();
    let length = this.getLength();
    let loopOffset = 0;
    let rangeOffset: RangeOffset | null = null;

    if (offset >= 0 && offset <= length) {
      for (let i = 0; i < childCount && loopOffset <= offset; i++) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i)!;
        let childLength = child.getLength();

        if (offset === loopOffset && direction === DIRECTIONS.BACKWARD) {
          rangeOffset = this.getRangeOffsetForOffset(offset - 1);
          break;
        }

        if (offset === loopOffset + childLength &&
            direction === DIRECTIONS.FORWARD) {
          rangeOffset = this.getRangeOffsetForOffset(offset + 1);
          break;
        }

        if (offset >= loopOffset && offset <= loopOffset + childLength) {
          rangeOffset = child.getRangeOffsetAround(
              offset - loopOffset, direction, granularity);
          break;
        }

        loopOffset += childLength;
      }
    }

    if (rangeOffset) {
      rangeOffset = this.getRangeOffsetForChildRangeOffset(rangeOffset);
    }

    return rangeOffset;
  }

  /**
   * Finds the child at y with a binary search and asks it. A point above or below the node resolves to
   * its first or last child.
   * @param x Horizontal coordinate in the viewport.
   * @param y Vertical coordinate in the viewport.
   */
  override getRangeOffsetFromPoint(x: number, y: number): RangeOffset | null {
    this.requestAttach();
    const nodeBounds = getBounds(this.getElement()!);
    const innerY = Math.min(Math.max(y - nodeBounds.top, 0), nodeBounds.height);
    const searchYCoordinate = nodeBounds.top + innerY;
    let startChildIndex = 0;
    let endChildIndex = this.getChildCount() - 1;
    let loopIndex: number;
    let loopChild: Node;
    let loopBounds: Rect;

    while (startChildIndex <= endChildIndex) {
      loopIndex = Math.floor((startChildIndex + endChildIndex) / 2);
      loopChild = this.getChildNodeAt(loopIndex)!;
      loopBounds = getBounds(loopChild.getElement()!);

      if (searchYCoordinate >= loopBounds.top &&
          searchYCoordinate <= loopBounds.top + loopBounds.height) {
        break;
      } else if (loopBounds.top < searchYCoordinate) {
        startChildIndex = loopIndex + 1;
      } else {
        endChildIndex = loopIndex - 1;
      }
    }

    let rangeOffset = loopChild!.getRangeOffsetFromPoint(x, y);

    if (rangeOffset) {
      rangeOffset = this.getRangeOffsetForChildRangeOffset(rangeOffset);
    }

    return rangeOffset;
  }

  /**
   * @param index Zero-based index.
   * @return The child node at the index, or null if there is none.
   */
  getChildNodeAt(index: number): Node | null {
    return this.getChildAt(index) as Node | null;
  }

  /**
   * Subclasses implement it.
   */
  override getOuterHtml(startOffset: number, endOffset?: number): string {
    throw new Error('getOuterHtml method not implemented');
  }

  /**
   * A branch node has no text of its own to append to: use insertContentAt, or override it as List does.
   * @param content The content to append.
   */
  override appendText(content: Content): void {
    throw new Error('Please use insertContentAt method to insert new content or implement appendText logic');
  }

  /**
   * The children's text in the range, one child per line.
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end.
   */
  override toPlainText(startOffset = 0, endOffset = this.getLength()): string {
    const textArray: string[] = [];

    this.forEachChildInOffset((child, start, end) => {
      if (child instanceof BranchNode) {
        textArray.push(child.toPlainText(start, end));
      } else {
        textArray.push(child.getContentAt(start, end).getText());
      }
    }, false, startOffset, endOffset);

    return textArray.join('\n');
  }

  /**
   * Subclasses implement it.
   */
  override removeAt(startOffset: number, endOffset = this.getLength(), currentSelectionRange?: Range | null): void {
    throw new Error('removeAt method not implemented');
  }

  /**
   * Subclasses implement it.
   */
  override getNodeType(): BranchNodeModel['nodeType'] {
    throw new Error('getNodeType method not implemented');
  }

  /**
   * Subclasses implement it.
   */
  override split(nodeOffsetInfo: NodeOffsetInfo): Node {
    throw new Error('split method not implemented');
  }

  /**
   * Inserts a node at an offset, which follows the offset rules for branch nodes. Subclasses implement it.
   * @param node The node to insert.
   * @param offset The offset to insert the node at.
   * @return The offset at the end of the inserted node.
   */
  insertNodeAt(node: Node, offset: number): RangeOffset | null {
    throw new Error('insertNodeAt method not implemented');
  }

  /**
   * Starts a new line at an offset, as Enter does inside the node. Subclasses implement it.
   * @return The offset where the new line starts.
   */
  newLine(nodeOffsetInfo: NodeOffsetInfo): RangeOffset | null {
    throw new Error('newLine method not implemented');
  }

  /**
   * Whether the node holds a single leaf node, directly or through nested branch nodes of one.
   * Subclasses implement it.
   */
  isSingleChildNode(): boolean {
    throw new Error('isSingleChildNode method not implemented');
  }

  /**
   * Calls a function for each child in a range, in order, with the child's part of the range.
   * @param callback Called with the child and the start and end
   *    of the range in the child's own offsets.
   * @param ignoreCollapsedIntersection Whether to call it also for a child the range only
   *    touches, with an empty part. By default those are skipped.
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end.
   */
  forEachChildInOffset(callback: (child: Node, start: number, end: number) => void,
      ignoreCollapsedIntersection = false, startOffset = 0, endOffset = this.getLength()): void {
    let loopStartOffset = 0;
    let childCount = this.getChildCount();
    let contentRange = new NumberRange(startOffset, endOffset);

    for (let i = 0; i < childCount && (loopStartOffset < endOffset || loopStartOffset === 0); i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i)!;
      let loopEndOffset = loopStartOffset + child.getLength();
      let loopRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(contentRange, loopRange);
      let startEndIntersection = ignoreCollapsedIntersection ||
          intersection != null && intersection.start !== intersection.end;

      if (intersection != null && startEndIntersection) {
        const start = intersection.start - loopStartOffset;
        const end = intersection.end - loopStartOffset;
        callback(child, start, end);
      }

      loopStartOffset = loopEndOffset;
    }
  }

  /**
   * Moves every child of another branch node to the end of this one.
   * @param fromNode The node to take the children from; it is left empty.
   */
  merge(fromNode: BranchNode): void {
    while (fromNode.getChildCount() !== 0) {
      this.addChild(fromNode.removeChild(fromNode.getChildNodeAt(0), true), true);
    }
  }
}
