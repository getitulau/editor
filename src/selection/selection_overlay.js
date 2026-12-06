// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The highlight a line draws behind its selected text. A line creates one when part of it
 * is selected, then moves, resizes, shows and hides it as the selection changes.
 */
import {setElementShown, setUnselectable, setWidth} from '../utils/style.ts';
import {Component} from '../ui/component.js';
import {createElement} from '../utils/dom.ts';

/**
 * A positioned element over the selected part of one line.
 * @extends {Component}
 */
export class SelectionOverlay extends Component {
  /**
   * @param {number|string} left CSS left, in pixels when a number.
   * @param {number|string} right CSS right, in pixels when a number.
   * @param {number} width Width in pixels.
   */
  constructor(left, right, width) {
    super();

    /**
     * @type {number|string}
     * @private
     */
    this.left_ = left;

    /**
     * @type {number|string}
     * @private
     */
    this.right_ = right;

    /**
     * @type {number}
     * @private
     */
    this.width_ = width;
  }

  /** @override */
  createDom() {
    const element = createElement('div');
    this.setElementInternal(element);
    this.getElement().classList.add(SelectionOverlay.CSS_CLASS);

    this.setWidth(this.width_);
    this.setLeftPosition(this.left_);
    this.setRightPosition(this.right_);

    setUnselectable(element, true);
  }

  /**
   * @param {number} width Width in pixels.
   */
  setWidth(width) {
    this.width_ = width;
    setWidth(this.getElement(), width);
  }

  /**
   * @param {number|string} left CSS left, in pixels when a number.
   */
  setLeftPosition(left) {
    left = typeof left == 'number' ? `${left}px` : left;
    this.left_ = left;
    this.getElement().style.left = left;
  }

  /**
   * @param {number|string} right CSS right, in pixels when a number.
   */
  setRightPosition(right) {
    right = typeof right == 'number' ? `${right}px` : right;
    this.right_ = right;
    this.getElement().style.right = right;
  }

  /** Hides the overlay. */
  hide() {
    setElementShown(this.getElement(), false);
  }

  /** Shows the overlay. */
  show() {
    setElementShown(this.getElement(), true);
  }
}

/**
 * CSS class of the overlay element.
 * @const {string}
 */
SelectionOverlay.CSS_CLASS = 'itulau-selection';
