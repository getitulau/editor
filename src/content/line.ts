// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview One line of formatted text. The line draws the text and shares its horizontal
 * positions between the caret, pointer hits and selection highlights.
 */
import {Content} from './content.ts';
import {Rect} from '../utils/math.ts';
import {SelectionOverlay} from '../selection/selection_overlay.ts';
import {TextAlign} from '../typedefs.ts';
import {dispose} from '../utils/disposable.ts';
import {createElement, getElementByClass, htmlToNode} from '../utils/dom.ts';
import {getBounds} from '../utils/style.ts';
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
    this.contentPending = false;
  }

  /** Creates the line and draws its content if the node is visible. */
  override createDom(): void {
    const element = createElement('div');

    this.setElementInternal(element);
    element.setAttribute('id', this.getId());
    element.classList.add(Line.CSS_CLASS);

    this.updateTextContent();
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
   * @return The line's content.
   */
  getContent(): Content {
    return this.content!;
  }

  /** Returns the caret rectangle relative to the leaf node, given its top in the viewport. */
  getCaretBounds(offset: number, nodeTop: number): Rect {
    const {x, advance} = this.getPosition(offset);
    const bounds = getBounds(this.getCaretElement(offset, advance));
    return new Rect(x, bounds.top - nodeTop, 0, bounds.height);
  }

  /** Returns the nearest grapheme boundary for a horizontal position relative to the line. */
  getOffsetByX(x: number): number {
    // Subtracting the origin from x can round an exact midpoint onto the other side.
    return this.getContent().getOffsetByX(x, this.getContentStartX());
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
   * Sets the line's content, and renders it if it changed.
   * @param content The content to set.
   */
  setContent(content: Content): void {
    if (!this.content!.toEqual(content)) {
      this.content = content;
      this.updateTextContent();
    }
  }

  /** Highlights a range and optionally the break after the line. */
  select(start = 0, end = this.getContent().getLength(), addExtraWidth = false): void {
    const content = this.getContent();
    // The break on an empty right-aligned line extends inwards from the right edge.
    const atRightEdge = !content.hasContent() && content.getTextAlign() === TextAlign.RIGHT;
    const left = atRightEdge ? 'unset' : this.getPosition(start).x;
    const right = atRightEdge ? 0 : 'unset';
    const width = content.getOffsetWidth(start, end) + (addExtraWidth ? Line.EXTRA_SELECTION_WIDTH : 0);

    if (this.selectionOverlay) {
      this.selectionOverlay.setWidth(width);
      this.selectionOverlay.setLeftPosition(left);
      this.selectionOverlay.setRightPosition(right);
      this.selectionOverlay.show();
    } else {
      this.selectionOverlay = new SelectionOverlay(left, right, width);
      this.addChildAt(this.selectionOverlay, 0, true);
    }
  }

  /**
   * Hides the line's selection.
   */
  unselect(): void {
    if (this.selectionOverlay != null) {
      this.selectionOverlay.hide();
    }
  }

  /** Releases the line's content and selection overlay. */
  protected override disposeInternal(): void {
    super.disposeInternal();

    dispose(this.selectionOverlay);

    delete this.selectionOverlay;
    delete this.content;
  }

  /** Returns the aligned x and the advance from the start of the text at the same offset. */
  private getPosition(offset: number): {x: number, advance: number} {
    const advance = this.getContent().getOffsetWidth(0, offset);
    return {x: this.getContentStartX() + advance, advance};
  }

  /** Aligns the visible text, leaving the width of trimmed spaces out of the alignment. */
  private getContentStartX(): number {
    const content = this.getContent();
    const align = content.getTextAlign();
    if (align !== TextAlign.RIGHT && align !== TextAlign.CENTER) {
      return 0;
    }
    const space = this.getWidth() - content.getOffsetWidth(0) + content.getLeadingWhitespaceWidth();
    return align === TextAlign.CENTER ? space / 2 : space;
  }

  /** Finds the styled element that sets the caret's vertical position and height. */
  private getCaretElement(offset: number, advance: number): Element {
    let span = this.getContentRootElement()!.firstElementChild!;
    if (span.nextElementSibling) {
      // At a style boundary, allow half the next character for rounding in the rendered span widths.
      const threshold = Math.floor(advance) - this.getContent().getOffsetWidth(offset, offset + 1) / 2;
      let end = 0;
      while (span.nextElementSibling) {
        end += (span as HTMLElement).offsetWidth;
        if (end >= threshold) {
          break;
        }
        span = span.nextElementSibling;
      }
    }
    // A single wrapper inside a run can have its own baseline, as in superscript.
    while (span.childNodes.length === 1 && span.firstElementChild) {
      span = span.firstElementChild;
    }
    return span;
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
}
