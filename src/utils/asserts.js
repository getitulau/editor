// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Assertions, checked in debug builds only: production builds
 * replace DEBUG with false and drop the checks. Call assert() or assertString()
 * with the value to check.
 */
import {DEBUG} from '../debug.js';

/**
 * Builds an assertion error message, replacing each %s with the next argument.
 * @param {string} message
 * @param {!Array<*>} args
 * @return {string}
 */
function formatMessage(message, args) {
  let index = 0;
  return `Assertion failed: ${message.replace(/%s/g, () => String(args[index++]))}`;
}

/**
 * Checks that a condition is truthy.
 * @param {T} condition
 * @param {string=} message Error message; %s is replaced with the next argument.
 * @param {...*} args Arguments for the message.
 * @return {T} The condition.
 * @throws {!Error} When the condition is falsy in a debug build.
 * @template T
 */
export function assert(condition, message = '', ...args) {
  if (DEBUG && !condition) {
    throw new Error(formatMessage(message, args));
  }
  return condition;
}

/**
 * Checks that a value is a string.
 * @param {*} value
 * @param {string=} message Error message; %s is replaced with the next argument.
 * @param {...*} args Arguments for the message.
 * @return {string} The value.
 * @throws {!Error} When the value is not a string in a debug build.
 */
export function assertString(value, message = 'Expected string', ...args) {
  if (DEBUG && typeof value !== 'string') {
    throw new Error(formatMessage(message, args));
  }
  return /** @type {string} */ (value);
}
