// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Object helpers: copies, comparison and iteration. Like
 * for...in, they include inherited enumerable properties.
 */

/**
 * Makes a shallow copy of an object.
 * @param {?Object<K, V>} object
 * @return {!Object<K, V>}
 * @template K, V
 */
export function clone(object) {
  const result = {};
  for (const key in object) {
    result[key] = object[key];
  }
  return result;
}

/**
 * Makes a deep copy of a value. Objects with a clone() method are copied with
 * it; maps, sets, dates and typed arrays keep their types; other objects and
 * arrays are copied property by property. Class instances lose their
 * prototype, and cycles are not supported.
 * @param {T} value
 * @return {T}
 * @template T
 */
export function unsafeClone(value) {
  if (!value || typeof value !== 'object') {
    return value;
  }
  if (typeof value.clone === 'function') {
    return value.clone();
  }
  if (value instanceof Map) {
    return new Map(value);
  }
  if (value instanceof Set) {
    return new Set(value);
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }

  const result = Array.isArray(value) ? [] :
      ArrayBuffer.isView(value) && !(value instanceof DataView) ? new value.constructor(value.length) :
      {};

  for (const key in value) {
    result[key] = unsafeClone(value[key]);
  }
  return result;
}

/**
 * Compares two objects shallowly: same keys, and strictly equal values.
 * @param {?Object} a
 * @param {?Object} b
 * @return {boolean}
 */
export function equals(a, b) {
  for (const key in a) {
    if (!(key in b) || a[key] !== b[key]) {
      return false;
    }
  }
  for (const key in b) {
    if (!(key in a)) {
      return false;
    }
  }
  return true;
}

/**
 * Compares two values of plain data, such as parsed JSON, in depth: arrays item by item, objects key by key.
 * @param {*} a
 * @param {*} b
 * @return {boolean}
 */
export function deepEquals(a, b) {
  if (a === b) {
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null ||
      Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) {
    return false;
  }
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(b, key) || !deepEquals(a[key], b[key])) {
      return false;
    }
  }
  return true;
}

/**
 * Checks whether an object has no enumerable properties.
 * @param {?Object} object
 * @return {boolean}
 */
export function isEmpty(object) {
  for (const key in object) {
    return false;
  }
  return true;
}

/**
 * Calls a function for each enumerable property of an object.
 * @param {?Object<K, V>} object
 * @param {function(this:S, V, K, !Object<K, V>)} fn Called with the value, the
 *     key and the object.
 * @param {S=} scope Value of 'this' in fn.
 * @template K, V, S
 */
export function forEach(object, fn, scope) {
  for (const key in object) {
    fn.call(scope, object[key], key, object);
  }
}

/**
 * Gets the values of the enumerable properties of an object.
 * @param {?Object<K, V>} object
 * @return {!Array<V>}
 * @template K, V
 */
export function getValues(object) {
  const values = [];
  for (const key in object) {
    values.push(object[key]);
  }
  return values;
}

/**
 * Adds a property that must not exist yet.
 * @param {!Object<K, V>} object
 * @param {K} key
 * @param {V} value
 * @template K, V
 */
export function add(object, key, value) {
  if (key in object) {
    throw new Error(`The object already contains the key "${key}"`);
  }
  object[key] = value;
}

/**
 * Checks whether a value is an object or a function.
 * @param {*} value
 * @return {boolean}
 */
export function isObject(value) {
  const type = typeof value;
  return (type === 'object' && value != null) || type === 'function';
}
