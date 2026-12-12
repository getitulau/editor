// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Applies a text style, such as bold, underline or color, to the selection, or removes it. With a
 * collapsed selection the style applies to the text typed next, and the command stays out of the history. Run
 * new TextStyleCommand(TextStyle.UNDERLINE, {}) through the command manager.
 */
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.js';
import {SimpleCommandBase} from './simple_command_base.ts';
import {setFocusToEditor} from '../base.ts';
import type {Document} from '../document/document.js';
import type {TextStyle} from '../style/text/text_style.ts';

export class TextStyleCommand extends SimpleCommandBase {
  private readonly textStyle: TextStyle;

  /** Configuration to apply, or null to remove the style. */
  private readonly configuration: object | null;

  /** Data passed to the text style's preprocessor. */
  private readonly data: object | undefined;

  private readonly runtimeTextStylesConfiguration: RuntimeTextStylesConfiguration;

  /**
   * @param textStyle Text style to apply
   * @param configuration Its configuration, or null to remove the style from the selection
   * @param opt_data Data passed to the text style's preprocessor
   */
  constructor(textStyle: TextStyle, configuration: object | null, opt_data?: object) {
    super();

    this.textStyle = textStyle;
    this.configuration = configuration;
    this.data = opt_data;
    this.runtimeTextStylesConfiguration = RuntimeTextStylesConfiguration.getInstance();
  }

  /**
   * Applies or removes the style, saving the selected nodes for undo.
   * @param document Editor document instance
   * @return Whether the selection wasn't collapsed, so that the command goes into the history.
   */
  override execute(document: Document): boolean {
    const selection = document.getSelection();
    const range = selection.getSelectionRange()!;
    const startRangeOffset = range.getStartRangeOffset();
    const endRangeOffset = range.getEndRangeOffset();
    const startNodeIndex = document.indexOfNode(startRangeOffset.getNodeOffsetInfo().getRootNode());
    const endNodeIndex = document.indexOfNode(endRangeOffset.getNodeOffsetInfo().getRootNode());

    selection.forEachNodeInSelection((node) => {
      this.modelsToUndo_.push(node.toModel());
    });

    this.undoIndex_ = startNodeIndex;
    this.undoStartNodeOffset_ = startRangeOffset.getNodeOffsetInfo().getRootNodeOffset();
    this.undoEndNodeOffset_ = endRangeOffset.getNodeOffsetInfo().getRootNodeOffset();
    this.nodesToRemove_ = endNodeIndex - startNodeIndex + 1;

    if (this.configuration !== null) {
      this.runtimeTextStylesConfiguration.setTextStyleConfiguration(this.textStyle, this.configuration, this.data);
    } else {
      this.runtimeTextStylesConfiguration.clearTextStyleConfiguration(this.textStyle);
    }

    setFocusToEditor();
    const result = !range.isCollapsed();

    // Don't refresh a collapsed selection: that would dispatch SelectionEventType.SELECTION_CHANGED, while only the
    // runtime text styles configuration should change, for the text typed next.
    if (result) {
      selection.refreshSelectionRange(true);
    }

    return result;
  }
}
