// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Inserts text at the caret, styled as the caret position calls for, replacing a selection. Typing
 * extends the last insert's history entry until that text ends in whitespace, so undo takes back a word at a time.
 * Run new InsertTextCommand(text) through the command manager.
 */
import {Content} from '../content/content.js';
import {Range} from '../range/range.ts';
import {RemoveCommand} from './remove_command.js';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.js';
import {SimpleCommandBase} from './simple_command_base.ts';
import {getCharsCount} from '../i18n/uchar.ts';
import {forEach, unsafeClone} from '../utils/object.ts';
import {isEmptyOrWhitespace} from '../utils/string.ts';
import type {Document} from '../document/document.js';

type TextStyleConfigurations = Record<string, object>;

export class InsertTextCommand extends SimpleCommandBase {
  /** Text to insert. */
  private text: string;

  /** Text styles that override the runtime configuration's, applied once. */
  private textStyles: TextStyleConfigurations | undefined;

  /** Content to insert: the given content, or content built from the text when the command runs. */
  private content: Content | null;

  private readonly removeCommandChained: boolean;

  private readonly runtimeTextStylesConfiguration: RuntimeTextStylesConfiguration;

  /**
   * @param textOrContent Text or content to insert
   * @param opt_textStyles Text styles that override the runtime configuration's for this text
   * @param opt_removeCommandChained Whether removing a selection is chained to the insert, so that one undo takes
   *    back both
   */
  constructor(textOrContent: string | Content, opt_textStyles?: TextStyleConfigurations,
      opt_removeCommandChained = false) {
    super();

    this.text = textOrContent instanceof Content ? textOrContent.getText() : textOrContent;
    this.textStyles = opt_textStyles;
    this.content = textOrContent instanceof Content ? textOrContent : null;
    this.removeCommandChained = opt_removeCommandChained;
    this.runtimeTextStylesConfiguration = RuntimeTextStylesConfiguration.getInstance();
  }

  /**
   * @return The text this command inserts, with the text typing appended to it.
   */
  getTextContent(): string {
    return this.text;
  }

  /**
   * @return Index of the node the text went into.
   */
  getUndoIndex(): number | null | undefined {
    return this.undoIndex_;
  }

  /**
   * @return Offset in that node where the text went in.
   */
  getUndoEndNodeOffset(): number | null | undefined {
    return this.undoEndNodeOffset_;
  }

  /**
   * Appends text typed right after this command's text, so that one undo takes back both.
   * @param textOrContent Text or content typed next
   */
  updateWithSequentialText(textOrContent: string | Content): void {
    const content = textOrContent instanceof Content ? textOrContent : this.getContentForText(textOrContent);
    this.text += content.getText();
    this.content!.appendText(content);
  }

  /**
   * Inserts the text at the caret, or appends it to the last insert when typing continues it.
   * @param document Editor document instance
   * @return Whether the command goes into the history: not when it extended the last insert or queued
   *    commands to replace a selection.
   */
  override execute(document: Document): boolean {
    const text = this.text;
    const selection = document.getSelection();
    const textLength = getCharsCount(text);

    // Remove the selection with a RemoveCommand, then insert with a new InsertTextCommand. Those carry the history.
    if (!selection.getSelectionRange()!.isCollapsed()) {
      const content = this.content;
      const commandManager = document.getCommandManager();
      const textStyles = this.getTextStyles();
      const removeChained = this.removeCommandChained;
      const removeCommand = text ? RemoveCommand.forReplacement() : new RemoveCommand();
      const insertCommand = new InsertTextCommand(content ?? text, textStyles, removeChained);
      commandManager.executeCommand(removeCommand, removeChained, this.isExcludeFromHistory());
      commandManager.executeCommand(insertCommand, this.isChainedCommand(), this.isExcludeFromHistory());
      return false;
    }

    if (text === '') {
      return false;
    }

    const isContinuous = this.isContinuousTyping(document);
    const range = selection.getSelectionRange()!;
    const startRangeOffset = range.getStartRangeOffset();
    const node = startRangeOffset.getNodeOffsetInfo().getRootNode();
    const nodeOffset = startRangeOffset.getNodeOffsetInfo().getRootNodeOffset();
    const nodeModel = node.toModel();
    const content = this.content ?? (this.content = this.getContentForText(text));

    node.insertContentAt(content, nodeOffset);

    this.undoIndex_ = document.indexOfNode(node);
    this.undoStartNodeOffset_ = nodeOffset;
    this.undoEndNodeOffset_ = nodeOffset;
    this.modelsToUndo_.push(nodeModel);
    this.nodesToRemove_ = 1;

    const newRangeOffset = node.getRangeOffsetForOffset(nodeOffset + textLength)!;
    selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset));

    return !isContinuous;
  }

  /**
   * Whether this text continues the last insert: typed right where it ended, in the same node, after text that
   * doesn't end in whitespace. If so, appends this text to that command.
   * @param document Editor document instance
   */
  private isContinuousTyping(document: Document): boolean {
    const commandManager = document.getCommandManager();
    const undoStack = commandManager.undoStack();
    const lastExecutedCommand = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;

    if (lastExecutedCommand instanceof InsertTextCommand) {
      const textContent = lastExecutedCommand.getTextContent();
      const selection = document.getSelection();
      const range = selection.getSelectionRange()!;
      const startRangeOffset = range.getStartRangeOffset();
      const node = startRangeOffset.getNodeOffsetInfo().getRootNode();
      const nodeOffset = startRangeOffset.getNodeOffsetInfo().getRootNodeOffset();
      const currNodeIndex = document.indexOfNode(node);
      const prevUndoIndex = lastExecutedCommand.getUndoIndex();
      // Offsets count code points, not UTF-16 units.
      const prevEndOffset = lastExecutedCommand.getUndoEndNodeOffset()! + getCharsCount(textContent);

      if (!isEmptyOrWhitespace(textContent[textContent.length - 1]) &&
          prevUndoIndex === currNodeIndex &&
          prevEndOffset === nodeOffset) {
        lastExecutedCommand.updateWithSequentialText(this.content ?? this.text);

        return true;
      }
    }

    return false;
  }

  /**
   * Builds content for the text, styled as the caret position calls for.
   */
  private getContentForText(text: string): Content {
    const textStyles: Record<string, object[]> = {};
    const textLength = getCharsCount(text);
    const defaultTextStyles = this.getTextStyles();

    // Empty text gets no styled ranges, only the default styles.
    if (text.length > 0) {
      forEach(defaultTextStyles, (config, styleName) => {
        const textStyleConfig = unsafeClone(config);
        const offsetsObj = {'offsets': [{'start': 0, 'end': textLength}]};

        Object.assign(textStyleConfig, offsetsObj);

        textStyles[styleName] = [];
        textStyles[styleName].push(textStyleConfig);
      });
    }

    return new Content(text, textStyles, null, defaultTextStyles);
  }

  /**
   * @return The runtime text styles, with the command's own styles over them the first time.
   */
  private getTextStyles(): TextStyleConfigurations {
    const runtimeStyles = unsafeClone(this.runtimeTextStylesConfiguration.getTextStyleConfigurationMap(true));
    let textStyles: TextStyleConfigurations;

    if (this.textStyles) {
      // Styles given to the command override the runtime ones, once, for this command's text.
      textStyles = Object.assign(runtimeStyles, this.textStyles);
      this.textStyles = undefined;
    } else {
      textStyles = runtimeStyles;
    }

    return textStyles;
  }
}
