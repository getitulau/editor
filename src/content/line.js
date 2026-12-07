// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview One line of a leaf node's text. A leaf node creates its lines
 * when it breaks its content into lines (LeafNode#renderContent). A line renders
 * its part of the content as HTML, maps offsets to x positions and back, and
 * draws its part of the selection.
 */
import {Content} from './content.js';
import {LineRange} from '../range/line_range.ts';
import {SelectionOverlay} from '../selection/selection_overlay.ts';
import {TextAlign} from '../typedefs.ts';
import {dispose} from '../utils/disposable.ts';
import {createElement, getElementByClass, htmlToNode} from '../utils/dom.ts';
import {Component} from '../ui/component.ts';

/**
 * A line of text.
 * @extends {Component}
 */
export class Line extends Component {
  /**
   * @param {!Content} text The line's text.
   */
  constructor(text) {
    super();

    /**
     * @type {!Content}
     * @private
     */
    this.content_ = Content.createFromContent(text);

    /**
     * @type {?SelectionOverlay}
     * @private
     */
    this.selectionOverlay_ = null;

    /**
     * @type {?LineRange}
     * @private
     */
    this.selectionRange_ = null;

    /**
     * Whether the element is yet to show the content: the line of a node out of the DOM builds
     * its HTML once the node comes back.
     * @type {boolean}
     * @private
     */
    this.contentPending_ = false;
  }

  /** @override */
  createDom() {
    let element = createElement('div');

    this.setElementInternal(element);
    element.setAttribute('id', this.getId());
    element.classList.add(Line.CSS_CLASS);

    this.updateTextContent_();
  };

  /** @override */
  enterDocument() {
    super.enterDocument();
  }

  /** @override */
  exitDocument() {
    super.exitDocument();
  }

  /**
   * @return {number} The line's width in pixels, read from the DOM.
   */
  getWidth() {
    return this.getElement().clientWidth;
  }

  /**
   * @return {?Element} The element that holds the line's rendered text.
   */
  getContentRootElement() {
    const element = this.getElement();
    return getElementByClass(Content.CSS_CLASS, element);
  }

  /**
   * Gets the x position of an offset in the line, taking the text alignment into account.
   * @param {number} offset Offset in the line's text.
   * @return {number} The x position, relative to the line.
   */
  getXForOffset(offset) {
    return this.getContentStartX_() + this.getContent().getOffsetWidth(0, offset);
  }

  /**
   * Gets the offset nearest to an x position, taking the text alignment into account.
   * @param {number} x Horizontal position, relative to the line.
   * @return {number}
   */
  getOffsetByX(x) {
    return this.getContent().getOffsetByX(x, this.getContentStartX_());
  }

  /**
   * @return {number} The x position where the text starts.
   * @private
   */
  getContentStartX_() {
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
   * @private
   */
  updateTextContent_() {
    const node = this.getParent();
    if (node && !node.getElement()?.isConnected) {
      this.contentPending_ = true;
    } else {
      this.contentPending_ = false;
      this.renderTextContent_();
    }
  }

  /**
   * Shows the content the line left unbuilt while its node was out of the DOM.
   */
  showContent() {
    if (this.contentPending_) {
      this.contentPending_ = false;
      this.renderTextContent_();
    }
  }

  /**
   * Builds the line's HTML from its content, in place of the HTML it had.
   * @private
   */
  renderTextContent_() {
    const element = this.getElement();
    const html = this.content_.toHtmlString(true);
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
   * @param {!Content} content The content to set.
   */
  setContent(content) {
    if (!this.content_.toEqual(content)) {
      this.content_ = content;
      this.updateTextContent_();
    }
  }

  /** @override */
  disposeInternal() {
    super.disposeInternal();

    dispose(this.selectionOverlay_);

    delete this.selectionOverlay_;
    delete this.content_;
    delete this.selectionRange_;
  }

  /**
   * @return {!Content} The line's content.
   */
  getContent() {
    return this.content_;
  }

  /**
   * Selects a range of the line, drawn as an overlay.
   * @param {number=} opt_startOffset The start of the selection; the start of the line by default.
   * @param {number=} opt_endOffset The end of the selection; the end of the line by default.
   * @param {boolean=} opt_addExtraWidth Whether to select extra width at the end of the line.
   */
  select(opt_startOffset, opt_endOffset, opt_addExtraWidth = false) {
    const content = this.content_;
    const contentEndOffset = content.getLength();
    const startOffset = opt_startOffset || 0;
    const endOffset = opt_endOffset != null ? opt_endOffset : contentEndOffset;
    const isNotEmpty = content.getLength() > 0;

    let leftPosition = 'unset';
    let rightPosition = 'unset';
    let offsetWidth = opt_addExtraWidth ? Line.EXTRA_SELECTION_WIDTH : 0;

    if (isNotEmpty) {
      offsetWidth += content.getOffsetWidth(startOffset, endOffset);
    }

    // Place the overlay by the text alignment.
    switch (content.getTextAlign()) {
      case TextAlign.RIGHT:
        if (isNotEmpty) {
          let lineWidth = this.getWidth();
          let contentWidth = content.getOffsetWidth(0, contentEndOffset);
          let leadingWhitespacesWidth = content.getLeadingWhitespaceWidth();
          let leadingMargin = content.getOffsetWidth(0, startOffset);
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
          leftPosition += content.getOffsetWidth(0, startOffset);
        }
        break;

      case TextAlign.LEFT:
      case TextAlign.JUSTIFY:
      default:
        leftPosition =
            isNotEmpty ? content.getOffsetWidth(0, startOffset) : 0;
    }

    if (this.selectionOverlay_) {
      this.selectionOverlay_.setWidth(offsetWidth);
      this.selectionOverlay_.setLeftPosition(leftPosition);
      this.selectionOverlay_.setRightPosition(rightPosition);
      this.selectionOverlay_.show();
    } else {
      this.selectionOverlay_ = new SelectionOverlay(leftPosition, rightPosition, offsetWidth);
      this.addChildAt(this.selectionOverlay_, 0, true);
    }

    this.selectionRange_ = new LineRange(startOffset, endOffset);
  }

  /**
   * Hides the line's selection.
   */
  unselect() {
    if (this.selectionOverlay_ != null) {
      this.selectionOverlay_.hide();
      this.selectionRange_ = null;
    }
  }

  /**
   * @return {boolean} Whether the whole line is selected.
   */
  isEntireSelected() {
    return (this.selectionRange_ != null &&
        this.selectionRange_.startOffset === 0 &&
        this.selectionRange_.endOffset === this.getContent().getLength());
  }

  /**
   * @return {?LineRange} The line's selected range, or null.
   */
  getSelectionRange() {
    return this.selectionRange_;
  }

  /**
   * Removes the selected text from the line's content.
   */
  removeSelection() {
    if (this.selectionRange_ != null) {
      this.content_.removeAt(this.selectionRange_.startOffset,
          this.selectionRange_.endOffset);
      this.unselect();
    }
  }
}

/**
 * CSS class of a line's element.
 * @const {string}
 */
Line.CSS_CLASS = 'itulau-line';

/**
 * Width in pixels of the extra selection at the end of a line, which shows that the selection goes on
 * past the line.
 * @const {number}
 */
Line.EXTRA_SELECTION_WIDTH = 10;
