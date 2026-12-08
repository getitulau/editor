// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Inserts text at the caret, styled as the caret position calls for, replacing a selection. Typing
 * extends the last insert's history entry until that text ends in whitespace, so undo takes back a word at a time.
 * Run new InsertTextCommand(text) through the command manager.
 */
import {Content} from '../content/content.js';
import {Range} from '../range/range.js';
import {RemoveCommand} from './remove_command.js';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.js';
import {SimpleCommandBase} from './simple_command_base.js';
import {getCharsCount} from '../i18n/uchar.ts';
import {forEach, unsafeClone} from '../utils/object.ts';
import {isEmptyOrWhitespace} from '../utils/string.ts';
/** @import {Document} from '../document/document.js' */
/** @import {RangeOffset} from '../range/range_offset.js' */

export class InsertTextCommand extends SimpleCommandBase {
  /**
   * @param {string|!Content} textOrContent Text or content to insert
   * @param {!Object<string, ?Object>=} opt_textStyles Text styles that override the runtime configuration's for
   *    this text
   * @param {boolean=} opt_removeCommandChained Whether removing a selection is chained to the insert, so that one undo
   *    takes back both
   */
  constructor(textOrContent, opt_textStyles, opt_removeCommandChained = false) {
    super();

    /**
     * Text to insert.
     * @type {string}
     * @private
     */
    this.text_ = textOrContent instanceof Content ? textOrContent.getText() : textOrContent;

    /**
     * Text styles that override the runtime configuration's, applied once.
     * @type {!Object<string, ?Object> | undefined}
     * @private
     */
    this.textStyles_ = opt_textStyles;

    /**
     * Content to insert: the given content, or content built from the text when the command runs.
     * @type {?Content}
     */
    this.content_ = textOrContent instanceof Content ? textOrContent : null;

    /**
     * @const {boolean}
     * @private
     */
    this.removeCommandChained_ = opt_removeCommandChained;

    /**
     * @const {!RuntimeTextStylesConfiguration}
     * @private
     */
    this.runtimeTextStylesConfiguration_ = RuntimeTextStylesConfiguration.getInstance();
  }

  /**
   * @return {string} The text this command inserts, with the text typing appended to it.
   */
  getTextContent() {
    return this.text_;
  }

  /**
   * @return {?number} Index of the node the text went into.
   */
  getUndoIndex() {
    return this.undoIndex_;
  }

  /**
   * @return {?number} Offset in that node where the text went in.
   */
  getUndoEndNodeOffset() {
    return this.undoEndNodeOffset_;
  }

  /**
   * Appends text typed right after this command's text, so that one undo takes back both.
   * @param {string|!Content} textOrContent Text or content typed next
   */
  updateWithSequentialText(textOrContent) {
    const content = textOrContent instanceof Content ? textOrContent : this.getContentForText_(textOrContent);
    this.text_ += content.getText();
    this.content_.appendText(content);
  }

  /**
   * Inserts the text at the caret, or appends it to the last insert when typing continues it.
   * @param {!Document} document Editor document instance
   * @return {boolean} Whether the command goes into the history: not when it extended the last insert or queued
   *    commands to replace a selection.
   * @override
   */
  execute(document) {
    const text = this.text_;
    const selection = document.getSelection();
    const textLength = getCharsCount(text);

    // Remove the selection with a RemoveCommand, then insert with a new InsertTextCommand. Those carry the history.
    if (!selection.getSelectionRange().isCollapsed()) {
      const content = this.content_;
      const commandManager = document.getCommandManager();
      const textStyles = this.getTextStyles_();
      const removeChained = this.removeCommandChained_;
      const removeCommand = new RemoveCommand(false);
      const insertCommand = new InsertTextCommand(content ?? text, textStyles, removeChained);
      commandManager.executeCommand(removeCommand, removeChained, this.isExcludeFromHistory());
      commandManager.executeCommand(insertCommand, this.isChainedCommand(), this.isExcludeFromHistory());
      return false;
    }

    if (text === '') {
      return false;
    }

    const isContinuous = this.isContinuousTyping_(document);
    const range = selection.getSelectionRange();
    const startRangeOffset = range.getStartRangeOffset();
    const node = startRangeOffset.getNodeOffsetInfo().getRootNode();
    const nodeOffset = startRangeOffset.getNodeOffsetInfo().getRootNodeOffset();
    const nodeModel = node.toModel();
    const content = this.content_ ?? (this.content_ = this.getContentForText_(text));

    node.insertContentAt(content, nodeOffset);

    this.undoIndex_ = document.indexOfNode(node);
    this.undoStartNodeOffset_ = nodeOffset;
    this.undoEndNodeOffset_ = nodeOffset;
    this.modelsToUndo_.push(nodeModel);
    this.nodesToRemove_ = 1;

    const newRangeOffset = /** @type {!RangeOffset} */(node.getRangeOffsetForOffset(nodeOffset + textLength));
    selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset));

    return !isContinuous;
  }

  /**
   * Whether this text continues the last insert: typed right where it ended, in the same node, after text that
   * doesn't end in whitespace. If so, appends this text to that command.
   * @param {!Document} document Editor document instance
   * @return {boolean}
   * @private
   */
  isContinuousTyping_(document) {
    const commandManager = document.getCommandManager();
    const undoStack = commandManager.undoStack();
    const lastExecutedCommand = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;

    if (lastExecutedCommand instanceof InsertTextCommand) {
      const textContent = lastExecutedCommand.getTextContent();
      const selection = document.getSelection();
      const range = selection.getSelectionRange();
      const startRangeOffset = range.getStartRangeOffset();
      const node = startRangeOffset.getNodeOffsetInfo().getRootNode();
      const nodeOffset = startRangeOffset.getNodeOffsetInfo().getRootNodeOffset();
      const currNodeIndex = document.indexOfNode(node);
      const prevUndoIndex = lastExecutedCommand.getUndoIndex();
      // Offsets count code points, not UTF-16 units.
      const prevEndOffset = lastExecutedCommand.getUndoEndNodeOffset() + getCharsCount(textContent);

      if (!isEmptyOrWhitespace(textContent[textContent.length - 1]) &&
          prevUndoIndex === currNodeIndex &&
          prevEndOffset === nodeOffset) {
        lastExecutedCommand.updateWithSequentialText(this.content_ ?? this.text_);

        return true;
      }
    }

    return false;
  }

  /**
   * Builds content for the text, styled as the caret position calls for.
   * @param {string} text
   * @return {!Content}
   * @private
   */
  getContentForText_(text) {
    const textStyles = {};
    const textLength = getCharsCount(text);
    const defaultTextStyles = this.getTextStyles_();

    // Empty text gets no styled ranges, only the default styles.
    if (text.length > 0) {
      forEach(defaultTextStyles, (config, styleName) => {
        const textStyleConfig = /** @type {!Object} */(unsafeClone(config));
        const offsetsObj = {'offsets': [{'start': 0, 'end': textLength}]};

        Object.assign(textStyleConfig, offsetsObj);

        textStyles[styleName] = [];
        textStyles[styleName].push(textStyleConfig);
      });
    }

    return new Content(text, textStyles, null, defaultTextStyles);
  }

  /**
   * @return {!Object<string, ?Object>} The runtime text styles, with the command's own styles over them the first
   *    time.
   * @private
   */
  getTextStyles_() {
    let runtimeStyles = unsafeClone(this.runtimeTextStylesConfiguration_.getTextStyleConfigurationMap(true));
    let textStyles;

    if (this.textStyles_) {
      // Styles given to the command override the runtime ones, once, for this command's text.
      textStyles = Object.assign(runtimeStyles, this.textStyles_);
      this.textStyles_ = undefined;
    } else {
      textStyles = runtimeStyles;
    }

    return textStyles;
  }
}
