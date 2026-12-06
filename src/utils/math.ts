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
  x: number;
  y: number;

  /**
   * @param x Left coordinate.
   * @param y Top coordinate.
   */
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  /**
   * Compares coordinates for equality.
   */
  static equals(a: Coordinate | null, b: Coordinate | null): boolean {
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

  /**
   * Compares rectangles for equality.
   */
  static equals(a: Rect | null, b: Rect | null): boolean {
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
