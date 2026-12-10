// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Applies a font (family, size, style and weight) to the selection, saving the selected nodes for undo.
 * Run new FontStylesCommand(fontDetails) through the command manager.
 */
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.js';
import {SimpleCommandBase} from './simple_command_base.js';
import {setFocusToEditor} from '../base.ts';
/** @import {FontDetails} from '../fonts/font_details.ts' */
/** @import {Document} from '../document/document.js' */

export class FontStylesCommand extends SimpleCommandBase {
  /**
   * @param {!FontDetails} fontDetails The font to apply, made by the FontDetails constructor, which checks its
   *     details. The command keeps it, not a copy, so it must not change after.
   */
  constructor(fontDetails) {
    super();

    /**
     * Font to apply.
     * @const {!FontDetails}
     */
    this.fontDetails_ = fontDetails;

    /**
     * @const {!RuntimeTextStylesConfiguration}
     * @private
     */
    this.runtimeTextStylesConfiguration_ = RuntimeTextStylesConfiguration.getInstance();
  }

  /**
   * Applies the font if a detail it sets differs from the selection's.
   * @param {!Document} document Editor document instance
   * @return {boolean} Whether the font was applied.
   * @override
   */
  execute(document) {
    const runtimeTextStylesConfiguration = this.runtimeTextStylesConfiguration_;
    const newFontDetails = this.fontDetails_;
    const currentSelectionFontDetails =
        /** @type {!FontDetails} */(runtimeTextStylesConfiguration.getFontStyleConfiguration());
    let result = false;

    const differs = (value, current) => value != null && value !== current;
    if (!currentSelectionFontDetails ||
        differs(newFontDetails.fontName, currentSelectionFontDetails.fontName) ||
        differs(newFontDetails.fontSize, currentSelectionFontDetails.fontSize) ||
        differs(newFontDetails.fontStyle, currentSelectionFontDetails.fontStyle) ||
        differs(newFontDetails.fontWeight, currentSelectionFontDetails.fontWeight)) {
      const selection = document.getSelection();
      let firstNodeIndex, startNodeOffset, endNodeOffset;
      selection.forEachNodeInSelection((node, nodeIndex, start, end) => {
        if (firstNodeIndex === undefined) {
          firstNodeIndex = nodeIndex;
          startNodeOffset = start;
        }
        endNodeOffset = end;
        this.modelsToUndo_.push(node.toModel());
      });

      this.undoIndex_ = firstNodeIndex;
      this.undoStartNodeOffset_ = startNodeOffset;
      this.undoEndNodeOffset_ = endNodeOffset;
      this.nodesToRemove_ = this.modelsToUndo_.length;

      runtimeTextStylesConfiguration.setFontStyleConfiguration(newFontDetails);
      result = true;
    }

    setFocusToEditor();
    return result;
  }
}
