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
 */
export const DOCUMENT_MIME_TYPE = 'application/vnd.itulau-document';

/**
 * Fallback font for glyphs the primary font doesn't define: it draws them as
 * visible boxes. More info: https://blogs.adobe.com/CCJKType/2016/05/tofu-or-not-tofu.html
 */
export const NOT_DEF_FONT = '\'Adobe NotDef\'';

/**
 * Direction of a move through the text.
 */
export const DIRECTIONS = {
  FORWARD: 'forward',
  BACKWARD: 'backward'
} as const;

export type DIRECTIONS = typeof DIRECTIONS[keyof typeof DIRECTIONS];

/**
 * Unit of a move through the text.
 */
export const GRANULARITY = {
  CHAR: 'char',
  LINE: 'line',
  LINE_EXPAND: 'line_expand',
  NODE: 'node',
  NODE_EXPAND: 'node_expand',
  WORD: 'word'
} as const;

export type GRANULARITY = typeof GRANULARITY[keyof typeof GRANULARITY];

/**
 * @param val Value to test.
 * @return Whether the value is a DOM Text node.
 */
export const isTextNode = (val: {nodeType?: number}): boolean => val.nodeType === Node.TEXT_NODE;

/**
 * Compares two objects shallowly: same keys, and values equal with ===. Keys
 * in keysToSkip are left out of the comparison.
 */
export const isObjectEquals = (a: object, b: object, keysToSkip: string[] = []): boolean => {
  const valuesA = a as Record<string, unknown>;
  const valuesB = b as Record<string, unknown>;
  for (const k in a) {
    if (keysToSkip.indexOf(k) === -1) {
      if (!(k in b) || valuesA[k] !== valuesB[k]) {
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
 * @param message Name of the performance measure, and text logged before the duration.
 * @param fn Function to run.
 */
export const measurePerformance = (message: string, fn: () => void): void => {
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
 */
export const focusComponentElementWithoutScrolling = (element: Element): void => {
  const isNotFocused = element.classList.toString().indexOf('-focused') === -1;

  if (isNotFocused) {
    (element as HTMLElement).focus({preventScroll: true});
  }
};

/**
 * Focuses the first editor element in the page, unless it is focused already.
 */
export const setFocusToEditor = (): void => {
  const editorElement = getElementByClass(EditorRenderer.CSS_CLASS);

  if (editorElement && document.activeElement !== editorElement) {
    focusComponentElementWithoutScrolling(editorElement);
  }
};
