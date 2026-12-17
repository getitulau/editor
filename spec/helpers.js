// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Helpers the specs share. Use beforeAll(loadFonts) before measuring text.
 */
import {FontsManager} from '../src/fonts/fonts_manager.ts';
import {env} from '../src/env.ts';

/** @return {!Promise<void>} Resolves when the editor has loaded the configured fonts. */
export function loadFonts() {
  return new Promise((resolve) => FontsManager.getInstance().preloadFonts(env.fonts, resolve));
}

/**
 * Parses an HTML string into a document fragment.
 * @param {string} htmlString
 * @return {?DocumentFragment}
 */
export const convertStringToDom = (htmlString) => document.createRange().createContextualFragment(htmlString);

/**
 * Expects the element's inline font size to match a size in points.
 * @param {!Element} element
 * @param {number} expectedFontSize In points.
 */
export const expectFontSize = (element, expectedFontSize) => {
  expect(parseInt(element.style.fontSize, 10)).toEqual(
      parseInt(FontsManager.getInstance().convertPtToPx(expectedFontSize), 10));
};

/**
 * Resolves once the condition holds, checking it every 10 ms. Rejects after the
 * timeout.
 * @param {function(): boolean} condition
 * @param {number=} timeout In milliseconds.
 * @return {!Promise<boolean>}
 */
export const waitFor = (condition, timeout = 16000) => vi.waitUntil(condition, {timeout, interval: 10});

/**
 * A text style configuration with every text style set to null.
 */
export const TEXT_STYLE_CONFIGURATION_TEMPLATE = {
  backgroundColor: null,
  color: null,
  font: null,
  ime: null,
  strikethrough: null,
  subscript: null,
  superscript: null,
  underline: null,
}
