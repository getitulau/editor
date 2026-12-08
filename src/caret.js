// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The blinking caret the editor draws, since the browser draws none for text it doesn't
 * lay out. The selection places it at a range offset and shows it while the selection is collapsed. It
 * leans while the font at the selection is italic.
 */
import {RuntimeTextStylesConfiguration} from './text/runtime_text_styles_configuration.js';
import {RuntimeTextStylesConfigurationEventType} from './text/runtime_text_styles_configuration_event_type.ts';
import {getBounds, setUnselectable} from './utils/style.ts';
import {Component} from './ui/component.ts';
import {listen} from './events/events.ts';
/** @import {RangeOffset} from './range/range_offset.js' */

/**
 * @extends {Component}
 */
export class Caret extends Component {
  constructor() {
    super();

    /**
     * @type {boolean}
     * @private
     */
    this.isVisible_ = false;

    /**
     * The blink interval.
     * @type {number}
     * @private
     */
    this.blinkId_;

    /**
     * @const {!RuntimeTextStylesConfiguration}
     * @private
     */
    this.runtimeTextStylesConfiguration_ = RuntimeTextStylesConfiguration.getInstance();
  }

  /** @override */
  createDom() {
    super.createDom();

    let element = this.getElement();
    element.classList.add(Caret.CSS_CLASS);
    setUnselectable(element, true);
    this.hide();
  }

  /** @override */
  enterDocument() {
    super.enterDocument();

    listen(
        this.runtimeTextStylesConfiguration_,
        RuntimeTextStylesConfigurationEventType.FONT_CONFIGURATION_CHANGE,
        this.handleRuntimeFontConfigurationChange_, false, this);
    listen(
        this.runtimeTextStylesConfiguration_,
        RuntimeTextStylesConfigurationEventType.SELECTION_CHANGE,
        this.handleRuntimeFontConfigurationChange_, false, this);
  }

  /**
   * Moves the caret to a range offset, at the height of the text there. Puts the offset's node in the DOM
   * if it is out of it, to measure it.
   * @param {!RangeOffset} rangeOffset
   */
  updateCaretPositionFromRangeOffset(rangeOffset) {
    rangeOffset.getNode().requestAttach();
    const offsetBounds = rangeOffset.getNodeBounds();
    const element = this.getElement();
    const parentBounds = getBounds(element.parentElement);
    const nodeBounds = getBounds(rangeOffset.getNode().getElement());
    const leftDelta = nodeBounds.left - parentBounds.left;
    const caretLeft = leftDelta + offsetBounds.left;
    const caretTop = offsetBounds.top + nodeBounds.top - parentBounds.top;

    element.style.left = caretLeft + 'px';
    element.style.top = caretTop + 'px';
    element.style.height = offsetBounds.height + 'px';
  }

  /** @override */
  disposeInternal() {
    this.hide();
    super.disposeInternal();
  }

  /** Hides the caret and stops its blinking. */
  hide() {
    clearInterval(this.blinkId_);
    this.isVisible_ = false;
    this.getElement().style.visibility = 'hidden';
  }

  /** Shows the caret and starts it blinking. */
  show() {
    this.isVisible_ = true;
    this.getElement().style.visibility = 'visible';
    this.restartTimer();
  }

  /** Restarts the blinking, so a caret just shown stays visible for a whole second first. */
  restartTimer() {
    clearInterval(this.blinkId_);

    if (!this.isVisible_) { return; }

    const element = this.getElement();
    this.blinkId_ = setInterval(() => {
      element.style.visibility = 'hidden';
      setTimeout(() => {
        if (this.isVisible_) {
          element.style.visibility = 'visible';
        }
      }, 400);
    }, 1000);
  }

  /**
   * Handles the font and selection changes of RuntimeTextStylesConfiguration.
   * @param {!Event} e
   * @private
   */
  handleRuntimeFontConfigurationChange_(e) {
    this.updateCaretTilt_();
  }

  /**
   * Leans the caret while the font at the selection is italic.
   * @private
   */
  updateCaretTilt_() {
    const element = this.getElement();
    const fontDetails = this.runtimeTextStylesConfiguration_.getFontStyleConfiguration();

    if (element) {
      if (fontDetails && fontDetails.fontStyle === 'italic') {
        element.style.transform = 'rotate(10deg)';
      } else {
        element.style.transform = 'none';
      }
    }
  }
}

/**
 * CSS class of the caret element.
 * @const {string}
 */
Caret.CSS_CLASS = 'itulau-caret';
