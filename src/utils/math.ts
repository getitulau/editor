// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Size and Rect describe layout geometry. NumberRange represents a numeric interval.
 */

/**
 * Width and height of an object.
 */
export class Size {
  width: number;
  height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
}

/**
 * A rectangle defined by its left-top corner and its size.
 */
export class Rect {
  left: number;
  top: number;
  width: number;
  height: number;

  constructor(left: number, top: number, width: number, height: number) {
    this.left = left;
    this.top = top;
    this.width = width;
    this.height = height;
  }
}

/**
 * A numeric range between start and end, where start is always the smaller
 * value.
 */
export class NumberRange {
  start: number;
  end: number;

  /**
   * @param a One end of the range.
   * @param b The other end of the range.
   */
  constructor(a: number, b: number) {
    this.start = a < b ? a : b;
    this.end = a < b ? b : a;
  }

  /**
   * Gets the intersection of two ranges.
   * @return The intersection, or null if the ranges don't intersect.
   */
  static intersection(a: NumberRange, b: NumberRange): NumberRange | null {
    const start = Math.max(a.start, b.start);
    const end = Math.min(a.end, b.end);
    return start <= end ? new NumberRange(start, end) : null;
  }
}
