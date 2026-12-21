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
import {ClipboardConverter} from '../utils/clipboard_converter.js';
import {DOCUMENT_MIME_TYPE} from '../base.ts';
import {EditorRenderer} from '../editor_renderer.ts';
import {FontsManager, replaceMissingFonts} from '../fonts/fonts_manager.ts';
import {ImeEvent} from './ime_event.js';
import {InsertContentCommand} from '../command/insert_content_command.js';
import {InsertTextEvent} from './insert_text_event.ts';
import {InternalClipboard} from '../internal_clipboard.ts';
import {Range} from '../range/range.ts';
import {RemoveCommand} from '../command/remove_command.js';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.js';
import {SelectionSource} from '../selection/selection_changed_event.ts';
import {SelectionEventType} from '../selection/selection_event_type.ts';
import {SimpleRange} from '../range/simple_range.ts';
import {TextStyle} from '../style/text/text_style.ts';
import {NumberRange} from '../utils/math.ts';
import {IS_CHROME} from '../utils/user_agent.ts';
import {Component} from '../ui/component.ts';
import {ImeEventType} from './ime_event_type.ts';
import {createDom} from '../utils/dom.ts';
/** @import {NodeModel} from '../typedefs.ts' */
/** @import {BrowserEvent} from '../events/browser_event.ts' */
/** @import {Document} from '../document/document.js' */
/** @import {RangeOffset} from '../range/range_offset.ts' */
/** @import {Selection} from '../selection/selection.ts' */
/** @import {SelectionChangedEvent} from '../selection/selection_changed_event.ts' */

/**
 * CSS class of the input element.
 * @const {string}
 */
const CSS_CLASS = 'itulau-input';

/**
 * Clipboard type of the copied nodes, as JSON, so a paste into an editor keeps their model.
 * @const {string}
 */
const CLIPBOARD_MIME_TYPE = `${DOCUMENT_MIME_TYPE}-slice`;

/**
 * @extends {Component}
 */
export class TypingHandler extends Component {
  /**
   * @param {!Document} doc The document the input types into.
   */
  constructor(doc) {
    super();

    /**
     * @const {!Document}
     * @private
     */
    this.document_ = doc;

    /**
     * @type {!Selection}
     * @readonly
     * @private
     */
    this.selection_ = doc.getSelection();

    /**
     * @const {!ClipboardConverter}
     * @private
     */
    this.clipboardConverter_ = new ClipboardConverter();

    /**
     * The nodes of the last copy, for pastes whose clipboard has their HTML but not their model.
     * @const {!InternalClipboard}
     * @private
     */
    this.internalClipboard_ = new InternalClipboard();

    /**
     * The last IME composition phase.
     * @type {!ImeEventType}
     * @private
     */
    this.lastImeHandlerEventType_ = ImeEventType.END;

    /**
     * Where the current composition started in the document.
     * @type {?RangeOffset}
     * @private
     */
    this.imeStartRangeOffset_ = null;

    /**
     * Removal of the selection at composition start, if any. Only committed text shares its undo step.
     * @type {?RemoveCommand}
     * @private
     */
    this.imeRemoval_ = null;

    /**
     * Length in characters of the composed text already in the document.
     * @type {number}
     * @private
     */
    this.imePrevContentLength_ = 0;

    /**
     * @const {!RuntimeTextStylesConfiguration}
     * @private
     */
    this.runtimeTextStylesConfiguration_ = RuntimeTextStylesConfiguration.getInstance();
  }

  /** @override */
  createDom() {
    const element = /** @type {!HTMLElement} */ (createDom('div'));
    element.contentEditable = 'true';
    element.spellcheck = false;
    element.setAttribute('role', 'textbox');
    element.setAttribute('autocorrect', 'off');
    element.setAttribute('autocapitalize', 'off');

    this.setElementInternal(element);
    element.classList.add(CSS_CLASS);
  }

  /** @override */
  enterDocument() {
    super.enterDocument();
    this.initializeEvents_();
  }

  /**
   * @return {?HTMLDivElement} The input element.
   * @override
   */
  getElement() {
    const element = super.getElement();
    return /** @type {?HTMLDivElement} */(element);
  }

  /**
   * @return {string} The text typed since the input was last cleaned.
   */
  getTypedText() {
    // WebKit's innerText is empty when the only input is a joiner.
    return this.getElement().textContent;
  }

  /**
   * Focuses the input, empties it and moves it to the caret.
   */
  focus() {
    this.cleanInput_();
    this.setInputHandlerPosition_();
  }

  /**
   * @return {boolean} Whether the input is the page's active element.
   */
  isFocused() {
    return document.activeElement === this.getElement();
  }

  /**
   * @return {boolean} Whether an input method is composing text.
   */
  isImeActive() {
    return this.lastImeHandlerEventType_ !== ImeEventType.END;
  }

  /**
   * @private
   */
  initializeEvents_() {
    const element = /** @type {!HTMLDivElement} */ (this.getElement());

    this.getHandler()
        .listen(element, 'paste', this.onPaste_)
        .listen(element, 'copy', this.onCopy_)
        .listen(element, 'cut', this.onCut_)
        .listen(element, ['compositionstart', 'compositionupdate', 'compositionend'], this.onIme_)
        .listen(element, 'input', this.onInput_)
        .listen(this.selection_, SelectionEventType.SELECTION_CHANGED, this.selectionChangedHandler_);
  }

  /**
   * Handles the IME composition events.
   * @param {!BrowserEvent} e The composition event.
   * @private
   */
  onIme_(e) {
    const imeEventType = e.type === 'compositionstart' ? ImeEventType.START :
        e.type === 'compositionupdate' ? ImeEventType.UPDATE : ImeEventType.END;
    this.lastImeHandlerEventType_ = imeEventType;

    switch (imeEventType) {
      case ImeEventType.START:
        const selection = this.selection_;
        if (!selection.getSelectionRange().isCollapsed()) {
          this.imeRemoval_ = RemoveCommand.forReplacement();
          this.document_.getCommandManager().executeCommand(this.imeRemoval_);
        }
        this.imeStartRangeOffset_ = selection.getRangeOffsetsInfo().topOffset;
        this.applyInputStyleFromSelection_();
        break;

      case ImeEventType.UPDATE:
        break;

      case ImeEventType.END:
        this.updateImeText_(e.getBrowserEvent());
        this.finalizeIme_();
        break;
    }
  }

  /**
   * Resets the composition state once the composition ends.
   * @private
   */
  finalizeIme_() {
    this.imeRemoval_ = null;
    this.imePrevContentLength_ = 0;
    this.cleanInput_();
  }

  /**
   * Dispatches typed text, and updates the composed text while an input method composes.
   * @param {!BrowserEvent} e The input event.
   * @private
   */
  onInput_(e) {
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
          // The composed text is read here, once the input holds it, not on compositionupdate.
          if (this.isImeActive()) {
            this.updateImeText_(browserEvent);
          }
          break;
      }
    }
  }

  /**
   * Pastes the clipboard at the selection, from the richest form it holds: the editor's own nodes, the
   * nodes of the last copy when the HTML is that copy's, then plain text. Formatting in other HTML is not
   * kept yet: its plain text, which the clipboard always has with it, goes in.
   * @param {!BrowserEvent} e The paste event.
   * @private
   */
  onPaste_(e) {
    const clipboardData = e.getBrowserEvent().clipboardData;

    if (clipboardData) {
      const internalClipboard = this.internalClipboard_;
      const clipboardConverter = this.clipboardConverter_;
      const plainText = clipboardData.getData('text/plain');
      const htmlText = clipboardData.getData('text/html');
      const nodesJson = clipboardData.getData(CLIPBOARD_MIME_TYPE);
      /** @type {!Array<!NodeModel>} */
      let nodesToInsert = [];

      if (nodesJson) {
        nodesToInsert = JSON.parse(nodesJson);
        let family = this.runtimeTextStylesConfiguration_.getFontStyleConfiguration()?.fontName;
        if (!family) {
          // A mixed selection has no single family. The paste replaces it at the top of the range.
          const {topOffset} = this.selection_.getRangeOffsetsInfo();
          family = this.selection_.getTextStyles(new Range(topOffset, topOffset)).fontDetails.fontName;
        }
        replaceMissingFonts(nodesToInsert, family);
      } else if (internalClipboard.isInternalClipboardContent(htmlText)) {
        nodesToInsert = internalClipboard.getData();
      } else {
        nodesToInsert = clipboardConverter.plainTextToNodes(plainText);
      }

      this.document_.getCommandManager().executeCommand(new InsertContentCommand(nodesToInsert));
    }

    e.preventDefault();
    e.stopPropagation();
  }

  /**
   * Copies the selection as HTML, plain text and the editor's own nodes.
   * @param {!BrowserEvent} e The copy event.
   * @private
   */
  onCopy_(e) {
    const clipboardData = e.getBrowserEvent().clipboardData;
    const selection = this.selection_;
    const htmlToCopy = selection.toHtml();
    const textToCopy = selection.toPlainText();
    const modelToCopy = selection.toModelList();
    const internalClipboard = this.internalClipboard_;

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

  /**
   * Copies the selection, then removes it.
   * @param {!BrowserEvent} e The cut event.
   * @private
   */
  onCut_(e) {
    if (!this.selection_.getSelectionRange().isCollapsed()) {
      this.onCopy_(e);
      this.document_.getCommandManager().executeCommand(new RemoveCommand());
    }

    e.preventDefault();
    e.stopPropagation();
  }

  /**
   * Moves the input to the caret, and empties it unless a composition continues there.
   * @param {!SelectionChangedEvent} e The selection event.
   * @private
   */
  selectionChangedHandler_(e) {
    if (e.getSource() === SelectionSource.MOUSE || !this.isImeActive()) {
      this.cleanInput_();
    }
    this.setInputHandlerPosition_();
  }

  /**
   * Dispatches an ImeEvent that replaces the composed text already in the document with what the input
   * holds now.
   * @param {?Event=} e The browser event.
   * @private
   */
  updateImeText_(e) {
    const doc = this.document_;
    const startImeRangeOffset = this.imeStartRangeOffset_;
    const inputText = this.getTypedText();
    const prevContentLength = this.imePrevContentLength_;

    const startRangeInfo = startImeRangeOffset.getNodeOffsetInfo();
    const newEndOffset = startRangeInfo.getRootNodeOffset() + prevContentLength;
    const startRangeNodeIndex = doc.indexOfNode(startRangeInfo.getRootNode());
    const rangeToReplace = new SimpleRange(
        startRangeNodeIndex,
        startRangeNodeIndex,
        startRangeInfo.getRootNodeOffset(),
        newEndOffset
    );

    const imeSelection = this.getActiveImeSelection_();

    // Variation selectors in the input have no offset in the document.
    const content = this.runtimeTextStylesConfiguration_.getContentForText(inputText);
    this.imePrevContentLength_ = content.getLength();

    // While composing, the text is underlined, the word the input method works on more thickly.
    if (this.isImeActive()) {
      content.addTextStyle(TextStyle.IME, {});

      if (imeSelection) {
        content.addTextStyle(TextStyle.IME, {'thickness': '0.175em'}, imeSelection.start, imeSelection.end);
      }
    } else {
      this.imeRemoval_?.finishReplacement(content.getText() !== '');
      content.clearTextStyles(undefined, undefined, TextStyle.IME);
    }

    const event = new ImeEvent(content, rangeToReplace, this.lastImeHandlerEventType_, e);
    this.dispatchEvent(event);
  }

  /**
   * @return {?NumberRange} The part of the composed text the input method works on, as offsets in it,
   *     or null where the browser doesn't report it.
   * @private
   */
  getActiveImeSelection_() {
    const inputSelection = window.getSelection();
    let imeSelection = null;

    if (inputSelection) {
      if (IS_CHROME) {
        const startOffset = inputSelection.anchorOffset;
        const endOffset = inputSelection.focusOffset;
        imeSelection = new NumberRange(startOffset, endOffset);
      }
    }

    // TODO: Read the word the input method works on in Firefox and Safari too: only Chromium reports it in
    // the input's selection here.
    return imeSelection;
  }

  /**
   * Focuses and clears the input. A completely empty input can drop the first letter typed after it
   * regains focus. A line break gives the caret a line without adding anything to textContent,
   * even if a shortcut moves past it or deletes it.
   * @private
   */
  cleanInput_() {
    const input = this.getElement();

    // The selection scrolls the caret into view itself.
    input.focus({preventScroll: true});
    input.replaceChildren(document.createElement('br'));
    window.getSelection().collapse(input, 0);
  }

  /**
   * Moves the input next to the caret, so input method windows open there.
   * @private
   */
  setInputHandlerPosition_() {
    const selection = this.selection_;
    const input = this.getElement();

    const caret = /** @type {!HTMLElement} */(selection.getCaret().getElement());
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

  /**
   * Gives the input the font at the selection, so its line, where input method windows anchor, matches
   * the text at the caret.
   * @private
   */
  applyInputStyleFromSelection_() {
    const input = this.getElement();
    const runtime = this.runtimeTextStylesConfiguration_;
    const fontDetails = runtime.getFontStyleConfiguration();

    input.style.fontFamily = fontDetails.fontName ?
        FontsManager.getInstance().getFontFromVariationDescription(fontDetails.fontName).getCssName() : '';
    input.style.fontStyle = fontDetails.fontStyle ?? '';
    input.style.fontWeight = fontDetails.fontWeight ?? '';
    input.style.fontSize = fontDetails.fontSize != null ? `${fontDetails.fontSize}pt` : '';
  }
}
