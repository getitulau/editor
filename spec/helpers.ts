// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Helpers to inspect the DOM and wait for the editor in browser specs.
 */
import {FontsManager} from '../src/fonts/fonts_manager.ts';

/**
 * Parses an HTML string into a document fragment.
 */
export const convertStringToDom = (htmlString: string) =>
    document.createRange().createContextualFragment(htmlString);

/**
 * Expects the element's inline font size to match a size in points.
 * @param expectedFontSize In points.
 */
export const expectFontSize = (element: HTMLElement, expectedFontSize: number) => {
  expect(parseInt(element.style.fontSize, 10)).toEqual(
      Math.trunc(FontsManager.getInstance().convertPtToPx(expectedFontSize)));
};

/**
 * Resolves once the condition holds, checking it every 10 ms. Rejects after the
 * timeout.
 * @param timeout In milliseconds.
 */
export const waitFor = (condition: () => boolean, timeout = 16000) => vi.waitUntil(condition, {timeout, interval: 10});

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
};
