// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Connects the editable field to the document. Native selection and input events carry edits
 * from keyboards, input methods and assistive technology. The clipboard also carries formatted text.
 */
import {BackspaceCommand} from '../command/backspace_command.ts';
import {clipboardNodes, plainTextNodes} from '../utils/clipboard_converter.ts';
import {DOCUMENT_MIME_TYPE} from '../base.ts';
import {EditorRenderer} from '../editor_renderer.ts';
import {FontsManager} from '../fonts/fonts_manager.ts';
import {ImeEvent} from './ime_event.ts';
import {InsertContentCommand} from '../command/insert_content_command.ts';
import {InsertTextEvent} from './insert_text_event.ts';
import {InternalClipboard} from '../internal_clipboard.ts';
import {ParagraphDirection} from '../typedefs.ts';
import {ParagraphField} from './paragraph_field.ts';
import {RemoveCommand} from '../command/remove_command.ts';
import {ReturnCommand} from '../command/return_command.ts';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.ts';
import {SelectionSource} from '../selection/selection_changed_event.ts';
import {SelectionEventType} from '../selection/selection_event_type.ts';
import {SimpleRange} from '../range/simple_range.ts';
import {TextStyle} from '../style/text/text_style.ts';
import {NumberRange} from '../utils/math.ts';
import {IS_CHROME, IS_WEBKIT} from '../utils/user_agent.ts';
import {Component} from '../ui/component.ts';
import {ImeEventType} from './ime_event_type.ts';
import {PAGE_SETTINGS_CHANGED} from '../document/document_settings.ts';
import {createDom} from '../utils/dom.ts';
import type {BrowserEvent} from '../events/browser_event.ts';
import type {Document} from '../document/document.ts';
import type {Range} from '../range/range.ts';
import type {RangeOffset} from '../range/range_offset.ts';
import type {Selection} from '../selection/selection.ts';
import type {SelectionChangedEvent} from '../selection/selection_changed_event.ts';

const CSS_CLASS = 'itulau-input';

/** The editor's formatted clipboard slice, serialized as JSON. */
const CLIPBOARD_MIME_TYPE = `${DOCUMENT_MIME_TYPE}-slice`;

export class TypingHandler extends Component {
  /** The input is a contenteditable div. */
  declare getElement: () => HTMLDivElement | null;

  private readonly document: Document;
  private readonly selection: Selection;
  private readonly internalClipboard: InternalClipboard;
  private readonly runtimeTextStylesConfiguration: RuntimeTextStylesConfiguration;
  private readonly field: ParagraphField;
  private readingInput = false;
  /** Fragments of one native insertion that split the field into several blocks. */
  private pendingText: string | null = null;
  /** UTF-16 offset of the draft within its native row. */
  private compositionStart = 0;
  private lastImeHandlerEventType: ImeEventType = ImeEventType.END;

  /** Where the current composition started in the document. */
  private imeStartRangeOffset: RangeOffset | null = null;

  /** Only committed text shares an undo step with the selection removed at composition start. */
  private imeRemoval: RemoveCommand | null = null;

  /** An input method can restart a draft with the text it took from just before the caret. */
  private imeRestart: {text: string, removal: RemoveCommand} | null = null;

  /** Length in code points of the composed text already in the document. */
  private imePrevContentLength = 0;

  /** Shows the finished edit in the field. A single function, so a chain of commands shows it once. */
  private readonly showResult = () => this.showSelection();

  /** Connects the input to a rendered document and its selection. */
  constructor(doc: Document) {
    super();
    this.document = doc;
    this.selection = doc.getSelection();
    this.field = new ParagraphField(doc);
    this.internalClipboard = new InternalClipboard();
    this.runtimeTextStylesConfiguration = RuntimeTextStylesConfiguration.getInstance();
  }

  /** Creates the editable element that receives native input events. */
  override createDom(): void {
    const element = createDom('div');
    element.contentEditable = 'true';
    element.spellcheck = false;
    element.setAttribute('role', 'textbox');
    element.setAttribute('aria-label', 'Document text');
    element.setAttribute('aria-multiline', 'true');
    element.setAttribute('autocorrect', 'off');
    element.setAttribute('autocapitalize', 'off');

    this.setElementInternal(element);
    element.classList.add(CSS_CLASS);
  }

  /** Starts listening for input and selection changes. */
  override enterDocument(): void {
    super.enterDocument();
    this.initializeEvents();
  }

  /** Prepares the native input and places it beside the caret. */
  focus(): void {
    // WebKit scrolls to the input as it takes the selection, so bring it into view first.
    this.setInputHandlerPosition();
    this.syncInput();
    this.setInputHandlerPosition();
  }

  /** Checks whether the input is the page's active element. */
  isFocused(): boolean {
    return document.activeElement === this.getElement();
  }

  /** Reports whether an input method is composing text. */
  isImeActive(): boolean {
    return this.lastImeHandlerEventType !== ImeEventType.END;
  }

  /** Whether the field holds a draft or is still collecting a multiline insertion. */
  hasPendingInput(): boolean {
    return this.isImeActive() || this.pendingText !== null;
  }

  /** A chained removal and insertion must expose only the final replacement to the screen reader. */
  private syncInput(): void {
    if (this.readingInput) {
      return;
    }
    const manager = this.document.getCommandManager();
    if (manager.executionInProgress()) {
      manager.whenIdle(this.showResult);
    } else {
      this.showSelection(true);
    }
  }

  /** Focuses the field without scrolling the page or interrupting an input method. */
  private showSelection(selectionOnly = false): void {
    if (!this.isInDocument() || this.isImeActive()) {
      return;
    }
    this.field.show(this.getElement()!, selectionOnly);
  }

  /** Removes the text taken into a draft. Only the last edit at the same caret can continue. */
  private prepareImeReplacement(): void {
    const range = this.selection.getSelectionRange()!;
    const manager = this.document.getCommandManager();
    if (this.imeRestart && manager.undoStack().at(-1) !== this.imeRestart.removal) {
      this.imeRestart = null;
    }
    if (!range.isCollapsed()) {
      // A conversion can extend backwards from the start of a cancelled draft.
      const extendsDraft = this.imeStartRangeOffset?.equalTo(this.selection.getRangeOffsetsInfo()!.bottomOffset);
      const text = extendsDraft ? this.selection.toPlainText() : '';
      if (extendsDraft) {
        // Taking in another letter continues the same replacement.
        this.imeRestart?.removal.finishReplacement(true);
      }
      this.imeRemoval = RemoveCommand.forReplacement();
      this.imeRestart = text ? {text, removal: this.imeRemoval} : null;
      manager.executeCommand(this.imeRemoval);
    } else if (this.imeRestart && !this.imeStartRangeOffset?.equalTo(range.getStartRangeOffset())) {
      this.imeRestart = null;
    }
    this.imeStartRangeOffset = this.selection.getRangeOffsetsInfo()!.topOffset;
  }

  /** Listens to the input element and follows the document selection. */
  private initializeEvents(): void {
    const element = this.getElement()!;

    this.getHandler()
        .listen(element, 'focus', this.syncInput)
        .listen(element, 'paste', this.onPaste)
        .listen(element, 'copy', this.onCopy)
        .listen(element, 'cut', this.onCut)
        .listen(element, ['compositionstart', 'compositionupdate', 'compositionend'], this.onIme)
        .listen(element, 'beforeinput', this.beforeInput)
        .listen(element, 'input', this.onInput)
        .listen(document, 'selectionchange', this.readSelection)
        .listen(this.document, PAGE_SETTINGS_CHANGED, this.setInputHandlerPosition)
        .listen(this.selection, SelectionEventType.SELECTION_CHANGED, this.selectionChangedHandler);
  }

  /** Tracks the replacement range and commits the final text when composition ends. */
  private onIme(e: BrowserEvent): void {
    const imeEventType = e.type === 'compositionstart' ? ImeEventType.START :
        e.type === 'compositionupdate' ? ImeEventType.UPDATE : ImeEventType.END;
    if (imeEventType === ImeEventType.START) {
      this.readSelection();
      this.compositionStart = window.getSelection()!.getRangeAt(0).startOffset;
    }
    this.lastImeHandlerEventType = imeEventType;

    switch (imeEventType) {
      case ImeEventType.START:
        this.prepareImeReplacement();
        this.applyInputStyleFromSelection();
        break;

      case ImeEventType.UPDATE:
        break;

      case ImeEventType.END:
        this.updateImeText(e.getBrowserEvent() as CompositionEvent);
        this.finalizeIme();
        break;
    }
  }

  /** Clears the active draft and refreshes the input after composition ends. */
  private finalizeIme(): void {
    this.imeRemoval = null;
    this.imePrevContentLength = 0;
    this.syncInput();
  }

  /** Accepts changes from the focused field, ignoring echoes of the editor's own commands. */
  private readSelection(): void {
    if (this.isFocused() && !this.isImeActive() && !this.document.getCommandManager().executionInProgress()) {
      const input = this.getElement()!;
      // Select All leaves the view in place, like its shortcut.
      const selectAll = this.field.isAllSelected(input);
      this.applyRange(this.field.read(selectAll), !selectAll);
    }
  }

  /** Leaves the visual line of a caret at a wrap intact when its text offset has not changed. */
  private applyRange(range: Range | null, scroll = true): void {
    const previous = this.selection.getSelectionRange()!;
    if (range && (!range.getStartRangeOffset().equalTo(previous.getStartRangeOffset()) ||
        !range.getEndRangeOffset().equalTo(previous.getEndRangeOffset()))) {
      this.selection.setAndUpdateSelection(range, scroll);
    }
  }

  /** Handles edits that arrive without a keydown, including commands from assistive technology. */
  private beforeInput(e: BrowserEvent): void {
    const event = e.getBrowserEvent() as InputEvent;
    if (!event.cancelable || this.isImeActive() || event.isComposing || event.inputType === 'deleteByComposition') {
      return;
    }
    if (event.inputType === 'insertText' || event.inputType === 'insertReplacementText') {
      const text = insertedText(event);
      if (/[\r\n]/.test(text)) {
        e.preventDefault();
        // A second insertion in the same script goes after the first. The field still has its old caret then.
        if (!this.document.getCommandManager().executionInProgress()) {
          // Use the range the browser is about to replace, even if it covers the entire excerpt.
          this.applyRange(this.field.read(false), false);
        }
        this.insertLines(text);
      }
      return;
    }
    this.readSelection();
    e.preventDefault();
    this.executeNativeCommand(event.inputType);
  }

  /** Reads the changed native range before restoring the surrounding text from the document. */
  private onInput(e: BrowserEvent): void {
    const event = e.getBrowserEvent() as InputEvent;
    if (this.isImeActive()) {
      if (event.inputType === 'deleteCompositionText' || event.inputType === 'insertFromComposition' ||
          event.inputType === 'insertCompositionText') {
        this.updateImeText(event);
      }
      return;
    }

    if (event.inputType === 'deleteByComposition') {
      // The input method can take back a letter before the next compositionstart.
      this.readEdit('');
      this.prepareImeReplacement();
    } else if (event.inputType === 'insertText' || event.inputType === 'insertReplacementText' ||
        event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
      const text = insertedText(event);
      if (this.pendingText !== null || this.field.hasNewBlock(this.getElement()!)) {
        // Chromium reports a split as insertText with no data.
        this.collectLines(text || '\n');
        return;
      }
      this.readEdit(text);
      if (/[\r\n]/.test(text)) {
        this.insertLines(text);
      } else {
        if (IS_WEBKIT && !IS_CHROME) {
          // After typing, Safari splits the next insertion into pieces. Setting the same caret again prevents that.
          const native = window.getSelection()!;
          native.collapse(native.focusNode, native.focusOffset);
        }
        this.dispatchEvent(new InsertTextEvent(text, event));
      }
    } else if (event.inputType === 'deleteContentForward' || event.inputType === 'deleteContentBackward') {
      this.readEdit('', event.inputType);
      this.executeNativeCommand(event.inputType);
    }
    this.document.getCommandManager().whenIdle(this.showResult);
  }

  /** A script can send one input event per fragment and break, all after the last block is in place. */
  private collectLines(fragment: string): void {
    if (this.pendingText !== null) {
      this.pendingText += fragment;
      return;
    }
    this.pendingText = fragment;
    queueMicrotask(() => {
      const text = this.pendingText!;
      this.pendingText = null;
      if (this.isInDocument()) {
        this.readEdit(text);
        this.insertLines(text);
      }
    });
  }

  /** Inserts all the paragraphs or list items in a single undo step. */
  private insertLines(text: string): void {
    const nodes = plainTextNodes(text, this.selection);
    this.document.getCommandManager().executeCommand(new InsertContentCommand(nodes));
  }

  /** Runs the same document commands for native edits and keyboard shortcuts. */
  private executeNativeCommand(inputType: string): void {
    const manager = this.document.getCommandManager();
    switch (inputType) {
      case 'deleteContentBackward':
        manager.executeCommand(new BackspaceCommand());
        break;
      case 'deleteContentForward':
        manager.executeCommand(new RemoveCommand());
        break;
      case 'insertParagraph':
      case 'insertLineBreak':
        manager.executeCommand(new ReturnCommand());
        break;
      case 'historyUndo':
        manager.undo();
        break;
      case 'historyRedo':
        manager.redo();
        break;
    }
  }

  /** Updates the replacement target without putting the old text back in the field. */
  private readEdit(text: string, deletion?: 'deleteContentBackward' | 'deleteContentForward'): void {
    // A second edit in the same script can arrive before the field reflects the first command.
    if (this.document.getCommandManager().executionInProgress()) {
      return;
    }
    const input = this.getElement()!;
    const range = this.field.replacedRange(input, text);
    if (!range) {
      return;
    }
    const current = this.selection.getSelectionRange()!;
    if (deletion && current.isCollapsed()) {
      // One native deletion at the caret follows the editor's grapheme and paragraph rules.
      const edge = deletion === 'deleteContentBackward' ? range.getEndRangeOffset() : range.getStartRangeOffset();
      if (edge.equalTo(current.getStartRangeOffset()) && this.field.isSingleDeletion(input, range)) {
        return;
      }
    }
    this.readingInput = true;
    try {
      this.applyRange(range);
    } finally {
      this.readingInput = false;
    }
  }

  /** When the clipboard omits the editor's data, matching HTML identifies the last local copy. */
  private onPaste(e: BrowserEvent): void {
    const clipboardData = (e.getBrowserEvent() as ClipboardEvent).clipboardData;

    if (clipboardData) {
      const internalClipboard = this.internalClipboard;
      const nodesJson = clipboardData.getData(CLIPBOARD_MIME_TYPE);
      const nodes = !nodesJson && internalClipboard.isInternalClipboardContent(clipboardData.getData('text/html')) ?
          internalClipboard.getData() : clipboardNodes(nodesJson, clipboardData.getData('text/plain'), this.selection);
      if (nodes.length) {
        this.document.getCommandManager().executeCommand(new InsertContentCommand(nodes));
      }
    }

    e.preventDefault();
    e.stopPropagation();
  }

  /** Copies the selection as HTML, plain text and the editor's own nodes. */
  private onCopy(e: BrowserEvent): void {
    const clipboardData = (e.getBrowserEvent() as ClipboardEvent).clipboardData!;
    const selection = this.selection;
    const htmlToCopy = selection.toHtml();
    const textToCopy = selection.toPlainText();
    const modelToCopy = selection.toModelList();
    const internalClipboard = this.internalClipboard;

    if (htmlToCopy !== '') {
      internalClipboard.setData(modelToCopy, htmlToCopy);
      clipboardData.setData('text/html', htmlToCopy);
      clipboardData.setData('text/plain', textToCopy);
      clipboardData.setData(CLIPBOARD_MIME_TYPE, JSON.stringify(modelToCopy));
    } else {
      internalClipboard.clearData();
    }

    e.preventDefault();
    e.stopPropagation();
  }

  /** Copies and removes the selected content. */
  private onCut(e: BrowserEvent): void {
    if (!this.selection.getSelectionRange()!.isCollapsed()) {
      this.onCopy(e);
      this.document.getCommandManager().executeCommand(new RemoveCommand());
    }

    e.preventDefault();
    e.stopPropagation();
  }

  /** Follows the caret without disturbing a composition in progress. */
  private selectionChangedHandler(e: SelectionChangedEvent): void {
    if (e.getSource() === SelectionSource.MOUSE || !this.isImeActive()) {
      this.syncInput();
    }
    this.setInputHandlerPosition();
  }

  /** Sends the new draft and the range of the previous draft as an IME event. */
  private updateImeText(e: CompositionEvent | InputEvent): void {
    const doc = this.document;
    const startImeRangeOffset = this.imeStartRangeOffset!;
    const inputText = e.data ?? '';
    const prevContentLength = this.imePrevContentLength;

    // A new draft at the same caret can also be unrelated. Only rejoin one that starts with the removed text.
    if (!this.imeRemoval && this.imeRestart) {
      if (inputText.startsWith(this.imeRestart.text)) {
        this.imeRemoval = this.imeRestart.removal;
      } else {
        this.imeRestart = null;
      }
    }

    const startRangeInfo = startImeRangeOffset.getNodeOffsetInfo();
    const newEndOffset = startRangeInfo.getRootNodeOffset() + prevContentLength;
    const startRangeNodeIndex = doc.indexOfNode(startRangeInfo.getRootNode());
    const rangeToReplace = new SimpleRange(
        startRangeNodeIndex,
        startRangeNodeIndex,
        startRangeInfo.getRootNodeOffset(),
        newEndOffset
    );

    const imeSelection = this.getActiveImeSelection();

    // Variation selectors in the input have no offset in the document.
    const content = this.runtimeTextStylesConfiguration.getContentForText(inputText);
    this.imePrevContentLength = content.getLength();

    // While composing, the text is underlined, the word the input method works on more thickly.
    if (this.isImeActive()) {
      content.addTextStyle(TextStyle.IME, {});

      if (imeSelection) {
        content.addTextStyle(TextStyle.IME, {'thickness': '0.175em'}, imeSelection.start, imeSelection.end);
      }
    } else {
      const committed = content.getText() !== '';
      this.imeRemoval?.finishReplacement(committed);
      if (committed) {
        this.imeRestart = null;
        this.imeStartRangeOffset = null;
      }
      content.clearTextStyles(undefined, undefined, TextStyle.IME);
    }

    const event = new ImeEvent(content, rangeToReplace, this.lastImeHandlerEventType, e);
    this.dispatchEvent(event);
  }

  /** Reads the active clause relative to the draft in its native paragraph. */
  private getActiveImeSelection(): NumberRange | null {
    const inputSelection = window.getSelection();
    // TODO: Safari reports the clause on the next selectionchange. Firefox reports only the caret.
    return inputSelection && IS_CHROME ? new NumberRange(
        inputSelection.anchorOffset - this.compositionStart, inputSelection.focusOffset - this.compositionStart) : null;
  }

  /** Places the input beside the caret so input method windows open there. */
  private setInputHandlerPosition(): void {
    const selection = this.selection;
    const input = this.getElement()!;

    const focus = selection.getSelectionRange()?.getEndRangeOffset().getNodeOffsetInfo();
    const direction = focus?.getLine().getContent().getDirection() ?? ParagraphDirection.LTR;
    if (input.getAttribute('dir') !== direction) {
      input.setAttribute('dir', direction);
    }
    const caret = selection.getCaret().getElement()!;
    const caretLeft = caret.offsetLeft;

    input.style.left = `${caretLeft - input.offsetWidth}px`;

    // Align the bottom of the native field with the bottom of the drawn caret.
    const height = input.getBoundingClientRect().height;
    let top = caret.offsetTop + caret.offsetHeight - height;
    // Keep the input in view even when the caret is offscreen, so typing doesn't scroll the page.
    const scroller = document.getElementById(EditorRenderer.EDITOR_CONTENT_ID);
    if (scroller && input.offsetParent) {
      const view = scroller.getBoundingClientRect();
      const origin = input.offsetParent.getBoundingClientRect().top;
      top = Math.min(Math.max(top, view.top - origin), view.bottom - origin - height);
    }
    input.style.top = `${top}px`;
  }

  /** Matches the input font to the caret so input method windows align with the text. */
  private applyInputStyleFromSelection(): void {
    const input = this.getElement()!;
    const runtime = this.runtimeTextStylesConfiguration;
    const fontDetails = runtime.getFontStyleConfiguration()!;

    input.style.fontFamily = fontDetails.fontName ?
        FontsManager.getInstance().getFontFromVariationDescription(fontDetails.fontName).getCssName() : '';
    input.style.fontStyle = fontDetails.fontStyle ?? '';
    input.style.fontWeight = fontDetails.fontWeight ?? '';
    input.style.fontSize = fontDetails.fontSize != null ? `${fontDetails.fontSize}pt` : '';
  }
}

/** A native correction can supply plain text through a data transfer instead of the data property. */
function insertedText(event: InputEvent): string {
  if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
    return '\n';
  }
  return event.data ?? event.dataTransfer?.getData('text/plain') ?? '';
}
