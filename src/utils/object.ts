// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Object helpers: copies, comparison and iteration. Like
 * for...in, they include inherited enumerable properties.
 */

/**
 * Makes a shallow copy of an object. A null object gives an empty one.
 */
export function clone<T extends object>(object: T | null): T {
  const result: Record<string, unknown> = {};
  for (const key in object) {
    result[key] = object[key];
  }
  return result as T;
}

/**
 * Makes a deep copy of a value. Objects with a clone() method are copied with
 * it; maps, sets, dates and typed arrays keep their types; other objects and
 * arrays are copied property by property. Class instances lose their
 * prototype, and cycles are not supported.
 */
export function unsafeClone<T>(value: T): T {
  if (!value || typeof value !== 'object') {
    return value;
  }
  if (typeof (value as {clone?: unknown}).clone === 'function') {
    return (value as unknown as {clone(): T}).clone();
  }
  if (value instanceof Map) {
    return new Map(value) as T;
  }
  if (value instanceof Set) {
    return new Set(value) as T;
  }
  if (value instanceof Date) {
    return new Date(value.getTime()) as T;
  }

  const result = (Array.isArray(value) ? [] :
      ArrayBuffer.isView(value) && !(value instanceof DataView) ?
      new (value.constructor as new (length: number) => object)((value as unknown as ArrayLike<unknown>).length) :
      {}) as Record<string, unknown>;

  const source = value as Record<string, unknown>;
  for (const key in source) {
    result[key] = unsafeClone(source[key]);
  }
  return result as T;
}

/**
 * Compares two objects shallowly: same keys, and strictly equal values.
 */
export function equals(a: object, b: object): boolean {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  for (const key in left) {
    if (!(key in right) || left[key] !== right[key]) {
      return false;
    }
  }
  for (const key in right) {
    if (!(key in left)) {
      return false;
    }
  }
  return true;
}

/**
 * Compares two values of plain data, such as parsed JSON, in depth: arrays item by item, objects key by key.
 */
export function deepEquals(a: unknown, b: unknown): boolean {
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
    if (!Object.prototype.hasOwnProperty.call(b, key) ||
        !deepEquals((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) {
      return false;
    }
  }
  return true;
}

/**
 * Checks whether an object has no enumerable properties.
 */
export function isEmpty(object: object | null): boolean {
  for (const _key in object) {
    return false;
  }
  return true;
}

/**
 * Calls a function for each enumerable property of an object.
 * @param fn Called with the value, the key and the object.
 * @param scope Value of 'this' in fn.
 */
export function forEach<V, S>(object: Record<string, V> | null,
    fn: (this: S, value: V, key: string, object: Record<string, V>) => void, scope?: S): void {
  for (const key in object) {
    fn.call(scope as S, object[key], key, object);
  }
}

/**
 * Gets the values of the enumerable properties of an object.
 */
export function getValues<V>(object: Record<string, V> | null): V[] {
  const values: V[] = [];
  for (const key in object) {
    values.push(object[key]);
  }
  return values;
}

/**
 * Adds a property that must not exist yet.
 */
export function add<V>(object: Record<string, V>, key: string, value: V): void {
  if (key in object) {
    throw new Error(`The object already contains the key "${key}"`);
  }
  object[key] = value;
}

/**
 * Checks whether a value is an object or a function.
 */
export function isObject(value: unknown): value is object {
  const type = typeof value;
  return (type === 'object' && value != null) || type === 'function';
}
