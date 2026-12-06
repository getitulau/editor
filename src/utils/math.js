// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Small value types for geometry and number ranges: Coordinate,
 * Size, Rect and NumberRange.
 */

/**
 * A point with x and y coordinates.
 */
export class Coordinate {
  /**
   * @param {number=} x Left coordinate.
   * @param {number=} y Top coordinate.
   */
  constructor(x = 0, y = 0) {
    /** @type {number} */
    this.x = x;

    /** @type {number} */
    this.y = y;
  }

  /**
   * Compares coordinates for equality.
   * @param {?Coordinate} a
   * @param {?Coordinate} b
   * @return {boolean}
   */
  static equals(a, b) {
    if (a === b) {
      return true;
    }
    if (!a || !b) {
      return false;
    }
    return a.x === b.x && a.y === b.y;
  }
}

/**
 * Width and height of an object.
 */
export class Size {
  /**
   * @param {number} width
   * @param {number} height
   */
  constructor(width, height) {
    /** @type {number} */
    this.width = width;

    /** @type {number} */
    this.height = height;
  }
}

/**
 * A rectangle defined by its left-top corner and its size.
 */
export class Rect {
  /**
   * @param {number} left Left coordinate.
   * @param {number} top Top coordinate.
   * @param {number} width Width.
   * @param {number} height Height.
   */
  constructor(left, top, width, height) {
    /** @type {number} */
    this.left = left;

    /** @type {number} */
    this.top = top;

    /** @type {number} */
    this.width = width;

    /** @type {number} */
    this.height = height;
  }

  /**
   * Compares rectangles for equality.
   * @param {?Rect} a
   * @param {?Rect} b
   * @return {boolean}
   */
  static equals(a, b) {
    if (a === b) {
      return true;
    }
    if (!a || !b) {
      return false;
    }
    return a.left === b.left && a.width === b.width && a.top === b.top && a.height === b.height;
  }
}

/**
 * A numeric range between start and end, where start is always the smaller
 * value.
 */
export class NumberRange {
  /**
   * @param {number} a One end of the range.
   * @param {number} b The other end of the range.
   */
  constructor(a, b) {
    /** @type {number} */
    this.start = a < b ? a : b;

    /** @type {number} */
    this.end = a < b ? b : a;
  }

  /**
   * Gets the intersection of two ranges.
   * @param {!NumberRange} a
   * @param {!NumberRange} b
   * @return {?NumberRange} The intersection, or null if the ranges don't
   *     intersect.
   */
  static intersection(a, b) {
    const start = Math.max(a.start, b.start);
    const end = Math.min(a.end, b.end);
    return start <= end ? new NumberRange(start, end) : null;
  }
}
