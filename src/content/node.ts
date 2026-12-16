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
import type {BranchNodeModel, LeafNodeModel, NodeStylesModel} from '../typedefs.ts';
import type {NodeStyle} from '../style/node/node_style.ts';
import type {NodeType} from './node_type.ts';
import type {TextStyle} from '../style/text/text_style.ts';
import type {DIRECTIONS, GRANULARITY} from '../base.ts';
import type {Content} from './content.ts';
import type {NodeOffsetInfo} from '../range/node_offset_info.ts';
import type {NodeRange} from '../range/node_range.ts';
import type {Range} from '../range/range.ts';
import type {RangeOffset} from '../range/range_offset.ts';

/** A style to apply to a range of a node's text, in code points. */
export interface TextStyleRange {
  textStyle: TextStyle;
  configuration: Record<string, unknown>;
  startOffset: number;
  endOffset: number;
}

/** The configuration to apply to a styled run, or null to clear its style. */
export type StylePreprocessor = (configuration: Record<string, unknown>, current: object | null | undefined,
    content: Content, data?: object) => Record<string, unknown> | null;

/**
 * A document node.
 */
export abstract class Node extends Component {
  /** CSS class every node's element has. */
  static readonly CSS_CLASS: string = 'itulau-node';

  constructor() {
    super();
  }

  override createDom(): void {
    const element = createElement('div');
    this.setElementInternal(element);

    element.setAttribute('id', this.getId());
    element.classList.add(...[Node.CSS_CLASS, this.getCssClass()]);
  }

  /**
   * @return The node's width in pixels.
   */
  abstract getWidth(): number;

  /**
   * Increases the indent. A branch node indents only its children in the range.
   * @return Whether the indent changed.
   */
  abstract increaseIndent(startOffset?: number, endOffset?: number): boolean;

  /**
   * Decreases the indent. A branch node outdents only its children in the range.
   * @return Whether the indent changed.
   */
  abstract decreaseIndent(startOffset?: number, endOffset?: number): boolean;

  /**
   * Selects the node's content in a range.
   * @param startOffset The start of the selection.
   * @param endOffset The end of the selection.
   * @param addExtraSpace Whether to draw an extra space at the end of the node, as for a
   *    selection that continues into the next node.
   * @param isDocumentSelectionCollapsed Whether the document's selection is collapsed.
   */
  abstract select(startOffset?: number, endOffset?: number, addExtraSpace?: boolean,
      isDocumentSelectionCollapsed?: boolean): void;

  /**
   * Removes the node's selection.
   */
  abstract unselect(): void;

  /**
   * @return Whether the whole node is selected.
   */
  abstract isSelectedEntirely(): boolean;

  /**
   * @return The node's selected range, or null.
   */
  abstract getSelectionRange(): NodeRange | null;

  /**
   * @return The node's selected content, or null.
   */
  abstract getSelectedContent(): Content | null;

  /**
   * Gets the HTML of the node's content in a range, inside the node's own element, such as `<p>`.
   * For the content's HTML alone, use getContent().toHtmlString().
   * @param startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end of the content; an offset at or past the end gives an empty result.
   * @param endOffset The zero-based offset before which to end; the end of the content by
   *    default. A negative offset counts back from the end.
   * @return HTML string.
   */
  abstract getOuterHtml(startOffset: number, endOffset?: number): string;

  /**
   * Removes a range of the node's content.
   * @param startOffset The zero-based offset at which to begin removing.
   * @param endOffset The zero-based offset before which to end removing.
   * @param currentSelectionRange The document's current selection.
   */
  abstract removeAt(startOffset: number, endOffset?: number, currentSelectionRange?: Range | null): void;

  /**
   * Applies a text style to the content in a range and renders the node again.
   * @param textStyle Text style name.
   * @param configuration The style's configuration.
   * @param startOffset The zero-based offset where the style starts; the start of the
   *    content by default.
   * @param endOffset The zero-based offset where the style ends; the end of the content by
   *    default.
   */
  abstract applyTextStyle(textStyle: TextStyle, configuration: Record<string, unknown>, startOffset?: number,
      endOffset?: number): void;

  /**
   * Clears a text style in a range.
   * @param textStyle Text style name, as registered in env['textStyles'].
   * @param startOffset The zero-based offset where clearing starts; the start of the
   *    content by default.
   * @param endOffset The zero-based offset where clearing ends; the end of the content by
   *    default.
   */
  abstract clearTextStyles(textStyle: TextStyle, startOffset?: number, endOffset?: number): void;

  /**
   * Applies a node style and renders the node again.
   * @param nodeStyle Node style.
   * @param configuration The style's configuration.
   */
  abstract applyNodeStyle<K extends NodeStyle>(nodeStyle: K, configuration: NodeStylesModel[K]): void;

  /**
   * Applies text styles to the content in their ranges, in the order given, and renders the node again.
   */
  abstract applyTextStyles(styles: TextStyleRange[]): void;

  /**
   * Gets the node styles in a range. For a leaf node, it is the same as Content#getNodeStyles; a branch
   * node combines the styles of its children in the range.
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end.
   */
  abstract getNodeStyles(startOffset?: number, endOffset?: number): NodeStylesModel;

  /**
   * @return The node's content.
   */
  abstract getContent(): Content;

  /**
   * Extracts part of the node's content.
   * @param startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end of the content; an offset at or past the end gives empty content.
   * @param endOffset The zero-based offset before which to end; the end of the content by
   *    default. A negative offset counts back from the end.
   */
  abstract getContentAt(startOffset: number, endOffset?: number): Content;

  /**
   * Changes a text style in a range through a preprocessor function, then renders the node again.
   * @param startOffset The zero-based offset at which to begin. A negative offset counts back
   *    from the end of the content.
   * @param endOffset The zero-based offset before which to end; the end of the
   *    content if undefined. A negative offset counts back from the end.
   * @param textStyle Text style name, as registered in env['textStyles'].
   * @param configuration The style's configuration.
   * @param stylePreprocessor
   *    Called for each part of the content in the range; returns the configuration to apply to it.
   *    Its arguments:
   *    - the configuration passed in;
   *    - the style's current configuration in that part of the range;
   *    - the content in the range;
   *    - data.
   *    A null result clears the style in that part. Parts of the range without the style get
   *    configuration as it is.
   * @param data Data passed to stylePreprocessor.
   * @param thisArg `this` for stylePreprocessor calls; the content in the range by default.
   */
  abstract modifyTextStylesAndUpdate(startOffset: number, endOffset: number | undefined, textStyle: TextStyle,
      configuration: Record<string, unknown>, stylePreprocessor: StylePreprocessor, data?: object,
      thisArg?: object): void;

  /**
   * Inserts content at an offset.
   * @param content The content to insert.
   * @param offset The character offset to insert at. Can't be negative.
   */
  abstract insertContentAt(content: Content, offset: number): void;

  /**
   * Appends content at the end of the node.
   * @param content The content to append.
   */
  abstract appendText(content: Content): void;

  /**
   * Gets the offset at a point.
   * @param x Horizontal coordinate in the viewport.
   * @param y Vertical coordinate in the viewport.
   */
  abstract getRangeOffsetFromPoint(x: number, y: number): RangeOffset | null;

  /**
   * Gets the range of the word at an offset.
   * @param offset Zero-based node offset.
   */
  abstract getWordRangeOffsetFromOffset(offset: number): Range | null;

  /**
   * Gets the range offset, with its line and position, for a node offset.
   * @param offset Zero-based node offset.
   * @param considerEndOfLineOffset Whether an offset at the end of a line resolves to
   *    that line rather than the start of the next one.
   */
  abstract getRangeOffsetForOffset(offset: number, considerEndOfLineOffset?: boolean): RangeOffset | null;

  /**
   * Gets the offset one step from an offset, in a direction.
   * @param offset Zero-based node offset.
   * @param direction The direction in which to move.
   * @param granularity The size of the step: GRANULARITY.CHAR or GRANULARITY.WORD only.
   */
  abstract getRangeOffsetAround(offset: number, direction: DIRECTIONS, granularity: GRANULARITY): RangeOffset | null;

  /**
   * Gets the offset on the line above, nearest to x.
   * @param startOffset The offset to start from.
   * @param x The horizontal position to align with.
   * @return The offset above, or undefined on the node's first line.
   */
  abstract getOffsetAbove(startOffset: RangeOffset, x: number): RangeOffset | undefined;

  /**
   * Gets the offset on the line below, nearest to x.
   * @param startOffset The offset to start from.
   * @param x The horizontal position to align with.
   * @return The offset below, or undefined on the node's last line.
   */
  abstract getOffsetBelow(startOffset: RangeOffset, x: number): RangeOffset | undefined;

  /**
   * Gets the offset on the node's first line nearest to x.
   * @param x The horizontal position to align with.
   */
  abstract getTopmostOffsetByX(x: number): RangeOffset;

  /**
   * Gets the offset on the node's last line nearest to x.
   * @param x The horizontal position to align with.
   */
  abstract getBottommostOffsetByX(x: number): RangeOffset;

  /**
   * @return The height of the node's content in pixels.
   */
  abstract getHeight(): number;

  /**
   * @return Whether the node has any content.
   */
  abstract hasContent(): boolean;

  /**
   * @return The CSS class of this type of node.
   */
  abstract getCssClass(): string;

  /**
   * @return The length of the node's content.
   */
  abstract getLength(): number;

  /**
   * Gets the node's JSON model.
   * @param selectedContentOnly Whether to include only the selected content.
   */
  abstract toModel(selectedContentOnly?: boolean): BranchNodeModel | LeafNodeModel;

  /**
   * @return The node's JSON model as a string.
   */
  toJSON(): string {
    return JSON.stringify(this.toModel());
  }

  /**
   * Gets the node's content as plain text.
   * @param startOffset The zero-based offset at which to begin.
   * @param endOffset The zero-based offset before which to end.
   */
  abstract toPlainText(startOffset?: number, endOffset?: number): string;

  abstract getNodeType(): NodeType;

  /**
   * Splits the node at an offset: this node keeps the content before it.
   * @return A new node with the content after the offset, to go below this one.
   */
  abstract split(nodeOffsetInfo: NodeOffsetInfo): Node;

  /**
   * Renders the node's content, or renders it again.
   * @param startLineIndex The line to start rendering from, for a node with lines.
   */
  abstract renderContent(startLineIndex?: number): void;

  /**
   * Gets the node ready for code that reads its geometry: in the document, where layout puts
   * it. A long document keeps only the nodes near the view in the DOM, and lays out changes
   * once they are done.
   */
  requestAttach(): void {
    this.dispatchEvent(NodeEventType.ATTACH_REQUEST);
  }

  /**
   * Draws the node's selection again, as for a node that comes back into the
   * document: a selection drawn outside it had no line widths.
   */
  abstract refreshSelection(): void;

  /**
   * Builds the content of the lines the node left unbuilt while it was out of the
   * document, before it comes back.
   */
  abstract showContent(): void;
}
