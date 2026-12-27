// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview One line of formatted text. The line draws the text and shares its horizontal
 * positions between the caret, pointer hits, keyboard movement and selection highlights.
 */
import {Content} from './content.ts';
import {Rect} from '../utils/math.ts';
import {SelectionOverlay} from '../selection/selection_overlay.ts';
import {TextAlign} from '../typedefs.ts';
import type {LineHit} from './line_layout.ts';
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

  private readonly overlays: SelectionOverlay[] = [];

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

  /** Returns the caret rectangle relative to the leaf node, keeping the chosen edge at direction changes. */
  getCaretBounds(offset: number, nodeTop: number, x?: number): Rect {
    const bounds = getBounds(this.getCaretElement(offset));
    x ??= this.getContentStartX() + this.getContent().getLineLayout().xAt(offset);
    return new Rect(x, bounds.top - nodeTop, 0, bounds.height);
  }

  /** Returns the closest grapheme edge to a horizontal position relative to the line. */
  hit(x: number): LineHit {
    return this.getContent().getLineLayout().hit(x, this.getContentStartX());
  }

  /** Aligns the visible text, leaving the width of trimmed spaces out of the alignment. */
  getContentStartX(): number {
    const content = this.getContent();
    const align = content.getLineAlignment();
    const rtl = content.isRightToLeft();
    const trailing = rtl || align === TextAlign.RIGHT || align === TextAlign.CENTER ?
        content.getTrailingWhitespaceWidth() : 0;
    // Trimmed spaces still have caret stops. In an RTL line they lie to the left of the ink.
    const origin = rtl ? -trailing : 0;
    if (align !== TextAlign.RIGHT && align !== TextAlign.CENTER) {
      return origin;
    }
    const space = this.getWidth() - content.getOffsetWidth(0) + trailing;
    return origin + (align === TextAlign.CENTER ? space / 2 : space);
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
    // At either outer edge, draw an empty line's selected break inside the line.
    const atRightEdge = !content.hasContent() && content.getLineAlignment() === TextAlign.RIGHT;
    const atLeftEdge = !content.hasContent() && content.getLineAlignment() === TextAlign.LEFT;
    const origin = atRightEdge ? 0 : this.getContentStartX();
    const bands = content.getLineLayout().selection(start, end, addExtraWidth ? Line.EXTRA_SELECTION_WIDTH : 0);
    bands.forEach((band, index) => {
      const left = atRightEdge ? 'unset' : atLeftEdge ? 0 : origin + band.left;
      const right = atRightEdge ? 0 : 'unset';
      const overlay = this.overlays[index];
      if (overlay) {
        overlay.setWidth(band.width);
        overlay.setLeftPosition(left);
        overlay.setRightPosition(right);
        overlay.show();
      } else {
        const added = new SelectionOverlay(left, right, band.width);
        this.overlays.push(added);
        this.addChildAt(added, index, true);
      }
    });
    this.hideFrom(bands.length);
  }

  /** Hides the line's selection. */
  unselect(): void {
    this.hideFrom(0);
  }

  /** Releases the line's content and selection overlays. */
  protected override disposeInternal(): void {
    super.disposeInternal();
    this.overlays.length = 0;
    delete this.content;
  }

  /** Hides bands left over from a selection with more pieces. */
  private hideFrom(index: number): void {
    for (let i = index; i < this.overlays.length; i++) {
      this.overlays[i].hide();
    }
  }

  /** Finds the styled element that sets the caret's vertical position and height. */
  private getCaretElement(offset: number): Element {
    const segment = this.getContent().getCaretSegmentIndex(offset);
    let span = this.getContentRootElement()!.children[segment];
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
