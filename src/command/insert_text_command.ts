// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Inserts text with the styles at the caret or replaces a selection in one undo step. Typing
 * shares an undo step until whitespace or an input method composition separates the edits.
 * Run new InsertTextCommand(text) through the command manager.
 */
import {Content} from '../content/content.ts';
import {Range} from '../range/range.ts';
import {RemoveCommand} from './remove_command.ts';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.ts';
import {SelectionScroll} from '../selection/selection_scroll.ts';
import {SimpleCommandBase} from './simple_command_base.ts';
import {getCharsCount} from '../i18n/uchar.ts';
import {forEach, unsafeClone} from '../utils/object.ts';
import {isEmptyOrWhitespace} from '../utils/string.ts';
import type {Document} from '../document/document.ts';

type InsertTextStyles = Record<string, object>;

export class InsertTextCommand extends SimpleCommandBase {
  /** Text to insert. */
  private text: string;

  /** Text styles that override the runtime configuration's, applied once. */
  private textStyles: InsertTextStyles | undefined;

  /** Content to insert: the given content, or content built from the text when the command runs. */
  private content: Content | null;

  private isComposition = false;

  private readonly runtimeTextStylesConfiguration: RuntimeTextStylesConfiguration;

  /**
   * @param textOrContent Text or content to insert
   * @param opt_textStyles Text styles that override the runtime configuration's for this text
   */
  constructor(textOrContent: string | Content, opt_textStyles?: InsertTextStyles) {
    super();

    this.text = textOrContent instanceof Content ? textOrContent.getText() : textOrContent;
    this.textStyles = opt_textStyles;
    this.content = textOrContent instanceof Content ? textOrContent : null;
    this.runtimeTextStylesConfiguration = RuntimeTextStylesConfiguration.getInstance();
  }

  /** Keeps a composition separate from ordinary typing and from other compositions. */
  static forComposition(textOrContent: string | Content): InsertTextCommand {
    const command = new InsertTextCommand(textOrContent);
    command.isComposition = true;
    return command;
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
    return this.undoIndex;
  }

  /**
   * @return Offset in that node where the text went in.
   */
  getUndoEndNodeOffset(): number | null | undefined {
    return this.undoEndNodeOffset;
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
   * @return Whether the insert starts a new undo step.
   */
  override execute(document: Document): boolean {
    const text = this.text;
    const selection = document.getSelection();
    const textLength = getCharsCount(text);

    if (!selection.getSelectionRange()!.isCollapsed()) {
      const commandManager = document.getCommandManager();
      const excludeFromHistory = this.isExcludeFromHistory();
      if (text === '') {
        // An empty insert has no history entry, so chaining the removal would attach it to the next edit.
        commandManager.executeCommand(new RemoveCommand(), this.isChainedCommand(), excludeFromHistory);
      } else {
        // Capture the selection's styles before the removal collapses it to a caret.
        const insertCommand = new InsertTextCommand(this.content ?? text, this.getTextStyles());
        insertCommand.isComposition = this.isComposition;
        commandManager.executeCommand(RemoveCommand.forReplacement(), true, excludeFromHistory);
        commandManager.executeCommand(insertCommand, this.isChainedCommand(), excludeFromHistory);
      }
      return false;
    }

    if (text === '') {
      return false;
    }

    // A draft must neither change the previous entry's redo text nor save its own undo snapshot.
    const startsUndoStep = !this.isExcludeFromHistory() && !this.extendPreviousInsert(document);
    const range = selection.getSelectionRange()!;
    const startRangeOffset = range.getStartRangeOffset();
    const node = startRangeOffset.getNodeOffsetInfo().getRootNode();
    const nodeOffset = startRangeOffset.getNodeOffsetInfo().getRootNodeOffset();

    // Continued typing shares the first insert's undo snapshot, which can include a whole list.
    if (startsUndoStep) {
      this.undoIndex = document.indexOfNode(node);
      this.undoStartNodeOffset = nodeOffset;
      this.undoEndNodeOffset = nodeOffset;
      this.modelsToUndo.push(node.toModel());
      this.nodesToRemove = 1;
    }

    const content = this.content ?? (this.content = this.getContentForText(text));
    node.insertContentAt(content, nodeOffset);

    const newRangeOffset = node.getRangeOffsetForOffset(nodeOffset + textLength)!;
    selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), SelectionScroll.TYPING);

    return startsUndoStep;
  }

  /**
   * Appends adjacent ordinary typing to the last insert unless its text ends in whitespace.
   * @param document Editor document instance
   */
  private extendPreviousInsert(document: Document): boolean {
    const manager = document.getCommandManager();
    // Only a new history entry clears redo when typing resumes after undo.
    if (this.isComposition || manager.redoStack().length > 0) {
      return false;
    }

    const lastExecutedCommand = manager.undoStack().at(-1);
    if (lastExecutedCommand instanceof InsertTextCommand && !lastExecutedCommand.isComposition) {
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
  private getTextStyles(): InsertTextStyles {
    const runtimeStyles = unsafeClone(this.runtimeTextStylesConfiguration.getTextStyleConfigurationMap(true));
    let textStyles: InsertTextStyles;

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
