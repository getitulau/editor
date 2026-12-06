// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Converts pasted text to node models. Create a ClipboardConverter
 * and call plainTextToNodes() with the clipboard's text.
 */
import {Paragraph} from '../content/paragraph.js';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.js';
import {canonicalizeNewlines} from './string.ts';
/** @import {NodeModel} from '../typedefs.ts' */

/**
 * Converts clipboard text to node models, styled with the current text style
 * configuration.
 */
export class ClipboardConverter {
  constructor() {
    /**
     * @const {!RuntimeTextStylesConfiguration}
     * @private
     */
    this.runtimeTextStylesConfiguration_ = RuntimeTextStylesConfiguration.getInstance();
  }

  /**
   * Converts plain text to node models: a paragraph for each line.
   * @param {string} text
   * @return {!Array<!NodeModel>}
   */
  plainTextToNodes(text) {
    const runtime = this.runtimeTextStylesConfiguration_;
    const nodes = [];
    const nodesContent = canonicalizeNewlines(text).split('\n');

    for (let i = 0; i < nodesContent.length; i++) {
      const paragraph = new Paragraph(runtime.getContentForText(nodesContent[i]));
      nodes.push(paragraph.toModel());
    }

    return nodes;
  }
}
