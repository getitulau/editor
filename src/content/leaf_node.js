// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The base class of text nodes, such as Paragraph and ListItem. A
 * leaf node holds a Content of formatted text, breaks it into lines (its child
 * components are Line objects) and implements editing, measuring and selection
 * for it. Subclasses add their node type, CSS class and how they split.
 */
import {APPLICABLE_AREA, BaseNodeStyle} from '../style/node/base_node_style.ts';
import {BranchNode} from './branch_node.js';
import {ContentRenderingReadyEvent} from './content_rendering_ready_event.js';
import {DEFAULT_INDENT_STEP} from '../style/node/indent_node_style.ts';
import {DEFAULT_WIDTH_VALUE} from '../style/node/width_node_style.ts';
import {DIRECTIONS, GRANULARITY} from '../base.ts';
import {LeafNodeModel} from '../typedefs.ts';
import {Line} from './line.js';
import {NodeOffsetInfo} from '../range/node_offset_info.ts';
import {NodeRange} from '../range/node_range.ts';
import {NodeStyle} from '../style/node/node_style.ts';
import {Node} from './node.js';
import {OffsetWordInfo} from './types/offset_word_info.js';
import {RangeOffset} from '../range/range_offset.ts';
import {Range} from '../range/range.ts';
import {env} from '../env.ts';
import {getActiveDocumentSettings} from '../document/document_settings.ts';
import {getBounds, setStyle} from '../utils/style.ts';
import {equals, isObject} from '../utils/object.ts';
import {binarySearch, find} from '../utils/array.ts';
import {assert} from '../utils/asserts.ts';
import {Rect} from '../utils/math.ts';
import {createElement} from '../utils/dom.ts';
/** @import {NodeStylesModel} from '../typedefs.ts' */
/** @import {Content} from './content.js' */
/** @import {NodeType} from './node_type.ts' */

// TODO: Support right-to-left text. Lines, caret and selection assume left-to-right text.

/**
 * Separators between words, for moving by word and for word ranges.
 * @type {!RegExp}
 */
const WORDS_SEPARATOR = /(\s+|[.,:;!?\[\]{}<>/\\‚„…|@#%§¶*+=^~ˆ•–—˜¦¨¬¯±·])/;

/**
 * A node of formatted text, drawn as lines.
 * @extends {Node}
 */
export class LeafNode extends Node {
  /**
   * @param {!Content} content The node's text.
   */
  constructor(content) {
    super();

    /**
     * @const {!Content}
     * @protected
     */
    this.content_ = content;

    /**
     * The node's selected range.
     * @type {?NodeRange}
     * @protected
     */
    this.selectionRange_ = null;

    /**
     * Whether an extra space is selected at the end of the node.
     * @type {boolean}
     * @protected
     */
    this.extraSelection_ = false;

    /**
     * Arguments of the select() call that drew the current selection, so the same
     * call again leaves the lines alone.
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
  }

  /** @override */
  enterDocument() {
    super.enterDocument();
    this.dispatchEvent(new ContentRenderingReadyEvent(this));
  }

  /** @override */
  exitDocument() {
    super.exitDocument();

    this.unselect();
    this.extraSelection_ = false;
  }

  /** @override */
  hasContent() {
    return this.content_.hasContent();
  }

  /**
   * Breaks the content into lines again from a line on, reusing the Line components that exist.
   * @param {number=} opt_startLineIndex The line to start from; the line before it is set again too, as
   *    text can move back to it.
   * @override
   */
  renderContent(opt_startLineIndex = 0) {
    const selectionRange = this.selectionRange_;
    let selectionStart;
    let selectionEnd;

    // Remove the selection while the lines change, and select the same range again after.
    if (selectionRange) {
      selectionStart = selectionRange.getStartOffset().getNodeOffset();
      selectionEnd = selectionRange.getEndOffset().getNodeOffset();
      this.unselect();
    }

    this.setNodeStyles_();

    const content = this.content_;
    const maxContentWidth = this.getWidth();

    if (content.hasContent()) {
      const linesOfContent = content.fragmentText(maxContentWidth);
      const lastModifiedLineIndex = Math.max(opt_startLineIndex - 1, 0);

      // Set the content of the lines that exist, and add the lines that don't.
      for (let i = lastModifiedLineIndex, l = linesOfContent.length; i < l; i++) {
        let lineByIndex = /** @type {!Line} */(this.getChildAt(i));

        if (lineByIndex) {
          lineByIndex.setContent(linesOfContent[i]);
        } else {
          let line = new Line(linesOfContent[i]);
          this.addChildAt(line, i, true);
        }
      }

      // Remove the lines past the new last one.
      let linesCount = this.getChildCount();
      let fragmentsCount = linesOfContent.length;
      for (let i = linesCount - 1, l = fragmentsCount - 1; i > l; i--) {
        this.removeChildAt(i, true);
      }
    } else {
      this.removeChildren(true);
      this.addChild(new Line(content), true);
    }

    if (selectionRange) {
      this.select(selectionStart, selectionEnd);
    }
  }

  /**
   * Sets the node's styles, as inline styles, on its element or on another element.
   * @param {!Element=} opt_element The element to style; the node's own element by default.
   * @protected
   */
  setNodeStyles_(opt_element) {
    // TODO: Skip the update when the element already has these styles.
    const element = opt_element || this.getElement();
    const nodeStyles = BaseNodeStyle.getStylesheetsMapFor(
        env['nodeStyles'], this.content_.getNodeStyles(), APPLICABLE_AREA.LEAF_NODE, this.getNodeType());
    setStyle(element, nodeStyles);
  }

  /** @override */
  getLength() {
    return this.content_.getLength();
  }

  /** @override */
  getContent() {
    return this.content_;
  }

  /**
   * @param {number=} opt_startOffset Ignored: a leaf node's styles cover all of it.
   * @param {number=} opt_endOffset Ignored.
   * @return {!NodeStylesModel}
   * @override
   */
  getNodeStyles(opt_startOffset, opt_endOffset) {
    return this.getContent().getNodeStyles();
  }

  /** @override */
  getContentAt(startOffset, opt_endOffset) {
    return this.content_.getContentAt(startOffset, opt_endOffset);
  }

  /** @override */
  modifyTextStylesAndUpdate(
      startOffset, endOffset, textStyle, configuration, stylePreprocessor, opt_data, opt_thisArg) {
    const contentInOffset = this.getContentAt(startOffset, endOffset);
    const context = opt_thisArg || contentInOffset;
    let newConfig;

    // An empty node changes its default styles, which new text takes.
    if (!this.hasContent()) {
      const inlineStyles = /** @type {!Object<string, !*>} */ (this.getContent().getDefaultStyles()[textStyle]);
      newConfig = stylePreprocessor.call(context, configuration, inlineStyles, contentInOffset, opt_data);

      if (newConfig !== null) {
        this.applyTextStyle(textStyle, newConfig, startOffset, endOffset);
      } else {
        this.clearTextStyles(textStyle, startOffset, endOffset);
      }
    } else {
      const inlineStyles = contentInOffset.getTextStyles();
      const stylesToUpdate = [];
      const /** @type {!Array<{startOffset: number, endOffset: number}>} */ stylesOffsetsToClean = [];
      const length = contentInOffset.getLength();
      const range = new Array(length).fill(false);
      const inlineStylesLength = inlineStyles[textStyle]?.length ?? 0;

      // Ask the preprocessor about each run that has the style.
      for (let i = 0; i < inlineStylesLength; i++) {
        const inlineStyle = inlineStyles[textStyle][i];
        const offsetsCount = inlineStyle['offsets'].length;

        newConfig = stylePreprocessor.call(context, configuration, inlineStyle, contentInOffset, opt_data);

        for (let j = 0; j < offsetsCount; j++) {
          const offset = inlineStyle['offsets'][j];
          const start = startOffset + offset['start'];
          const end = startOffset + offset['end'];

          if (newConfig === null) {
            stylesOffsetsToClean.push({
              startOffset: start,
              endOffset: end
            });
          } else {
            stylesToUpdate.push({
              textStyle: textStyle,
              configuration: newConfig,
              startOffset: start,
              endOffset: end,
            });
          }

          // Mark the characters the style covers.
          range.fill(true, offset['start'], offset['end']);
        }
      }

      // Give the runs without the style the configuration as it is.
      for (let i = 0, start = null, end = null; i <= length; i++) {
        if (start === null && range[i] === false) {
          start = i;
        }

        if (range[i] === false) {
          end = i;
        }

        if ((i === length || range[i] === true) && start !== null && end !== null) {
          stylesToUpdate.push({
            configuration,
            textStyle: textStyle,
            startOffset: startOffset + start,
            endOffset: startOffset + end + 1,
          });
          start = null;
          end = null;
        }
      }
      for (let i = 0; i < stylesOffsetsToClean.length; i++) {
        const offset = stylesOffsetsToClean[i];
        this.clearTextStyles(textStyle, offset.startOffset, offset.endOffset);
      }

      this.applyTextStyles(stylesToUpdate);
    }
  }

  /**
   * Finds the line an offset is on and the offset within that line.
   * @param {number} offset Zero-based node offset.
   * @param {boolean=} opt_considerEndOfLineOffset Whether an offset at the end of a line stays on that
   *    line. By default it goes to the start of the next line.
   * @return {?NodeOffsetInfo} Null for a negative offset or one past the end.
   */
  getOffsetInfo(offset, opt_considerEndOfLineOffset) {
    let result = null;
    let totalLength = 0;

    if (offset >= 0) {
      this.forEachChild((line, index) => {
        if (result === null) {
          let lineLength = line.getContent().getLength();
          totalLength += lineLength;

          if (totalLength >= offset) {
            // The end of a line is the start of the next one, unless asked otherwise.
            if (totalLength === offset &&
                this.getChildAt(index + 1) != null &&
                !opt_considerEndOfLineOffset) {
              let lineBelow = /** @type {!Line} */(this.getChildAt(index + 1));
              result = new NodeOffsetInfo(this, lineBelow, index + 1, 0, offset);
            } else {
              let lineOffset = lineLength - (totalLength - offset);
              result = new NodeOffsetInfo(this, line, index, lineOffset, offset);
            }
          }
        }
      });
    }

    return result;
  }

  /**
   * A point above or below the node resolves to its first or last line.
   * @param {number} x Horizontal coordinate in the viewport.
   * @param {number} y Vertical coordinate in the viewport.
   * @return {?RangeOffset}
   * @override
   */
  getRangeOffsetFromPoint(x, y) {
    this.requestAttach();
    let nodeBounds = getBounds(this.getElement());
    let innerY = Math.min(Math.max(y - nodeBounds.top, 0), nodeBounds.height);
    let searchYCoordinate = nodeBounds.top + innerY;
    let startLineIndex = 0;
    let endLineIndex = this.getChildCount() - 1;

    // Binary search for the line at y.
    /** @type {number} */
    let loopIndex;
    /** @type {!Line} */
    let loopLine;
    let loopBounds;
    while (startLineIndex <= endLineIndex) {
      loopIndex = Math.floor((startLineIndex + endLineIndex) / 2);
      loopLine = /** @type {!Line} */(this.getChildAt(loopIndex));
      loopBounds = getBounds(loopLine.getElement());

      if (searchYCoordinate >= loopBounds.top &&
          searchYCoordinate <= loopBounds.top + loopBounds.height) {
        break;
      } else if (loopBounds.top < searchYCoordinate) {
        startLineIndex = loopIndex + 1;
      } else {
        endLineIndex = loopIndex - 1;
      }
    }

    return this.getLineRangeOffset_(loopLine, loopIndex, x);
  }

  /** @override */
  getRangeOffsetForOffset(offset, opt_considerEndOfLineOffset) {
    const nodeOffsetInfo = this.getOffsetInfo(offset, opt_considerEndOfLineOffset);
    let rangeOffset = null;

    if (nodeOffsetInfo !== null) {
      rangeOffset =
          this.getLineRangeOffsetInternal_(nodeOffsetInfo.getLine(), nodeOffsetInfo.getLineOffset(), nodeOffsetInfo);
    }

    return rangeOffset;
  }

  /**
   * Builds the range offset for an offset in a line, with the caret's bounds there.
   * @param {!Line} line
   * @param {number} lineOffset
   * @param {!NodeOffsetInfo} nodeOffsetInfo
   * @return {!RangeOffset}
   * @private
   */
  getLineRangeOffsetInternal_(line, lineOffset, nodeOffsetInfo) {
    this.requestAttach();
    const lineContent = line.getContent();
    const lineContentElement = line.getContentRootElement();
    const offsetWidth = lineContent.getOffsetWidth(0, lineOffset);
    const offsetWidthDelta = lineContent.getOffsetWidth(0, lineOffset + 1);
    let totalWidth = 0;
    let closestSpanForOffset =
        find(lineContentElement.childNodes, (child) => {
          totalWidth += (/** @type {!HTMLElement} */(child)).offsetWidth;
          return Math.floor(offsetWidth) <=
              totalWidth + ((offsetWidthDelta - offsetWidth) / 2);
        }) || lineContentElement.lastChild;

    // Measure the innermost element when a span wraps a single element.
    while (closestSpanForOffset.childNodes.length === 1 &&
           closestSpanForOffset.childNodes[0].nodeType === window.Node.ELEMENT_NODE) {
      closestSpanForOffset = closestSpanForOffset.childNodes[0];
    }

    const closestSpanForOffsetBounds = getBounds((/** @type {!Element} */(closestSpanForOffset)));
    const nodeBounds = getBounds(this.getElement());
    const offsetX = line.getXForOffset(lineOffset);
    const offsetY = closestSpanForOffsetBounds.top - nodeBounds.top;
    const offsetBounds = new Rect(offsetX, offsetY, 0, closestSpanForOffsetBounds.height);

    return new RangeOffset(this, nodeOffsetInfo, offsetBounds);
  }

  /** @override */
  getRangeOffsetAround(offset, direction, granularity) {
    const length = this.getLength();

    assert(
        [GRANULARITY.CHAR, GRANULARITY.WORD].indexOf(granularity) !== -1,
        'Only granularity GRANULARITY.CHAR and GRANULARITY.WORD ' +
        'supported.');

    if (length > 0 && offset >= 0 && offset <= length) {
      const content = this.getContent();
      switch (granularity) {
        case GRANULARITY.CHAR:
          offset = content.getGraphemeBoundary(offset + (direction === DIRECTIONS.BACKWARD ? -1 : 1), direction);
          break;

        case GRANULARITY.WORD:
          const wordsMap = content.getWordsWidthsMap(WORDS_SEPARATOR);
          const wordsCount = wordsMap.length;
          const lastWordIndex = wordsCount - 1;
          const isEndOfNode = wordsMap[lastWordIndex].endOffset === offset;
          const mapIndex =
              isEndOfNode ?
                  wordsCount :
                  binarySearch(wordsMap, offset, (target, value) => {
                    if (target >= value.startOffset &&
                        target < value.endOffset) {
                      return 0;
                    } else if (target < value.startOffset) {
                      return -1;
                    }
                    return 1;
                  });

          if (direction === DIRECTIONS.BACKWARD) {
            const currentWord = wordsMap[mapIndex];

            // Go to the start of the current word, or of the previous one when already at a word's start.
            if (!currentWord || currentWord.startOffset === offset) {
              offset = wordsMap[Math.max(mapIndex - 1, 0)].startOffset;
            } else {
              offset = currentWord.startOffset;
            }
          } else {
            offset =
                mapIndex + 1 < wordsCount ?
                    wordsMap[mapIndex + 1].startOffset :
                    wordsMap[lastWordIndex].endOffset;
          }
          break;
      }
    } else {
      offset = 0;
    }

    return this.getRangeOffsetForOffset(offset);
  }

  /** @override */
  getWordRangeOffsetFromOffset(offset) {
    const content = this.getContent();
    const wordsMap = content.getWordsWidthsMap(WORDS_SEPARATOR);
    const mapIndex =
        binarySearch(wordsMap, offset, (target, value) => {
          if (target >= value.startOffset && target < value.endOffset) {
            return 0;
          } else if (target < value.startOffset) {
            return -1;
          }
          return 1;
        });

    if (mapIndex >= 0) {
      const wordOffsets = wordsMap[mapIndex];
      return new Range(
          /** @type {!RangeOffset} */
          (this.getRangeOffsetForOffset(wordOffsets.startOffset)),
          /** @type {!RangeOffset} */
          (this.getRangeOffsetForOffset(wordOffsets.endOffset)));
    }

    return null;
  }

  /** @override */
  getWordsInformationAroundOffset(offset) {
    let wordInfo = null;
    let offsetPosition = 0;
    let offsetDelta = 0;
    const content = this.getContent();
    const wordsMap = content.getWordsWidthsMap(WORDS_SEPARATOR, false);
    const mapIndex =
        binarySearch(wordsMap, offset, (target, value) => {
          if (target >= value.startOffset && target <= value.endOffset) {
            offsetDelta = value.endOffset - target;
            return 0;
          } else if (target < value.startOffset) {
            return -1;
          }
          return 1;
        });

    if (mapIndex >= 0) {
      // The word at the offset and up to two words before it, then the word after it.
      const words = [];

      for (let i = 0; i <= 2 && mapIndex - i >= 0; i++) {
        words.unshift(wordsMap[mapIndex - i]);
      }

      const additionalWord = wordsMap[mapIndex + 1];
      if (additionalWord) {
        words.push(additionalWord);
        offsetDelta += additionalWord.endOffset - additionalWord.startOffset;
      }

      const firstWordOffsets = words[0];
      const lastWordOffsets = words[words.length - 1];
      const textContent = content.getContentAt(firstWordOffsets.startOffset, lastWordOffsets.endOffset);
      offsetPosition = textContent.getLength() - offsetDelta;
      const range = new Range(
          /** @type {!RangeOffset} */
          (this.getRangeOffsetForOffset(firstWordOffsets.startOffset)),
          /** @type {!RangeOffset} */
          (this.getRangeOffsetForOffset(lastWordOffsets.endOffset)));
      wordInfo = new OffsetWordInfo(textContent, range, offsetPosition);
    }

    return wordInfo;
  }

  /** @override */
  getOffsetAbove(startOffset, x) {
    this.requestAttach();
    const lineIndex = startOffset.getNodeOffsetInfo().getLineIndex();
    let newOffset;

    if (lineIndex !== 0) {
      const newOffsetLine = /** @type {!Line} */(this.getChildAt(lineIndex - 1));
      const newOffsetLineBounds = getBounds(newOffsetLine.getElement());
      const y = newOffsetLineBounds.top + (newOffsetLineBounds.height / 2);
      newOffset = /** @type {!RangeOffset} */(this.getRangeOffsetFromPoint(x, y));
    }

    return newOffset;
  }

  /** @override */
  getOffsetBelow(startOffset, x) {
    this.requestAttach();
    const lineIndex = startOffset.getNodeOffsetInfo().getLineIndex();
    const linesCount = this.getChildCount();
    const lastLineIndex = linesCount - 1;
    let newOffset;

    if (lineIndex !== lastLineIndex) {
      const newOffsetLine = /** @type {!Line} */(this.getChildAt(lineIndex + 1));
      const newOffsetLineBounds = getBounds(newOffsetLine.getElement());
      const y = newOffsetLineBounds.top + (newOffsetLineBounds.height / 2);
      newOffset = /** @type {!RangeOffset} */(this.getRangeOffsetFromPoint(x, y));
    }

    return newOffset;
  }

  /** @override */
  getTopmostOffsetByX(x) {
    const firstLineIndex = 0;
    const firstLine = /** @type {!Line} */(this.getChildAt(firstLineIndex));
    return this.getLineRangeOffset_(firstLine, firstLineIndex, x);
  }

  /** @override */
  getBottommostOffsetByX(x) {
    const linesCount = this.getChildCount();
    const lastLineIndex = linesCount - 1;
    const lastLine = /** @type {!Line} */(this.getChildAt(lastLineIndex));

    return this.getLineRangeOffset_(lastLine, lastLineIndex, x);
  }

  /**
   * Gets the offset in a line nearest to x.
   * @param {!Line} line
   * @param {number} lineIndex
   * @param {number} x The horizontal position to align with.
   * @return {!RangeOffset}
   * @private
   */
  getLineRangeOffset_(line, lineIndex, x) {
    this.requestAttach();
    const loopLineContentBounds = getBounds(line.getElement());
    const innerX = Math.max(x - loopLineContentBounds.left, 0);
    const lineOffset = line.getOffsetByX(innerX);
    let nodeOffset = 0;
    /** @type {!NodeOffsetInfo} */
    let nodeOffsetInfo;

    for (let i = 0; i <= lineIndex; i++) {
      if (i === lineIndex) {
        nodeOffsetInfo = new NodeOffsetInfo(this, line, i, lineOffset, nodeOffset + lineOffset);
        break;
      } else {
        let line = /** @type {!Line} */(this.getChildAt(i));
        nodeOffset += line.getContent().getLength();
      }
    }

    return this.getLineRangeOffsetInternal_(line, lineOffset, nodeOffsetInfo);
  }

  /** @override */
  insertContentAt(content, offset) {
    const offsetInfo = this.getOffsetInfo(offset);
    this.getContent().insertContentAt(content, offset);

    this.unselect();
    this.dispatchEvent(new ContentRenderingReadyEvent(this, offsetInfo.getLineIndex()));
  }

  /** @override */
  appendText(content) {
    const lastLineIndex = this.getChildCount() - 1;
    this.getContent().appendText(content);

    this.unselect();
    this.dispatchEvent(new ContentRenderingReadyEvent(this, lastLineIndex > 0 ? lastLineIndex : 0));
  }

  /** @override */
  removeAt(startOffset, opt_endOffset, opt_currentSelectionRange) {
    const offsetInfo = this.getOffsetInfo(startOffset);
    this.getContent().removeAt(startOffset, opt_endOffset);

    this.unselect();
    this.dispatchEvent(new ContentRenderingReadyEvent(this, offsetInfo.getLineIndex()));
  }

  /** @override */
  applyTextStyles(styles) {
    if (styles.length > 0) {
      let minUpdatedOffset = styles[0].startOffset;

      styles.forEach((style) => {
        this.content_.addTextStyle(style.textStyle, style.configuration, style.startOffset, style.endOffset);
        minUpdatedOffset = Math.min(minUpdatedOffset, style.startOffset);
      });

      // Render again from the first line a style changed.
      const offsetInfo = this.getOffsetInfo(minUpdatedOffset);
      this.dispatchEvent(new ContentRenderingReadyEvent(this, offsetInfo.getLineIndex()));
    }
  }

  /** @override */
  applyTextStyle(textStyle, configuration, opt_startOffset, opt_endOffset) {
    this.content_.addTextStyle(textStyle, configuration, opt_startOffset, opt_endOffset);

    const lineIndex = opt_startOffset ? this.getOffsetInfo(opt_startOffset).getLineIndex() : 0;
    this.dispatchEvent(new ContentRenderingReadyEvent(this, lineIndex));
  }

  /** @override */
  clearTextStyles(textStyle, opt_startOffset, opt_endOffset) {
    this.content_.clearTextStyles(opt_startOffset, opt_endOffset, textStyle);

    const lineIndex = opt_startOffset ? this.getOffsetInfo(opt_startOffset).getLineIndex() : 0;
    this.dispatchEvent(new ContentRenderingReadyEvent(this, lineIndex));
  }

  /**
   * Does nothing when the style already has this configuration.
   * @param {!NodeStyle} nodeStyle Node style.
   * @param {?Object|string|number} configuration The style's configuration.
   * @override
   */
  applyNodeStyle(nodeStyle, configuration) {
    const content = this.content_;
    const currentConfiguration = content.getNodeStyle(nodeStyle);
    const isConfigurationChanged =
        isObject(currentConfiguration) ?
            !equals(/** @type {!Object} */ (currentConfiguration), /** @type {!Object} */ (configuration)) :
            currentConfiguration !== configuration;

    if (isConfigurationChanged) {
      this.content_.setNodeStyle(nodeStyle, configuration);

      const selectionRange = this.selectionRange_;
      let selectionStart;
      let selectionEnd;

      // Remove the selection while the lines change, and select the same range again after.
      if (selectionRange) {
        selectionStart = selectionRange.getStartOffset().getNodeOffset();
        selectionEnd = selectionRange.getEndOffset().getNodeOffset();
        this.unselect();
      }

      this.dispatchEvent(new ContentRenderingReadyEvent(this));

      if (selectionRange) {
        this.select(selectionStart, selectionEnd);
      }
    }
  }

  /**
   * Removes a range of the content and returns it.
   * @param {number} startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end of the content; an offset at or past the end cuts nothing.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the content by
   *    default. A negative offset counts back from the end.
   * @return {!Content} The content that was cut.
   */
  cut(startOffset, opt_endOffset) {
    const offsetInfo = this.getOffsetInfo(startOffset);
    const cuttedContent = this.content_.cut(startOffset, opt_endOffset);

    this.unselect();
    this.dispatchEvent(new ContentRenderingReadyEvent(this, offsetInfo.getLineIndex()));
    return cuttedContent;
  }

  /**
   * An empty node in a selection that isn't collapsed selects an extra space, so it shows as selected.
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

    const totalLength = this.getLength();
    const startLineOffset = this.getOffsetInfo(opt_startOffset);
    const endLineOffset = this.getOffsetInfo(opt_endOffset);
    const startLineIndex = startLineOffset.getLineIndex();
    const endLineIndex = endLineOffset.getLineIndex();
    const extraSelection = !!(opt_addExtraSpace || (totalLength === 0 && !opt_isDocumentSelectionCollapsed));
    // A node out of the document only records its selection: its lines have no width
    // there, and refreshSelection() draws them when the node comes back.
    const lastLineIndex = this.getElement()?.isConnected === false ? startLineIndex - 1 : endLineIndex;
    let loopLine;

    if (lastLineIndex < startLineIndex) {
      this.extraSelection_ = extraSelection;
    }

    for (let i = startLineIndex, l = lastLineIndex; i <= l; i++) {
      loopLine = /** @type {!Line} */(this.getChildAt(i));

      if (i === endLineIndex && extraSelection) {
        this.extraSelection_ = true;
      }

      if (i === startLineIndex && i === endLineIndex) {
        loopLine.select(startLineOffset.getLineOffset(), endLineOffset.getLineOffset(), this.extraSelection_);
      } else if (i === startLineIndex) {
        loopLine.select(startLineOffset.getLineOffset(), undefined, this.extraSelection_);
      } else if (i === endLineIndex) {
        loopLine.select(0, endLineOffset.getLineOffset(), this.extraSelection_);
      } else {
        loopLine.select(undefined, undefined, this.extraSelection_);
      }
    }

    this.selectionRange_ = new NodeRange(
        /** @type {!NodeOffsetInfo} */(startLineOffset),
        /** @type {!NodeOffsetInfo} */(endLineOffset));
    this.selectionKey_ = key;
    this.selectionArgs_ = [opt_startOffset, opt_endOffset, opt_addExtraSpace, opt_isDocumentSelectionCollapsed];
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
    this.forEachChild((child) => {
      if (child instanceof Line) {
        child.showContent();
      }
    });
  }

  /** @override */
  unselect() {
    this.selectionKey_ = null;
    this.selectionArgs_ = null;
    if (this.selectionRange_) {
      const selectionRange = this.selectionRange_;
      const startOffset = selectionRange.getStartOffset();
      const endOffset = selectionRange.getEndOffset();

      if (!NodeOffsetInfo.equals(startOffset, endOffset)) {
        let startLineIndex = startOffset.getLineIndex();
        let endLineIndex = endOffset.getLineIndex();
        let loopLine;

        for (let i = startLineIndex; i <= endLineIndex; i++) {
          loopLine = /** @type {!Line} */(this.getChildAt(i));
          loopLine.unselect();
        }
      }

      this.selectionRange_ = null;
    }

    if (this.extraSelection_) {
      const lastLine = /** @type {!Line} */(this.getChildAt(this.getChildCount() - 1));
      lastLine.unselect();
      this.extraSelection_ = false;
    }
  }

  /** @override */
  isSelectedEntirely() {
    const selectionRange = this.selectionRange_;

    return selectionRange != null &&
        selectionRange.getStartOffset().getNodeOffset() === 0 &&
        selectionRange.getEndOffset().getNodeOffset() === this.getLength();
  }

  /** @override */
  getSelectedContent() {
    let selectedContent = null;
    const selectionRange = this.selectionRange_;

    if (selectionRange != null) {
      const startOffset = selectionRange.getStartOffset().getNodeOffset();
      const endOffset = selectionRange.getEndOffset().getNodeOffset();
      selectedContent = this.content_.getContentAt(startOffset, endOffset);
    }

    return selectedContent;
  }

  /** @override */
  getSelectionRange() {
    return this.selectionRange_;
  }

  /**
   * A leaf node's own element is a `<div>`; subclasses use their own, such as `<p>`.
   * @override
   */
  getOuterHtml(startOffset, opt_endOffset) {
    const element = createElement('div');
    const contentRange = this.getContent().getContentAt(startOffset, opt_endOffset);
    element.innerHTML = contentRange.toHtmlString();
    this.setNodeStyles_(element);
    return element.outerHTML;
  }

  /** @override */
  getCssClass() {
    return LeafNode.CSS_CLASS;
  }

  /** @override */
  toModel(selectedContentOnly) {
    const model = new LeafNodeModel();
    model.nodeType = this.getNodeType();
    model.content = selectedContentOnly ? this.getSelectedContent().toModel() : this.content_.toModel();
    return model;
  }

  /** @override */
  toPlainText(opt_startOffset = 0, opt_endOffset = this.getLength()) {
    return this.getContentAt(opt_startOffset, opt_endOffset).getText();
  }

  /**
   * Indents the node by one step, unless that leaves its text too narrow.
   * @param {number=} opt_startOffset Ignored: a leaf node indents as a whole.
   * @param {number=} opt_endOffset Ignored.
   * @return {boolean} Whether the indent changed.
   * @override
   */
  increaseIndent(opt_startOffset = 0, opt_endOffset = this.getLength()) {
    const content = this.getContent();
    const nodeStyles = content.getNodeStyles();
    const currentIndent = nodeStyles.indent ?? 0;
    const currentWidth = this.getWidth();

    if (currentWidth - DEFAULT_INDENT_STEP > DEFAULT_INDENT_STEP) {
      this.unselect(); // So no selection stays drawn where the lines were.
      this.getContent().setNodeStyle(NodeStyle.INDENT, currentIndent + DEFAULT_INDENT_STEP);
      this.dispatchEvent(new ContentRenderingReadyEvent(this));
      return true;
    }
    return false;
  }

  /**
   * Outdents the node by one step, down to no indent.
   * @param {number=} opt_startOffset Ignored: a leaf node outdents as a whole.
   * @param {number=} opt_endOffset Ignored.
   * @return {boolean} Whether the indent changed.
   * @override
   */
  decreaseIndent(opt_startOffset = 0, opt_endOffset = this.getLength()) {
    const content = this.getContent();
    const nodeStyles = content.getNodeStyles();
    const currentIndent = nodeStyles.indent ?? 0;

    if (currentIndent > 0) {
      this.unselect(); // So no selection stays drawn where the lines were.
      content.setNodeStyle(NodeStyle.INDENT, Math.max(currentIndent - DEFAULT_INDENT_STEP, 0));
      this.dispatchEvent(new ContentRenderingReadyEvent(this));
      return true;
    }

    return false;
  }

  /**
   * Measures the text as lines without reading the node's DOM, so a node out of the document has a
   * height too.
   * @return {number}
   * @override
   */
  getHeight() {
    const content = this.content_;
    let height = 0;

    if (content.hasContent()) {
      const lines = content.fragmentText(this.getWidth());
      for (let i = 0; i < lines.length; i++) {
        height += lines[i].getHeight();
      }
    } else {
      const sizeMap = content.getCharsSizeMap();
      for (let i = 0; i < sizeMap.length; i++) {
        height += sizeMap[i].height;
      }
    }

    // TODO: Add the height that styles of the parent branch node add, if any.

    return height;
  }

  /**
   * The width the text has: the parent branch node's width, or the document's content width for a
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

  /**
   * Subclasses implement it.
   * @return {!NodeType}
   * @override
   */
  getNodeType() {
    throw new Error('getNodeType method not implemented');
  }

  /**
   * Subclasses implement it.
   * @param {!NodeOffsetInfo} nodeOffsetInfo
   * @return {!Node}
   * @override
   */
  split(nodeOffsetInfo) {
    throw new Error('split method not implemented');
  }
}

/**
 * CSS class every leaf node's element has.
 * @type {string}
 * @override
 */
LeafNode.CSS_CLASS = 'itulau-leaf-node';
