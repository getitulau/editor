// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The base class of every document node. It declares the
 * operations the document, the selection and the commands run on any node.
 * LeafNode implements them for text (Paragraph, ListItem) and BranchNode for
 * nodes made of other nodes (List).
 */
import {Component} from '../ui/component.ts';
import {NodeEventType} from './node_event_type.ts';
import {createElement} from '../utils/dom.ts';
/** @import {BranchNodeModel, LeafNodeModel, NodeStylesModel} from '../typedefs.ts' */
/** @import {NodeStyle} from '../style/node/node_style.ts' */
/** @import {NodeType} from './node_type.ts' */
/** @import {TextStyle} from '../style/text/text_style.ts' */
/** @import {DIRECTIONS, GRANULARITY} from '../base.ts' */
/** @import {Content} from './content.js' */
/** @import {NodeOffsetInfo} from '../range/node_offset_info.ts' */
/** @import {NodeRange} from '../range/node_range.ts' */
/** @import {OffsetWordInfo} from './types/offset_word_info.js' */
/** @import {Range} from '../range/range.ts' */
/** @import {RangeOffset} from '../range/range_offset.ts' */

/**
 * A document node.
 * @extends {Component}
 * @abstract
 */
export class Node extends Component {
  constructor() {
    super();
  }

  /** @override */
  createDom() {
    const element = createElement('div');
    this.setElementInternal(element);

    element.setAttribute('id', this.getId());
    element.classList.add(...[Node.CSS_CLASS, this.getCssClass()]);
  }

  /**
   * @return {number} The node's width in pixels.
   * @abstract
   */
  getWidth() {}

  /**
   * Increases the indent. A branch node indents only its children in the range.
   * @param {number=} opt_startOffset
   * @param {number=} opt_endOffset
   * @return {boolean} Whether the indent changed.
   */
  increaseIndent(opt_startOffset, opt_endOffset) {}

  /**
   * Decreases the indent. A branch node outdents only its children in the range.
   * @param {number=} opt_startOffset
   * @param {number=} opt_endOffset
   * @return {boolean} Whether the indent changed.
   */
  decreaseIndent(opt_startOffset, opt_endOffset) {}

  /**
   * Selects the node's content in a range.
   * @param {number=} opt_startOffset The start of the selection.
   * @param {number=} opt_endOffset The end of the selection.
   * @param {boolean=} opt_addExtraSpace Whether to draw an extra space at the end of the node, as for a
   *    selection that continues into the next node.
   * @param {boolean=} opt_isDocumentSelectionCollapsed Whether the document's selection is collapsed.
   * @abstract
   */
  select(opt_startOffset, opt_endOffset, opt_addExtraSpace, opt_isDocumentSelectionCollapsed) {}

  /**
   * Removes the node's selection.
   * @abstract
   */
  unselect() {}

  /**
   * @return {boolean} Whether the whole node is selected.
   * @abstract
   */
  isSelectedEntirely() {}

  /**
   * @return {?NodeRange} The node's selected range, or null.
   * @abstract
   */
  getSelectionRange() {}

  /**
   * @return {?Content} The node's selected content, or null.
   * @abstract
   */
  getSelectedContent() {}

  /**
   * Gets the HTML of the node's content in a range, inside the node's own element, such as `<p>`.
   * For the content's HTML alone, use getContent().toHtmlString().
   * @param {number} startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end of the content; an offset at or past the end gives an empty result.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the content by
   *    default. A negative offset counts back from the end.
   * @return {string} HTML string.
   * @abstract
   */
  getOuterHtml(startOffset, opt_endOffset) {}

  /**
   * Removes a range of the node's content.
   * @param {number} startOffset The zero-based offset at which to begin removing.
   * @param {number=} opt_endOffset The zero-based offset before which to end removing.
   * @param {?Range=} opt_currentSelectionRange The document's current selection.
   * @abstract
   */
  removeAt(startOffset, opt_endOffset, opt_currentSelectionRange) {}

  /**
   * Applies a text style to the content in a range and renders the node again.
   * @param {!TextStyle} textStyle Text style name.
   * @param {!Object<string, !Object>} configuration The style's configuration.
   * @param {number=} opt_startOffset The zero-based offset where the style starts; the start of the
   *    content by default.
   * @param {number=} opt_endOffset The zero-based offset where the style ends; the end of the content by
   *    default.
   * @abstract
   */
  applyTextStyle(textStyle, configuration, opt_startOffset, opt_endOffset) {}

  /**
   * Clears a text style in a range.
   * @param {!TextStyle} textStyle Text style name, as registered in env['textStyles'].
   * @param {number=} opt_startOffset The zero-based offset where clearing starts; the start of the
   *    content by default.
   * @param {number=} opt_endOffset The zero-based offset where clearing ends; the end of the content by
   *    default.
   * @abstract
   */
  clearTextStyles(textStyle, opt_startOffset, opt_endOffset) {}

  /**
   * Applies a node style and renders the node again.
   * @param {!NodeStyle} nodeStyle Node style.
   * @param {?Object|string|number} configuration The style's configuration.
   * @abstract
   */
  applyNodeStyle(nodeStyle, configuration) {}

  /**
   * Applies text styles to the content in their ranges, in the order given, and renders the node again.
   * @param {!Array<{
   *          textStyle: !TextStyle,
   *          configuration: !Object<string, !Object>,
   *          startOffset: number,
   *          endOffset: number
   *        }>} styles
   */
  applyTextStyles(styles) {}

  /**
   * Gets the node styles in a range. For a leaf node, it is the same as Content#getNodeStyles; a branch
   * node combines the styles of its children in the range.
   * @param {number=} opt_startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end.
   * @return {!NodeStylesModel}
   * @abstract
   */
  getNodeStyles(opt_startOffset, opt_endOffset) {}

  /**
   * @return {!Content} The node's content.
   * @abstract
   */
  getContent() {}

  /**
   * Extracts part of the node's content.
   * @param {number} startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end of the content; an offset at or past the end gives empty content.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the content by
   *    default. A negative offset counts back from the end.
   * @return {!Content}
   * @abstract
   */
  getContentAt(startOffset, opt_endOffset) {}

  /**
   * Changes a text style in a range through a preprocessor function, then renders the node again.
   * @param {number} startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end of the content.
   * @param {number|undefined} endOffset The zero-based offset before which to end; the end of the
   *    content if undefined. A negative offset counts back from the end.
   * @param {!TextStyle} textStyle Text style name, as registered in env['textStyles'].
   * @param {!Object<string, !Object>} configuration The style's configuration.
   * @param {function(
   *          !Object<string, !Object>,
   *          !Object<string, !*>,
   *          !Content,
   *          !Object=):!Object<string, !Object>=} stylePreprocessor
   *    Called for each part of the content in the range; returns the configuration to apply to it.
   *    Its arguments:
   *    - the configuration passed in;
   *    - the style's current configuration in that part of the range;
   *    - the content in the range;
   *    - opt_data.
   *    A null result clears the style in that part. Parts of the range without the style get
   *    configuration as it is.
   * @param {!Object=} opt_data Data passed to stylePreprocessor.
   * @param {!Object=} opt_thisArg `this` for stylePreprocessor calls; the content in the range by default.
   * @abstract
   */
  modifyTextStylesAndUpdate(startOffset, endOffset, textStyle, configuration, stylePreprocessor,
      opt_data, opt_thisArg) {}

  /**
   * Inserts content at an offset.
   * @param {!Content} content The content to insert.
   * @param {number} offset The character offset to insert at. Can't be negative.
   * @abstract
   */
  insertContentAt(content, offset) {}

  /**
   * Appends content at the end of the node.
   * @param {!Content} content The content to append.
   * @abstract
   */
  appendText(content) {}

  /**
   * Gets the offset at a point.
   * @param {number} x Horizontal coordinate in the viewport.
   * @param {number} y Vertical coordinate in the viewport.
   * @return {?RangeOffset}
   * @abstract
   */
  getRangeOffsetFromPoint(x, y) {}

  /**
   * Gets the range of the word at an offset.
   * @param {number} offset Zero-based node offset.
   * @return {?Range}
   * @abstract
   */
  getWordRangeOffsetFromOffset(offset) {}

  /**
   * Gets the words around an offset: the word at it, up to two words before it and the word after it.
   * @param {number} offset Zero-based node offset.
   * @return {?OffsetWordInfo}
   * @abstract
   */
  getWordsInformationAroundOffset(offset) {}

  /**
   * Gets the range offset, with its line and position, for a node offset.
   * @param {number} offset Zero-based node offset.
   * @param {boolean=} opt_considerEndOfLineOffset Whether an offset at the end of a line resolves to
   *    that line rather than the start of the next one.
   * @return {?RangeOffset}
   * @abstract
   */
  getRangeOffsetForOffset(offset, opt_considerEndOfLineOffset) {}

  /**
   * Gets the offset one step from an offset, in a direction.
   * @param {number} offset Zero-based node offset.
   * @param {!DIRECTIONS} direction The direction in which to move.
   * @param {!GRANULARITY} granularity The size of the step: GRANULARITY.CHAR or GRANULARITY.WORD only.
   * @return {?RangeOffset}
   * @abstract
   */
  getRangeOffsetAround(offset, direction, granularity) {}

  /**
   * Gets the offset on the line above, nearest to x.
   * @param {!RangeOffset} startOffset The offset to start from.
   * @param {number} x The horizontal position to align with.
   * @return {!RangeOffset|undefined} The offset above, or undefined on the node's first line.
   * @abstract
   */
  getOffsetAbove(startOffset, x) {}

  /**
   * Gets the offset on the line below, nearest to x.
   * @param {!RangeOffset} startOffset The offset to start from.
   * @param {number} x The horizontal position to align with.
   * @return {!RangeOffset|undefined} The offset below, or undefined on the node's last line.
   * @abstract
   */
  getOffsetBelow(startOffset, x) {}

  /**
   * Gets the offset on the node's first line nearest to x.
   * @param {number} x The horizontal position to align with.
   * @return {!RangeOffset}
   * @abstract
   */
  getTopmostOffsetByX(x) {}

  /**
   * Gets the offset on the node's last line nearest to x.
   * @param {number} x The horizontal position to align with.
   * @return {!RangeOffset}
   * @abstract
   */
  getBottommostOffsetByX(x) {}

  /**
   * @return {number} The height of the node's content in pixels.
   * @abstract
   */
  getHeight() {}

  /**
   * @return {boolean} Whether the node has any content.
   * @abstract
   */
  hasContent() {}

  /**
   * @return {string} The CSS class of this type of node.
   * @abstract
   */
  getCssClass() {}

  /**
   * @return {number} The length of the node's content.
   * @abstract
   */
  getLength() {}

  /**
   * Gets the node's JSON model.
   * @param {boolean=} selectedContentOnly Whether to include only the selected content.
   * @return {!BranchNodeModel|!LeafNodeModel}
   * @abstract
   */
  toModel(selectedContentOnly) {}

  /**
   * @return {string} The node's JSON model as a string.
   */
  toJSON() {
    return JSON.stringify(this.toModel());
  }

  /**
   * Gets the node's content as plain text.
   * @param {number=} opt_startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end.
   * @return {string}
   * @abstract
   */
  toPlainText(opt_startOffset, opt_endOffset) {}

  /**
   * @return {!NodeType}
   * @abstract
   */
  getNodeType() {}

  /**
   * Splits the node at an offset: this node keeps the content before it.
   * @param {!NodeOffsetInfo} nodeOffsetInfo
   * @return {!Node} A new node with the content after the offset, to go below this one.
   * @abstract
   */
  split(nodeOffsetInfo) {}

  /**
   * Renders the node's content, or renders it again.
   * @param {number=} opt_startLineIndex The line to start rendering from, for a node with lines.
   * @abstract
   */
  renderContent(opt_startLineIndex) {}

  /**
   * Gets the node ready for code that reads its geometry: in the document, where layout puts
   * it. A long document keeps only the nodes near the view in the DOM, and lays out changes
   * once they are done.
   */
  requestAttach() {
    this.dispatchEvent(NodeEventType.ATTACH_REQUEST);
  }

  /**
   * Draws the node's selection again, as for a node that comes back into the
   * document: a selection drawn outside it had no line widths.
   */
  refreshSelection() {}

  /**
   * Builds the content of the lines the node left unbuilt while it was out of the
   * document, before it comes back.
   */
  showContent() {}
}

/**
 * CSS class every node's element has.
 * @type {string}
 */
Node.CSS_CLASS = 'itulau-node';
