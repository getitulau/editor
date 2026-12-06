// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview String helpers: whitespace checks, HTML escaping and line
 * break normalization.
 */

/**
 * Checks whether a string is empty or contains only whitespace.
 * @param {string} text
 * @return {boolean}
 */
export function isEmptyOrWhitespace(text) {
  return /^[\s\xa0]*$/.test(text);
}

/**
 * Escapes the characters that are special in HTML: & < > " ' and NUL.
 * @param {string} text
 * @return {string}
 */
export function htmlEscape(text) {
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
 * @param {string} text
 * @return {string}
 */
export function canonicalizeNewlines(text) {
  return text.replace(/(\r\n|\r|\n)/g, '\n');
}
