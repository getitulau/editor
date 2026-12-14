// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Formatted text: the content of a leaf node, and of each of its
 * lines. A Content holds:
 *  - the text, kept as Unicode code points too: offsets count code points, not
 *    UTF-16 units;
 *  - its text styles: for each style name (TextStyle), the configurations of
 *    that style with the ranges they cover, as in
 *    {'font': [{'variation': 'Liberation Sans:n4', 'size': '12', 'offsets': [{'start': 0, 'end': 5}]}]}.
 *    The 'font' style must cover all of the text, because measuring needs it;
 *  - the node styles, such as alignment and indent;
 *  - the default text styles that new text in empty content takes.
 * It measures its text with the FontWidthCalculator, breaks it into lines
 * (fragmentText) and renders it as HTML (toHtmlString). Create one with
 * `new Content(text, styles)` or from its JSON model with Content.createFromModel().
 */
import {BaseNodeStyle, APPLICABLE_AREA} from '../style/node/base_node_style.ts';
import {BaseTextStyle} from '../style/text/base_text_style.ts';
import {DIRECTIONS} from '../base.ts';
import {
  NodeContentModel,
  ContentTextStyleConfigurations,
  ContentTextStyleConfiguration,
  TextAlign,
} from '../typedefs.ts';
import {FontWidthCalculator} from '../fonts/font_width_calculator.js';
import {TextStyle} from '../style/text/text_style.ts';
import {graphemeInteriors} from '../i18n/graphemes.ts';
import {charCount, clearVariationSelectors, getCharsCount, stringToCodePoints} from '../i18n/uchar.ts';
import {env} from '../env.ts';
import {createElement} from '../utils/dom.ts';
import {setStyle} from '../utils/style.ts';
import {clone, deepEquals, equals, forEach, isEmpty, unsafeClone} from '../utils/object.ts';
import {find, insertArrayAt, removeAt} from '../utils/array.ts';
import {htmlEscape, isEmptyOrWhitespace} from '../utils/string.ts';
import {KeyCodes} from '../events/key_codes.ts';
/** @import {ContentStylesModel, NodeStylesModel} from '../typedefs.ts' */
/** @import {NodeStyle} from '../style/node/node_style.ts' */
/** @import {CustomCharRendererBase} from './char/custom_char_renderer_base.ts' */

/**
 * Code point of the zero-width space that stands in for empty text, so it still has a line height.
 * @type {number}
 */
const ZERO_WIDTH_CODE = 8203;

/**
 * Markup of that zero-width space.
 * @const {string}
 */
const ZERO_WIDTH_HTML = `<span class="itulau-zwsp">&#${ZERO_WIDTH_CODE};</span>`;

/**
 * CSS class of the spans that widen the spaces of justified text.
 * @const {string}
 */
const SPACE_EXTENDER_CLASS = 'itulau-space';

/** Matches a variation selector (U+FE00 to U+FE0F). */
const VARIATION_SELECTOR = /[\uFE00-\uFE0F]/;

/**
 * Moves the ranges of text styles to where they fall once the text's variation selectors are removed: a selector
 * isn't a character of its own.
 * @param {string} text Text with variation selectors.
 * @param {!Object<string, !Array<!Object>>} textStyles Styles whose offsets count the selectors.
 * @return {!Object<string, !Array<!Object>>} The styles, with offsets that don't.
 */
function withoutVariationSelectors(text, textStyles) {
  const codePoints = stringToCodePoints(text);
  // The offset each offset of the text becomes.
  const kept = [0];
  for (let i = 0; i < codePoints.length; i++) {
    kept.push(kept[i] + (VARIATION_SELECTOR.test(String.fromCodePoint(codePoints[i])) ? 0 : 1));
  }
  const move = (offset) => kept[Math.min(Math.max(offset, 0), codePoints.length)];
  const styles = {};
  for (const name of Object.keys(textStyles)) {
    styles[name] = textStyles[name]
        .map((configuration) => ({
          ...configuration,
          'offsets': configuration['offsets']
              .map((range) => ({'start': move(range['start']), 'end': move(range['end'])}))
              .filter((range) => range['end'] > range['start']),
        }))
        .filter((configuration) => configuration['offsets'].length > 0);
  }
  return styles;
}

/**
 * Formatted text.
 */
export class Content {
  /**
   * @param {string} text The text.
   * @param {!Object<string, !Array<!Object>>} textStyles For each style name, its configurations with
   *    the ranges they cover. The 'font' style must cover all of the text: measuring needs it.
   * @param {?NodeStylesModel=} opt_nodeStyles The node styles; defaults fill in the ones left out.
   * @param {!Object<string, ?Object>=} opt_defaultStyles The text styles of empty content, which new text
   *    takes. Content with text uses the styles of its first character instead.
   * @param {!Array<number>=} opt_textCodePoints The text's code points, when the caller has them already.
   */
  constructor(text, textStyles, opt_nodeStyles, opt_defaultStyles, opt_textCodePoints) {
    if (VARIATION_SELECTOR.test(text)) {
      textStyles = withoutVariationSelectors(text, textStyles);
      text = clearVariationSelectors(text);
      opt_textCodePoints = undefined;
    }

    /**
     * The text.
     * @type {string}
     * @private
     */
    this.text_ = text;

    /**
     * The text's Unicode code points. Offsets count these.
     * @const {!Array<number>}
     * @private
     */
    this.textCodePoints_ = opt_textCodePoints || stringToCodePoints(this.text_);

    /**
     * Maps an offset to its index in the UTF-16 text, for text with characters outside the Basic Multilingual Plane.
     * Built when first read, and dropped when the text changes.
     * @type {?Map<number, number>}
     * @private
     */
    this.offsetToIndexMap_ = null;

    /**
     * Offsets that split a grapheme. Style changes leave these boundaries intact.
     * @type {?ReadonlySet<number>}
     * @private
     */
    this.graphemeInteriors_ = null;

    /**
     * The text styles: for each style name, its configurations with the ranges they cover.
     * @const {!Object<string, !Array<!Object>>}
     * @private
     */
    this.styles_ = textStyles; // TODO: Type the keys as TextStyle.

    /**
     * The node styles.
     * @const {!NodeStylesModel}
     * @private
     */
    this.nodeStyles_ = this.initializeNodeStyles_(opt_nodeStyles);

    /**
     * The text styles of empty content.
     * @type {!Object<string, ?Object>}
     * @private
     */
    this.defaultStyles_ = this.text_.length ? this.getDefaultStylesInternal_() : opt_defaultStyles || {};

    /**
     * The extra width, in pixels, that justified text spreads over its spaces.
     * @type {number}
     * @private
     */
    this.justifyOffset_ = 0;

    /**
     * Index of the last character that isn't a trailing space.
     * @private
     */
    this.visibleContentEndIndex_ = 0;

    /**
     * Cache of getTextConfigurationsForOffsets_().
     * @type {?ContentTextStyleConfigurations}
     */
    this.textConfigurationsForOffsetsCache_ = null;

    /**
     * Cache of fragmentText(), by width.
     * @const {!Map<number, !Array<!Content>>}
     * @private
     */
    this.fragmentTextMapCache_ = new Map();

    /**
     * Cache of getCharsSizeMap().
     * @type {?Array<{width: number, height: number}>}
     * @private
     */
    this.charsSizeMapCache_ = null;

    /**
     * Cache of getHeight().
     * @type {?number}
     * @private
     */
    this.heightCache_ = null;

    /**
     * @const {!FontWidthCalculator}
     * @private
     */
    this.fontWidthCalculator_ = FontWidthCalculator.getInstance();

    this.updateVisibleContentEndIndex_();
  }

  /**
   * Clears the caches, after a change.
   * @private
   */
  resetCache_() {
    this.textConfigurationsForOffsetsCache_ = null;
    this.fragmentTextMapCache_.clear();
    this.charsSizeMapCache_ = null;
    this.heightCache_ = null;
  }

  /**
   * Finds the last character that isn't a trailing space.
   * @private
   */
  updateVisibleContentEndIndex_() {
    let lastNonSpaceIndex = this.textCodePoints_.length - 1;
    let spaceCode = KeyCodes.SPACE;

    while (this.textCodePoints_[lastNonSpaceIndex] === spaceCode) {
      lastNonSpaceIndex--;
    }

    this.visibleContentEndIndex_ = lastNonSpaceIndex;
  }

  /**
   * Fills in the default configuration of the node styles a model leaves out.
   * @param {?NodeStylesModel|?Object|undefined} model
   * @return {!NodeStylesModel}
   * @private
   */
  initializeNodeStyles_(model) {
    model = model || {};
    /** @type {!Object<string, !BaseNodeStyle>} */
    const nodeStyles = env['nodeStyles'];

    for (let nodeStyle in nodeStyles) {
      if (!model.hasOwnProperty(nodeStyle)) {
        model[nodeStyle] = nodeStyles[nodeStyle].getDefaultConfiguration(APPLICABLE_AREA.CONTENT);
      }
    }

    return /** @type {!NodeStylesModel} */ (model);
  }

  /**
   * Sets one node style.
   * @param {!NodeStyle} nodeStyle
   * @param {?Object|string|number} configuration
   */
  setNodeStyle(nodeStyle, configuration) {
    this.resetCache_();

    const model = /** @type {!Object<string, ?Object|string|number>} */ (this.nodeStyles_);
    model[nodeStyle] = configuration;
  }

  /**
   * @param {!NodeStyle} nodeStyle
   * @return {?Object|string} The node style's configuration.
   */
  getNodeStyle(nodeStyle) {
    const model = /** @type {!Object<string, ?Object|string>} */ (this.nodeStyles_);
    return model[nodeStyle];
  }

  /**
   * @return {?TextAlign}
   */
  getTextAlign() {
    return this.nodeStyles_.textAlign;
  }

  /**
   * @param {!TextAlign} value
   */
  setTextAlign(value) {
    this.resetCache_();

    this.nodeStyles_.textAlign = value;
  }

  /**
   * @return {!NodeStylesModel}
   */
  getNodeStyles() {
    return this.nodeStyles_;
  }

  /**
   * Sets the text styles of empty content.
   * @param {!Object<string, ?Object>} defaultStyles
   */
  setDefaultStyles(defaultStyles) {
    this.resetCache_();

    this.defaultStyles_ = defaultStyles;
  }

  /**
   * Gets the text styles in a range, without their ranges: by default, the styles of the first character.
   * @param {number=} opt_startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end.
   * @return {!Object<string, ?Object>}
   * @private
   */
  getDefaultStylesInternal_(opt_startOffset, opt_endOffset) {
    let resultStyles = {};

    if (this.hasContent()) {
      let inlineStyles = this.styles_;
      let startOffset = opt_startOffset ? opt_startOffset : 0;
      let endOffset = opt_endOffset ? opt_endOffset : 1;

      for (let textStyle in inlineStyles) {
        inlineStyles[textStyle].forEach(function(configuration) {
          let newOffsets = [];

          configuration['offsets'].forEach(function(offset) {
            if (endOffset > offset['start'] && startOffset < offset['end']) {
              let newStartOffset = Math.max(offset['start'] - startOffset, 0);
              let newEndOffset =
                  Math.min(endOffset, offset['end']) - Math.max(startOffset, offset['start']) + newStartOffset;
              let newOffsetDefinition = {
                'start': newStartOffset,
                'end': newEndOffset
              };
              newOffsets.push(newOffsetDefinition);
            }
          });

          // A style that covers part of the range applies.
          if (newOffsets.length) {
            let newConfiguration = clone(configuration);
            delete newConfiguration['offsets'];
            resultStyles[textStyle] = newConfiguration;
          }
        });
      }
    }

    return resultStyles;
  }

  /**
   * @return {!Object<string, ?Object>} The text styles new text at the start takes: the first
   *    character's styles, or for empty content its default styles.
   */
  getDefaultStyles() {
    return this.text_.length ?
        this.getDefaultStylesInternal_() : this.defaultStyles_;
  }

  /**
   * Applies a configuration of a text style to a range. An equal configuration of the style extends to
   * cover the range; the style's other configurations are cleared from it, so configurations of one
   * style never overlap. Styling empty content, or from offset 0, sets the default styles too.
   * @param {!TextStyle} textStyle Text style name.
   * @param {!Object<string, !Object>} configuration The style's configuration.
   * @param {number=} opt_startOffset The zero-based offset where the style starts; the start of the text
   *    by default. A negative offset counts back from the end. At or past the end, nothing is styled.
   * @param {number=} opt_endOffset The zero-based offset where the style ends; the end of the text by
   *    default. A negative offset counts back from the end.
   */
  addTextStyle(textStyle, configuration, opt_startOffset, opt_endOffset) {
    this.resetCache_();

    let length = this.getLength();
    let inlineStyles = this.styles_;
    let configurationData = clone(configuration);
    let definedConfiguration = this.getDefinedTextConfiguration_(textStyle, configurationData);
    let isStyleDefined = inlineStyles.hasOwnProperty(textStyle);

    const updateDefaults = () => {
      if (this.text_.length === 0 || opt_startOffset === 0) {
        this.defaultStyles_[textStyle] = clone(configuration);
      }
    };

    // Negative offsets count back from the end.
    if (opt_startOffset === undefined) {
      opt_startOffset = 0;
    } else {
      opt_startOffset = opt_startOffset >= 0 ? opt_startOffset : length + opt_startOffset;
    }

    if (opt_endOffset === undefined) {
      opt_endOffset = length;
    } else {
      opt_endOffset = opt_endOffset >= 0 ? opt_endOffset : length + opt_endOffset;
    }

    // An empty or out-of-range range changes only the defaults.
    if (opt_startOffset >= opt_endOffset ||
        opt_startOffset < 0 ||
        opt_startOffset >= length ||
        opt_endOffset > length) {
      updateDefaults();
      return;
    }

    // Clear the range of the style's other configurations.
    if ((definedConfiguration == null && isStyleDefined && inlineStyles[textStyle].length > 0) ||
        (isStyleDefined && inlineStyles[textStyle].length > 1)) {
      this.clearTextStyles(opt_startOffset, opt_endOffset, textStyle);
    }

    if (definedConfiguration) {
      // An equal configuration: merge the range with its ranges that touch or overlap it.
      let offsets = definedConfiguration['offsets'];
      let resultOffsets = [];

      while (offsets.length !== 0) {
        let offset = offsets.pop();

        if ((opt_startOffset >= offset['start'] &&
            opt_startOffset <= offset['end']) ||
            (opt_endOffset >= offset['start'] &&
                opt_endOffset <= offset['end']) ||
            (offset['start'] >= opt_startOffset &&
                offset['end'] <= opt_endOffset)) {
          opt_startOffset = Math.min(offset['start'], opt_startOffset);
          opt_endOffset = Math.max(offset['end'], opt_endOffset);
        } else {
          resultOffsets.push(offset);
        }
      }

      resultOffsets.push({
        start: opt_startOffset,
        end: opt_endOffset
      });

      definedConfiguration['offsets'] = resultOffsets;

      // Clearing the range may have removed it; put it back.
      if (inlineStyles[textStyle].indexOf(definedConfiguration) === -1) {
        inlineStyles[textStyle].push(definedConfiguration);
      }
    } else {
      configurationData['offsets'] = [{
        start: opt_startOffset,
        end: opt_endOffset
      }];

      if (!inlineStyles[textStyle]) {
        inlineStyles[textStyle] = [];
      }

      inlineStyles[textStyle].push(configurationData);
    }

    updateDefaults();
  }

  /**
   * @return {string} The text.
   */
  getText() {
    return this.text_;
  }

  /**
   * Sets the extra width that justified text spreads over its spaces.
   * @param {number} offset Width in pixels.
   */
  setJustifyOffset(offset) {
    this.resetCache_();

    this.justifyOffset_ = offset;
  }

  /**
   * @return {number} The extra width, in pixels, that justified text spreads over its spaces.
   */
  getJustifyOffset() {
    return this.justifyOffset_;
  }

  /**
   * @return {!Array<number>} The text's code points.
   */
  getTextCodePoints() {
    return this.textCodePoints_;
  }

  /**
   * @param {number} offset A position between code points.
   * @param {!DIRECTIONS=} direction Which edge to take if the offset splits a grapheme.
   * @return {number} The offset itself at a boundary, or the edge in that direction.
   */
  getGraphemeBoundary(offset, direction = DIRECTIONS.FORWARD) {
    if (offset <= 0 || offset >= this.getLength()) {
      return offset;
    }
    this.graphemeInteriors_ ??= graphemeInteriors(this.text_);
    while (this.graphemeInteriors_.has(offset)) {
      offset += direction === DIRECTIONS.BACKWARD ? -1 : 1;
    }
    return offset;
  }

  /**
   * @return {boolean} Whether there is any text.
   */
  hasContent() {
    return this.text_.length > 0;
  }

  /**
   * @return {!Object<string, !Array<!Object>>} The text styles, with their ranges.
   */
  getTextStyles() {
    return this.styles_;
  }

  /**
   * Gets the text in a range.
   * @param {number} startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the text by
   *    default. A negative offset counts back from the end.
   * @return {string}
   */
  getTextAt(startOffset, opt_endOffset) {
    let length = this.getLength();
    let startIndex = this.getTextIndexForOffset(startOffset >= 0 ? startOffset : length + startOffset);
    let endIndex = opt_endOffset !== undefined ?
        this.getTextIndexForOffset(opt_endOffset >= 0 ? opt_endOffset : length + opt_endOffset) :
        this.text_.length;
    return this.text_.slice(startIndex, endIndex);
  }

  /**
   * Copies a range of the content, with its text styles and node styles.
   * @param {number} startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end; an offset at or past the end gives empty content.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the text by
   *    default. A negative offset counts back from the end.
   * @return {!Content}
   */
  getContentAt(startOffset, opt_endOffset) {
    // Negative offsets count back from the end.
    let length = this.getLength();
    startOffset = startOffset >= 0 ? startOffset : length + startOffset;
    if (opt_endOffset === undefined) {
      opt_endOffset = length;
    } else {
      opt_endOffset = opt_endOffset >= 0 ? opt_endOffset : length + opt_endOffset;
    }

    const modifiedNodeStyles = BaseNodeStyle.getModifiedNodeStyles(env['nodeStyles'], this.nodeStyles_);
    let startIndex = this.getTextIndexForOffset(startOffset);
    let endIndex = this.getTextIndexForOffset(opt_endOffset);
    let newText = this.text_.slice(startIndex, endIndex);
    let resultStyles = {};
    let newTextCodePoints = this.textCodePoints_.slice(startOffset, opt_endOffset);
    let styles = this.styles_;

    if (newText.length > 0) {
      for (let style in styles) {
        styles[style].forEach(function(configuration) {
          let newOffsets = [];

          configuration['offsets'].forEach(function(offset) {
            if (/** @type {number} */(opt_endOffset) > offset['start'] && startOffset < offset['end']) {
              let newStartOffset = Math.max(offset['start'] - startOffset, 0);
              let newEndOffset =
                  Math.min(opt_endOffset, offset['end']) - Math.max(startOffset, offset['start']) + newStartOffset;
              let newOffsetDefinition = {
                'start': newStartOffset,
                'end': newEndOffset
              };
              newOffsets.push(newOffsetDefinition);
            }
          });

          // The part of the style inside the range goes with the copy.
          if (newOffsets.length) {
            let newConfiguration = clone(configuration);
            newConfiguration['offsets'] = newOffsets;

            if (!resultStyles[style]) {
              resultStyles[style] = [];
            }

            resultStyles[style].push(newConfiguration);
          }
        });
      }
    }

    return new Content(newText, resultStyles, modifiedNodeStyles, {}, newTextCodePoints);
  }

  /**
   * Breaks the text into lines that fit a width: at the whitespace after a word, or between the
   * graphemes of a word too wide for a line. Each line but the last gets the extra width that
   * justification spreads over it. Cached by width.
   * @param {number} maxWidth The width of a line, in pixels.
   * @return {!Array<!Content>} One Content per line.
   */
  fragmentText(maxWidth) {
    if (this.fragmentTextMapCache_.has(maxWidth)) {
      return this.fragmentTextMapCache_.get(maxWidth);
    }

    /** @type {!Array<!Content>} */
    let fragments = [];
    /** @type {!Array<{
     *     startOffset:number,
     *     endOffset:number,
     *     justifyOffset:number
     * }>}
     */
    let contentMatrix = [];
    let wordsWidthsMap = this.getWordsWidthsMap();
    let loopContentWidth = 0;
    let loopLineStartOffset = -1;

    // Work out the range of each line.
    for (let i = 0, l = wordsWidthsMap.length; i < l; i++) {
      let word = wordsWidthsMap[i];

      if (loopLineStartOffset === -1) {
        loopLineStartOffset = word.startOffset;
      }

      if (loopContentWidth + word.widthWithoutLeadingWhitespace >= maxWidth) {
        // A word wider than a line breaks between graphemes.
        if (word.widthWithoutLeadingWhitespace >= maxWidth) {
          // End the line before it.
          if (loopLineStartOffset < word.startOffset) {
            contentMatrix.push({
              startOffset: loopLineStartOffset,
              endOffset: wordsWidthsMap[i - 1].endOffset,
              justifyOffset: 0
            });
          }

          loopLineStartOffset = word.startOffset;
          loopContentWidth = 0;
          for (let start = word.startOffset; start < word.endOffset;) {
            const end = this.getGraphemeBoundary(start + 1);
            let width = 0;
            for (let offset = start; offset < end; offset++) {
              width += word.charsMap[offset - word.startOffset];
            }
            // A single grapheme wider than the line still belongs on it.
            if (start > loopLineStartOffset && loopContentWidth + width > maxWidth) {
              contentMatrix.push({startOffset: loopLineStartOffset, endOffset: start, justifyOffset: 0});
              loopLineStartOffset = start;
              loopContentWidth = 0;
            }
            loopContentWidth += width;
            start = end;
          }
        } else {
          if (loopLineStartOffset === word.startOffset) {
            contentMatrix.push({
              startOffset: loopLineStartOffset,
              endOffset: word.endOffset,
              justifyOffset: maxWidth - loopContentWidth
            });

            loopLineStartOffset = -1;
            loopContentWidth = 0;
          } else {
            contentMatrix.push({
              startOffset: loopLineStartOffset,
              endOffset: wordsWidthsMap[i - 1].endOffset,
              justifyOffset: maxWidth - loopContentWidth +
                  wordsWidthsMap[i - 1].width -
                  wordsWidthsMap[i - 1].widthWithoutLeadingWhitespace
            });

            loopLineStartOffset = word.startOffset;
            loopContentWidth = word.width;
          }
        }
      } else {
        loopContentWidth += word.width;
      }

      // A combining mark without a base can occupy a line even though it has no width.
      if (i + 1 === l && loopLineStartOffset !== -1) {
        contentMatrix.push({
          startOffset: loopLineStartOffset,
          endOffset: word.endOffset,
          justifyOffset: 0 // The last line isn't justified.
        });
      }
    }

    // A character's size doesn't depend on where it is, so each line takes its characters' sizes from here.
    const charsSizeMap = this.getCharsSizeMap();
    for (let i = 0, l = contentMatrix.length; i < l; i++) {
      let offset = contentMatrix[i];
      let content = this.getContentAt(offset.startOffset, offset.endOffset);
      content.setJustifyOffset(offset.justifyOffset);
      if (offset.endOffset > offset.startOffset) {
        content.charsSizeMapCache_ = charsSizeMap.slice(offset.startOffset, offset.endOffset);
      }
      fragments.push(content);
    }

    this.fragmentTextMapCache_.set(maxWidth, fragments);

    return fragments;
  }

  /**
   * Measures each word of the text: its range, its width with and without the whitespace at its end, and
   * each character's width. By default a word ends after the whitespace that follows it (see getWords).
   * The fields named "LeadingWhitespace" are about that whitespace at the word's end.
   * @param {!RegExp|string=} opt_separator Where to split the text instead, as for String#split.
   * @param {boolean=} opt_skipSpaces Whether to leave out the parts that are only whitespace.
   * @return {!Array<{
   *    startOffset:number,
   *    endOffset:number,
   *    endOffsetWithoutLeadingWhitespace:number,
   *    width:number,
   *    widthWithoutLeadingWhitespace:number,
   *    charsMap:!Array<number>
   *    }>}
   */
  getWordsWidthsMap(opt_separator, opt_skipSpaces = false) {
    const wordList =
        opt_separator ? this.text_.split(opt_separator).filter((item) => item.length > 0) : this.getWords();
    const charsSizeMap = this.getCharsSizeMap();
    const wordsWidthsMap = [];
    let splitOffset = 0;
    let endOffset = 0;

    for (const part of wordList) {
      // A separator can carry a mark, as in a keycap starting with '#'. Keep the mark with its base.
      const loopStartOffset = endOffset;
      const splitStart = splitOffset;
      splitOffset += getCharsCount(part);
      endOffset = this.getGraphemeBoundary(splitOffset);
      if (loopStartOffset === endOffset) {
        continue;
      }
      const text = loopStartOffset === splitStart && endOffset === splitOffset ?
          part : this.getTextAt(loopStartOffset, endOffset);
      const loopCharsMap = [];
      let loopWidth = 0;
      let loopCharWidth = 0;
      let widthWithLeadingWhitespace = 0;
      let widthWithoutLeadingWhitespace = 0;
      const loopEndOffsetWithoutLeadingWhitespace = loopStartOffset + getCharsCount(text.trim());

      for (let j = loopStartOffset, k = j + 1; j < endOffset; j++, k++) {
        loopCharWidth = charsSizeMap[j].width;
        loopCharsMap.push(loopCharWidth);
        loopWidth += loopCharWidth;

        if (k === endOffset) {
          widthWithLeadingWhitespace = loopWidth;
        }

        if (k === loopEndOffsetWithoutLeadingWhitespace) {
          widthWithoutLeadingWhitespace = loopWidth;
        }
      }

      if (opt_skipSpaces && isEmptyOrWhitespace(text)) {
        continue;
      }

      wordsWidthsMap.push({
        startOffset: loopStartOffset,
        endOffset: endOffset,
        endOffsetWithoutLeadingWhitespace: loopEndOffsetWithoutLeadingWhitespace,
        width: widthWithLeadingWhitespace,
        widthWithoutLeadingWhitespace: widthWithoutLeadingWhitespace,
        charsMap: loopCharsMap
      });
    }

    return wordsWidthsMap;
  }

  /**
   * Measures each character with its font. Empty content measures one zero-width space in its default
   * font, which gives it a height. Cached.
   * @return {!Array<{width: number, height: number}>} Each character's size in pixels.
   */
  getCharsSizeMap() {
    if (this.charsSizeMapCache_ !== null) {
      return this.charsSizeMapCache_;
    }

    const fontWidthCalculator = this.fontWidthCalculator_;
    const charsSizeMap = [];

    if (this.hasContent()) {
      const textCodePoints = this.textCodePoints_;

      this.forEachTextConfigurationSegment_((configurations, startOffset, endOffset) => {
        const configuration = configurations.configuration;
        const fontStyle = configuration.get(TextStyle.FONT);
        for (let i = startOffset; i < endOffset; i++) {
          charsSizeMap[i] = fontWidthCalculator.getCharSizeByCharCode(
              textCodePoints[i],
              fontStyle['variation'],
              fontStyle['size'],
              configurations.widthCallback,
              configurations.widthCallbackStyle
          );
        }
      });
    } else {
      const fontStyle = this.defaultStyles_[TextStyle.FONT];
      charsSizeMap[0] =
          fontWidthCalculator.getCharSizeByCharCode(ZERO_WIDTH_CODE, fontStyle['variation'], fontStyle['size']);
    }

    this.charsSizeMapCache_ = charsSizeMap;

    return charsSizeMap;
  }

  /**
   * @return {number} The height of the tallest character, in pixels, as the line renders: the spaces after the last
   *     visible character collapse, so they don't count unless the text has nothing else. Cached.
   */
  getHeight() {
    if (this.heightCache_ !== null) {
      return this.heightCache_;
    }
    const sizeMap = this.getCharsSizeMap();
    const end = this.visibleContentEndIndex_ >= 0 ? this.visibleContentEndIndex_ + 1 : sizeMap.length;
    let height = 0;

    for (let i = 0; i < end; i++) {
      const size = sizeMap[i];
      height = Math.max(size.height, height);
    }
    this.heightCache_ = height;

    return height;
  }

  /**
   * Splits the text into segments where its text styles don't change. For the offset where each segment
   * starts, it gathers the styles there: their configurations, their CSS, the markup that wraps the text
   * and any width callback. Cached.
   * @return {!ContentTextStyleConfigurations}
   * @private
   */
  getTextConfigurationsForOffsets_() {
    if (this.textConfigurationsForOffsetsCache_ !== null) {
      return this.textConfigurationsForOffsetsCache_;
    }

    /** @const {!Map<number, !ContentTextStyleConfiguration>} */
    const offsetMap = new Map();
    const offsetsSet = new Set();
    const textStyles = env['textStyles'];
    const inlineStyles = this.styles_;

    if (inlineStyles['font'] === undefined) {
      throw new Error('"font" text style should always be defined in the ' +
          'configuration if you need to calculate text width. "font" ' +
          'configuration should cover all text content.');
    }

    for (let style in inlineStyles) {
      if (!textStyles[style]) {
        throw new Error('Text style "' + style + '" is not defined! Please check your env configuration.');
      }

      inlineStyles[style].forEach((configuration) => {
        configuration['offsets'].forEach((offset) => {
          const startOffset = Number(offset['start']);
          const end = Number(offset['end']);
          offsetsSet.add(startOffset);
          offsetsSet.add(end);
        });
      });
    }

    const offsetsList = Array.from(offsetsSet);
    offsetsList.sort((a, b) => a - b);

    for (const style in inlineStyles) {
      for (const configuration of inlineStyles[style]) {
        const textStyle = textStyles[style];
        const textStylesMap = textStyle.getStylesMap(configuration);
        const wraps = [];
        let widthCallback;

        // A style that wraps its text in markup.
        if (textStyle.getHtmlWrap !== BaseTextStyle.prototype.getHtmlWrap) {
          wraps.push(textStyle.getHtmlWrap(configuration));
        }

        // A style that measures its text itself.
        if (textStyle.getWidth !== BaseTextStyle.prototype.getWidth) {
          widthCallback = textStyle.getWidth;
        }

        for (const offsets of configuration['offsets']) {
          const startOffset = Number(offsets['start']);
          const endOffset = Number(offsets['end']);

          offsetsList.every((offset) => {
            if (offset >= startOffset && offset < endOffset) {
              const map = offsetMap.get(offset) || new ContentTextStyleConfiguration();

              const config = clone(configuration);
              delete config['offsets'];
              map.configuration.set(style, config);

              // CSS properties that two styles both set, such as text-decoration, combine their values.
              for (const textStylesMapKey in textStylesMap) {
                if (map.styles.hasOwnProperty(textStylesMapKey) &&
                    map.styles[textStylesMapKey] !== textStylesMap[textStylesMapKey]) {
                  const values = map.styles[textStylesMapKey].split(' ')
                      .concat(textStylesMap[textStylesMapKey].split(' '));
                  map.styles[textStylesMapKey] = Array.from(new Set(values)).join(' ');
                } else {
                  map.styles[textStylesMapKey] = textStylesMap[textStylesMapKey];
                }
              }

              if (wraps.length > 0) {
                map.wraps = wraps;
              }

              if (widthCallback !== undefined) {
                if (map.widthCallback !== undefined) {
                  throw new Error('We can\'t have several width callbacks in the same segment');
                }
                map.widthCallback = widthCallback;
                map.widthCallbackStyle = style;
              }

              offsetMap.set(offset, map);
            } else if (offset === endOffset) {
              if (!offsetMap.has(endOffset)) {
                offsetMap.set(offset, new ContentTextStyleConfiguration());
              }
              return false; // Exit loop.
            }
            return true; // Continue loop.
          });
        }
      }
    }

    const result = new ContentTextStyleConfigurations();
    result.offsets = offsetsList;
    result.configurations = offsetMap;

    this.textConfigurationsForOffsetsCache_ = result;

    return result;
  }

  /**
   * Calls a function for each segment where the text styles don't change, with the segment's styles,
   * start and end. The function returns false to stop.
   * @param {function(!ContentTextStyleConfiguration, number, number)} callback
   * @private
   */
  forEachTextConfigurationSegment_(callback) {
    const configsByOffset = this.getTextConfigurationsForOffsets_();
    const offsetsList = configsByOffset.offsets;
    for (let i = 0; i < offsetsList.length; i++) {
      const startOffset = offsetsList[i];
      const configurations = configsByOffset.configurations.get(startOffset);

      // The last offset only ends the last segment: it has no styles.
      if (configurations.configuration.size > 0) {
        const endOffset = offsetsList[i + 1];
        const result = callback(configurations, Number(startOffset), Number(endOffset));

        if (result === false) {
          break;
        }
      }
    }
  }

  /**
   * @return {number} The width of the whitespace at the end of the text, in pixels.
   */
  getLeadingWhitespaceWidth() {
    const wordsWidthsMap = this.getWordsWidthsMap();
    const lastWordIndex = wordsWidthsMap.length - 1;
    const lastWord = wordsWidthsMap[lastWordIndex];
    return lastWord != null ? lastWord.width - lastWord.widthWithoutLeadingWhitespace : 0;
  }

  /**
   * Inserts content, with its text styles, at an offset.
   * @param {!Content} content The content to insert. Its text styles can't be empty.
   * @param {number} offset The character offset to insert at. Can't be negative.
   */
  insertContentAt(content, offset) {
    if (content.getLength() === 0) {return;}

    if (isEmpty(content.getTextStyles())) {
      throw new Error('Inline text styles should be defined!');
    }

    this.resetCache_();

    const textIndex = this.getTextIndexForOffset(offset);
    const textLength = content.getLength();
    const componentTextStyles = this.styles_;
    const textToInsert = clearVariationSelectors(content.getText());

    this.text_ = this.text_.substr(0, textIndex) + textToInsert + this.text_.substr(textIndex);

    this.updateVisibleContentEndIndex_();

    insertArrayAt(this.textCodePoints_, content.getTextCodePoints(), offset);

    this.offsetToIndexMap_ = null;
    this.graphemeInteriors_ = null;

    // Split a style range the insertion falls inside, and shift the ranges after it.
    for (let textStyle in componentTextStyles) {
      const configurations = componentTextStyles[textStyle];
      configurations.forEach(function(configuration) {
        configuration['offsets'].forEach(function(offsets) {
          if (offset > offsets['start'] && offset < offsets['end']) {
            configuration['offsets'].push({
              'start': offset + textLength,
              'end' : offsets['end'] + textLength
            });
            offsets['end'] = offset;
          }

          if (offset <= offsets['start']) {
            offsets['start'] += textLength;
            offsets['end'] += textLength;
          }
        });
      });
    }

    // Apply the inserted content's styles.
    const styles = content.styles_;
    for (let style in styles) {
      let configurations = styles[style];
      configurations.forEach(function(configuration) {
        let configurationData = clone(configuration);
        delete configurationData['offsets'];

        configuration['offsets'].forEach(function(offsets) {
          this.addTextStyle(style, configurationData, offset + offsets['start'], offset + offsets['end']);
        }, this);
      }, this);
    }

    // Text inserted at the start sets the default styles.
    if (offset === 0 && this.hasContent()) {
      this.defaultStyles_ = this.getDefaultStylesInternal_();
    }
  }

  /**
   * Appends content at the end.
   * @param {!Content} text The content to append.
   */
  appendText(text) {
    this.insertContentAt(text, this.getLength());
  }

  /**
   * Finds the style's configuration that equals the given one, ranges aside.
   * @param {!TextStyle} textStyle Text style.
   * @param {!Object<string, !Object>} configuration The configuration to look for.
   * @return {?Object}
   * @private
   */
  getDefinedTextConfiguration_(textStyle, configuration) {
    const inlineStyles = this.styles_;
    let resultConfiguration = null;

    if (inlineStyles.hasOwnProperty(textStyle)) {
      resultConfiguration = find(inlineStyles[textStyle], function(styleConfig) {
            let cleanConfig = clone(styleConfig);
            delete cleanConfig['offsets'];
            return equals(cleanConfig, configuration);
          });
    }

    return resultConfiguration;
  }

  /**
   * Clears text styles in a range. Clearing empty content, or from offset 0, clears the default styles too.
   * @param {number=} opt_startOffset The zero-based offset at which to begin; 0 by default.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the text by
   *    default.
   * @param {!TextStyle=} opt_style The style to clear; every style by default.
   */
  clearTextStyles(opt_startOffset = 0, opt_endOffset = this.getLength(), opt_style) {
    this.resetCache_();

    let startOffset = opt_startOffset;
    let endOffset = opt_endOffset;
    let inlineStyles = this.styles_;

    for (let textStyle in inlineStyles) {
      if (opt_style == null || textStyle === opt_style) {
        let currentStyle = inlineStyles[textStyle];

        for (let ci = 0, cl = currentStyle.length; ci < cl; ci++) {
          let configuration = currentStyle[ci];
          let offsets = configuration['offsets'];

          for (let i = 0, l = offsets.length; i < l; i++) {
            let offset = offsets[i];

            if (endOffset > offset['start'] &&
                startOffset < offset['end']) {

              // The range covers the style's range: remove it. Otherwise shorten it, or split it in two.
              if (startOffset <= offset['start'] && endOffset >= offset['end']) {
                removeAt(offsets, i); i--; l--;
              } else if (startOffset <= offset['start']) {
                offset['start'] = Math.max(endOffset, offset['start']);
              } else if (endOffset >= offset['end']) {
                offset['end'] = Math.min(startOffset, offset['end']);
              } else {
                let offset1 = {'start': offset['start'], 'end': startOffset};
                let offset2 = {'start': endOffset, 'end': offset['end']};

                removeAt(offsets, i); i--; l--;
                offsets.push(offset1);
                offsets.push(offset2);
              }
            }

            // A configuration with no ranges left goes, and so does a style with no configurations.
            if (offsets.length === 0) {
              if (currentStyle.length === 1) {
                delete inlineStyles[textStyle];
              } else {
                removeAt(currentStyle, ci); ci--; cl--;
              }
            }
          }
        }
      }
    }

    if (this.text_.length === 0 || opt_startOffset === 0) {
      const defaultStyles = this.defaultStyles_;
      for (let textStyle in defaultStyles) {
        if (opt_style == null || textStyle === opt_style) {
          delete defaultStyles[textStyle];
        }
      }
    }
  }

  /**
   * Removes a range of the content and returns it, with its text styles.
   * @param {number} startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end; an offset at or past the end cuts nothing.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the text by
   *    default. A negative offset counts back from the end.
   * @return {!Content} The content that was cut.
   */
  cut(startOffset, opt_endOffset) {
    this.resetCache_();

    // Negative offsets count back from the end.
    let length = this.getLength();
    startOffset = startOffset >= 0 ? startOffset : length + startOffset;
    if (opt_endOffset === undefined) {
      opt_endOffset = length;
    } else {
      opt_endOffset = opt_endOffset >= 0 ? opt_endOffset : length + opt_endOffset;
    }

    let resultStyles = {};
    let styles = this.styles_;
    let startIndex = this.getTextIndexForOffset(startOffset);
    let endIndex = this.getTextIndexForOffset(opt_endOffset);

    if (length > 0) {
      for (let style in styles) {
        let currentStyle = styles[style];
        for (let ci = 0, cl = currentStyle.length; ci < cl; ci++) {
          let cutOffsets = [];
          let configuration = currentStyle[ci];
          let offsets = configuration['offsets'];
          let offsetsLength = offsets.length;

          for (let i = 0; i < offsetsLength; i++) {
            let offset = offsets[i];
            if (opt_endOffset > offset['start'] && startOffset < offset['end']) {
              let cutStartOffset = Math.max(offset['start'] - startOffset, 0);
              let cutEndOffset =
                  Math.min(opt_endOffset, offset['end']) - Math.max(startOffset, offset['start']) + cutStartOffset;
              let cutOffset = {'start': cutStartOffset, 'end': cutEndOffset};

              if (startOffset <= offset['start'] && opt_endOffset >= offset['end']) {
                removeAt(offsets, i);
                i--; offsetsLength--;
              } else {
                offset['start'] = Math.min(startOffset, offset['start']);
                offset['end'] -= cutEndOffset;
              }

              cutOffsets.push(cutOffset);
            } else if (offset['start'] >= opt_endOffset) {
              let shiftTo = opt_endOffset - startOffset;
              offset['start'] -= shiftTo;
              offset['end'] -= shiftTo;
            }
          }

          // Merge ranges that now touch.
          for (let i = 0; i < offsetsLength; i++) {
            let offset1 = offsets[i];
            for (let j = i + 1; j < offsetsLength; j++) {
              let offset2 = offsets[j];
              if (offset1['end'] === offset2['start'] || offset1['start'] === offset2['end']) {
                removeAt(offsets, i);
                removeAt(offsets, j - 1);

                offsets.push({
                  'start': Math.min(offset1['start'], offset2['start']),
                  'end': Math.max(offset1['end'], offset2['end'])
                });

                i--; j--; offsetsLength--;
              }
            }
          }

          // The cut part of the configuration goes with the result.
          if (cutOffsets.length) {
            let newConfiguration = unsafeClone(configuration);
            newConfiguration['offsets'] = cutOffsets;

            if (!resultStyles[style]) {
              resultStyles[style] = [];
            }

            resultStyles[style].push(newConfiguration);
          }

          // A configuration with no ranges left goes, and so does a style with no configurations.
          if (offsets.length === 0) {
            if (currentStyle.length === 1) {
              delete styles[style];
            } else {
              removeAt(currentStyle, ci);
              ci--; cl--;
            }
          }
        }
      }
    }

    let text = this.text_.slice(startIndex, endIndex);
    this.text_ = this.text_.slice(0, startIndex) + this.text_.slice(endIndex);

    this.updateVisibleContentEndIndex_();

    this.textCodePoints_.splice(startOffset, opt_endOffset - startOffset);

    this.offsetToIndexMap_ = null;
    this.graphemeInteriors_ = null;

    // Text cut from the start sets new default styles.
    if (startOffset === 0 && this.hasContent()) {
      this.defaultStyles_ = this.getDefaultStylesInternal_();
    }

    // Empty cut content takes the styles where it was cut.
    let defaultStyles = {};
    if (text.length === 0) {
      if (startOffset === 0) {
        defaultStyles = this.defaultStyles_;
      } else {
        defaultStyles = this.getDefaultStylesInternal_(this.getLength() - 1, this.getLength());
      }
    }

    const modifiedNodeStyles = BaseNodeStyle.getModifiedNodeStyles(env['nodeStyles'], this.nodeStyles_);

    return new Content(text, resultStyles, modifiedNodeStyles, defaultStyles);
  }

  /**
   * Cuts the word at an index (see getWords) out of the content.
   * @param {number} index The word's index. A negative index counts back from the last word.
   * @param {boolean=} opt_stripsLeadingWhitespace Whether to leave the whitespace after the word.
   * @return {?Content} The word, or null if there is no word at the index.
   */
  cutWordAt(index, opt_stripsLeadingWhitespace) {
    this.resetCache_();

    let wordList = this.getWords();
    index = index >= 0 ? index : wordList.length + index;

    if (wordList.length <= index) {
      return null;
    }

    let startOffset = 0;
    let endOffset = 0;
    let loopWord;

    for (let i = 0; i <= index; i++) {
      startOffset = endOffset;
      loopWord = (i === index && opt_stripsLeadingWhitespace) ? wordList[i].trimEnd() : wordList[i];
      endOffset += getCharsCount(loopWord);
    }

    return this.cut(startOffset, endOffset);
  }

  /**
   * Removes a range of the text, and updates the ranges of the text styles.
   * @param {number} startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the text by
   *    default. A negative offset counts back from the end.
   */
  removeAt(startOffset, opt_endOffset) {
    this.resetCache_();

    // Negative offsets count back from the end.
    let length = this.getLength();
    startOffset = startOffset >= 0 ? startOffset : length + startOffset;
    if (opt_endOffset === undefined) {
      opt_endOffset = length;
    } else {
      opt_endOffset = opt_endOffset >= 0 ? opt_endOffset : length + opt_endOffset;
    }

    let startIndex = this.getTextIndexForOffset(startOffset);
    let endIndex = this.getTextIndexForOffset(opt_endOffset);
    let inlineStyles = this.styles_;

    if (length > 0) {
      for (let textStyle in inlineStyles) {
        let currentStyle = inlineStyles[textStyle];
        for (let ci = 0, cl = currentStyle.length; ci < cl; ci++) {
          let configuration = currentStyle[ci];
          let offsets = configuration['offsets'];
          let offsetsLength = offsets.length;

          for (let i = 0; i < offsetsLength; i++) {
            let offset = offsets[i];
            if (opt_endOffset > offset['start'] && startOffset < offset['end']) {
              let cutStartOffset = Math.max(offset['start'] - startOffset, 0);
              let cutEndOffset =
                  Math.min(opt_endOffset, offset['end']) - Math.max(startOffset, offset['start']) + cutStartOffset;

              if (startOffset <= offset['start'] && opt_endOffset >= offset['end']) {
                removeAt(offsets, i);
                i--; offsetsLength--;
              } else {
                offset['start'] = Math.min(startOffset, offset['start']);
                offset['end'] -= cutEndOffset;
              }
            } else if (offset['start'] >= opt_endOffset) {
              let shiftTo = opt_endOffset - startOffset;
              offset['start'] -= shiftTo;
              offset['end'] -= shiftTo;
            }
          }

          // Merge ranges that now touch.
          for (let i = 0; i < offsetsLength; i++) {
            let offset1 = offsets[i];
            for (let j = i + 1; j < offsetsLength; j++) {
              let offset2 = offsets[j];
              if (offset1['end'] === offset2['start'] || offset1['start'] === offset2['end']) {
                removeAt(offsets, i);
                removeAt(offsets, j - 1);

                offsets.push({
                  'start': Math.min(offset1['start'], offset2['start']),
                  'end': Math.max(offset1['end'], offset2['end'])
                });

                i--; j--; offsetsLength--;
              }
            }
          }

          // A configuration with no ranges left goes, and so does a style with no configurations.
          if (offsets.length === 0) {
            if (currentStyle.length === 1) {
              delete inlineStyles[textStyle];
            } else {
              removeAt(currentStyle, ci); ci--; cl--;
            }
          }
        }
      }
    }

    this.text_ = this.text_.slice(0, startIndex) + this.text_.slice(endIndex);

    this.updateVisibleContentEndIndex_();

    this.textCodePoints_.splice(startOffset, opt_endOffset - startOffset);

    this.offsetToIndexMap_ = null;
    this.graphemeInteriors_ = null;

    // Text removed from the start sets new default styles.
    if (startOffset === 0 && this.hasContent()) {
      this.defaultStyles_ = this.getDefaultStylesInternal_();
    }
  }

  /**
   * Converts an offset, which counts code points, to an index in the UTF-16 text.
   * @param {number} offset Offset in the text.
   * @return {number} The index; 0 for an offset out of range.
   */
  getTextIndexForOffset(offset) {
    const length = this.textCodePoints_.length;
    if (this.text_.length === length) {
      // Every character is one UTF-16 unit: the index is the offset.
      return offset >= 1 && offset <= length ? offset : 0;
    }
    if (this.offsetToIndexMap_ === null) {
      this.offsetToIndexMap_ = this.buildIndexesMap_();
    }
    return this.offsetToIndexMap_.get(offset) || 0;
  }

  /**
   * Builds the map from offsets to text indexes.
   * @return {!Map<number, number>}
   * @private
   */
  buildIndexesMap_() {
    let offsetToIndex = new Map();
    let textCodePoints = this.textCodePoints_;
    let index = 0;

    for (let i = 0, offset = 1; i < textCodePoints.length; i++, offset++) {
      index += charCount(textCodePoints[i]);
      offsetToIndex.set(offset, index);
    }

    return offsetToIndex;
  }

  /**
   * Splits the text into words, each with the whitespace after it.
   * @param {boolean=} opt_stripsLeadingWhitespace Whether to leave the whitespace out.
   * @return {!Array<string>}
   */
  getWords(opt_stripsLeadingWhitespace) {
    let wordList = opt_stripsLeadingWhitespace ? this.text_.split(/\s+/) : this.text_.split(/(\S+\s+)/);
    return wordList.filter((item) => item.length > 0);
  }

  /**
   * Copies the word at an index (see getWords).
   * @param {number} index The word's index. A negative index counts back from the last word.
   * @param {boolean=} opt_stripsLeadingWhitespace Whether to leave out the whitespace after the word.
   * @return {?Content} The word, or null if there is no word at the index.
   */
  getWordAt(index, opt_stripsLeadingWhitespace) {
    let wordList = this.getWords();
    index = index >= 0 ? index : wordList.length + index;

    if (wordList.length <= index) {
      return null;
    }

    let startOffset = 0;
    let endOffset = 0;
    let loopWord;

    for (let i = 0; i <= index; i++) {
      startOffset = endOffset;
      loopWord = (i === index && opt_stripsLeadingWhitespace) ? wordList[i].trimEnd() : wordList[i];
      endOffset += getCharsCount(loopWord);
    }

    return this.getContentAt(startOffset, endOffset);
  }

  /**
   * Gets the offset nearest to an x position, using the midpoint of the whole grapheme even across styles.
   * @param {number} x Horizontal position.
   * @param {number=} opt_xOffset The x position where the text starts; 0 by default.
   * @return {number}
   */
  getOffsetByX(x, opt_xOffset) {
    if (this.getLength() === 0) {
      return 0;
    }

    const sizes = this.getCharsSizeMap();
    const spaceExtraWidth = this.getSpaceExtraWidth();
    let totalWidth = opt_xOffset ?? 0;
    for (let start = 0; start < sizes.length;) {
      const end = this.getGraphemeBoundary(start + 1);
      let width = 0;
      for (let i = start; i < end; i++) {
        width += sizes[i].width;
        if (this.textCodePoints_[i] === KeyCodes.SPACE) {
          width += spaceExtraWidth;
        }
      }
      if (x <= totalWidth + width) {
        return x >= totalWidth + width / 2 ? end : start;
      }
      totalWidth += width;
      start = end;
    }
    return this.getLength();
  }

  /**
   * Measures the text in a range. In justified text, spaces count with their extra width, except the
   * trailing ones.
   * @param {number} startOffset The zero-based offset at which to begin.
   * @param {number=} opt_endOffset The zero-based offset before which to end; the end of the text by default.
   * @return {number} Width in pixels.
   */
  getOffsetWidth(startOffset, opt_endOffset) {
    if (this.getLength() === 0) {
      return 0;
    }

    const textCodePoints = this.textCodePoints_;
    const fontWidthCalculator = this.fontWidthCalculator_;
    const spaceExtraWidth = this.getSpaceExtraWidth();
    const endOffset = opt_endOffset ?? this.getLength();
    let totalWidth = 0;
    let loopStartOffset = 0;
    let loopEndOffset = 0;

    this.forEachTextConfigurationSegment_((configurations, start, end) => {
      const configuration = configurations.configuration;
      const fontStyle = configuration.get(TextStyle.FONT);

      // The segment overlaps the range.
      if (endOffset - start >= 0 && end - startOffset >= 0) {
        loopStartOffset = Math.max(start, startOffset);
        loopEndOffset = Math.min(end, endOffset);

        for (let i = loopStartOffset; i < loopEndOffset; i++) {
          totalWidth += fontWidthCalculator.getCharSizeByCharCode(
              textCodePoints[i],
              fontStyle['variation'],
              fontStyle['size'],
              configurations.widthCallback,
              configurations.widthCallbackStyle).width;

          if (i < this.visibleContentEndIndex_ && textCodePoints[i] === KeyCodes.SPACE) {
            totalWidth += spaceExtraWidth;
          }
        }
      }
    });

    return totalWidth;
  }

  /**
   * @return {number} The width justified text adds to each space, in pixels; 0 when not justified.
   */
  getSpaceExtraWidth() {
    let spaceExtraWidth = 0;

    if (this.getTextAlign() === TextAlign.JUSTIFY) {
      const rightTrimmedText = this.text_.trimEnd();
      const spacesCount = rightTrimmedText.split(' ').length - 1;
      spaceExtraWidth = spacesCount > 0 ? this.getJustifyOffset() / spacesCount : spaceExtraWidth;
    }

    return spaceExtraWidth;
  }

  /**
   * @return {number} The number of characters, counted as code points.
   */
  getLength() {
    return this.textCodePoints_.length;
  }

  /**
   * Renders the content as HTML: a span with the node styles (Content.CSS_CLASS) around a span for each
   * segment of the text with the same styles. Custom characters, such as tabs, come from their renderers,
   * and justified spaces are widened. Empty content renders a zero-width space in its default styles.
   * @param {boolean=} opt_trimEnd Whether to leave out the whitespace at the end of the text.
   * @return {string} HTML string.
   */
  toHtmlString(opt_trimEnd) {
    /** @type {!Object<string, !BaseTextStyle>} */
    const textStyles = env['textStyles'];
    let html;

    if (this.hasContent()) {
      const textCodePoints = this.textCodePoints_;
      const length = this.getLength();
      const text = opt_trimEnd ? this.text_.trimEnd() : this.text_;
      let textArrayShift = 0;
      let textArray = text.split('');

      textArray.forEach((char, index) => {
        textArray[index] = htmlEscape(char);
      });

      // Text that was only whitespace renders a zero-width space.
      if (textArray.length === 0) {
        textArray.push(ZERO_WIDTH_HTML);
      }

      /** @type {!Object<string, !CustomCharRendererBase>} */
      const renderers = env['char-renderers'];
      const charCodesMap = new Map(); // A code point to its offsets.

      // Trailing spaces and tabs get no renderer.
      let trimEndCount = 0;
      for (let i = length - 1; i >= 0; i--) {
        const code = textCodePoints[i];
        if (code === 32 || code === 9) {
          trimEndCount++;
        } else {
          break;
        }
      }

      for (let i = 0, l = length; i < l - trimEndCount; i++) {
        let code = textCodePoints[i];
        if (charCodesMap.has(code)) {
          charCodesMap.get(code).push(i);
        } else {
          charCodesMap.set(code, [i]);
        }
      }

      // Render custom characters.
      for (let charCode in renderers) {
        /** @type {!CustomCharRendererBase} */
        let renderer = renderers[charCode];
        let code = renderer.getCharCode();

        if (charCodesMap.has(code)) {
          charCodesMap.get(code).forEach(offset => {
            const index = this.getTextIndexForOffset(offset);
            textArray[index] = renderer.getHtmlString();
          });
        }
      }

      // Widen the spaces of justified text.
      if (this.getTextAlign() === TextAlign.JUSTIFY &&
          this.getJustifyOffset() !== 0) {
        const charSizeMap = this.getCharsSizeMap();
        const spaceCharCode = 32;
        const spaces = charCodesMap.get(spaceCharCode);
        if (spaces) {
          const extraWidth = this.getJustifyOffset() / spaces.length;

          spaces.forEach(offset => {
            const spaceCount = Math.round(extraWidth / charSizeMap[offset].width) + 1;
            const styles = `width: ${extraWidth}px`;
            const index = this.getTextIndexForOffset(offset);
            textArray[index] =
                ` <span class="${SPACE_EXTENDER_CLASS}" style="${styles}">${' '.repeat(spaceCount)}</span>`;
          });
        }
      }

      this.forEachTextConfigurationSegment_((configurations, startOffset, endOffset) => {
        const stylesForOffset = configurations.styles;
        const wraps = configurations.wraps;
        let startIndex = this.getTextIndexForOffset(startOffset);
        let endIndex = this.getTextIndexForOffset(endOffset) + 1;
        let styleJson = JSON.stringify(stylesForOffset);
        let stylesheet = styleJson.replace(/","/g, ';').replace(/["{}]+/g, '');
        let openTag = '<span style="' + stylesheet + '">';
        let closeTag = '</span>';

        for (const wrap of wraps) {
          openTag += wrap.openTag;
          closeTag = wrap.closeTag + closeTag;
        }

        textArray.splice(startIndex + textArrayShift, 0, openTag);
        textArray.splice(endIndex + textArrayShift, 0, closeTag);
        textArrayShift += 2;
      });

      html = textArray.join('');

    } else {
      const defaultElement = createElement('span');

      forEach(this.defaultStyles_, function(configuration, key) {
        if (configuration != null) {
          setStyle(defaultElement, textStyles[key].getStylesMap(/** @type {!Object} */(configuration)));
        }
      }, this);
      defaultElement.innerHTML = ZERO_WIDTH_HTML;
      html = defaultElement.outerHTML;
    }

    // Wrap everything in a span with the node styles.
    const rootElement = createElement('span');
    rootElement.classList.add(Content.CSS_CLASS);
    setStyle(rootElement,
        BaseNodeStyle.getStylesheetsMapFor(env['nodeStyles'], this.nodeStyles_, APPLICABLE_AREA.CONTENT));
    rootElement.innerHTML = html;

    return rootElement.outerHTML;
  }

  /**
   * Gets the JSON model: the text, its text styles and the node styles that aren't defaults. Empty
   * content keeps its default text styles too.
   * @return {!NodeContentModel}
   */
  toModel() {
    const model = new NodeContentModel();
    model.text = this.text_;
    model.nodeStyles = BaseNodeStyle.getModifiedNodeStyles(env['nodeStyles'], this.nodeStyles_);
    model.styles = unsafeClone(/** @type {!ContentStylesModel} */(this.styles_));

    if (model.text.length === 0) {
      model.defaultStyles = unsafeClone(/** @type {!Object<string, ?Object>} */(this.defaultStyles_));
    }

    return model;
  }

  /**
   * @return {string} The JSON model as a string.
   */
  toJSON() {
    return JSON.stringify(this.toModel());
  }

  /**
   * @param {!Content} content
   * @return {boolean} Whether another content has the same text, styles and justification.
   */
  toEqual(content) {
    return this.text_ === content.text_ &&
        this.justifyOffset_ === content.justifyOffset_ &&
        deepEquals(this.styles_, content.styles_) &&
        deepEquals(this.nodeStyles_, content.nodeStyles_) &&
        (this.text_.length > 0 || deepEquals(this.defaultStyles_, content.defaultStyles_));
  }

  /**
   * Creates a deep copy of a content.
   * @param {!Content} content
   * @return {!Content}
   */
  static createFromContent(content) {
    const text = content.getText();
    const codePoints = content.getTextCodePoints().slice(0);
    const nodeStyles = unsafeClone(/** @type {!NodeStylesModel} */(content.getNodeStyles()));
    const inlineStyles = unsafeClone(/** @type {!Object<string, !Array<!Object>>} */(content.getTextStyles()));
    const defaultStyles = /** @type {!Object<string, ?Object>} */(unsafeClone(content.getDefaultStyles()));
    const newContent = new Content(text, inlineStyles, nodeStyles, defaultStyles, codePoints);
    newContent.setJustifyOffset(content.getJustifyOffset());

    return newContent;
  }

  /**
   * Creates a content from its JSON model.
   * @param {!NodeContentModel} model
   * @return {!Content}
   */
  static createFromModel(model) {
    return new Content(model.text, model.styles, model.nodeStyles, model.defaultStyles);
  }
}

/**
 * CSS class of the span toHtmlString() wraps the content in.
 * @type {string}
 */
Content.CSS_CLASS = 'itulau-line-content';
