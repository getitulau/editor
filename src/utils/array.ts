// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Remove an element by index, insert several elements or find one by predicate.
 * Removal and search also work on array-like objects.
 */

/**
 * Removes the element at an index.
 * @return Whether an element was removed.
 */
export function removeAt(array: ArrayLike<unknown>, index: number): boolean {
  return Array.prototype.splice.call(array, index, 1).length === 1;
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
