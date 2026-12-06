// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Assertions, checked in debug builds only: production builds
 * replace DEBUG with false and drop the checks. Call assert() or assertString()
 * with the value to check.
 */
import {DEBUG} from '../debug.ts';

/**
 * Checks that a condition is truthy.
 * @param message Error message; %s is replaced with the next argument.
 * @param args Arguments for the message.
 * @return The condition.
 * @throws {Error} When the condition is falsy in a debug build.
 */
export function assert<T>(condition: T, message = '', ...args: unknown[]): T {
  if (DEBUG && !condition) {
    throw new Error(formatMessage(message, args));
  }
  return condition;
}

/**
 * Checks that a value is a string.
 * @param message Error message; %s is replaced with the next argument.
 * @param args Arguments for the message.
 * @return The value.
 * @throws {Error} When the value is not a string in a debug build.
 */
export function assertString(value: unknown, message = 'Expected string', ...args: unknown[]): string {
  if (DEBUG && typeof value !== 'string') {
    throw new Error(formatMessage(message, args));
  }
  return value as string;
}

/**
 * Builds an assertion error message, replacing each %s with the next argument.
 */
function formatMessage(message: string, args: unknown[]): string {
  let index = 0;
  return `Assertion failed: ${message.replace(/%s/g, () => String(args[index++]))}`;
}
