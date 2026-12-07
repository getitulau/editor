// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The highlight a line draws behind its selected text. A line creates one when part of it
 * is selected, then moves, resizes, shows and hides it as the selection changes.
 */
import {setElementShown, setUnselectable, setWidth} from '../utils/style.ts';
import {Component} from '../ui/component.ts';
import {createElement} from '../utils/dom.ts';

/**
 * A positioned element over the selected part of one line.
 */
export class SelectionOverlay extends Component {
  /**
   * CSS class of the overlay element.
   */
  static readonly CSS_CLASS = 'itulau-selection';

  /** CSS left, in pixels when a number. */
  private left: number | string;

  /** CSS right, in pixels when a number. */
  private right: number | string;

  /** Width in pixels. */
  private width: number;

  /**
   * @param left CSS left, in pixels when a number.
   * @param right CSS right, in pixels when a number.
   * @param width Width in pixels.
   */
  constructor(left: number | string, right: number | string, width: number) {
    super();

    this.left = left;
    this.right = right;
    this.width = width;
  }

  override createDom(): void {
    const element = createElement('div');
    this.setElementInternal(element);
    element.classList.add(SelectionOverlay.CSS_CLASS);

    this.setWidth(this.width);
    this.setLeftPosition(this.left);
    this.setRightPosition(this.right);

    setUnselectable(element, true);
  }

  /**
   * @param width Width in pixels.
   */
  setWidth(width: number): void {
    this.width = width;
    setWidth(this.getElement(), width);
  }

  /**
   * @param left CSS left, in pixels when a number.
   */
  setLeftPosition(left: number | string): void {
    left = typeof left == 'number' ? `${left}px` : left;
    this.left = left;
    (this.getElement() as HTMLElement).style.left = left;
  }

  /**
   * @param right CSS right, in pixels when a number.
   */
  setRightPosition(right: number | string): void {
    right = typeof right == 'number' ? `${right}px` : right;
    this.right = right;
    (this.getElement() as HTMLElement).style.right = right;
  }

  /** Hides the overlay. */
  hide(): void {
    setElementShown(this.getElement(), false);
  }

  /** Shows the overlay. */
  show(): void {
    setElementShown(this.getElement(), true);
  }
}
