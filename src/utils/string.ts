// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview String helpers: whitespace checks, HTML escaping and line
 * break normalization.
 */

/**
 * Checks whether a string is empty or contains only whitespace.
 */
export function isEmptyOrWhitespace(text: string): boolean {
  return /^[\s\xa0]*$/.test(text);
}

/**
 * Escapes the characters that are special in HTML: & < > " ' and NUL.
 */
export function htmlEscape(text: string): string {
  return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/\x00/g, '&#0;');
}

/**
 * Converts \r\n and \r line breaks to \n.
 */
export function canonicalizeNewlines(text: string): string {
  return text.replace(/(\r\n|\r|\n)/g, '\n');
}
