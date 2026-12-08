// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The words around an offset in a node, as
 * Node#getWordsInformationAroundOffset returns them: their text, their range and
 * where the offset falls in that text.
 */
/** @import {Content} from '../content.js' */
/** @import {Range} from '../../range/range.js' */

/**
 * Words around an offset in a node.
 */
export class OffsetWordInfo {
  /**
   * @param {!Content} content The words' text.
   * @param {!Range} range The words' range in the node.
   * @param {number} caretPosition The offset's position in that text.
   */
  constructor(content, range, caretPosition) {
    /**
     * @type {!Content}
     */
    this.content = content;

    /**
     * @type {!Range}
     */
    this.range = range;

    /**
     * @type {number}
     */
    this.caretPosition = caretPosition;
  }
}
