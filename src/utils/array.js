// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Array helpers that also work on array-like objects: binary
 * search in a sorted array, removal by index or value, insertion of several
 * elements and search by predicate.
 */

/**
 * Compares two values with the < and > operators.
 * @param {VALUE} a
 * @param {VALUE} b
 * @return {number} 1 if a is greater, -1 if b is greater, 0 otherwise.
 * @template VALUE
 */
function defaultCompare(a, b) {
  return a > b ? 1 : a < b ? -1 : 0;
}

/**
 * Searches a sorted array. With repeated values, finds the first one.
 * @param {!IArrayLike<VALUE>} array Sorted array.
 * @param {TARGET} target Value to find.
 * @param {function(TARGET, VALUE): number=} compareFn Comparison function.
 * @return {number} The index of the target, or -(insertion point) - 1 if it
 *     is not in the array.
 * @template TARGET, VALUE
 */
export function binarySearch(array, target, compareFn = defaultCompare) {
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
 * @param {!IArrayLike<?>} array
 * @param {number} index
 * @return {boolean} Whether an element was removed.
 */
export function removeAt(array, index) {
  return Array.prototype.splice.call(array, index, 1).length === 1;
}

/**
 * Removes the first occurrence of a value.
 * @param {!IArrayLike<T>} array
 * @param {T} value
 * @return {boolean} Whether the value was removed.
 * @template T
 */
export function remove(array, value) {
  const index = Array.prototype.indexOf.call(array, value);
  return index >= 0 && removeAt(array, index);
}

/**
 * Inserts the elements of an array at an index.
 * @param {!Array<T>} array
 * @param {!Array<T>} elements
 * @param {number=} index Where to insert; at the start by default.
 * @template T
 */
export function insertArrayAt(array, elements, index = 0) {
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
 * @param {!IArrayLike<T>} array
 * @param {function(T, number, !IArrayLike<T>): boolean} predicate
 * @return {T|null} The element, or null if none matches.
 * @template T
 */
export function find(array, predicate) {
  for (let i = 0; i < array.length; i++) {
    if (predicate(array[i], i, array)) {
      return array[i];
    }
  }
  return null;
}
