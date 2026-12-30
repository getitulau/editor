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
import {ContentTextStyleConfiguration, ParagraphDirection, TextAlign} from '../typedefs.ts';
import {FontWidthCalculator, TATWEEL} from '../fonts/font_width_calculator.ts';
import {TextStyle} from '../style/text/text_style.ts';
import {LineLayout} from './line_layout.ts';
import {lineLevels, paragraphLevels, runStarts, visualOrder} from '../i18n/bidi/order.ts';
import {graphemeInteriors} from '../i18n/graphemes.ts';
import {charCount, clearVariationSelectors, getCharsCount, stringToCodePoints} from '../i18n/uchar.ts';
import {env} from '../env.ts';
import {createElement} from '../utils/dom.ts';
import {setStyle} from '../utils/style.ts';
import {clone, deepEquals, equals, forEach, isEmpty, unsafeClone} from '../utils/object.ts';
import {find, insertArrayAt, removeAt} from '../utils/array.ts';
import {htmlEscape} from '../utils/string.ts';
import {KeyCodes} from '../events/key_codes.ts';
import type {
  ContentStylesModel, ContentTextStyleConfigurations, FontConfiguration, NodeContentModel, NodeStylesModel,
  OffsetsModel, StyleModelBase, TextStyleConfigurations,
} from '../typedefs.ts';
import {NodeStyle} from '../style/node/node_style.ts';
import type {NodeStyleConfiguration} from '../style/node/base_node_style.ts';
import type {CharacterSize, LineExtent} from '../fonts/font_width_calculator.ts';

/** Range operations work on the offsets shared by every style, including the input method's temporary underline. */
type RangedStyle = StyleModelBase & Record<string, unknown>;
// TODO: Type the keys as TextStyle.
type InlineStyles = Record<string, RangedStyle[]>;

interface WordWidths {
  startOffset: number;
  endOffset: number;
  width: number;
  widthWithoutTrailingWhitespace: number;
}

/**
 * Code point of the zero-width space that stands in for empty text, so it still has a line height.
 */
const ZERO_WIDTH_CODE = 8203;

/**
 * Markup of that zero-width space.
 */
const ZERO_WIDTH_HTML = `<span class="itulau-zwsp">&#${ZERO_WIDTH_CODE};</span>`;

/**
 * CSS class of the spans that widen the spaces of justified text.
 */
const SPACE_EXTENDER_CLASS = 'itulau-space';

/** Matches a variation selector (U+FE00 to U+FE0F). */
const VARIATION_SELECTOR = /[\uFE00-\uFE0F]/;

/**
 * Formatted text.
 */
export class Content {
  /** CSS class of the span toHtmlString() wraps the content in. */
  static readonly CSS_CLASS = 'itulau-line-content';

  private text: string;

  private readonly textCodePoints: number[];

  /**
   * Maps an offset to its index in the UTF-16 text, for text with characters outside the Basic Multilingual Plane.
   * Built when first read, and dropped when the text changes.
   */
  private offsetToIndexMap: Map<number, number> | null;

  /** Offsets that split a grapheme. Style changes leave these boundaries intact. */
  private graphemeInteriors: ReadonlySet<number> | null;

  /** Undefined until resolved. A null result means level zero throughout. */
  private levels?: Uint8Array | null;

  private layout?: LineLayout;
  private extraSpace?: number;

  private readonly styles: InlineStyles;

  private readonly nodeStyles: NodeStylesModel;

  private defaultStyles: TextStyleConfigurations;

  private justifyOffset: number;

  /** Index of the last code point left by trimEnd(), or -1 if none remain. */
  private visibleContentEndIndex: number;

  /** The segments and their styles, cached until the text or formatting changes. */
  private textConfigurationsForOffsetsCache: ContentTextStyleConfigurations | null;

  /** Cache of fragmentText(), by width. */
  private readonly fragmentTextMapCache: Map<number, Content[]>;

  /** Character sizes in code-point order. A line can reuse a slice of the paragraph's measurements. */
  private charsSizeMapCache: CharacterSize[] | null;

  /** Unrounded so different runs can be aligned to the same baseline. */
  private extentCache: LineExtent | null;

  private readonly fontWidthCalculator: FontWidthCalculator;

  /**
   * @param text The text.
   * @param textStyles For each style name, its configurations with
   *    the ranges they cover. Measuring requires a font for all of the text.
   * @param nodeStyles The node styles; defaults fill in the ones left out.
   * @param defaultStyles The text styles of empty content, which new text
   *    takes. Content with text uses the styles of its first character instead.
   * @param textCodePoints The text's code points, when the caller has them already.
   */
  constructor(text: string, textStyles: ContentStylesModel, nodeStyles?: Partial<NodeStylesModel> | null,
      defaultStyles?: TextStyleConfigurations, textCodePoints?: number[]) {
    // Each style carries its own configuration. Only its ranges change when the text is edited.
    let styles = textStyles as InlineStyles;
    if (VARIATION_SELECTOR.test(text)) {
      styles = withoutVariationSelectors(text, styles);
      text = clearVariationSelectors(text);
      textCodePoints = undefined;
    }

    this.text = text;
    this.textCodePoints = textCodePoints || stringToCodePoints(this.text);
    this.offsetToIndexMap = null;
    this.graphemeInteriors = null;
    this.styles = styles;
    this.nodeStyles = this.initializeNodeStyles(nodeStyles);
    this.defaultStyles = this.text.length ? this.getDefaultStylesInternal() : defaultStyles || {};
    this.justifyOffset = 0;
    this.visibleContentEndIndex = 0;
    this.textConfigurationsForOffsetsCache = null;
    this.fragmentTextMapCache = new Map<number, Content[]>();
    this.charsSizeMapCache = null;
    this.extentCache = null;
    this.fontWidthCalculator = FontWidthCalculator.getInstance();

    this.refreshTextBoundaries();
  }

  /**
   * Sets one node style.
   */
  setNodeStyle<K extends NodeStyle>(nodeStyle: K, configuration: NodeStylesModel[K]): void {
    this.resetCache();

    this.nodeStyles[nodeStyle] = configuration;
    if (nodeStyle === NodeStyle.DIRECTION) {
      this.levels = undefined;
    }
  }

  /** Returns the paragraph direction, including for empty or neutral text. */
  getDirection(): ParagraphDirection {
    return this.isRightToLeft() ? ParagraphDirection.RTL : ParagraphDirection.LTR;
  }

  /** Whether the paragraph reads right to left, regardless of the direction of individual runs. */
  isRightToLeft(): boolean {
    return this.nodeStyles.direction === ParagraphDirection.RTL;
  }

  /** The alignment of this paragraph, including the default for its reading direction. */
  getTextAlign(): TextAlign {
    return this.nodeStyles.textAlign ?? (this.isRightToLeft() ? TextAlign.RIGHT : TextAlign.LEFT);
  }

  /** Justification leaves a short final line against the reading edge. */
  getLineAlignment(): TextAlign {
    const align = this.getTextAlign();
    return align === TextAlign.JUSTIFY && this.isRightToLeft() ? TextAlign.RIGHT : align;
  }

  /** Returns the effective styles without making the default alignment explicit. */
  getResolvedNodeStyles(): NodeStylesModel {
    return this.nodeStyles.textAlign == null ? {...this.nodeStyles, textAlign: this.getTextAlign()} : this.nodeStyles;
  }

  /** Returns the specified styles, preserving an unset alignment for copies and undo. */
  getNodeStyles(): NodeStylesModel {
    return this.nodeStyles;
  }

  /**
   * Sets the text styles of empty content.
   */
  setDefaultStyles(defaultStyles: TextStyleConfigurations): void {
    this.resetCache();

    this.defaultStyles = defaultStyles;
  }

  /**
   * @return The text styles new text at the start takes: the first
   *    character's styles, or for empty content its default styles.
   */
  getDefaultStyles(): TextStyleConfigurations {
    return this.text.length ?
        this.getDefaultStylesInternal() : this.defaultStyles;
  }

  /**
   * Applies a configuration of a text style to a range. An equal configuration of the style extends to
   * cover the range; the style's other configurations are cleared from it, so configurations of one
   * style never overlap. Styling empty content, or from offset 0, sets the default styles too.
   * @param textStyle Text style name.
   * @param configuration The style's configuration.
   * @param startOffset The zero-based offset where the style starts; the start of the text
   *    by default. A negative offset counts back from the end. At or past the end, nothing is styled.
   * @param endOffset The zero-based offset where the style ends; the end of the text by
   *    default. A negative offset counts back from the end.
   */
  addTextStyle(textStyle: TextStyle, configuration: Record<string, unknown>, startOffset?: number,
      endOffset?: number): void {
    this.resetCache();

    let length = this.getLength();
    let inlineStyles = this.styles;
    let configurationData: Partial<RangedStyle> = clone(configuration);
    let definedConfiguration = this.getDefinedTextConfiguration(textStyle, configurationData);
    let isStyleDefined = inlineStyles.hasOwnProperty(textStyle);

    const updateDefaults = () => {
      if (this.text.length === 0 || startOffset === 0) {
        this.defaultStyles[textStyle] = clone(configuration);
      }
    };

    // Negative offsets count back from the end.
    if (startOffset === undefined) {
      startOffset = 0;
    } else {
      startOffset = startOffset >= 0 ? startOffset : length + startOffset;
    }

    if (endOffset === undefined) {
      endOffset = length;
    } else {
      endOffset = endOffset >= 0 ? endOffset : length + endOffset;
    }

    // An empty or out-of-range range changes only the defaults.
    if (startOffset >= endOffset ||
        startOffset < 0 ||
        startOffset >= length ||
        endOffset > length) {
      updateDefaults();
      return;
    }

    // Clear the range of the style's other configurations.
    if ((definedConfiguration == null && isStyleDefined && inlineStyles[textStyle].length > 0) ||
        (isStyleDefined && inlineStyles[textStyle].length > 1)) {
      this.clearTextStyles(startOffset, endOffset, textStyle);
    }

    if (definedConfiguration) {
      // An equal configuration: merge the range with its ranges that touch or overlap it.
      let offsets = definedConfiguration['offsets'];
      let resultOffsets: OffsetsModel[] = [];

      while (offsets.length !== 0) {
        let offset = offsets.pop()!;

        if ((startOffset >= offset['start'] &&
            startOffset <= offset['end']) ||
            (endOffset >= offset['start'] &&
                endOffset <= offset['end']) ||
            (offset['start'] >= startOffset &&
                offset['end'] <= endOffset)) {
          startOffset = Math.min(offset['start'], startOffset);
          endOffset = Math.max(offset['end'], endOffset);
        } else {
          resultOffsets.push(offset);
        }
      }

      resultOffsets.push({
        start: startOffset,
        end: endOffset
      });

      definedConfiguration['offsets'] = resultOffsets;

      // Clearing the range may have removed it; put it back.
      if (inlineStyles[textStyle].indexOf(definedConfiguration) === -1) {
        inlineStyles[textStyle].push(definedConfiguration);
      }
    } else {
      configurationData['offsets'] = [{
        start: startOffset,
        end: endOffset
      }];

      if (!inlineStyles[textStyle]) {
        inlineStyles[textStyle] = [];
      }

      inlineStyles[textStyle].push(configurationData as RangedStyle);
    }

    updateDefaults();
  }

  /**
   * @return The text.
   */
  getText(): string {
    return this.text;
  }

  /**
   * Sets the extra width that justified text spreads over its spaces.
   * @param offset Width in pixels.
   */
  setJustifyOffset(offset: number): void {
    this.resetCache();

    this.justifyOffset = offset;
  }

  /**
   * @return The extra width, in pixels, that justified text spreads over its spaces.
   */
  getJustifyOffset(): number {
    return this.justifyOffset;
  }

  /**
   * @return The text's code points.
   */
  getTextCodePoints(): number[] {
    return this.textCodePoints;
  }

  /** Counts whole characters by excluding the code-point boundaries inside each grapheme. */
  getGraphemeCount(): number {
    this.graphemeInteriors ??= graphemeInteriors(this.text);
    return this.getLength() - this.graphemeInteriors.size;
  }

  /**
   * @param offset A position between code points.
   * @param direction Which edge to take if the offset splits a grapheme.
   * @return The offset itself at a boundary, or the edge in that direction.
   */
  getGraphemeBoundary(offset: number, direction: DIRECTIONS = DIRECTIONS.FORWARD): number {
    if (offset <= 0 || offset >= this.getLength()) {
      return offset;
    }
    this.graphemeInteriors ??= graphemeInteriors(this.text);
    while (this.graphemeInteriors.has(offset)) {
      offset += direction === DIRECTIONS.BACKWARD ? -1 : 1;
    }
    return offset;
  }

  /**
   * @return Whether there is any text.
   */
  hasContent(): boolean {
    return this.text.length > 0;
  }

  /**
   * @return The text styles, with their ranges.
   */
  getTextStyles(): ContentStylesModel {
    return this.styles;
  }

  /**
   * Gets the text in a range.
   * @param startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end.
   * @param endOffset The zero-based offset before which to end; the end of the text by
   *    default. A negative offset counts back from the end.
   */
  getTextAt(startOffset: number, endOffset?: number): string {
    let length = this.getLength();
    let startIndex = this.getTextIndexForOffset(startOffset >= 0 ? startOffset : length + startOffset);
    let endIndex = endOffset !== undefined ?
        this.getTextIndexForOffset(endOffset >= 0 ? endOffset : length + endOffset) :
        this.text.length;
    return this.text.slice(startIndex, endIndex);
  }

  /**
   * Copies a range of the content, with its text styles and node styles.
   * @param startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end; an offset at or past the end gives empty content.
   * @param endOffset The zero-based offset before which to end; the end of the text by
   *    default. A negative offset counts back from the end.
   */
  getContentAt(startOffset: number, endOffset?: number): Content {
    const length = this.getLength();
    startOffset = resolveRangeOffset(startOffset, length);
    endOffset = endOffset === undefined ? length : resolveRangeOffset(endOffset, length);

    const modifiedNodeStyles = BaseNodeStyle.getModifiedNodeStyles(env['nodeStyles'], this.nodeStyles);
    let startIndex = this.getTextIndexForOffset(startOffset);
    let endIndex = this.getTextIndexForOffset(endOffset);
    let newText = this.text.slice(startIndex, endIndex);
    let resultStyles: InlineStyles = {};
    let newTextCodePoints = this.textCodePoints.slice(startOffset, endOffset);
    let styles = this.styles;

    if (newText.length > 0) {
      for (let style in styles) {
        styles[style].forEach(function(configuration) {
          let newOffsets: OffsetsModel[] = [];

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
   * Wraps at whitespace after a word. A word wider than the line breaks between graphemes
   * unless they share a glyph. Justification spreads the extra width over the spaces on
   * each line except the last. The result is cached by width.
   * @param maxWidth The width of a line, in pixels.
   * @return One Content per line.
   */
  fragmentText(maxWidth: number): Content[] {
    if (this.fragmentTextMapCache.has(maxWidth)) {
      return this.fragmentTextMapCache.get(maxWidth)!;
    }

    let fragments: Content[] = [];
    let contentMatrix: Array<{startOffset: number, endOffset: number, justifyOffset: number}> = [];
    const charsSizeMap = this.getCharsSizeMap();
    const wordsWidthsMap = this.getWordsWidthsMap();
    let loopContentWidth = 0;
    let loopLineStartOffset = -1;

    // Work out the range of each line.
    for (let i = 0, l = wordsWidthsMap.length; i < l; i++) {
      let word = wordsWidthsMap[i];

      if (loopLineStartOffset === -1) {
        loopLineStartOffset = word.startOffset;
      }

      if (loopContentWidth + word.widthWithoutTrailingWhitespace >= maxWidth) {
        // A word wider than a line breaks between graphemes that do not share a glyph.
        if (word.widthWithoutTrailingWhitespace >= maxWidth) {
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
            let end = this.getGraphemeBoundary(start + 1);
            while (end < word.endOffset && charsSizeMap[end].continuesLigature) {
              end = this.getGraphemeBoundary(end + 1);
            }
            let width = 0;
            for (let offset = start; offset < end; offset++) {
              width += charsSizeMap[offset].width;
            }
            // A glyph wider than the line still belongs on it.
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
                  wordsWidthsMap[i - 1].widthWithoutTrailingWhitespace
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

    // Keep the advances that decided the line breaks for caret placement and hit testing.
    const levels = this.getLevels();
    for (let i = 0, l = contentMatrix.length; i < l; i++) {
      let offset = contentMatrix[i];
      let content = this.getContentAt(offset.startOffset, offset.endOffset);
      content.setJustifyOffset(offset.justifyOffset);
      content.levels = levels && lineLevels(levels, offset.startOffset, offset.endOffset, content.textCodePoints,
          this.getDirection());
      if (offset.endOffset > offset.startOffset) {
        content.charsSizeMapCache = charsSizeMap.slice(offset.startOffset, offset.endOffset);
        const start = offset.startOffset;
        if (start > 0 && levels && levels[start] % 2 === 1) {
          this.joinWrappedWord(fragments[i - 1], content, start);
        }
      }
      fragments.push(content);
    }

    this.fragmentTextMapCache.set(maxWidth, fragments);

    return fragments;
  }

  /** Measures each word for line wrapping, with and without trailing whitespace. */
  getWordsWidthsMap(): WordWidths[] {
    const wordList = this.getWords();
    const charsSizeMap = this.getCharsSizeMap();
    const wordsWidthsMap: WordWidths[] = [];
    let splitOffset = 0;
    let endOffset = 0;

    for (const part of wordList) {
      // A space can carry a combining mark. Keep the mark with the space at the word break.
      const loopStartOffset = endOffset;
      const splitStart = splitOffset;
      splitOffset += getCharsCount(part);
      endOffset = this.getGraphemeBoundary(splitOffset);
      if (loopStartOffset === endOffset) {
        continue;
      }
      const text = loopStartOffset === splitStart && endOffset === splitOffset ?
          part : this.getTextAt(loopStartOffset, endOffset);
      let loopWidth = 0;
      let widthWithTrailingWhitespace = 0;
      let widthWithoutTrailingWhitespace = 0;
      const loopEndOffsetWithoutTrailingWhitespace = loopStartOffset + getCharsCount(text.trimEnd());

      for (let j = loopStartOffset, k = j + 1; j < endOffset; j++, k++) {
        loopWidth += charsSizeMap[j].width;

        if (k === endOffset) {
          widthWithTrailingWhitespace = loopWidth;
        }

        if (k === loopEndOffsetWithoutTrailingWhitespace) {
          widthWithoutTrailingWhitespace = loopWidth;
        }
      }

      wordsWidthsMap.push({
        startOffset: loopStartOffset,
        endOffset: endOffset,
        width: widthWithTrailingWhitespace,
        widthWithoutTrailingWhitespace
      });
    }

    return wordsWidthsMap;
  }

  /**
   * Shapes each run in its font. Empty content measures one zero-width space in its default
   * font, which gives it a height. Cached.
   * @return Each character's size in pixels.
   */
  getCharsSizeMap(): CharacterSize[] {
    if (this.charsSizeMapCache !== null) {
      return this.charsSizeMapCache;
    }

    const fontWidthCalculator = this.fontWidthCalculator;
    let charsSizeMap: CharacterSize[] = [];

    if (this.hasContent()) {
      const levels = this.getLevels();
      let before = false;
      this.forEachTextConfigurationSegment((configurations, start, end) => {
        const font = configurations.configuration.get(TextStyle.FONT) as FontConfiguration;
        const rtl = levels !== null && levels[start] % 2 === 1;
        const after = rtl && levels[end] === levels[start] && this.joinsNextStyle(end, font);
        const sizes = fontWidthCalculator.measure(this.getTextAt(start, end), font.variation, font.size,
            configurations.fontScale, rtl, before || after ? {before, after} : undefined);
        before = after;
        if (start === 0 && end === this.getLength()) {
          charsSizeMap = sizes;
        } else {
          for (let i = 0; i < sizes.length; i++) {
            charsSizeMap[start + i] = sizes[i];
          }
        }
      });
    } else {
      const fontStyle = this.defaultStyles[TextStyle.FONT] as FontConfiguration;
      charsSizeMap[0] =
          fontWidthCalculator.getCharSizeByCharCode(ZERO_WIDTH_CODE, fontStyle['variation'], fontStyle['size']);
    }

    this.charsSizeMapCache = charsSizeMap;

    return charsSizeMap;
  }

  /**
   * @return The height in pixels required by the fonts left by trimEnd(). On a line of whitespace,
   *     the first character sets the font of the zero-width space that gives the line its height.
   */
  getHeight(): number {
    // Rounding each side separately can add a pixel to every line.
    const {ascent, descent} = this.getLineExtent();
    return Math.ceil(ascent + descent);
  }

  /** Returns the index of the style segment before the caret, clamped to the visible text. */
  getCaretSegmentIndex(offset: number): number {
    // The first segment holds the placeholder on an empty or all-whitespace line.
    if (offset === 0 || this.visibleContentEndIndex < 0) {
      return 0;
    }
    const character = Math.min(offset - 1, this.visibleContentEndIndex);
    return this.getTextConfigurationsForOffsets().offsets.findLastIndex(start => start <= character);
  }

  /**
   * @return The width of the whitespace at the end of the text, in pixels.
   */
  getTrailingWhitespaceWidth(): number {
    const wordsWidthsMap = this.getWordsWidthsMap();
    const lastWordIndex = wordsWidthsMap.length - 1;
    const lastWord = wordsWidthsMap[lastWordIndex];
    return lastWord != null ? lastWord.width - lastWord.widthWithoutTrailingWhitespace : 0;
  }

  /**
   * Inserts content, with its text styles, at an offset.
   * @param content The content to insert. Its text styles can't be empty.
   * @param offset The character offset to insert at. Can't be negative.
   */
  insertContentAt(content: Content, offset: number): void {
    if (content.getLength() === 0) {
      return;
    }

    if (isEmpty(content.getTextStyles())) {
      throw new Error('Inline text styles should be defined!');
    }

    this.resetCache();

    const textIndex = this.getTextIndexForOffset(offset);
    const textLength = content.getLength();
    const componentTextStyles = this.styles;
    const textToInsert = clearVariationSelectors(content.getText());

    this.text = this.text.substr(0, textIndex) + textToInsert + this.text.substr(textIndex);
    insertArrayAt(this.textCodePoints, content.getTextCodePoints(), offset);

    this.refreshTextBoundaries();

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
    const styles = content.styles;
    for (let style in styles) {
      let configurations = styles[style];
      configurations.forEach(function(this: Content, configuration) {
        let configurationData: Partial<RangedStyle> = clone(configuration);
        delete configurationData['offsets'];

        configuration['offsets'].forEach(function(this: Content, offsets) {
          this.addTextStyle(style as TextStyle, configurationData, offset + offsets['start'], offset + offsets['end']);
        }, this);
      }, this);
    }

    // Text inserted at the start sets the default styles.
    if (offset === 0 && this.hasContent()) {
      this.defaultStyles = this.getDefaultStylesInternal();
    }
  }

  /**
   * Appends content at the end.
   * @param text The content to append.
   */
  appendText(text: Content): void {
    this.insertContentAt(text, this.getLength());
  }

  /**
   * Clears text styles in a range. Clearing empty content, or from offset 0, clears the default styles too.
   * @param startOffset The zero-based offset at which to begin; 0 by default.
   * @param endOffset The zero-based offset before which to end; the end of the text by
   *    default.
   * @param style The style to clear; every style by default.
   */
  clearTextStyles(startOffset = 0, endOffset = this.getLength(), style?: TextStyle): void {
    this.resetCache();

    let inlineStyles = this.styles;

    for (let textStyle in inlineStyles) {
      if (style == null || textStyle === style) {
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

    if (this.text.length === 0 || startOffset === 0) {
      const defaultStyles = this.defaultStyles;
      for (let textStyle in defaultStyles) {
        if (style == null || textStyle === style) {
          delete defaultStyles[textStyle];
        }
      }
    }
  }

  /**
   * Removes a range of the content and returns it, with its text styles.
   * @param startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end; an offset at or past the end cuts nothing.
   * @param endOffset The zero-based offset before which to end; the end of the text by
   *    default. A negative offset counts back from the end.
   * @return The content that was cut.
   */
  cut(startOffset: number, endOffset?: number): Content {
    this.resetCache();

    const length = this.getLength();
    startOffset = resolveRangeOffset(startOffset, length);
    endOffset = endOffset === undefined ? length : resolveRangeOffset(endOffset, length);

    let resultStyles: InlineStyles = {};
    let styles = this.styles;
    let startIndex = this.getTextIndexForOffset(startOffset);
    let endIndex = this.getTextIndexForOffset(endOffset);

    if (length > 0) {
      for (let style in styles) {
        let currentStyle = styles[style];
        for (let ci = 0, cl = currentStyle.length; ci < cl; ci++) {
          let cutOffsets: OffsetsModel[] = [];
          let configuration = currentStyle[ci];
          let offsets = configuration['offsets'];
          let offsetsLength = offsets.length;

          for (let i = 0; i < offsetsLength; i++) {
            let offset = offsets[i];
            if (endOffset > offset['start'] && startOffset < offset['end']) {
              let cutStartOffset = Math.max(offset['start'] - startOffset, 0);
              let cutEndOffset =
                  Math.min(endOffset, offset['end']) - Math.max(startOffset, offset['start']) + cutStartOffset;
              let cutOffset = {'start': cutStartOffset, 'end': cutEndOffset};

              if (startOffset <= offset['start'] && endOffset >= offset['end']) {
                removeAt(offsets, i);
                i--; offsetsLength--;
              } else {
                offset['start'] = Math.min(startOffset, offset['start']);
                offset['end'] -= cutEndOffset;
              }

              cutOffsets.push(cutOffset);
            } else if (offset['start'] >= endOffset) {
              let shiftTo = endOffset - startOffset;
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

    let text = this.text.slice(startIndex, endIndex);
    this.text = this.text.slice(0, startIndex) + this.text.slice(endIndex);
    this.textCodePoints.splice(startOffset, endOffset - startOffset);

    this.refreshTextBoundaries();

    // Text cut from the start sets new default styles.
    if (startOffset === 0 && this.hasContent()) {
      this.defaultStyles = this.getDefaultStylesInternal();
    }

    // Empty cut content takes the styles where it was cut.
    let defaultStyles: TextStyleConfigurations = {};
    if (text.length === 0) {
      if (startOffset === 0) {
        defaultStyles = unsafeClone(this.defaultStyles);
      } else {
        defaultStyles = this.getDefaultStylesInternal(this.getLength() - 1, this.getLength());
      }
    }

    const modifiedNodeStyles = BaseNodeStyle.getModifiedNodeStyles(env['nodeStyles'], this.nodeStyles);

    return new Content(text, resultStyles, modifiedNodeStyles, defaultStyles);
  }

  /**
   * Removes a range of the text, and updates the ranges of the text styles.
   * @param startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end.
   * @param endOffset The zero-based offset before which to end; the end of the text by
   *    default. A negative offset counts back from the end.
   */
  removeAt(startOffset: number, endOffset?: number): void {
    this.resetCache();

    const length = this.getLength();
    startOffset = resolveRangeOffset(startOffset, length);
    endOffset = endOffset === undefined ? length : resolveRangeOffset(endOffset, length);

    let startIndex = this.getTextIndexForOffset(startOffset);
    let endIndex = this.getTextIndexForOffset(endOffset);
    let inlineStyles = this.styles;

    if (length > 0) {
      for (let textStyle in inlineStyles) {
        let currentStyle = inlineStyles[textStyle];
        for (let ci = 0, cl = currentStyle.length; ci < cl; ci++) {
          let configuration = currentStyle[ci];
          let offsets = configuration['offsets'];
          let offsetsLength = offsets.length;

          for (let i = 0; i < offsetsLength; i++) {
            let offset = offsets[i];
            if (endOffset > offset['start'] && startOffset < offset['end']) {
              let cutStartOffset = Math.max(offset['start'] - startOffset, 0);
              let cutEndOffset =
                  Math.min(endOffset, offset['end']) - Math.max(startOffset, offset['start']) + cutStartOffset;

              if (startOffset <= offset['start'] && endOffset >= offset['end']) {
                removeAt(offsets, i);
                i--; offsetsLength--;
              } else {
                offset['start'] = Math.min(startOffset, offset['start']);
                offset['end'] -= cutEndOffset;
              }
            } else if (offset['start'] >= endOffset) {
              let shiftTo = endOffset - startOffset;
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

    this.text = this.text.slice(0, startIndex) + this.text.slice(endIndex);
    this.textCodePoints.splice(startOffset, endOffset - startOffset);

    this.refreshTextBoundaries();

    // Text removed from the start sets new default styles.
    if (startOffset === 0 && this.hasContent()) {
      this.defaultStyles = this.getDefaultStylesInternal();
    }
  }

  /**
   * Converts an offset, which counts code points, to an index in the UTF-16 text.
   * @param offset Offset in the text.
   * @return The index, clamped to the start or end of the text for an offset outside it.
   */
  getTextIndexForOffset(offset: number): number {
    const length = this.textCodePoints.length;
    if (offset >= length) {
      return this.text.length;
    }
    if (this.text.length === length) {
      // Every character is one UTF-16 unit: the index is the offset.
      return offset >= 1 ? offset : 0;
    }
    if (this.offsetToIndexMap === null) {
      this.offsetToIndexMap = this.buildIndexesMap();
    }
    return this.offsetToIndexMap.get(offset) || 0;
  }

  /**
   * Splits the text for line wrapping, keeping each word with the whitespace after it.
   */
  getWords(): string[] {
    const visible = this.text.trimEnd();
    // Match through the next run of whitespace, except for no-break, figure and narrow no-break spaces.
    const words = visible.match(/.*?[^\S\u00a0\u2007\u202f]+|.+/gs);
    if (!words) {
      return this.text ? [this.text] : [];
    }

    // All trailing whitespace belongs to the last word, even a no-break space after a regular one.
    if (visible.length < this.text.length) {
      words[words.length - 1] += this.text.slice(visible.length);
    }
    return words;
  }

  /** Shares one set of run positions across pointer hits, caret placement and highlighting. */
  getLineLayout(): LineLayout {
    return this.layout ??= new LineLayout(this, this.getLevels());
  }

  /** The same text can resolve differently depending on the rest of its paragraph. */
  hasSameLevels(other: Content): boolean {
    const levels = this.getLevels();
    const next = other.getLevels();
    if (!levels || !next) {
      return levels === next;
    }
    return levels.length === next.length && levels.every((level, i) => level === next[i]);
  }

  /**
   * Measures the text in a range. In justified text, spaces count with their extra width, except the
   * trailing ones.
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end; the end of the text by default.
   * @return Width in pixels.
   */
  getOffsetWidth(startOffset: number, endOffset?: number): number {
    if (this.getLength() === 0) {
      return 0;
    }

    const sizes = this.getCharsSizeMap();
    const spaceExtraWidth = this.getSpaceExtraWidth();
    const end = Math.min(endOffset ?? sizes.length, sizes.length);
    let totalWidth = 0;
    for (let i = Math.max(0, startOffset); i < end; i++) {
      totalWidth += sizes[i].width;
      if (i < this.visibleContentEndIndex && this.textCodePoints[i] === KeyCodes.SPACE) {
        totalWidth += spaceExtraWidth;
      }
    }

    return totalWidth;
  }

  /**
   * @return The width justified text adds to each space, in pixels; 0 when not justified.
   */
  getSpaceExtraWidth(): number {
    if (this.extraSpace !== undefined) {
      return this.extraSpace;
    }
    let spaceExtraWidth = 0;

    if (this.getTextAlign() === TextAlign.JUSTIFY) {
      const rightTrimmedText = this.text.trimEnd();
      const spacesCount = rightTrimmedText.split(' ').length - 1;
      spaceExtraWidth = spacesCount > 0 ? this.getJustifyOffset() / spacesCount : spaceExtraWidth;
    }

    this.extraSpace = spaceExtraWidth;
    return spaceExtraWidth;
  }

  /**
   * @return The number of characters, counted as code points.
   */
  getLength(): number {
    return this.textCodePoints.length;
  }

  /**
   * Renders the content as HTML: a span with the node styles (Content.CSS_CLASS) around a span for each
   * segment of the text with the same styles. Custom characters, such as tabs, come from their renderers,
   * and justified spaces are widened. Empty content renders a zero-width space in its default styles.
   * @param forDisplay On a line, trim trailing whitespace and render font fallbacks. Clipboard HTML
   *    keeps the original characters and font family.
   * @return HTML string.
   */
  toHtmlString(forDisplay = false): string {
    const textStyles = env['textStyles'];
    let html: string;

    if (this.hasContent()) {
      const textCodePoints = this.textCodePoints;
      const text = forDisplay ? this.text.trimEnd() : this.text;
      let textArrayShift = 0;
      let textArray = text.split('');

      textArray.forEach((char, index) => {
        textArray[index] = htmlEscape(char);
      });

      // Text that was only whitespace renders a zero-width space.
      if (textArray.length === 0) {
        textArray.push(ZERO_WIDTH_HTML);
      }

      const renderers = env['char-renderers'];
      const charCodesMap = new Map<number, number[]>(); // A code point to its offsets.

      // Leave trailing whitespace as text in untrimmed HTML. A renderer would put it back on a trimmed line.
      for (let i = 0; i <= this.visibleContentEndIndex; i++) {
        let code = textCodePoints[i];
        if (charCodesMap.has(code)) {
          charCodesMap.get(code)!.push(i);
        } else {
          charCodesMap.set(code, [i]);
        }
      }

      // Render custom characters.
      for (let charCode in renderers) {
        let renderer = renderers[charCode];
        let code = renderer.getCharCode();

        if (charCodesMap.has(code)) {
          charCodesMap.get(code)!.forEach(offset => {
            const index = this.getTextIndexForOffset(offset);
            textArray[index] = renderer.getHtmlString();
          });
        }
      }

      if (forDisplay && /[^\x00-\xff]/.test(text)) {
        this.renderFallbacks(textArray);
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

      this.forEachTextConfigurationSegment((configurations, startOffset, endOffset) => {
        const font = configurations.configuration.get(TextStyle.FONT) as FontConfiguration | undefined;
        const wraps = configurations.wraps;
        let startIndex = this.getTextIndexForOffset(startOffset);
        let endIndex = this.getTextIndexForOffset(endOffset) + 1;
        let styleJson = JSON.stringify(configurations.styles);
        let stylesheet = styleJson.replace(/","/g, ';').replace(/["{}]+/g, '');
        if (forDisplay && font) {
          const height = this.fontWidthCalculator.getCssLineHeight(font.variation, font.size, this.getLineExtent());
          stylesheet += ';line-height:' + height;
        }
        let openTag = '<span style="' + stylesheet + '">';
        let closeTag = '</span>';

        for (const wrap of wraps) {
          openTag += wrap.openTag;
          closeTag = wrap.closeTag + closeTag;
        }

        if (forDisplay && this.getLevels()) {
          const sizes = this.getCharsSizeMap();
          const before = sizes[startOffset].joinBefore;
          const after = sizes[endOffset - 1].joinAfter;
          if (before || after) {
            openTag += joiningSpan(before, after);
            closeTag = '</span>' + closeTag;
          }
        }

        textArray.splice(startIndex + textArrayShift, 0, openTag);
        textArray.splice(endIndex + textArrayShift, 0, closeTag);
        textArrayShift += 2;
      }, forDisplay);

      html = textArray.join('');

    } else {
      const defaultElement = createElement('span');

      forEach(this.defaultStyles, function(configuration, key) {
        if (configuration != null) {
          const styles = textStyles[key].getStylesMap(configuration as Record<string, unknown>, forDisplay);
          setStyle(defaultElement, styles);
        }
      }, this);
      if (forDisplay && this.defaultStyles[TextStyle.FONT]) {
        defaultElement.style.lineHeight = this.getHeight() + 'px';
      }
      defaultElement.innerHTML = ZERO_WIDTH_HTML;
      html = defaultElement.outerHTML;
    }

    // Wrap everything in a span with the node styles.
    const rootElement = createElement('span');
    rootElement.classList.add(Content.CSS_CLASS);
    const align = this.getLineAlignment();
    const lineStyles = align === this.nodeStyles.textAlign ? this.nodeStyles : {...this.nodeStyles, textAlign: align};
    setStyle(rootElement, BaseNodeStyle.getStylesheetsMapFor(env['nodeStyles'], lineStyles, APPLICABLE_AREA.CONTENT));
    if (forDisplay && (this.hasContent() || this.defaultStyles[TextStyle.FONT])) {
      rootElement.style.height = this.getHeight() + 'px';
    }
    rootElement.innerHTML = html;
    const levels = forDisplay && this.getLevels();
    if (levels) {
      // Keep text nodes in logical order. Each flex item already has its direction from the paragraph.
      const offsets = this.getTextConfigurationsForOffsets().offsets;
      const segments = offsets.slice(0, -1).map(start => levels[start]);
      const children = rootElement.children;
      visualOrder(segments).forEach((index, order) => {
        const span = children[index] as HTMLElement;
        span.style.order = String(order);
        span.dir = segments[index] % 2 ? ParagraphDirection.RTL : ParagraphDirection.LTR;
        if (order === (this.isRightToLeft() ? segments.length - 1 : 0)) {
          span.setAttribute('data-first', '');
        }
      });
    }

    return rootElement.outerHTML;
  }

  /**
   * Gets the JSON model: the text, its text styles and the node styles that aren't defaults. Empty
   * content keeps its default text styles too.
   */
  toModel(): NodeContentModel {
    const model: NodeContentModel = {
      text: this.text,
      nodeStyles: BaseNodeStyle.getModifiedNodeStyles(env['nodeStyles'], this.nodeStyles),
      styles: unsafeClone(this.styles),
    };

    if (model.text.length === 0) {
      model.defaultStyles = unsafeClone(this.defaultStyles);
    }

    return model;
  }

  /**
   * @return Whether another content has the same text, styles, direction levels, justification and edge joins.
   */
  toEqual(content: Content): boolean {
    return this.text === content.text &&
        this.justifyOffset === content.justifyOffset && this.hasSameLevels(content) &&
        this.charsSizeMapCache?.[0]?.joinBefore === content.charsSizeMapCache?.[0]?.joinBefore &&
        this.charsSizeMapCache?.at(-1)?.joinAfter === content.charsSizeMapCache?.at(-1)?.joinAfter &&
        deepEquals(this.styles, content.styles) &&
        deepEquals(this.nodeStyles, content.nodeStyles) &&
        (this.text.length > 0 || deepEquals(this.defaultStyles, content.defaultStyles));
  }

  /** Copy the text and styles. Edits discard the cached measurements without changing their entries. */
  static createFromContent(content: Content): Content {
    const text = content.getText();
    const codePoints = content.getTextCodePoints().slice(0);
    const nodeStyles = unsafeClone(content.getNodeStyles());
    const inlineStyles = unsafeClone(content.getTextStyles());
    const defaultStyles = unsafeClone(content.getDefaultStyles());
    const newContent = new Content(text, inlineStyles, nodeStyles, defaultStyles, codePoints);
    newContent.setJustifyOffset(content.getJustifyOffset());
    newContent.charsSizeMapCache = content.charsSizeMapCache;
    newContent.levels = content.levels;

    return newContent;
  }

  /** Creates content from its JSON model with independent styles, since edits change style ranges in place. */
  static createFromModel(model: NodeContentModel): Content {
    return new Content(model.text, unsafeClone(model.styles), unsafeClone(model.nodeStyles),
        unsafeClone(model.defaultStyles));
  }

  /**
   * Clears the caches, after a change.
   */
  private resetCache(): void {
    this.layout = undefined;
    this.extraSpace = undefined;
    this.textConfigurationsForOffsetsCache = null;
    this.fragmentTextMapCache.clear();
    this.charsSizeMapCache = null;
    this.extentCache = null;
  }

  /** Whether the letters on both sides of a style change join, each in its own font. */
  private joinsNextStyle(offset: number, font: FontConfiguration): boolean {
    const next = this.getTextConfigurationsForOffsets().configurations.get(offset)!;
    const nextFont = next.configuration.get(TextStyle.FONT) as FontConfiguration;
    return this.fontWidthCalculator.joinsArabic(this.textCodePoints, offset, font.variation, nextFont.variation);
  }

  /** A forced break inside one style keeps the paragraph's advances and both connected letter forms. */
  private joinWrappedWord(previous: Content, next: Content, offset: number): void {
    // At a style boundary the measurements already include the joining strokes for both fonts.
    if (this.getTextConfigurationsForOffsets().configurations.has(offset)) {
      return;
    }
    const font = next.defaultStyles[TextStyle.FONT] as FontConfiguration;
    if (!this.fontWidthCalculator.joinsArabic(this.textCodePoints, offset, font.variation, font.variation)) {
      return;
    }
    const scale = next.getTextConfigurationsForOffsets().configurations.get(0)!.fontScale ?? 1;
    const width = this.fontWidthCalculator.getCharSizeByCharCode(TATWEEL, font.variation, font.size).width * scale;
    // The paragraph and other line widths share the original entries.
    const end = previous.getCharsSizeMap();
    const start = next.getCharsSizeMap();
    end[end.length - 1] = {...end.at(-1)!, joinAfter: width};
    start[0] = {...start[0], joinBefore: width};
  }

  private getLineExtent(): LineExtent {
    if (this.extentCache) {
      return this.extentCache;
    }
    const sizeMap = this.getCharsSizeMap();
    const end = this.visibleContentEndIndex >= 0 ? this.visibleContentEndIndex + 1 : 1;
    // Runs share one baseline. Different fonts can reach farthest above and below it.
    let ascent = 0;
    let descent = 0;
    for (let i = 0; i < end; i++) {
      const size = sizeMap[i];
      ascent = Math.max(ascent, size.ascent);
      descent = Math.max(descent, size.height - size.ascent);
    }
    this.extentCache = {ascent, descent};
    return this.extentCache;
  }

  /** Match the shaped width when a browser would substitute another font. Only the displayed line changes. */
  private renderFallbacks(output: string[]): void {
    const sizes = this.getCharsSizeMap();
    this.forEachTextConfigurationSegment(({configuration}, start, end) => {
      const font = configuration.get(TextStyle.FONT) as FontConfiguration;
      for (let i = start; i < end && i <= this.visibleContentEndIndex; i++) {
        const original = this.textCodePoints[i];
        const {display, width} = sizes[i];
        const point = display?.codePointAt(0) ?? original;
        // WebKit draws a box for each invisible tag after an isolated flag.
        if (display !== undefined || (point >= 0xe0020 && point <= 0xe007f)) {
          const index = this.getTextIndexForOffset(i);
          output[index] = display ? htmlEscape(display) : '';
          if (original > 0xffff) {
            output[index + 1] = '';
          }
          if (!display) {
            continue;
          }
        }
        if (point <= 0xff) {
          continue;
        }
        const char = String.fromCodePoint(point);
        if (!/[\p{Emoji}\p{Mark}\p{Zs}]/u.test(char)) {
          continue;
        }

        const mark = /\p{Mark}/u.test(char);
        const missing = !this.fontWidthCalculator.hasGlyph(font.variation, point);
        // WebKit can give even a supported mark extra width at the start of a run.
        if (!missing && !(mark && i === start)) {
          continue;
        }

        const index = this.getTextIndexForOffset(i);
        let tag: string;
        if (/\p{Zs}/u.test(char)) {
          // HarfBuzz derives the advance of a missing space but a browser may draw a box.
          tag = `<span class="itulau-missing-space" style="width:${width}px">`;
          output[index] = '    ';
        } else if (missing) {
          // Firefox can substitute a system emoji. WebKit can give an isolated box zero width.
          tag = `<span class="itulau-missing-glyph" style="width:${width}px">`;
        } else {
          tag = `<span style="display:inline-block;width:${width}px">`;
        }
        output[index] = tag + output[index];
        output[index + charCount(original) - 1] += '</span>';
      }
    });
  }

  /** Invalidates text-dependent offsets and levels. Formatting alone leaves them intact. */
  private refreshTextBoundaries(): void {
    this.offsetToIndexMap = null;
    this.graphemeInteriors = null;
    this.levels = undefined;
    // Each trimmed character takes one UTF-16 code unit, so the length difference also counts code points.
    const trailingCount = this.text.length - this.text.trimEnd().length;
    this.visibleContentEndIndex = this.textCodePoints.length - trailingCount - 1;
  }

  /** Resolves the paragraph once, keeping each grapheme together at the level of its base. */
  private getLevels(): Uint8Array | null {
    if (this.levels === undefined) {
      const levels = paragraphLevels(this.text, this.textCodePoints, this.getDirection());
      if (levels) {
        this.graphemeInteriors ??= graphemeInteriors(this.text);
        for (const offset of this.graphemeInteriors) {
          levels[offset] = levels[offset - 1];
        }
      }
      this.levels = levels;
    }
    return this.levels;
  }

  /**
   * Fills in the default configuration of the node styles a model leaves out.
   */
  private initializeNodeStyles(model?: Partial<NodeStylesModel> | null): NodeStylesModel {
    model = model || {};
    const styles: Record<string, NodeStyleConfiguration | null> = model;
    const nodeStyles = env['nodeStyles'];

    for (let nodeStyle in nodeStyles) {
      if (styles[nodeStyle] == null) {
        styles[nodeStyle] = nodeStyles[nodeStyle].getDefaultConfiguration(APPLICABLE_AREA.CONTENT);
      }
    }

    return model as NodeStylesModel;
  }

  /**
   * Gets the text styles in a range, without their ranges: by default, the styles of the first character.
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end.
   */
  private getDefaultStylesInternal(startOffset?: number, endOffset?: number): TextStyleConfigurations {
    let resultStyles: TextStyleConfigurations = {};

    if (this.hasContent()) {
      let inlineStyles = this.styles;
      let rangeStart = startOffset ? startOffset : 0;
      let rangeEnd = endOffset ? endOffset : 1;

      for (let textStyle in inlineStyles) {
        inlineStyles[textStyle].forEach(function(configuration) {
          let newOffsets: OffsetsModel[] = [];

          configuration['offsets'].forEach(function(offset) {
            if (rangeEnd > offset['start'] && rangeStart < offset['end']) {
              let newStartOffset = Math.max(offset['start'] - rangeStart, 0);
              let newEndOffset =
                  Math.min(rangeEnd, offset['end']) - Math.max(rangeStart, offset['start']) + newStartOffset;
              let newOffsetDefinition = {
                'start': newStartOffset,
                'end': newEndOffset
              };
              newOffsets.push(newOffsetDefinition);
            }
          });

          // A style that covers part of the range applies.
          if (newOffsets.length) {
            let newConfiguration: Partial<RangedStyle> = clone(configuration);
            delete newConfiguration['offsets'];
            resultStyles[textStyle] = newConfiguration;
          }
        });
      }
    }

    return resultStyles;
  }

  /**
   * Splits the text into segments where its text styles don't change. For the offset where each segment
   * starts, it gathers the styles there: their configurations, their CSS, the markup that wraps the text
   * and any change of scale. Cached.
   */
  private getTextConfigurationsForOffsets(): ContentTextStyleConfigurations {
    return this.textConfigurationsForOffsetsCache ??= this.buildSegments(true);
  }

  /** A Hebrew point in a separate span can land on the next letter. Shape it with its base. */
  private segmentBoundary(offset: number, levels: Uint8Array | null): number {
    return levels && levels[offset] % 2 === 1 ? this.getGraphemeBoundary(offset) : offset;
  }

  /** Display segments follow directional runs. Copied HTML uses the original style ranges and fonts. */
  private buildSegments(forDisplay: boolean): ContentTextStyleConfigurations {
    const levels = forDisplay ? this.getLevels() : null;
    const offsetMap = new Map<number, ContentTextStyleConfiguration>();
    const offsetsSet = new Set(runStarts(levels));
    const textStyles = env['textStyles'];
    const inlineStyles = this.styles;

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
          offsetsSet.add(this.segmentBoundary(startOffset, levels));
          offsetsSet.add(this.segmentBoundary(end, levels));
        });
      });
    }

    const offsetsList = Array.from(offsetsSet);
    offsetsList.sort((a, b) => a - b);

    for (const style in inlineStyles) {
      for (const configuration of inlineStyles[style]) {
        const textStyle = textStyles[style];
        const textStylesMap = textStyle.getStylesMap(configuration, forDisplay);
        const wraps: ContentTextStyleConfiguration['wraps'] = [];
        const fontScale = textStyle.getFontScale();

        // A style that wraps its text in markup.
        if (textStyle.getHtmlWrap !== BaseTextStyle.prototype.getHtmlWrap) {
          wraps.push(textStyle.getHtmlWrap(configuration)!);
        }

        for (const offsets of configuration['offsets']) {
          const startOffset = Number(offsets['start']);
          const endOffset = Number(offsets['end']);

          offsetsList.every((offset) => {
            if (offset >= startOffset && offset < endOffset) {
              const map = offsetMap.get(offset) || new ContentTextStyleConfiguration();

              const config: Partial<RangedStyle> = clone(configuration);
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

              if (fontScale !== undefined) {
                if (map.fontScale !== undefined) {
                  throw new Error('Only one text style can set the font scale in a run.');
                }
                map.fontScale = fontScale;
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

    return {offsets: offsetsList, configurations: offsetMap};
  }

  /**
   * Calls a function for each segment where the text styles don't change, with the segment's styles,
   * start and end. The function returns false to stop.
   */
  private forEachTextConfigurationSegment(
      callback: (styles: ContentTextStyleConfiguration, start: number, end: number) => boolean | void,
      forDisplay = true): void {
    const configsByOffset = forDisplay ? this.getTextConfigurationsForOffsets() : this.buildSegments(false);
    const offsetsList = configsByOffset.offsets;
    for (let i = 0; i < offsetsList.length; i++) {
      const startOffset = offsetsList[i];
      const configurations = configsByOffset.configurations.get(startOffset)!;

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
   * Finds the style's configuration that equals the given one, ranges aside.
   * @param textStyle Text style.
   * @param configuration The configuration to look for.
   */
  private getDefinedTextConfiguration(textStyle: TextStyle, configuration: Record<string, unknown>):
      RangedStyle | null {
    const inlineStyles = this.styles;
    let resultConfiguration = null;

    if (inlineStyles.hasOwnProperty(textStyle)) {
      resultConfiguration = find(inlineStyles[textStyle], function(styleConfig) {
        let cleanConfig: Partial<RangedStyle> = clone(styleConfig);
        delete cleanConfig['offsets'];
        return equals(cleanConfig, configuration);
      });
    }

    return resultConfiguration;
  }

  /**
   * Builds the map from offsets to text indexes.
   */
  private buildIndexesMap(): Map<number, number> {
    let offsetToIndex = new Map<number, number>();
    let textCodePoints = this.textCodePoints;
    let index = 0;

    for (let i = 0, offset = 1; i < textCodePoints.length; i++, offset++) {
      index += charCount(textCodePoints[i]);
      offsetToIndex.set(offset, index);
    }

    return offsetToIndex;
  }
}

/** Keep backgrounds, underlines and list bullets on the outer span, within the original letter widths. */
function joiningSpan(before = 0, after = 0): string {
  const classes = [];
  let style = '';
  if (before) {
    classes.push('itulau-join-before');
    style += `margin-inline-start:-${before}px;`;
  }
  if (after) {
    classes.push('itulau-join-after');
    style += `margin-inline-end:-${after}px;`;
  }
  return `<span class="${classes.join(' ')}" style="${style}">`;
}

/**
 * Negative offsets count back from the end. Stop at zero so slice and splice don't count back a second time.
 */
function resolveRangeOffset(offset: number, length: number): number {
  return offset < 0 ? Math.max(0, length + offset) : offset;
}

/**
 * Moves the ranges of text styles to where they fall once the text's variation selectors are removed: a selector
 * isn't a character of its own.
 * @param text Text with variation selectors.
 * @param textStyles Styles whose offsets count the selectors.
 * @return The styles, with offsets that don't.
 */
function withoutVariationSelectors(text: string, textStyles: InlineStyles): InlineStyles {
  const codePoints = stringToCodePoints(text);
  // The offset each offset of the text becomes.
  const kept = [0];
  for (let i = 0; i < codePoints.length; i++) {
    kept.push(kept[i] + (VARIATION_SELECTOR.test(String.fromCodePoint(codePoints[i])) ? 0 : 1));
  }
  const move = (offset: number) => kept[Math.min(Math.max(offset, 0), codePoints.length)];
  const styles: InlineStyles = {};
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
