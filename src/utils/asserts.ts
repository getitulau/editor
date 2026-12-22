// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Use assert() to check a condition in debug builds. Production builds drop the checks.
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
 * Builds an assertion error message, replacing each %s with the next argument.
 */
function formatMessage(message: string, args: unknown[]): string {
  let index = 0;
  return `Assertion failed: ${message.replace(/%s/g, () => String(args[index++]))}`;
}
