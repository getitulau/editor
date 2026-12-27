// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The hidden input that receives the keyboard, input methods and the clipboard. The editor
 * lays out the text itself, so this contenteditable element only collects what the user types and
 * dispatches it as InsertTextEvent and ImeEvent. It also handles copy, cut and paste, and follows the
 * caret so input method windows open next to it. The editor creates one per document.
 * References:
 *  - https://www.w3.org/TR/input-events-2/
 *  - https://www.w3.org/TR/uievents/#events-compositionevents
 *  - http://udn.realityripple.com/docs/Mozilla/IME_handling_guide
 */
import {clipboardNodes} from '../utils/clipboard_converter.ts';
import {DOCUMENT_MIME_TYPE} from '../base.ts';
import {EditorRenderer} from '../editor_renderer.ts';
import {FontsManager} from '../fonts/fonts_manager.ts';
import {ImeEvent} from './ime_event.ts';
import {InsertContentCommand} from '../command/insert_content_command.ts';
import {InsertTextEvent} from './insert_text_event.ts';
import {InternalClipboard} from '../internal_clipboard.ts';
import {ParagraphDirection} from '../typedefs.ts';
import {RemoveCommand} from '../command/remove_command.ts';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.ts';
import {SelectionSource} from '../selection/selection_changed_event.ts';
import {SelectionEventType} from '../selection/selection_event_type.ts';
import {SimpleRange} from '../range/simple_range.ts';
import {TextStyle} from '../style/text/text_style.ts';
import {NumberRange} from '../utils/math.ts';
import {IS_CHROME} from '../utils/user_agent.ts';
import {Component} from '../ui/component.ts';
import {ImeEventType} from './ime_event_type.ts';
import {createDom} from '../utils/dom.ts';
import type {BrowserEvent} from '../events/browser_event.ts';
import type {Document} from '../document/document.ts';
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
  private lastImeHandlerEventType: ImeEventType = ImeEventType.END;

  /** Where the current composition started in the document. */
  private imeStartRangeOffset: RangeOffset | null = null;

  /** Only committed text shares an undo step with the selection removed at composition start. */
  private imeRemoval: RemoveCommand | null = null;

  /** Length in code points of the composed text already in the document. */
  private imePrevContentLength = 0;

  /** Connects the input to a rendered document and its selection. */
  constructor(doc: Document) {
    super();
    this.document = doc;
    this.selection = doc.getSelection();
    this.internalClipboard = new InternalClipboard();
    this.runtimeTextStylesConfiguration = RuntimeTextStylesConfiguration.getInstance();
  }

  /** Creates the editable element that receives native input events. */
  override createDom(): void {
    const element = createDom('div');
    element.contentEditable = 'true';
    element.spellcheck = false;
    element.setAttribute('role', 'textbox');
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

  /** Reads the text typed since the input was cleared. */
  getTypedText(): string {
    // WebKit's innerText is empty when the only input is a joiner.
    return this.getElement()!.textContent;
  }

  /** Focuses and clears the input and places it beside the caret. */
  focus(): void {
    this.cleanInput();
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

  /** Listens to the input element and follows the document selection. */
  private initializeEvents(): void {
    const element = this.getElement()!;

    this.getHandler()
        .listen(element, 'paste', this.onPaste)
        .listen(element, 'copy', this.onCopy)
        .listen(element, 'cut', this.onCut)
        .listen(element, ['compositionstart', 'compositionupdate', 'compositionend'], this.onIme)
        .listen(element, 'input', this.onInput)
        .listen(this.selection, SelectionEventType.SELECTION_CHANGED, this.selectionChangedHandler);
  }

  /** Tracks the replacement range and commits the final text when composition ends. */
  private onIme(e: BrowserEvent): void {
    const imeEventType = e.type === 'compositionstart' ? ImeEventType.START :
        e.type === 'compositionupdate' ? ImeEventType.UPDATE : ImeEventType.END;
    this.lastImeHandlerEventType = imeEventType;

    switch (imeEventType) {
      case ImeEventType.START:
        const selection = this.selection;
        if (!selection.getSelectionRange()!.isCollapsed()) {
          this.imeRemoval = RemoveCommand.forReplacement();
          this.document.getCommandManager().executeCommand(this.imeRemoval);
        }
        this.imeStartRangeOffset = selection.getRangeOffsetsInfo()!.topOffset;
        this.applyInputStyleFromSelection();
        break;

      case ImeEventType.UPDATE:
        break;

      case ImeEventType.END:
        this.updateImeText(e.getBrowserEvent());
        this.finalizeIme();
        break;
    }
  }

  /** Clears the draft length, pending removal and input after composition ends. */
  private finalizeIme(): void {
    this.imeRemoval = null;
    this.imePrevContentLength = 0;
    this.cleanInput();
  }

  /** Dispatches typed text and updates the draft during composition. */
  private onInput(e: BrowserEvent): void {
    const browserEvent = e.getBrowserEvent();

    if (browserEvent instanceof InputEvent) {
      switch (browserEvent.inputType) {
        case 'insertText':
        case 'insertReplacementText':
          this.dispatchEvent(new InsertTextEvent(this.getTypedText(), browserEvent));
          break;

        case 'deleteCompositionText':
        case 'insertFromComposition':
        case 'insertCompositionText':
          // The input contains the new text after compositionupdate, when the input event fires.
          if (this.isImeActive()) {
            this.updateImeText(browserEvent);
          }
          break;
      }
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

  /** Moves the input to the caret and clears it unless a composition continues there. */
  private selectionChangedHandler(e: SelectionChangedEvent): void {
    if (e.getSource() === SelectionSource.MOUSE || !this.isImeActive()) {
      this.cleanInput();
    }
    this.setInputHandlerPosition();
  }

  /** Sends the new draft and the range of the previous draft as an IME event. */
  private updateImeText(e: globalThis.Event | null): void {
    const doc = this.document;
    const startImeRangeOffset = this.imeStartRangeOffset!;
    const inputText = this.getTypedText();
    const prevContentLength = this.imePrevContentLength;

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
      this.imeRemoval?.finishReplacement(content.getText() !== '');
      content.clearTextStyles(undefined, undefined, TextStyle.IME);
    }

    const event = new ImeEvent(content, rangeToReplace, this.lastImeHandlerEventType, e);
    this.dispatchEvent(event);
  }

  /** Reads the active part of the composition, or null if the browser does not report it. */
  private getActiveImeSelection(): NumberRange | null {
    const inputSelection = window.getSelection();
    // TODO: Find the active word on Firefox and Safari. Only Chromium reports it in the input's selection.
    return inputSelection && IS_CHROME ?
        new NumberRange(inputSelection.anchorOffset, inputSelection.focusOffset) : null;
  }

  /**
   * Focuses and clears the input. A completely empty input can drop the first letter typed after it
   * regains focus. A line break gives the caret a line without adding anything to textContent,
   * even if a shortcut moves past it or deletes it.
   */
  private cleanInput(): void {
    const input = this.getElement()!;

    // The selection scrolls the caret into view itself.
    input.focus({preventScroll: true});
    input.replaceChildren(document.createElement('br'));
    window.getSelection()!.collapse(input, 0);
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

    // The empty editable element has a line height even when its collapsed range has none.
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
