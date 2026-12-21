// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The base class of text nodes, such as Paragraph and ListItem. A
 * leaf node holds a Content of formatted text, breaks it into lines (its child
 * components are Line objects) and implements editing, measuring and selection
 * for it. Subclasses add their node type, CSS class and how they split.
 */
import {APPLICABLE_AREA, BaseNodeStyle, type NodeStyleConfiguration} from '../style/node/base_node_style.ts';
import {BranchNode} from './branch_node.ts';
import {ContentRenderingReadyEvent} from './content_rendering_ready_event.ts';
import {DEFAULT_INDENT_STEP} from '../style/node/indent_node_style.ts';
import {DEFAULT_WIDTH_VALUE} from '../style/node/width_node_style.ts';
import {DIRECTIONS, GRANULARITY} from '../base.ts';
import {LeafNodeModel, type NodeStylesModel, type StyleModelBase} from '../typedefs.ts';
import {Line} from './line.ts';
import {NodeOffsetInfo} from '../range/node_offset_info.ts';
import {NodeRange} from '../range/node_range.ts';
import {NodeStyle} from '../style/node/node_style.ts';
import {Node, type StylePreprocessor, type TextStyleRange} from './node.ts';
import {moveByWord, wordRangeAt} from './word_boundaries.ts';
import {RangeOffset} from '../range/range_offset.ts';
import {Range} from '../range/range.ts';
import {env} from '../env.ts';
import {getActiveDocumentSettings} from '../document/document_settings.ts';
import {getBounds, setStyle} from '../utils/style.ts';
import {equals, isObject, unsafeClone} from '../utils/object.ts';
import {find} from '../utils/array.ts';
import {assert} from '../utils/asserts.ts';
import {Rect} from '../utils/math.ts';
import {createElement} from '../utils/dom.ts';
import type {Content} from './content.ts';
import type {TextStyle} from '../style/text/text_style.ts';

// TODO: Support right-to-left text. Lines, caret and selection assume left-to-right text.

/**
 * A node of formatted text, drawn as lines.
 */
export class LeafNode extends Node {
  /** CSS class every leaf node's element has. */
  static override readonly CSS_CLASS: string = 'itulau-leaf-node';

  /** Each child is one line of this node's text. */
  declare getChildAt: (index: number) => Line | null;

  protected readonly content: Content;

  /** The node's selected range. */
  protected selectionRange: NodeRange | null;

  /** Whether an extra space is selected at the end of the node. */
  protected extraSelection: boolean;

  /**
   * Arguments of the select() call that drew the current selection, so the same
   * call again leaves the lines alone.
   */
  private selectionKey: string | null;

  /** The same arguments, to draw the selection again. */
  private selectionArgs: Parameters<Node['select']> | null;

  /**
   * @param content The node's text.
   */
  constructor(content: Content) {
    super();

    this.content = content;
    this.selectionRange = null;
    this.extraSelection = false;
    this.selectionKey = null;
    this.selectionArgs = null;
  }

  override enterDocument(): void {
    super.enterDocument();
    this.dispatchEvent(new ContentRenderingReadyEvent(this));
  }

  override exitDocument(): void {
    super.exitDocument();

    this.unselect();
    this.extraSelection = false;
  }

  override hasContent(): boolean {
    return this.content.hasContent();
  }

  /**
   * Breaks the content into lines again from a line on, reusing the Line components that exist.
   * @param startLineIndex The line to start from; the line before it is set again too, as
   *    text can move back to it.
   */
  override renderContent(startLineIndex = 0): void {
    const selectionRange = this.selectionRange;
    let selectionStart: number | undefined;
    let selectionEnd: number | undefined;

    // Remove the selection while the lines change, and select the same range again after.
    if (selectionRange) {
      selectionStart = selectionRange.getStartOffset().getNodeOffset();
      selectionEnd = selectionRange.getEndOffset().getNodeOffset();
      this.unselect();
    }

    this.setNodeStyles();

    const content = this.content;
    const maxContentWidth = this.getWidth();

    if (content.hasContent()) {
      const linesOfContent = content.fragmentText(maxContentWidth);
      const lastModifiedLineIndex = Math.max(startLineIndex - 1, 0);

      // Set the content of the lines that exist, and add the lines that don't.
      for (let i = lastModifiedLineIndex, l = linesOfContent.length; i < l; i++) {
        let lineByIndex = this.getChildAt(i);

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
   * @param target The element to style; the node's own element by default.
   */
  protected setNodeStyles(target?: Element): void {
    // TODO: Skip the update when the element already has these styles.
    const element = target || this.getElement();
    const nodeStyles = BaseNodeStyle.getStylesheetsMapFor(
        env['nodeStyles'], this.content.getNodeStyles(), APPLICABLE_AREA.LEAF_NODE, this.getNodeType());
    setStyle(element, nodeStyles);
  }

  override getLength(): number {
    return this.content.getLength();
  }

  override getContent(): Content {
    return this.content;
  }

  /**
   * @param startOffset Ignored: a leaf node's styles cover all of it.
   * @param endOffset Ignored.
   */
  override getNodeStyles(startOffset?: number, endOffset?: number): NodeStylesModel {
    return this.getContent().getNodeStyles();
  }

  override getContentAt(startOffset: number, endOffset?: number): Content {
    return this.content.getContentAt(startOffset, endOffset);
  }

  override modifyTextStylesAndUpdate(startOffset: number, endOffset: number | undefined, textStyle: TextStyle,
      configuration: Record<string, unknown>, stylePreprocessor: StylePreprocessor, data?: object,
      thisArg?: object): void {
    const contentInOffset = this.getContentAt(startOffset, endOffset);
    const context = thisArg || contentInOffset;
    let newConfig: Record<string, unknown> | null;

    // An empty node changes its default styles, which new text takes.
    if (!this.hasContent()) {
      const inlineStyles = this.getContent().getDefaultStyles()[textStyle];
      newConfig = stylePreprocessor.call(context, configuration, inlineStyles, contentInOffset, data);

      if (newConfig !== null) {
        this.applyTextStyle(textStyle, newConfig, startOffset, endOffset);
      } else {
        this.clearTextStyles(textStyle, startOffset, endOffset);
      }
    } else {
      const inlineStyles: Partial<Record<TextStyle, StyleModelBase[]>> = contentInOffset.getTextStyles();
      const stylesToUpdate: TextStyleRange[] = [];
      const stylesOffsetsToClean: Array<{startOffset: number, endOffset: number}> = [];
      const length = contentInOffset.getLength();
      const range = new Array<boolean>(length).fill(false);
      const inlineStylesLength = inlineStyles[textStyle]?.length ?? 0;

      // Ask the preprocessor about each run that has the style.
      for (let i = 0; i < inlineStylesLength; i++) {
        const inlineStyle = inlineStyles[textStyle]![i];
        const offsetsCount = inlineStyle['offsets'].length;

        newConfig = stylePreprocessor.call(context, configuration, inlineStyle, contentInOffset, data);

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
      for (let i = 0, start: number | null = null, end: number | null = null; i <= length; i++) {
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
   * @param offset Zero-based node offset.
   * @param considerEndOfLineOffset Whether an offset at the end of a line stays on that
   *    line. By default it goes to the start of the next line.
   * @return Null for a negative offset or one past the end.
   */
  getOffsetInfo(offset: number, considerEndOfLineOffset?: boolean): NodeOffsetInfo | null {
    let result: NodeOffsetInfo | null = null;
    let totalLength = 0;

    if (offset >= 0) {
      this.forEachChild((child, index) => {
        if (result === null) {
          const line = child as Line;
          let lineLength = line.getContent().getLength();
          totalLength += lineLength;

          if (totalLength >= offset) {
            // The end of a line is the start of the next one, unless asked otherwise.
            if (totalLength === offset &&
                this.getChildAt(index + 1) != null &&
                !considerEndOfLineOffset) {
              let lineBelow = this.getChildAt(index + 1)!;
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
   * @param x Horizontal coordinate in the viewport.
   * @param y Vertical coordinate in the viewport.
   */
  override getRangeOffsetFromPoint(x: number, y: number): RangeOffset {
    this.requestAttach();
    let nodeBounds = getBounds(this.getElement()!);
    let innerY = Math.min(Math.max(y - nodeBounds.top, 0), nodeBounds.height);
    let searchYCoordinate = nodeBounds.top + innerY;
    let startLineIndex = 0;
    let endLineIndex = this.getChildCount() - 1;

    // Binary search for the line at y.
    let loopIndex: number;
    let loopLine: Line;
    let loopBounds: Rect;
    while (startLineIndex <= endLineIndex) {
      loopIndex = Math.floor((startLineIndex + endLineIndex) / 2);
      loopLine = this.getChildAt(loopIndex)!;
      loopBounds = getBounds(loopLine.getElement()!);

      if (searchYCoordinate >= loopBounds.top &&
          searchYCoordinate <= loopBounds.top + loopBounds.height) {
        break;
      } else if (loopBounds.top < searchYCoordinate) {
        startLineIndex = loopIndex + 1;
      } else {
        endLineIndex = loopIndex - 1;
      }
    }

    return this.getLineRangeOffset(loopLine!, loopIndex!, x);
  }

  override getRangeOffsetForOffset(offset: number, considerEndOfLineOffset?: boolean): RangeOffset | null {
    const nodeOffsetInfo = this.getOffsetInfo(offset, considerEndOfLineOffset);
    let rangeOffset: RangeOffset | null = null;

    if (nodeOffsetInfo !== null) {
      rangeOffset =
          this.getLineRangeOffsetInternal(nodeOffsetInfo.getLine(), nodeOffsetInfo.getLineOffset(), nodeOffsetInfo);
    }

    return rangeOffset;
  }

  /**
   * Builds the range offset for an offset in a line, with the caret's bounds there.
   */
  private getLineRangeOffsetInternal(line: Line, lineOffset: number, nodeOffsetInfo: NodeOffsetInfo): RangeOffset {
    this.requestAttach();
    const lineContent = line.getContent();
    const lineContentElement = line.getContentRootElement()!;
    const offsetWidth = lineContent.getOffsetWidth(0, lineOffset);
    const offsetWidthDelta = lineContent.getOffsetWidth(0, lineOffset + 1);
    let totalWidth = 0;
    let closestSpanForOffset =
        find(lineContentElement.childNodes, (child) => {
          totalWidth += (child as HTMLElement).offsetWidth;
          return Math.floor(offsetWidth) <=
              totalWidth + ((offsetWidthDelta - offsetWidth) / 2);
        }) || lineContentElement.lastChild!;

    // Measure the innermost element when a span wraps a single element.
    while (closestSpanForOffset.childNodes.length === 1 &&
           closestSpanForOffset.childNodes[0].nodeType === window.Node.ELEMENT_NODE) {
      closestSpanForOffset = closestSpanForOffset.childNodes[0];
    }

    const closestSpanForOffsetBounds = getBounds(closestSpanForOffset as Element);
    const nodeBounds = getBounds(this.getElement()!);
    const offsetX = line.getXForOffset(lineOffset);
    const offsetY = closestSpanForOffsetBounds.top - nodeBounds.top;
    const offsetBounds = new Rect(offsetX, offsetY, 0, closestSpanForOffsetBounds.height);

    return new RangeOffset(this, nodeOffsetInfo, offsetBounds);
  }

  override getRangeOffsetAround(offset: number, direction: DIRECTIONS, granularity: GRANULARITY): RangeOffset | null {
    const length = this.getLength();

    const supported: GRANULARITY[] = [GRANULARITY.CHAR, GRANULARITY.WORD];
    assert(
        supported.indexOf(granularity) !== -1,
        'Only granularity GRANULARITY.CHAR and GRANULARITY.WORD ' +
        'supported.');

    if (length > 0 && offset >= 0 && offset <= length) {
      const content = this.getContent();
      switch (granularity) {
        case GRANULARITY.CHAR:
          offset = content.getGraphemeBoundary(offset + (direction === DIRECTIONS.BACKWARD ? -1 : 1), direction);
          break;

        case GRANULARITY.WORD:
          offset = moveByWord(content, offset, direction);
          break;
      }
    } else {
      offset = 0;
    }

    return this.getRangeOffsetForOffset(offset);
  }

  override getWordRangeOffsetFromOffset(offset: number): Range | null {
    const word = wordRangeAt(this.getContent(), offset);
    if (!word) {
      return null;
    }
    return new Range(
        this.getRangeOffsetForOffset(word.start)!,
        this.getRangeOffsetForOffset(word.end)!);
  }

  override getOffsetAbove(startOffset: RangeOffset, x: number): RangeOffset | undefined {
    this.requestAttach();
    const lineIndex = startOffset.getNodeOffsetInfo().getLineIndex();
    let newOffset: RangeOffset | undefined;

    if (lineIndex !== 0) {
      const newOffsetLine = this.getChildAt(lineIndex - 1)!;
      const newOffsetLineBounds = getBounds(newOffsetLine.getElement()!);
      const y = newOffsetLineBounds.top + (newOffsetLineBounds.height / 2);
      newOffset = this.getRangeOffsetFromPoint(x, y);
    }

    return newOffset;
  }

  override getOffsetBelow(startOffset: RangeOffset, x: number): RangeOffset | undefined {
    this.requestAttach();
    const lineIndex = startOffset.getNodeOffsetInfo().getLineIndex();
    const linesCount = this.getChildCount();
    const lastLineIndex = linesCount - 1;
    let newOffset: RangeOffset | undefined;

    if (lineIndex !== lastLineIndex) {
      const newOffsetLine = this.getChildAt(lineIndex + 1)!;
      const newOffsetLineBounds = getBounds(newOffsetLine.getElement()!);
      const y = newOffsetLineBounds.top + (newOffsetLineBounds.height / 2);
      newOffset = this.getRangeOffsetFromPoint(x, y);
    }

    return newOffset;
  }

  override getTopmostOffsetByX(x: number): RangeOffset {
    const firstLineIndex = 0;
    const firstLine = this.getChildAt(firstLineIndex)!;
    return this.getLineRangeOffset(firstLine, firstLineIndex, x);
  }

  override getBottommostOffsetByX(x: number): RangeOffset {
    const linesCount = this.getChildCount();
    const lastLineIndex = linesCount - 1;
    const lastLine = this.getChildAt(lastLineIndex)!;

    return this.getLineRangeOffset(lastLine, lastLineIndex, x);
  }

  /**
   * Gets the offset in a line nearest to x.
   * @param x The horizontal position to align with.
   */
  private getLineRangeOffset(line: Line, lineIndex: number, x: number): RangeOffset {
    this.requestAttach();
    const loopLineContentBounds = getBounds(line.getElement()!);
    const innerX = Math.max(x - loopLineContentBounds.left, 0);
    const lineOffset = line.getOffsetByX(innerX);
    let nodeOffset = 0;
    let nodeOffsetInfo: NodeOffsetInfo;

    for (let i = 0; i <= lineIndex; i++) {
      if (i === lineIndex) {
        nodeOffsetInfo = new NodeOffsetInfo(this, line, i, lineOffset, nodeOffset + lineOffset);
        break;
      } else {
        let line = this.getChildAt(i)!;
        nodeOffset += line.getContent().getLength();
      }
    }

    return this.getLineRangeOffsetInternal(line, lineOffset, nodeOffsetInfo!);
  }

  override insertContentAt(content: Content, offset: number): void {
    const offsetInfo = this.getOffsetInfo(offset);
    this.getContent().insertContentAt(content, offset);

    this.unselect();
    this.dispatchEvent(new ContentRenderingReadyEvent(this, offsetInfo!.getLineIndex()));
  }

  /**
   * Splits between paragraphs before attaching the new nodes, so each lays out once.
   * @param splitAfterLast Whether another node follows and needs the suffix on its own.
   * @return The content of the new nodes below this one, in order.
   */
  insertAndSplit(pieces: Content[], offset: number, splitAfterLast: boolean): Content[] {
    const line = this.getOffsetInfo(offset)!.getLineIndex();
    const below: Content[] = [];
    let current = this.content;
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i];
      current.insertContentAt(piece, offset);
      if (i + 1 < pieces.length || splitAfterLast) {
        current = current.cut(offset + piece.getLength());
        below.push(current);
        offset = 0;
      }
    }

    this.unselect();
    this.dispatchEvent(new ContentRenderingReadyEvent(this, line));
    return below;
  }

  override appendText(content: Content): void {
    const lastLineIndex = this.getChildCount() - 1;
    this.getContent().appendText(content);

    this.unselect();
    this.dispatchEvent(new ContentRenderingReadyEvent(this, lastLineIndex > 0 ? lastLineIndex : 0));
  }

  override removeAt(startOffset: number, endOffset?: number, currentSelectionRange?: Range | null): void {
    const offsetInfo = this.getOffsetInfo(startOffset);
    this.getContent().removeAt(startOffset, endOffset);

    this.unselect();
    this.dispatchEvent(new ContentRenderingReadyEvent(this, offsetInfo!.getLineIndex()));
  }

  override applyTextStyles(styles: TextStyleRange[]): void {
    if (styles.length > 0) {
      let minUpdatedOffset = styles[0].startOffset;

      styles.forEach((style) => {
        this.content.addTextStyle(style.textStyle, style.configuration, style.startOffset, style.endOffset);
        minUpdatedOffset = Math.min(minUpdatedOffset, style.startOffset);
      });

      // Render again from the first line a style changed.
      const offsetInfo = this.getOffsetInfo(minUpdatedOffset);
      this.dispatchEvent(new ContentRenderingReadyEvent(this, offsetInfo!.getLineIndex()));
    }
  }

  override applyTextStyle(textStyle: TextStyle, configuration: Record<string, unknown>, startOffset?: number,
      endOffset?: number): void {
    this.content.addTextStyle(textStyle, configuration, startOffset, endOffset);

    const lineIndex = startOffset ? this.getOffsetInfo(startOffset)!.getLineIndex() : 0;
    this.dispatchEvent(new ContentRenderingReadyEvent(this, lineIndex));
  }

  override clearTextStyles(textStyle: TextStyle, startOffset?: number, endOffset?: number): void {
    this.content.clearTextStyles(startOffset, endOffset, textStyle);

    const lineIndex = startOffset ? this.getOffsetInfo(startOffset)!.getLineIndex() : 0;
    this.dispatchEvent(new ContentRenderingReadyEvent(this, lineIndex));
  }

  /**
   * Does nothing when the style already has this configuration.
   * @param nodeStyle Node style.
   * @param configuration The style's configuration.
   */
  override applyNodeStyle(nodeStyle: NodeStyle, configuration: NodeStyleConfiguration | null): void {
    const content = this.content;
    const currentConfiguration = content.getNodeStyle(nodeStyle);
    const isConfigurationChanged =
        isObject(currentConfiguration) ?
            !equals(currentConfiguration, configuration as object) :
            currentConfiguration !== configuration;

    if (isConfigurationChanged) {
      this.content.setNodeStyle(nodeStyle, configuration as NodeStylesModel[NodeStyle]);

      const selectionRange = this.selectionRange;
      let selectionStart: number | undefined;
      let selectionEnd: number | undefined;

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
   * @param startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end of the content; an offset at or past the end cuts nothing.
   * @param endOffset The zero-based offset before which to end; the end of the content by
   *    default. A negative offset counts back from the end.
   * @return The content that was cut.
   */
  cut(startOffset: number, endOffset?: number): Content {
    const offsetInfo = this.getOffsetInfo(startOffset);
    const cuttedContent = this.content.cut(startOffset, endOffset);

    this.unselect();
    // A negative start or one past the end has no line. Render from the first line in that case.
    this.dispatchEvent(new ContentRenderingReadyEvent(this, offsetInfo?.getLineIndex()));
    return cuttedContent;
  }

  /**
   * An empty node in a selection that isn't collapsed selects an extra space, so it shows as selected.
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

    const totalLength = this.getLength();
    const startLineOffset = this.getOffsetInfo(startOffset)!;
    const endLineOffset = this.getOffsetInfo(endOffset)!;
    const startLineIndex = startLineOffset.getLineIndex();
    const endLineIndex = endLineOffset.getLineIndex();
    const extraSelection = !!(addExtraSpace || (totalLength === 0 && !isDocumentSelectionCollapsed));
    // A node out of the document only records its selection: its lines have no width
    // there, and refreshSelection() draws them when the node comes back.
    const lastLineIndex = this.getElement()?.isConnected === false ? startLineIndex - 1 : endLineIndex;
    let loopLine: Line;

    if (lastLineIndex < startLineIndex) {
      this.extraSelection = extraSelection;
    }

    for (let i = startLineIndex, l = lastLineIndex; i <= l; i++) {
      loopLine = this.getChildAt(i)!;

      if (i === endLineIndex && extraSelection) {
        this.extraSelection = true;
      }

      if (i === startLineIndex && i === endLineIndex) {
        loopLine.select(startLineOffset.getLineOffset(), endLineOffset.getLineOffset(), this.extraSelection);
      } else if (i === startLineIndex) {
        loopLine.select(startLineOffset.getLineOffset(), undefined, this.extraSelection);
      } else if (i === endLineIndex) {
        loopLine.select(0, endLineOffset.getLineOffset(), this.extraSelection);
      } else {
        loopLine.select(undefined, undefined, this.extraSelection);
      }
    }

    this.selectionRange = new NodeRange(startLineOffset, endLineOffset);
    this.selectionKey = key;
    this.selectionArgs = [startOffset, endOffset, addExtraSpace, isDocumentSelectionCollapsed];
  }

  override refreshSelection(): void {
    const args = this.selectionArgs;
    if (args) {
      this.unselect();
      this.select(...args);
    }
  }

  override showContent(): void {
    this.forEachChild((child) => {
      if (child instanceof Line) {
        child.showContent();
      }
    });
  }

  override unselect(): void {
    this.selectionKey = null;
    this.selectionArgs = null;
    if (this.selectionRange) {
      const selectionRange = this.selectionRange;
      const startOffset = selectionRange.getStartOffset();
      const endOffset = selectionRange.getEndOffset();

      if (!NodeOffsetInfo.equals(startOffset, endOffset)) {
        let startLineIndex = startOffset.getLineIndex();
        let endLineIndex = endOffset.getLineIndex();
        let loopLine: Line;

        for (let i = startLineIndex; i <= endLineIndex; i++) {
          loopLine = this.getChildAt(i)!;
          loopLine.unselect();
        }
      }

      this.selectionRange = null;
    }

    if (this.extraSelection) {
      const lastLine = this.getChildAt(this.getChildCount() - 1)!;
      lastLine.unselect();
      this.extraSelection = false;
    }
  }

  override isSelectedEntirely(): boolean {
    const selectionRange = this.selectionRange;

    return selectionRange != null &&
        selectionRange.getStartOffset().getNodeOffset() === 0 &&
        selectionRange.getEndOffset().getNodeOffset() === this.getLength();
  }

  override getSelectedContent(): Content | null {
    let selectedContent: Content | null = null;
    const selectionRange = this.selectionRange;

    if (selectionRange != null) {
      const startOffset = selectionRange.getStartOffset().getNodeOffset();
      const endOffset = selectionRange.getEndOffset().getNodeOffset();
      selectedContent = this.content.getContentAt(startOffset, endOffset);
      if (startOffset === endOffset) {
        // A copied break can become an empty list item. Its height comes from the font at that boundary.
        const source = startOffset === 0 ? this.content : this.content.getContentAt(startOffset - 1, startOffset);
        selectedContent.setDefaultStyles(unsafeClone(source.getDefaultStyles()));
      }
    }

    return selectedContent;
  }

  override getSelectionRange(): NodeRange | null {
    return this.selectionRange;
  }

  /**
   * A leaf node's own element is a `<div>`; subclasses use their own, such as `<p>`.
   */
  override getOuterHtml(startOffset: number, endOffset?: number): string {
    const element = createElement('div');
    const contentRange = this.getContent().getContentAt(startOffset, endOffset);
    element.innerHTML = contentRange.toHtmlString();
    this.setNodeStyles(element);
    return element.outerHTML;
  }

  override getCssClass(): string {
    return LeafNode.CSS_CLASS;
  }

  override toModel(selectedContentOnly?: boolean): LeafNodeModel {
    const model = new LeafNodeModel();
    model.nodeType = this.getNodeType();
    model.content = selectedContentOnly ? this.getSelectedContent()!.toModel() : this.content.toModel();
    return model;
  }

  override toPlainText(startOffset = 0, endOffset = this.getLength()): string {
    return this.getContentAt(startOffset, endOffset).getText();
  }

  /**
   * Indents the node by one step, unless that leaves its text too narrow.
   * @param startOffset Ignored: a leaf node indents as a whole.
   * @param endOffset Ignored.
   * @return Whether the indent changed.
   */
  override increaseIndent(startOffset = 0, endOffset = this.getLength()): boolean {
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
   * @param startOffset Ignored: a leaf node outdents as a whole.
   * @param endOffset Ignored.
   * @return Whether the indent changed.
   */
  override decreaseIndent(startOffset = 0, endOffset = this.getLength()): boolean {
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
   */
  override getHeight(): number {
    const content = this.content;
    let height = 0;

    if (content.hasContent()) {
      const lines = content.fragmentText(this.getWidth());
      for (let i = 0; i < lines.length; i++) {
        height += lines[i].getHeight();
      }
    } else {
      height = content.getHeight();
    }

    // TODO: Add the height that styles of the parent branch node add, if any.

    return height;
  }

  /**
   * The width the text has: the parent branch node's width, or the document's content width for a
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

  /**
   * Subclasses implement it.
   */
  override getNodeType(): LeafNodeModel['nodeType'] {
    throw new Error('getNodeType method not implemented');
  }

  /**
   * Subclasses implement it.
   */
  override split(nodeOffsetInfo: NodeOffsetInfo): Node {
    throw new Error('split method not implemented');
  }
}
