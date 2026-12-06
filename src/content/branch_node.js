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
import {APPLICABLE_AREA, BaseNodeStyle} from '../style/node/base_node_style.js';
import {BranchNodeModel, NodeStylesModel} from '../typedefs.js';
import {ContentRenderingReadyEvent} from './content_rendering_ready_event.js';
import {Content} from './content.js';
import {DEFAULT_WIDTH_VALUE} from '../style/node/width_node_style.js';
import {DIRECTIONS, GRANULARITY} from '../base.js';
import {NodeOffsetInfo} from '../range/node_offset_info.js';
import {NodeRange} from '../range/node_range.js';
import {Node} from './node.js';
import {NodeEventType} from './node_event_type.js';
import {NodeStyle} from '../style/node/node_style.js';
import {OffsetWordInfo} from './types/offset_word_info.js';
import {RangeOffset} from '../range/range_offset.js';
import {Range} from '../range/range.js';
import {TextStyle} from '../style/text/text_style.js';
import {env} from '../env.js';
import {getActiveDocumentSettings} from '../document/document_settings.js';
import {getBounds, setStyle} from '../utils/style.ts';
import {unsafeClone} from '../utils/object.ts';
import {NumberRange} from '../utils/math.ts';

/**
 * A node made of other nodes.
 * @extends {Node}
 */
export class BranchNode extends Node {
  /**
   * @param {!Array<!BranchNode|!Node>=} opt_nodes The child nodes.
   * @param {?NodeStylesModel=} opt_nodeStyles The node's own styles, such as its indent.
   */
  constructor(opt_nodes, opt_nodeStyles) {
    super();

    /**
     * The child nodes the node starts with.
     * @const {!Array<!Node>}
     * @private
     */
    this.nodes_ = opt_nodes || [];

    /**
     * The node's own styles.
     * @type {?NodeStylesModel|undefined}
     * @private
     */
    this.nodeStyles_ = opt_nodeStyles;

    /**
     * The node's selected range.
     * @type {?NodeRange}
     * @private
     */
    this.selectionRange_ = null;

    /**
     * Arguments of the select() call that drew the current selection, so the same
     * call again leaves the children alone.
     * @type {?string}
     * @private
     */
    this.selectionKey_ = null;

    /**
     * The same arguments, to draw the selection again.
     * @type {?Array<*>}
     * @private
     */
    this.selectionArgs_ = null;

    this.initialize_();
  }

  /** @override */
  enterDocument() {
    // Styles get their defaults here rather than in the constructor: a default can depend on the
    // parent node, which a node has once it is in the document.
    this.nodeStyles_ = this.initializeNodeStyles_(this.nodeStyles_);
    this.applyNodeStyles_();
    super.enterDocument();
  }

  /**
   * Fills in the default configuration of the branch node styles a model leaves out.
   * @param {?NodeStylesModel|?Object|undefined} model
   * @return {!NodeStylesModel}
   * @protected
   */
  initializeNodeStyles_(model) {
    model = model || {};
    /** @type {!Object<string, !BaseNodeStyle>} */
    const nodeStyles = env['nodeStyles'];

    for (let nodeStyle in nodeStyles) {
      const area = APPLICABLE_AREA.BRANCH_NODE;

      if (!model.hasOwnProperty(nodeStyle) && nodeStyles[nodeStyle].applicableFor().has(area)) {
        model[nodeStyle] = nodeStyles[nodeStyle].getDefaultConfiguration(area, this.getNodeType());
      }
    }

    return /** @type {!NodeStylesModel} */ (model);
  }

  /**
   * Adds the child nodes the node starts with.
   * @private
   */
  initialize_() {
    this.nodes_.forEach(node => {
      this.addChild(node, true);
    });
  }

  /** @override */
  addChildAt(child, index, render = false) {
    super.addChildAt(child, index, render);
    this.dispatchEvent(NodeEventType.CHILDREN_CHANGE);
  }

  /** @override */
  removeChild(child, unrender = false) {
    const removed = super.removeChild(child, unrender);
    if (removed) {
      this.dispatchEvent(NodeEventType.CHILDREN_CHANGE);
    }
    return removed;
  }

  /**
   * Renders every child again, as after a change to the branch node that affects them.
   * @override
   */
  renderContent() {
    this.forEachChild((child) => {
      child.renderContent();
    });
  }

  /**
   * Sets the branch node's styles, as inline styles, on its element or on another element.
   * @param {!Element=} opt_element The element to style; the node's own element by default.
   * @protected
   */
  applyNodeStyles_(opt_element) {
    // TODO: Skip the update when the element already has these styles.
    const element = opt_element || this.getElement();
    if (element) {
      const nodeStyles = BaseNodeStyle.getStylesheetsMapFor(
          env['nodeStyles'], this.getBranchNodeStyles(), APPLICABLE_AREA.BRANCH_NODE, this.getNodeType());
      setStyle(element, nodeStyles);
    }
  }

  /** @override */
  getCssClass() {
    return BranchNode.CSS_CLASS;
  }

  /**
   * The length follows the offset rules for branch nodes.
   * @return {number}
   * @override
   */
  getLength() {
    let length = 0;
    this.forEachChild((child) => {
      length += child.getLength();
    });

    return length + Math.max(this.getChildCount() - 1, 0);
  }

  /**
   * @return {number} The sum of the children's heights.
   * @override
   */
  getHeight() {
    let height = 0;

    this.forEachChild((child) => {
      height += child.getHeight();
    });

    // TODO: Add the height that branch node styles add, if any.

    return height;
  }

  /**
   * The width the node has: the parent branch node's width, or the document's content width for a
   * top-level node, less the indents.
   * @return {number}
   * @override
   */
  getWidth() {
    let width = 0;
    const parent = /** @type {!BranchNode|null} */(this.getParent());

    if (parent instanceof BranchNode) {
      const parentWidth = parent.getBranchNodeStyles().width;
      const parentIndent = parent.getBranchNodeStyles().indent ?? 0;
      width += parentWidth !== DEFAULT_WIDTH_VALUE ? /** @type {number} */(parentWidth) : parent.getWidth();
      width -= parentIndent;
    } else {
      const documentSettings = getActiveDocumentSettings();
      width += documentSettings?.getContentWidthPixel() ?? 0;
    }

    width -= this.getNodeStyles().indent ?? 0;

    return width;
  }

  /** @override */
  hasContent() {
    const length = this.getChildCount();
    let loopChild;

    for (let i = 0; i < length; i++) {

      loopChild = this.getChildNodeAt(i);
      if (loopChild.hasContent()) {
        return true;
      }
    }
    return false;
  }

  /** @override */
  applyTextStyle(textStyle, configuration, opt_startOffset = 0, opt_endOffset = this.getLength()) {
    if (opt_startOffset === opt_endOffset) { return; }

    let loopOffset = 0;
    let childCount = this.getChildCount();

    for (let i = 0; i < childCount; i++) {
      if (i > 0) { loopOffset++; }
      if (loopOffset > opt_endOffset) { break; }

      let loopNode = this.getChildNodeAt(i);
      let loopNodeLength = loopNode.getLength();
      let endLoopOffset = loopOffset + loopNodeLength;
      let isStartOffsetInRange = opt_startOffset >= loopOffset && opt_startOffset < endLoopOffset;
      let isEndOffsetInRange = opt_endOffset > loopOffset && opt_endOffset <= endLoopOffset;
      let isInRange = opt_startOffset < loopOffset && opt_endOffset > endLoopOffset;

      // The range starts in this child, ends in it, or covers it.
      if (isStartOffsetInRange || isEndOffsetInRange || isInRange) {
        let startOffset = isStartOffsetInRange ? opt_startOffset - loopOffset : 0;
        let endOffset = isEndOffsetInRange ? opt_endOffset - loopOffset : loopNodeLength;

        loopNode.applyTextStyle(textStyle, configuration, startOffset, endOffset);
      }

      loopOffset += loopNodeLength;
    }
  }

  /** @override */
  clearTextStyles(textStyle, opt_startOffset, opt_endOffset) {
    this.forEachChildInOffset((child, start, end) => {
      child.clearTextStyles(textStyle, start, end);
    }, true, opt_startOffset, opt_endOffset);
  }

  /** @override */
  applyTextStyles(styles) {
    const stylesLength = styles.length;

    if (stylesLength > 0) {
      let loopStartOffset = 0;
      let childCount = this.getChildCount();

      for (let i = 0; i < childCount; i++) {
        if (i > 0) { loopStartOffset++; }
        let child = this.getChildNodeAt(i);
        let loopEndOffset = loopStartOffset + child.getLength();
        let loopRange = new NumberRange(loopStartOffset, loopEndOffset);
        let loopStyles = [];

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
   * @param {number=} opt_startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end.
   * @return {!NodeStylesModel}
   * @override
   */
  getNodeStyles(opt_startOffset = 0, opt_endOffset = this.getLength()) {
    const childCount = this.getChildCount();
    const extractionRange = new NumberRange(opt_startOffset, opt_endOffset);
    let loopStartOffset = 0;
    let /** !NodeStylesModel|!Object */ nodeStyles = new NodeStylesModel();
    let initialized = false;
    let loopStyles;

    for (let i = 0; i < childCount && loopStartOffset <= opt_endOffset; i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i);
      let loopEndOffset = loopStartOffset + child.getLength();
      let loopRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(extractionRange, loopRange);

      if (intersection != null) {
        const start = intersection.start - loopStartOffset;
        const end = intersection.end - loopStartOffset;
        loopStyles = /** @type {!Object} */ (child.getNodeStyles(start, end));

        if (initialized) {
          for (let key in nodeStyles) {
            if (nodeStyles[key] !== loopStyles[key]) {
              nodeStyles[key] = null;
            } else {
              nodeStyles[key] = unsafeClone(loopStyles[key]);
            }
          }
        } else {
          Object.assign(nodeStyles, unsafeClone(loopStyles));
          initialized = true;
        }
      }

      loopStartOffset = loopEndOffset;
    }

    return /** @type {!NodeStylesModel} */(nodeStyles);
  }

  /**
   * @return {!NodeStylesModel} The branch node's own styles.
   */
  getBranchNodeStyles() {
    return /** @type {!NodeStylesModel} */(this.nodeStyles_ || {});
  }

  /**
   * Sets one of the branch node's own styles and renders the node again.
   * @param {!NodeStyle} nodeStyle
   * @param {?Object|string|number} configuration
   */
  setBranchNodeStyle(nodeStyle, configuration) {
    const model = /** @type {!Object<string, ?Object|string|number>} */ (this.nodeStyles_);
    model[nodeStyle] = configuration;

    this.applyNodeStyles_();
    this.dispatchEvent(new ContentRenderingReadyEvent(this));
  }

  /**
   * @return {!Content} A new Content with the content of all the children, one after another.
   * @override
   */
  getContent() {
    const content = new Content('', {});
    this.forEachChild((child) => {
      content.appendText(child.getContent());
    });

    // Empty content takes its default text styles from the first child.
    if (content.getLength() === 0) {
      content.setDefaultStyles(this.getChildNodeAt(0).getContent().getDefaultStyles());
    }

    return content;
  }

  /**
   * The offsets follow the offset rules for branch nodes.
   * @param {number} startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the node by default.
   * @return {!Content}
   * @override
   */
  getContentAt(startOffset, opt_endOffset = this.getLength()) {
    let content = new Content('', {});

    this.forEachChildInOffset((child, start, end) => {
      let loopContent = child.getContentAt(start, end);
      content.appendText(loopContent);
    }, false, startOffset, opt_endOffset);

    return content;
  }

  /** @override */
  modifyTextStylesAndUpdate(startOffset, endOffset, textStyle, configuration, stylePreprocessor,
      opt_data, opt_thisArg) {
    this.forEachChildInOffset((child, start, end) => {
      child.modifyTextStylesAndUpdate(start, end, textStyle, configuration, stylePreprocessor, opt_data, opt_thisArg);
    }, false, startOffset, endOffset);
  }

  /**
   * Inserts content into the child at an offset, which follows the offset rules for branch nodes.
   * @param {!Content} content The content to insert.
   * @param {number} offset The offset to insert at. Can't be negative.
   * @override
   */
  insertContentAt(content, offset) {
    if (content.getLength() === 0) { return; }

    let childCount = this.getChildCount();
    let loopOffset = 0;

    for (let i = 0; i < childCount && loopOffset <= offset; i++) {
      if (i > 0) { loopOffset++; }

      let child = this.getChildNodeAt(i);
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
   * @param {number=} opt_startOffset The start of the selection; the start of the node by default.
   * @param {number=} opt_endOffset The end of the selection; the end of the node by default.
   * @param {boolean=} opt_addExtraSpace Whether to draw an extra space at the end of the node.
   * @param {boolean=} opt_isDocumentSelectionCollapsed Whether the document's selection is collapsed.
   * @override
   */
  select(opt_startOffset = 0, opt_endOffset = this.getLength(), opt_addExtraSpace, opt_isDocumentSelectionCollapsed) {
    // Extending a selection selects every node in it again; only the changed ones redraw.
    const key = `${opt_startOffset}:${opt_endOffset}:${!!opt_addExtraSpace}:${!!opt_isDocumentSelectionCollapsed}`;
    if (this.selectionRange_ && key === this.selectionKey_) {
      return;
    }
    this.unselect();

    let loopStartOffset = 0;
    let childCount = this.getChildCount();
    let rangeToSelect = new NumberRange(opt_startOffset, opt_endOffset);
    let startNodeOffsetInfo;
    let endNodeOffsetInfo;
    let loopOffsetInfo;
    let child;
    let endChildInSelection;

    for (let i = 0; i < childCount && (loopStartOffset < opt_endOffset || loopStartOffset === 0); i++) {
      if (i > 0) { loopStartOffset++; }

      child = this.getChildNodeAt(i);
      let childLength = child.getLength();
      let loopEndOffset = loopStartOffset + childLength;
      let loopRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(rangeToSelect, loopRange);

      if (intersection) {
        let startSelection = intersection.start - loopStartOffset;
        let endSelection = intersection.end - loopStartOffset;
        child.select(startSelection, endSelection, opt_addExtraSpace || loopEndOffset < opt_endOffset,
            opt_isDocumentSelectionCollapsed);
        endChildInSelection = child;

        if (startNodeOffsetInfo === undefined) {
          loopOffsetInfo = child.getSelectionRange().getStartOffset();
          startNodeOffsetInfo =
              new NodeOffsetInfo(loopOffsetInfo.getNode(),
                  loopOffsetInfo.getLine(),
                  loopOffsetInfo.getLineIndex(),
                  loopOffsetInfo.getLineOffset(),
                  loopOffsetInfo.getNodeOffset(),
                  this,
                  opt_startOffset);
        }
      }

      loopStartOffset = loopEndOffset;
    }

    if (endChildInSelection && startNodeOffsetInfo) {
      loopOffsetInfo = endChildInSelection.getSelectionRange().getEndOffset();
      endNodeOffsetInfo =
          new NodeOffsetInfo(loopOffsetInfo.getNode(), loopOffsetInfo.getLine(),
              loopOffsetInfo.getLineIndex(), loopOffsetInfo.getLineOffset(),
              loopOffsetInfo.getNodeOffset(), this, opt_endOffset);

      this.selectionRange_ =
          new NodeRange(startNodeOffsetInfo, endNodeOffsetInfo);
      this.selectionKey_ = key;
      this.selectionArgs_ = [opt_startOffset, opt_endOffset, opt_addExtraSpace, opt_isDocumentSelectionCollapsed];
    }
  }

  /** @override */
  refreshSelection() {
    const args = this.selectionArgs_;
    if (args) {
      this.unselect();
      this.select(...args);
    }
  }

  /** @override */
  showContent() {
    this.forEachChild((child) => /** @type {!Node} */(child).showContent());
  }

  /** @override */
  unselect() {
    this.selectionKey_ = null;
    this.selectionArgs_ = null;
    if (this.selectionRange_) {
      let selectionRange = this.selectionRange_;
      let startOffset = /** @type {number} */ (selectionRange.getStartOffset().getBranchNodeOffset());
      let endOffset = /** @type {number} */  (selectionRange.getEndOffset().getBranchNodeOffset());

      this.forEachChildInOffset((child) => {
        child.unselect();
      }, true, startOffset, endOffset);

      this.selectionRange_ = null;
    }
  }

  /** @override */
  getSelectionRange() {
    return this.selectionRange_;
  }

  /** @override */
  isSelectedEntirely() {
    const selectionRange = this.selectionRange_;

    return selectionRange != null &&
        selectionRange.getStartOffset().getBranchNodeOffset() === 0 &&
        selectionRange.getEndOffset().getBranchNodeOffset() === this.getLength();
  }

  /** @override */
  getSelectedContent() {
    let selectedContent = null;
    const selectionRange = this.selectionRange_;

    if (selectionRange != null) {
      const startOffset =
          /** @type {number} */(selectionRange.getStartOffset().getBranchNodeOffset());
      const endOffset = /** @type {number} */(selectionRange.getEndOffset().getBranchNodeOffset());
      selectedContent = this.getContentAt(startOffset, endOffset);
    }

    return selectedContent;
  }

  /**
   * Applies a node style to the selected children, or to every child when the node has no selection.
   * @param {!NodeStyle} nodeStyle Node style.
   * @param {?Object|string|number} configuration The style's configuration.
   * @override
   */
  applyNodeStyle(nodeStyle, configuration) {
    const selectionRange = this.selectionRange_;
    let startOffset, endOffset;

    if (selectionRange) {
      startOffset = /** @type {number} */ (selectionRange.getStartOffset().getBranchNodeOffset());
      endOffset = /** @type {number} */ (selectionRange.getEndOffset().getBranchNodeOffset());
    } else {
      startOffset = 0;
      endOffset = this.getLength();
    }

    const childCount = this.getChildCount();
    const contentRange = new NumberRange(startOffset, endOffset);
    let loopStartOffset = 0;

    for (let i = 0; i < childCount && loopStartOffset <= endOffset; i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i);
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
   * @param {boolean=} selectedContentOnly Whether to include only the selected children. A node without
   *    a selection gives its whole model.
   * @return {!BranchNodeModel}
   * @override
   */
  toModel(selectedContentOnly) {
    const selectionRange = this.selectionRange_;
    const startNodeOffset = selectionRange?.getStartOffset().getBranchNodeOffset();
    const endNodeOffset = selectionRange?.getEndOffset().getBranchNodeOffset();
    const startOffset = /** @type {number} */ (selectedContentOnly && startNodeOffset ? startNodeOffset : 0);
    const endOffset = /** @type {number} */ (selectedContentOnly && endNodeOffset ? endNodeOffset : this.getLength());
    const childCount = this.getChildCount();
    const contentRange = new NumberRange(startOffset, endOffset);
    const model = new BranchNodeModel();
    model.nodeType = this.getNodeType();
    model.childNodes = [];
    model.nodeStyles = BaseNodeStyle.getModifiedNodeStyles(env['nodeStyles'], this.getBranchNodeStyles());

    for (let i = 0, loopStartOffset = 0; i < childCount && loopStartOffset <= endOffset; i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i);
      let loopEndOffset = loopStartOffset + child.getLength();
      let loopContentRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(contentRange, loopContentRange);

      if (intersection) {
        model.childNodes.push(child.toModel(selectedContentOnly));
      }

      loopStartOffset = loopEndOffset;
    }

    return model;
  }

  /**
   * Converts an offset in a descendant node to an offset in this node.
   * @param {!NodeOffsetInfo} offsetInfo The offset in the descendant.
   * @return {number} The offset in this node.
   */
  getOffsetForInnerNode(offsetInfo) {
    let child = offsetInfo.getNode();
    let offset = offsetInfo.getNodeOffset();
    let parent;

    while(parent = /** @type {!Node} */(child.getParent())) {
      // TODO: indexOfChild searches the children one by one; a map from child to index would not.
      if (parent instanceof BranchNode) {
        let childIndex = parent.indexOfChild(child);

        for (let i = childIndex - 1; i >= 0; i--) {
          offset += parent.getChildNodeAt(i).getLength() + 1;
        }

        child = parent;
      } else {
        break;
      }
    }

    return offset;
  }

  /** @override */
  getRangeOffsetForOffset(offset, opt_considerEndOfLineOffset) {
    let length = this.getLength();
    let rangeOffset = null;

    if (offset >= 0 && offset <= length) {
      let childCount = this.getChildCount();
      let loopOffset = 0;

      for (let i = 0; i < childCount && loopOffset <= offset; i++) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i);
        let childLength = child.getLength();

        if (offset >= loopOffset && offset <= loopOffset + childLength) {
          let loopRangeOffset = child.getRangeOffsetForOffset(offset - loopOffset, opt_considerEndOfLineOffset);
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

  /** @override */
  getWordRangeOffsetFromOffset(offset) {
    let length = this.getLength();
    let range = null;

    if (offset >= 0 && offset < length) {
      let childCount = this.getChildCount();
      let loopOffset = 0;

      for (let i = 0; i < childCount && loopOffset <= offset; i++) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i);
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

  /** @override */
  getWordsInformationAroundOffset(offset) {
    const length = this.getLength();
    let wordInfo = null;

    if (offset >= 0 && offset < length) {
      let childCount = this.getChildCount();
      let loopOffset = 0;

      for (let i = 0; i < childCount && loopOffset <= offset; i++) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i);
        let childLength = child.getLength();

        if (offset >= loopOffset && offset <= loopOffset + childLength) {
          wordInfo = child.getWordsInformationAroundOffset(offset - loopOffset);
          break;
        }

        loopOffset += childLength;
      }
    }

    // Express the child's offsets as offsets in this node.
    if (wordInfo != null) {
      let range = wordInfo.range;
      let startRangeOffset = this.getRangeOffsetForChildRangeOffset(range.getStartRangeOffset());
      let endRangeOffset = this.getRangeOffsetForChildRangeOffset(range.getEndRangeOffset());
      wordInfo.range = new Range(startRangeOffset, endRangeOffset);
    }

    return wordInfo;
  }

  /** @override */
  getBottommostOffsetByX(x) {
    const lastNode = this.getChildNodeAt(this.getChildCount() - 1);
    const lastNodeBottommostOffsetByX = lastNode.getBottommostOffsetByX(x);
    return this.getRangeOffsetForChildRangeOffset(lastNodeBottommostOffsetByX);
  }

  /** @override */
  getTopmostOffsetByX(x) {
    const firstNode = this.getChildNodeAt(0);
    const firstNodeTopmostOffsetByX = firstNode.getTopmostOffsetByX(x);
    return this.getRangeOffsetForChildRangeOffset(firstNodeTopmostOffsetByX);
  }

  /**
   * Gets the start of the last leaf node in the tree. A branch node has at least one leaf node.
   * @return {!RangeOffset}
   */
  getBottommostLeafNodeOffset() {
    let bottomNode = this.getChildNodeAt(this.getChildCount() - 1);

    while (bottomNode instanceof BranchNode) {
      bottomNode = bottomNode.getChildNodeAt(bottomNode.getChildCount() - 1);
    }

    return this.getRangeOffsetForChildRangeOffset(
        /** @type {!RangeOffset} */(bottomNode.getRangeOffsetForOffset(0)));
  }

  /**
   * Gets the start of the leaf node above the node at an offset, in this node's tree.
   * @param {!RangeOffset} offset
   * @return {!RangeOffset|undefined} Undefined when no leaf node is above.
   */
  getInnerNodeAboveNodeInOffset(offset) {
    let currentNode = offset.getNode();
    let parent = /** @type {!Node} */(currentNode.getParent());
    let currentNodeIndex;
    let nodeAbove;
    let rangeOffset;

    while (parent instanceof BranchNode && !nodeAbove) {
      currentNodeIndex = parent.indexOfChild(currentNode);

      if (currentNodeIndex > 0) {
        nodeAbove = parent.getChildNodeAt(currentNodeIndex - 1);

        // A branch node above: go down to its last leaf node.
        while(nodeAbove instanceof BranchNode) {
          nodeAbove = nodeAbove.getChildNodeAt(nodeAbove.getChildCount() - 1);
        }
      } else {
        currentNode = parent;
        parent = /** @type {!Node} */(currentNode.getParent());
      }
    }

    if (nodeAbove) {
      rangeOffset =
          this.getRangeOffsetForChildRangeOffset(
              /** @type {!RangeOffset} */(nodeAbove.getRangeOffsetForOffset(0)));
    }

    return rangeOffset;
  }

  /**
   * Gets the start, or the end, of the leaf node below the node at an offset, in this node's tree.
   * @param {!RangeOffset} offset
   * @param {boolean=} opt_endNodeOffset Whether to get the end of the node below instead of its start.
   * @return {!RangeOffset|undefined} Undefined when no leaf node is below.
   */
  getInnerNodeBelowNodeInOffset(offset, opt_endNodeOffset = false) {
    let currentNode = offset.getNode();
    let parent = /** @type {!Node} */(currentNode.getParent());
    let currentNodeIndex = parent.indexOfChild(currentNode);
    let nodeBelow;
    let rangeOffset;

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
        currentNodeIndex = parent.indexOfChild(currentNode);
      }
    }

    if (nodeBelow) {
      let nodeBelowOffset = opt_endNodeOffset ? nodeBelow.getLength() : 0;
      rangeOffset =
          this.getRangeOffsetForChildRangeOffset(
              /** @type {!RangeOffset} */
              (nodeBelow.getRangeOffsetForOffset(nodeBelowOffset)));
    }

    return rangeOffset;
  }

  /**
   * Converts a range offset in a descendant node to one that also carries the offset in this node.
   * @param {!RangeOffset} childRangeOffset
   * @return {!RangeOffset}
   */
  getRangeOffsetForChildRangeOffset(childRangeOffset) {
    const firstNodeOffsetInfo = childRangeOffset.getNodeOffsetInfo();
    const nodeOffsetInfo = new NodeOffsetInfo(
        firstNodeOffsetInfo.getNode(), firstNodeOffsetInfo.getLine(),
        firstNodeOffsetInfo.getLineIndex(), firstNodeOffsetInfo.getLineOffset(),
        firstNodeOffsetInfo.getNodeOffset(), this,
        this.getOffsetForInnerNode(childRangeOffset.getNodeOffsetInfo()));

    return new RangeOffset(childRangeOffset.getNode(), nodeOffsetInfo,
        childRangeOffset.getNodeBounds());
  }

  /** @override */
  getOffsetBelow(startOffset, x) {
    const offset =
        /** @type {number} */
        (startOffset.getNodeOffsetInfo().getBranchNodeOffset());
    let childCount = this.getChildCount();
    let length = this.getLength();
    let loopOffset = 0;
    let i = 0;
    let rangeOffset;

    // Ask the child at the offset.
    if (offset >= 0 && offset <= length) {
      while(i < childCount && loopOffset <= offset) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i);
        let childLength = child.getLength();

        if (offset >= loopOffset && offset <= loopOffset + childLength) {
          if (child instanceof BranchNode) {
            let currentOffsetInfo = startOffset.getNodeOffsetInfo();
            let startOffsetBranchNodeOffset =
                /** @type {number} */
                (startOffset.getNodeOffsetInfo().getBranchNodeOffset());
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
      rangeOffset = this.getChildNodeAt(i + 1).getTopmostOffsetByX(x);
    }

    if (rangeOffset) {
      rangeOffset = this.getRangeOffsetForChildRangeOffset(rangeOffset);
    }

    return rangeOffset;
  }

  /** @override */
  getOffsetAbove(startOffset, x) {
    const offset =
        /** @type {number} */
        (startOffset.getNodeOffsetInfo().getBranchNodeOffset());
    let childCount = this.getChildCount();
    let length = this.getLength();
    let loopOffset = 0;
    let i = 0;
    let rangeOffset;

    // Ask the child at the offset.
    if (offset >= 0 && offset <= length) {
      while(i < childCount && loopOffset <= offset) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i);
        let childLength = child.getLength();

        if (offset >= loopOffset && offset <= loopOffset + childLength) {
          if (child instanceof BranchNode) {
            let currentOffsetInfo = startOffset.getNodeOffsetInfo();
            let startBranchNodeOffset =
                /** @type {number} */
                (startOffset.getNodeOffsetInfo().getBranchNodeOffset());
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
      rangeOffset = this.getChildNodeAt(i - 1).getBottommostOffsetByX(x);
    }

    if (rangeOffset) {
      rangeOffset = this.getRangeOffsetForChildRangeOffset(rangeOffset);
    }

    return rangeOffset;
  }

  /**
   * Moving back from the start of a child goes to the end of the child before; moving forward from
   * the end of a child goes to the start of the next.
   * @param {number} offset Zero-based node offset.
   * @param {!DIRECTIONS} direction The direction in which to move.
   * @param {!GRANULARITY} granularity The size of the step: GRANULARITY.CHAR or GRANULARITY.WORD only.
   * @return {?RangeOffset}
   * @override
   */
  getRangeOffsetAround(offset, direction, granularity) {
    let childCount = this.getChildCount();
    let length = this.getLength();
    let loopOffset = 0;
    let rangeOffset = null;

    if (offset >= 0 && offset <= length) {
      for (let i = 0; i < childCount && loopOffset <= offset; i++) {
        if (i > 0) { loopOffset++; }

        let child = this.getChildNodeAt(i);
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
   * @param {number} x Horizontal coordinate in the viewport.
   * @param {number} y Vertical coordinate in the viewport.
   * @return {?RangeOffset}
   * @override
   */
  getRangeOffsetFromPoint(x, y) {
    this.requestAttach();
    const nodeBounds = getBounds(this.getElement());
    const innerY = Math.min(Math.max(y - nodeBounds.top, 0), nodeBounds.height);
    const searchYCoordinate = nodeBounds.top + innerY;
    let startChildIndex = 0;
    let endChildIndex = this.getChildCount() - 1;
    let loopIndex;
    let loopChild;
    let loopBounds;

    while (startChildIndex <= endChildIndex) {
      loopIndex = Math.floor((startChildIndex + endChildIndex) / 2);
      loopChild = /** @type {!Node} */(this.getChildNodeAt(loopIndex));
      loopBounds = getBounds(loopChild.getElement());

      if (searchYCoordinate >= loopBounds.top &&
          searchYCoordinate <= loopBounds.top + loopBounds.height) {
        break;
      } else if (loopBounds.top < searchYCoordinate) {
        startChildIndex = loopIndex + 1;
      } else {
        endChildIndex = loopIndex - 1;
      }
    }

    let rangeOffset = loopChild.getRangeOffsetFromPoint(x, y);

    if (rangeOffset) {
      rangeOffset = this.getRangeOffsetForChildRangeOffset(rangeOffset);
    }

    return rangeOffset;
  }

  /**
   * @param {number} index Zero-based index.
   * @return {?Node} The child node at the index, or null if there is none.
   */
  getChildNodeAt(index) {
    return /** @type {!Node} */ (this.getChildAt(index));
  }

  /**
   * Subclasses implement it.
   * @override
   */
  getOuterHtml(startOffset, opt_endOffset) {
    throw new Error('getOuterHtml method not implemented');
  }

  /**
   * A branch node has no text of its own to append to: use insertContentAt, or override it as List does.
   * @param {!Content} content The content to append.
   * @override
   */
  appendText(content) {
    throw new Error('Please use insertContentAt method to insert new content or implement appendText logic');
  }

  /**
   * The children's text in the range, one child per line.
   * @param {number=} opt_startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end.
   * @return {string}
   * @override
   */
  toPlainText(opt_startOffset = 0, opt_endOffset = this.getLength()) {
    const textArray = [];

    this.forEachChildInOffset((child, start, end) => {
      if (child instanceof BranchNode) {
        textArray.push(child.toPlainText(start, end));
      } else {
        textArray.push(child.getContentAt(start, end).getText());
      }
    }, false, opt_startOffset, opt_endOffset);

    return textArray.join('\n');
  }

  /**
   * Subclasses implement it.
   * @override
   */
  removeAt(startOffset, opt_endOffset = this.getLength(), opt_currentSelectionRange) {
    throw new Error('removeAt method not implemented');
  }

  /**
   * Subclasses implement it.
   * @override
   */
  getNodeType() {
    throw new Error('getNodeType method not implemented');
  }

  /**
   * Subclasses implement it.
   * @override
   */
  split(nodeOffsetInfo) {
    throw new Error('split method not implemented');
  }

  /**
   * Inserts a node at an offset, which follows the offset rules for branch nodes. Subclasses implement it.
   * @param {!Node} node The node to insert.
   * @param {number} offset The offset to insert the node at.
   * @return {?RangeOffset} The offset at the end of the inserted node.
   */
  insertNodeAt(node, offset) {
    throw new Error('insertNodeAt method not implemented');
  }

  /**
   * Starts a new line at an offset, as Enter does inside the node. Subclasses implement it.
   * @param {!NodeOffsetInfo} nodeOffsetInfo
   * @return {?RangeOffset} The offset where the new line starts.
   */
  newLine(nodeOffsetInfo) {
    throw new Error('newLine method not implemented');
  }

  /**
   * Whether the node holds a single leaf node, directly or through nested branch nodes of one.
   * Subclasses implement it.
   * @return {boolean}
   */
  isSingleChildNode() {
    throw new Error('isSingleChildNode method not implemented');
  }

  /**
   * Calls a function for each child in a range, in order, with the child's part of the range.
   * @param {function(!Node, number, number): void} callback Called with the child and the start and end
   *    of the range in the child's own offsets.
   * @param {boolean=} ignoreCollapsedIntersection Whether to call it also for a child the range only
   *    touches, with an empty part. By default those are skipped.
   * @param {number=} opt_startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end.
   */
  forEachChildInOffset(
      callback, ignoreCollapsedIntersection = false, opt_startOffset = 0, opt_endOffset = this.getLength()) {
    let loopStartOffset = 0;
    let childCount = this.getChildCount();
    let contentRange = new NumberRange(opt_startOffset, opt_endOffset);

    for (let i = 0; i < childCount && (loopStartOffset < opt_endOffset || loopStartOffset === 0); i++) {
      if (i > 0) { loopStartOffset++; }
      let child = this.getChildNodeAt(i);
      let loopEndOffset = loopStartOffset + child.getLength();
      let loopRange = new NumberRange(loopStartOffset, loopEndOffset);
      let intersection = NumberRange.intersection(contentRange, loopRange);
      let startEndIntersection = ignoreCollapsedIntersection ||
          intersection != null && intersection.start !== intersection.end;

      if (intersection != null && startEndIntersection) {
        const start = intersection.start - loopStartOffset;
        const end = intersection.end - loopStartOffset;
        callback(/** @type {!Node} */(child), start, end);
      }

      loopStartOffset = loopEndOffset;
    }
  }

  /**
   * Moves every child of another branch node to the end of this one.
   * @param {!BranchNode} fromNode The node to take the children from; it is left empty.
   */
  merge(fromNode) {
    while (fromNode.getChildCount() !== 0) {
      this.addChild(fromNode.removeChild(fromNode.getChildNodeAt(0), true), true);
    }
  }
}

/**
 * CSS class every branch node's element has.
 * @type {string}
 * @override
 */
BranchNode.CSS_CLASS = 'itulau-branch-node';
