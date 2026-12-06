// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Array helpers that also work on array-like objects: binary
 * search in a sorted array, removal by index or value, insertion of several
 * elements and search by predicate.
 */

/**
 * Searches a sorted array. With repeated values, finds the first one.
 * @param array Sorted array.
 * @param target Value to find.
 * @param compareFn Comparison function.
 * @return The index of the target, or -(insertion point) - 1 if it is not in
 *     the array.
 */
export function binarySearch<TARGET, VALUE>(array: ArrayLike<VALUE>, target: TARGET,
    compareFn = defaultCompare as (target: TARGET, value: VALUE) => number): number {
  let left = 0;
  let right = array.length;
  let found = false;

  while (left < right) {
    const middle = left + ((right - left) >>> 1);
    const compareResult = compareFn(target, array[middle]);

    if (compareResult > 0) {
      left = middle + 1;
    } else {
      right = middle;
      // Keep searching to the left for the lowest index.
      found = !compareResult;
    }
  }

  return found ? left : -left - 1;
}

/**
 * Removes the element at an index.
 * @return Whether an element was removed.
 */
export function removeAt(array: ArrayLike<unknown>, index: number): boolean {
  return Array.prototype.splice.call(array, index, 1).length === 1;
}

/**
 * Removes the first occurrence of a value.
 * @return Whether the value was removed.
 */
export function remove<T>(array: ArrayLike<T>, value: T): boolean {
  const index = Array.prototype.indexOf.call(array, value);
  return index >= 0 && removeAt(array, index);
}

/**
 * Inserts the elements of an array at an index.
 * @param index Where to insert; at the start by default.
 */
export function insertArrayAt<T>(array: T[], elements: T[], index = 0): void {
  // Spreading the elements into splice() overflows the call stack for long arrays, such as the characters of a
  // long pasted text.
  const tail = array.splice(index);
  for (let i = 0; i < elements.length; i++) {
    array.push(elements[i]);
  }
  for (let i = 0; i < tail.length; i++) {
    array.push(tail[i]);
  }
}

/**
 * Finds the first element that matches a predicate.
 * @return The element, or null if none matches.
 */
export function find<T>(array: ArrayLike<T>, predicate: (value: T, index: number, array: ArrayLike<T>) => boolean):
    T | null {
  for (let i = 0; i < array.length; i++) {
    if (predicate(array[i], i, array)) {
      return array[i];
    }
  }
  return null;
}

/**
 * Compares two values with the < and > operators.
 * @return 1 if a is greater, -1 if b is greater, 0 otherwise.
 */
function defaultCompare<T>(a: T, b: T): number {
  return a > b ? 1 : a < b ? -1 : 0;
}
