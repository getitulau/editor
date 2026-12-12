// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Applies a font (family, size, style and weight) to the selection, saving the selected nodes for undo.
 * Run new FontStylesCommand(fontDetails) through the command manager.
 */
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.js';
import {SimpleCommandBase} from './simple_command_base.js';
import {setFocusToEditor} from '../base.ts';
import type {Node} from '../content/node.js';
import type {Document} from '../document/document.js';
import type {FontDetails} from '../fonts/font_details.ts';

export class FontStylesCommand extends SimpleCommandBase {
  /** Font to apply. */
  private readonly fontDetails: FontDetails;

  private readonly runtimeTextStylesConfiguration: RuntimeTextStylesConfiguration;

  /**
   * @param fontDetails The font to apply, made by the FontDetails constructor, which checks its
   *     details. The command keeps it, not a copy, so it must not change after.
   */
  constructor(fontDetails: FontDetails) {
    super();

    this.fontDetails = fontDetails;
    this.runtimeTextStylesConfiguration = RuntimeTextStylesConfiguration.getInstance();
  }

  /**
   * Applies the font if a detail it sets differs from the selection's.
   * @param document Editor document instance
   * @return Whether the font was applied.
   */
  override execute(document: Document): boolean {
    const runtimeTextStylesConfiguration = this.runtimeTextStylesConfiguration;
    const newFontDetails = this.fontDetails;
    const currentSelectionFontDetails = runtimeTextStylesConfiguration.getFontStyleConfiguration();
    let result = false;

    const differs = (value: string | number | null, current: string | number | null) =>
        value != null && value !== current;
    if (!currentSelectionFontDetails ||
        differs(newFontDetails.fontName, currentSelectionFontDetails.fontName) ||
        differs(newFontDetails.fontSize, currentSelectionFontDetails.fontSize) ||
        differs(newFontDetails.fontStyle, currentSelectionFontDetails.fontStyle) ||
        differs(newFontDetails.fontWeight, currentSelectionFontDetails.fontWeight)) {
      const selection = document.getSelection();
      let firstNodeIndex: number | undefined;
      let startNodeOffset: number | undefined;
      let endNodeOffset: number | undefined;
      selection.forEachNodeInSelection((node: Node, nodeIndex: number, start: number, end: number) => {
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
