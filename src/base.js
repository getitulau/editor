// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Constants and small helpers shared across the editor: the
 * document's MIME type, the fallback font, move directions and granularities,
 * object comparison, timing in debug builds and focusing the editor.
 */
import {DEBUG} from './debug.ts';
import {EditorRenderer} from './editor_renderer.ts';
import {getElementByClass} from './utils/dom.ts';

/**
 * MIME type of the editor's document format.
 * @const {string}
 */
export const DOCUMENT_MIME_TYPE = 'application/vnd.itulau-document';

/**
 * Fallback font for glyphs the primary font doesn't define: it draws them as
 * visible boxes. More info: https://blogs.adobe.com/CCJKType/2016/05/tofu-or-not-tofu.html
 * @const {string}
 */
export const NOT_DEF_FONT = '\'Adobe NotDef\'';

/**
 * Direction of a move through the text.
 * @enum {string}
 */
export const DIRECTIONS = {
  FORWARD: 'forward',
  BACKWARD: 'backward'
};

/**
 * Unit of a move through the text.
 * @enum {string}
 */
export const GRANULARITY = {
  CHAR: 'char',
  LINE: 'line',
  LINE_EXPAND: 'line_expand',
  NODE: 'node',
  NODE_EXPAND: 'node_expand',
  WORD: 'word'
};

/**
 * @param {?} val Value to test.
 * @return {boolean} Whether the value is a DOM Text node.
 */
export const isTextNode = (val) => val.nodeType && val.nodeType === Node.TEXT_NODE;

/**
 * Compares two objects shallowly: same keys, and values equal with ===. Keys
 * in keysToSkip are left out of the comparison.
 * @param {!Object<K,V>} a
 * @param {!Object<K,V>} b
 * @param {!Array<string>=} keysToSkip
 * @return {boolean}
 * @template K,V
 */
export const isObjectEquals = (a, b, keysToSkip = []) => {
  for (const k in a) {
    if (keysToSkip.indexOf(k) === -1) {
      if (!(k in b) || a[k] !== b[k]) {
        return false;
      }
    }
  }

  for (const k in b) {
    if (keysToSkip.indexOf(k) === -1) {
      if (!(k in a)) {
        return false;
      }
    }
  }
  return true;
};

/**
 * Runs a function. In debug builds it also logs how long the function took.
 * @param {string} message Name of the performance measure, and text logged before the duration.
 * @param {!Function} fn Function to run.
 */
export const measurePerformance = (message, fn) => {
  if (DEBUG) {
    // Marks of their own: the page may have others, which are left alone.
    const start = `${message} start`;
    const end = `${message} end`;
    performance.mark(start);
    fn();
    performance.mark(end);
    const {duration} = performance.measure(message, start, end);
    console.log(`${message}: ${duration} ms`);

    performance.clearMarks(start);
    performance.clearMarks(end);
    performance.clearMeasures(message);
  } else {
    fn();
  }
};

/**
 * Focuses an element without scrolling to it. An element with a class that
 * contains '-focused' counts as focused already and is left alone.
 * @param {!HTMLElement|!Element} element
 */
export const focusComponentElementWithoutScrolling = (element) => {
  const isNotFocused = element.classList.toString().indexOf('-focused') === -1;

  if (isNotFocused) {
    /** @type {!HTMLElement} */ (element).focus({preventScroll: true});
  }
};

/**
 * Focuses the first editor element in the page, unless it is focused already.
 */
export const setFocusToEditor = () => {
  const editorElement = getElementByClass(EditorRenderer.CSS_CLASS);

  if (editorElement && document.activeElement !== editorElement) {
    focusComponentElementWithoutScrolling(editorElement);
  }
};
