// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview One line of a leaf node's text. A leaf node creates its lines
 * when it breaks its content into lines (LeafNode#renderContent). A line renders
 * its part of the content as HTML, maps offsets to x positions and back, and
 * draws its part of the selection.
 */
import {Content} from './content.ts';
import {LineRange} from '../range/line_range.ts';
import {SelectionOverlay} from '../selection/selection_overlay.ts';
import {TextAlign} from '../typedefs.ts';
import {dispose} from '../utils/disposable.ts';
import {createElement, getElementByClass, htmlToNode} from '../utils/dom.ts';
import {Component} from '../ui/component.ts';

/**
 * A line of text.
 */
export class Line extends Component {
  /** CSS class of a line's element. */
  static readonly CSS_CLASS = 'itulau-line';

  /**
   * Width in pixels of the extra selection at the end of a line, which shows that the selection goes on
   * past the line.
   */
  static readonly EXTRA_SELECTION_WIDTH = 10;

  /** Present for the lifetime of the line, then released on disposal. */
  private content?: Content;

  private selectionOverlay?: SelectionOverlay | null;
  private selectionRange?: LineRange | null;

  /**
   * Whether the element is yet to show the content: the line of a node out of the DOM builds
   * its HTML once the node comes back.
   */
  private contentPending: boolean;

  /**
   * @param text The line's text.
   */
  constructor(text: Content) {
    super();

    this.content = Content.createFromContent(text);
    this.selectionOverlay = null;
    this.selectionRange = null;
    this.contentPending = false;
  }

  override createDom(): void {
    let element = createElement('div');

    this.setElementInternal(element);
    element.setAttribute('id', this.getId());
    element.classList.add(Line.CSS_CLASS);

    this.updateTextContent();
  }

  override enterDocument(): void {
    super.enterDocument();
  }

  override exitDocument(): void {
    super.exitDocument();
  }

  /**
   * @return The line's width in pixels, read from the DOM.
   */
  getWidth(): number {
    return this.getElement()!.clientWidth;
  }

  /**
   * @return The element that holds the line's rendered text.
   */
  getContentRootElement(): Element | null {
    const element = this.getElement();
    return getElementByClass(Content.CSS_CLASS, element);
  }

  /**
   * Gets the x position of an offset in the line, taking the text alignment into account.
   * @param offset Offset in the line's text.
   * @return The x position, relative to the line.
   */
  getXForOffset(offset: number): number {
    return this.getContentStartX() + this.getContent().getOffsetWidth(0, offset);
  }

  /**
   * Gets the offset nearest to an x position, taking the text alignment into account.
   * @param x Horizontal position, relative to the line.
   */
  getOffsetByX(x: number): number {
    return this.getContent().getOffsetByX(x, this.getContentStartX());
  }

  /**
   * @return The x position where the text starts.
   */
  private getContentStartX(): number {
    const content = this.getContent();
    const lineWidth = this.getWidth();

    // Right and center alignment move the start of the text; it is 0 otherwise.
    let startX = 0;

    switch (content.getTextAlign()) {
      case TextAlign.RIGHT:
        startX = lineWidth - content.getOffsetWidth(0) + content.getLeadingWhitespaceWidth();
        break;

      case TextAlign.CENTER:
        let contentWidth = content.getOffsetWidth(0);
        let leadingWhitespacesWidth = content.getLeadingWhitespaceWidth();
        startX = (lineWidth - contentWidth + leadingWhitespacesWidth) / 2;
        break;
    }

    return startX;
  }

  /**
   * Renders the content when the node is in the DOM, and otherwise once it comes back: building
   * the HTML of the lines of every node would take most of a change to a long document.
   */
  private updateTextContent(): void {
    const node = this.getParent();
    if (node && !node.getElement()?.isConnected) {
      this.contentPending = true;
    } else {
      this.contentPending = false;
      this.renderTextContent();
    }
  }

  /**
   * Shows the content the line left unbuilt while its node was out of the DOM.
   */
  showContent(): void {
    if (this.contentPending) {
      this.contentPending = false;
      this.renderTextContent();
    }
  }

  /**
   * Builds the line's HTML from its content, in place of the HTML it had.
   */
  private renderTextContent(): void {
    const element = this.getElement()!;
    const html = this.content!.toHtmlString(true);
    const innerHtmlNode = htmlToNode(html);

    const contentElement = this.getContentRootElement();
    if (contentElement) {
      element.replaceChild(innerHtmlNode, contentElement);
    } else {
      element.appendChild(innerHtmlNode);
    }
  }

  /**
   * Sets the line's content, and renders it if it changed.
   * @param content The content to set.
   */
  setContent(content: Content): void {
    if (!this.content!.toEqual(content)) {
      this.content = content;
      this.updateTextContent();
    }
  }

  protected override disposeInternal(): void {
    super.disposeInternal();

    dispose(this.selectionOverlay);

    delete this.selectionOverlay;
    delete this.content;
    delete this.selectionRange;
  }

  /**
   * @return The line's content.
   */
  getContent(): Content {
    return this.content!;
  }

  /**
   * Selects a range of the line, drawn as an overlay.
   * @param startOffset The start of the selection; the start of the line by default.
   * @param endOffset The end of the selection; the end of the line by default.
   * @param addExtraWidth Whether to select extra width at the end of the line.
   */
  select(startOffset?: number, endOffset?: number, addExtraWidth = false): void {
    const content = this.content!;
    const contentEndOffset = content.getLength();
    const start = startOffset || 0;
    const end = endOffset != null ? endOffset : contentEndOffset;
    const isNotEmpty = content.getLength() > 0;

    let leftPosition: string | number = 'unset';
    let rightPosition: string | number = 'unset';
    let offsetWidth = addExtraWidth ? Line.EXTRA_SELECTION_WIDTH : 0;

    if (isNotEmpty) {
      offsetWidth += content.getOffsetWidth(start, end);
    }

    // Place the overlay by the text alignment.
    switch (content.getTextAlign()) {
      case TextAlign.RIGHT:
        if (isNotEmpty) {
          let lineWidth = this.getWidth();
          let contentWidth = content.getOffsetWidth(0, contentEndOffset);
          let leadingWhitespacesWidth = content.getLeadingWhitespaceWidth();
          let leadingMargin = content.getOffsetWidth(0, start);
          leftPosition = lineWidth - contentWidth + leadingWhitespacesWidth + leadingMargin;
        } else {
          rightPosition = 0;
        }
        break;

      case TextAlign.CENTER:
        let lineWidth = this.getWidth();
        let contentWidth = content.getOffsetWidth(0, contentEndOffset);
        let leadingWhitespacesWidth = content.getLeadingWhitespaceWidth();
        leftPosition = (lineWidth - contentWidth + leadingWhitespacesWidth) / 2;

        if (isNotEmpty) {
          leftPosition += content.getOffsetWidth(0, start);
        }
        break;

      case TextAlign.LEFT:
      case TextAlign.JUSTIFY:
      default:
        leftPosition =
            isNotEmpty ? content.getOffsetWidth(0, start) : 0;
    }

    if (this.selectionOverlay) {
      this.selectionOverlay.setWidth(offsetWidth);
      this.selectionOverlay.setLeftPosition(leftPosition);
      this.selectionOverlay.setRightPosition(rightPosition);
      this.selectionOverlay.show();
    } else {
      this.selectionOverlay = new SelectionOverlay(leftPosition, rightPosition, offsetWidth);
      this.addChildAt(this.selectionOverlay, 0, true);
    }

    this.selectionRange = new LineRange(start, end);
  }

  /**
   * Hides the line's selection.
   */
  unselect(): void {
    if (this.selectionOverlay != null) {
      this.selectionOverlay.hide();
      this.selectionRange = null;
    }
  }

  /**
   * @return Whether the whole line is selected.
   */
  isEntireSelected(): boolean {
    return (this.selectionRange != null &&
        this.selectionRange.startOffset === 0 &&
        this.selectionRange.endOffset === this.getContent().getLength());
  }

  /**
   * @return The line's selected range, null without a selection, or undefined after disposal.
   */
  getSelectionRange(): LineRange | null | undefined {
    return this.selectionRange;
  }

  /**
   * Removes the selected text from the line's content.
   */
  removeSelection(): void {
    if (this.selectionRange != null) {
      this.content!.removeAt(this.selectionRange.startOffset,
          this.selectionRange.endOffset);
      this.unselect();
    }
  }
}
