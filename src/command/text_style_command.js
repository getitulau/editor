// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Applies a text style, such as bold, underline or color, to the selection, or removes it. With a
 * collapsed selection the style applies to the text typed next, and the command stays out of the history. Run
 * new TextStyleCommand(TextStyle.UNDERLINE, {}) through the command manager.
 */
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.js';
import {SimpleCommandBase} from './simple_command_base.js';
import {setFocusToEditor} from '../base.ts';
/** @import {TextStyle} from '../style/text/text_style.ts' */
/** @import {Document} from '../document/document.js' */

export class TextStyleCommand extends SimpleCommandBase {
  /**
   * @param {!TextStyle} textStyle Text style to apply
   * @param {?Object} configuration Its configuration, or null to remove the style from the selection
   * @param {!Object=} opt_data Data passed to the text style's preprocessor
   */
  constructor(textStyle, configuration, opt_data) {
    super();

    /**
     * @const {!TextStyle}
     * @private
     */
    this.textStyle_ = textStyle;

    /**
     * Configuration to apply, or null to remove the style.
     * @const {?Object}
     * @private
     */
    this.configuration_ = configuration;

    /**
     * Data passed to the text style's preprocessor.
     * @const {!Object|undefined}
     * @private
     */
    this.data_ = opt_data;

    /**
     * @const {!RuntimeTextStylesConfiguration}
     * @private
     */
    this.runtimeTextStylesConfiguration_ = RuntimeTextStylesConfiguration.getInstance();
  }

  /**
   * Applies or removes the style, saving the selected nodes for undo.
   * @param {!Document} document Editor document instance
   * @return {boolean} Whether the selection wasn't collapsed, so that the command goes into the history.
   * @override
   */
  execute(document) {
    const selection = document.getSelection();
    const range = selection.getSelectionRange();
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

    if (this.configuration_ !== null) {
      this.runtimeTextStylesConfiguration_.setTextStyleConfiguration(this.textStyle_, this.configuration_, this.data_);
    } else {
      this.runtimeTextStylesConfiguration_.clearTextStyleConfiguration(this.textStyle_);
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
