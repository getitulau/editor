// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The editor: renders a document into a given element and
 * handles keyboard, text and IME input. Create an Editor with a document
 * model, render() it inside the scroll container, and wait for
 * EditorEventType.READY before editing.
 */
import {BackspaceCommand} from './command/backspace_command.ts';
import {Component, ComponentError} from './ui/component.ts';
import {Document} from './document/document.js';
import {EditorRenderer} from './editor_renderer.ts';
import {FontLoadError} from './fonts/font_family.ts';
import {FontsManager, documentFontFamilies} from './fonts/fonts_manager.ts';
import {ImeEventType} from './typing/ime_event_type.ts';
import {InsertTextCommand} from './command/insert_text_command.ts';
import {KeyCodes} from './events/key_codes.ts';
import {KeyEventType, KeyHandler} from './events/key_handler.ts';
import {Range} from './range/range.ts';
import {RemoveCommand} from './command/remove_command.ts';
import {ReturnCommand} from './command/return_command.ts';
import {SHORTCUTS_CONFIGURATION_MAP} from './shortcuts.ts';
import {ShortcutHandler} from './events/shortcut_handler.ts';
import {TabCommand} from './command/tab_command.ts';
import {TypingEventType} from './typing/typing_event_type.ts';
import {TypingHandler} from './typing/typing_handler.js';
import {createDom} from './utils/dom.ts';
import {dispose} from './utils/disposable.ts';
import {env} from './env.ts';
import {measurePerformance} from './base.ts';
import {setUnselectable} from './utils/style.ts';
/** @import {BrowserEvent} from './events/browser_event.ts' */
/** @import {DocumentModel} from './typedefs.ts' */
/** @import {KeyEvent} from './events/key_handler.ts' */
/** @import {InsertTextEvent} from './typing/insert_text_event.ts' */
/** @import {ImeEvent} from './typing/ime_event.js' */

/** Keys pressed with others, such as Shift for Shift+Tab: they don't end what Escape started. */
const MODIFIER_KEYS = [KeyCodes.SHIFT, KeyCodes.CTRL, KeyCodes.ALT, KeyCodes.META, KeyCodes.MAC_FF_META];

/**
 * CSS class of the editor element while the editor has focus.
 * @const {string}
 */
const FOCUSED_CSS_CLASS = `${EditorRenderer.CSS_CLASS}--focused`;

/**
 * Events dispatched by the editor.
 * @enum {string}
 */
export const EditorEventType = {
  /** The fonts are loaded and the document can be edited. */
  READY: 'ready',
  /** The fonts or the text shaping engine failed to load. The event's error gives the reason. */
  FONT_LOAD_ERROR: 'fontloaderror',
};

/**
 * The editor. Its element is focusable and receives the keyboard events of the
 * whole editor; the hidden typing handler inside the document receives the
 * text input.
 * @extends {Component}
 */
export class Editor extends Component {
  /**
   * @param {!DocumentModel=} opt_content Initial document, in the JSON document
   *     format.
   */
  constructor(opt_content) {
    super();

    /**
     * @type {?ShortcutHandler}
     * @private
     */
    this.keyboardShortcutHandler_ = null;

    /**
     * @type {?TypingHandler}
     * @private
     */
    this.typingHandler_ = null;

    /**
     * Key events of the editor element. Attached when the editor enters the
     * document.
     * @const {!KeyHandler}
     * @private
     */
    this.keyHandler_ = new KeyHandler();

    /**
     * @const {!Document}
     * @private
     */
    this.document_ = new Document(this.keyHandler_, opt_content);

    /**
     * The saved families can include fonts outside the menu.
     * @private @const {!Array<string>}
     */
    this.documentFonts_ = documentFontFamilies(opt_content?.content ?? []);

    /**
     * Whether the fonts are loaded and the document is editable.
     * @type {boolean}
     * @private
     */
    this.ready_ = false;

    /** @private {?FontLoadError} The failed download, cleared as soon as a retry starts. */
    this.fontLoadError_ = null;

    /**
     * Whether the next Tab or Shift+Tab moves the keyboard out of the editor rather than indenting or inserting a
     * tab. Escape sets it, so the keyboard is never trapped in the document (WCAG 2.1.2).
     * @type {boolean}
     * @private
     */
    this.tabLeaves_ = false;
  }

  /** @override */
  createDom() {
    const element = createDom('div', EditorRenderer.CSS_CLASS);
    element.tabIndex = 0;
    this.setElementInternal(element);
  }

  /** @override */
  enterDocument() {
    super.enterDocument();

    const element = /** @type {!HTMLElement} */ (this.getElementStrict());

    // Keyboard and focus handling of the editor element.
    this.keyHandler_.attach(element);
    this.getHandler()
        .listen(element, 'mousedown', this.handleMouseDown_)
        .listen(element, 'focus', this.handleFocus)
        .listen(element, 'blur', this.handleBlur_);

    setUnselectable(element, true, true);

    this.loadFonts_();
  }

  /** @return {?FontLoadError} The families that prevented opening, or null if there is no font to retry. */
  getFontLoadError() {
    return this.fontLoadError_;
  }

  /** Retry the same document after a failed font load. The input is attached only on success. */
  retryFontLoad() {
    if (this.fontLoadError_ && this.isInDocument()) {
      this.fontLoadError_ = null;
      const element = this.getElementStrict();
      element.removeAttribute('role');
      element.textContent = '';
      this.loadFonts_();
    }
  }

  /** @override */
  disposeInternal() {
    super.disposeInternal();

    dispose(this.keyHandler_);
    dispose(this.document_);
    dispose(this.keyboardShortcutHandler_);
    dispose(this.typingHandler_);
  }

  /**
   * @return {!Document} The edited document.
   */
  getDocument() {
    return this.document_;
  }

  /**
   * @return {boolean} Whether the fonts are loaded and the document is editable.
   */
  isReady() {
    return this.ready_;
  }

  /**
   * Returns the keyboard shortcut handler of the editor. Shortcut events for the
   * identifiers in SHORTCUTS_CONFIGURATION_MAP are dispatched on it.
   * @return {!ShortcutHandler}
   */
  getKeyboardShortcutHandler() {
    return this.keyboardShortcutHandler_ ||
        (this.keyboardShortcutHandler_ = new ShortcutHandler(this.getElementStrict()));
  }

  /**
   * Returns the typing event handler for this component.
   * @return {!TypingHandler}
   * @protected
   */
  getTypingHandler() {
    if (this.document_ == null || !this.document_.isInDocument()) {
      throw new Error(ComponentError.NOT_IN_DOCUMENT);
    }

    return this.typingHandler_ || (this.typingHandler_ = new TypingHandler(this.document_));
  }

  /** @private */
  loadFonts_() {
    FontsManager.getInstance().preloadFonts(env.fonts, this.documentFonts_).then(() => {
      if (!this.isDisposed()) {
        this.initializeDocument_();
      }
    }, (error) => {
      if (!this.isDisposed()) {
        this.fontLoadError_ = error instanceof FontLoadError ? error : null;
        const element = this.getElementStrict();
        element.setAttribute('role', 'alert');
        element.textContent = this.fontLoadError_ ?
            `The document could not open because ${this.fontLoadError_.families.join(', ')} failed to load.` :
            'The document could not open. Reload the page to try again.';
        this.dispatchEvent({type: EditorEventType.FONT_LOAD_ERROR, error});
      }
    });
  }

  /**
   * Adds the document, starts handling input and focuses the editor, which is
   * ready then.
   * @private
   */
  initializeDocument_() {
    this.addChild(this.document_, true);

    // The typing handler renders inside the document content, so its input can be positioned with the caret.
    this.getTypingHandler().render(this.document_.getDocumentContent().getRootElement());

    this.initializeEvents_();

    // Focus editor. The selection scrolls the caret into view; focusing must not
    // scroll the container to the editor element.
    /** @type {!HTMLElement} */ (this.getElementStrict()).focus({preventScroll: true});

    this.ready_ = true;
    this.dispatchEvent(EditorEventType.READY);
  }

  /**
   * Listens to the typing handler and the key handler, and registers the
   * keyboard shortcuts.
   * @private
   */
  initializeEvents_() {
    const typingHandlerElement = /** @type {!HTMLElement} */ (this.getTypingHandler().getElement());

    this.getHandler()
        .listen(typingHandlerElement, 'blur', this.handleTypingHandlerBlur)
        .listen(typingHandlerElement, 'focus', this.handleTypingHandlerFocus)
        .listen(this.keyHandler_, KeyEventType.KEY, this.handleKeyEvent_)
        .listen(this.getTypingHandler(), TypingEventType.INSERT_TEXT, this.handleInsertTextEvent)
        .listen(this.getTypingHandler(), TypingEventType.UPDATE_IME, this.handleUpdateImeEvent);

    this.registerKeyboardShortcut_();
  }

  /**
   * Marks the editor as focused or not.
   * @param {boolean} focused
   * @private
   */
  setFocused_(focused) {
    this.getElementStrict().classList.toggle(FOCUSED_CSS_CLASS, focused);
  }

  /**
   * Marks the editor as not focused when the typing handler's input loses the focus.
   * @param {!BrowserEvent} e Blur event to handle.
   */
  handleTypingHandlerBlur(e) {
    this.setFocused_(false);
    this.tabLeaves_ = false;
  }

  /**
   * Marks the editor as focused when the typing handler's input gets the focus.
   * @param {!BrowserEvent} e Focus event to handle.
   */
  handleTypingHandlerFocus(e) {
    this.setFocused_(true);
  }

  /**
   * Registers editor shortcuts.
   * @private
   */
  registerKeyboardShortcut_() {
    const shortcutsConfiguration = SHORTCUTS_CONFIGURATION_MAP;
    const handler = this.getKeyboardShortcutHandler();

    shortcutsConfiguration.forEach((value, key) => {
      handler.registerShortcut(key, value);
    });

    this.document_.registerKeyboardShortcuts(handler, () => this.getTypingHandler().isImeActive());
    this.document_.getSelection().registerKeyboardShortcuts(handler);
  }

  /**
   * Inserts typed text at the selection.
   * @param {!InsertTextEvent} e The underlying typing event.
   */
  handleInsertTextEvent(e) {
    measurePerformance('Rendering', () =>
        this.document_.getCommandManager().executeCommand(new InsertTextCommand(e.text)));
  }

  /**
   * Replaces the text an IME composition changed. Updates during the
   * composition stay out of the undo history; the text it ends with goes in.
   * @param {!ImeEvent} e
   */
  handleUpdateImeEvent(e) {
    const doc = this.document_;
    const selection = doc.getSelection();
    const commandManager = this.document_.getCommandManager();
    const rangeToReplace = e.rangeToReplace;
    const excludeFromHistory = e.imeEventType !== ImeEventType.END;

    // Select document content to replace
    const replaceStartNode = doc.getNodeAt(rangeToReplace.startNodeIndex);
    const replaceEndNode = doc.getNodeAt(rangeToReplace.endNodeIndex);
    const replaceStartRangeOffset = replaceStartNode.getRangeOffsetForOffset(rangeToReplace.startNodeOffset);
    const replaceEndRangeOffset = replaceEndNode.getRangeOffsetForOffset(rangeToReplace.endNodeOffset);

    if (replaceStartRangeOffset != null && replaceEndRangeOffset != null) {
      const range = new Range(replaceStartRangeOffset, replaceEndRangeOffset);
      if (e.imeEventType === ImeEventType.END && !e.text && range.isCollapsed()) {
        // With no draft left to remove, the caret can still be inside a grapheme formed by the deletion.
        selection.setAndUpdateSelection(range, true);
        return;
      }
      selection.setSelectionRange(range);

      if (!range.isCollapsed()) {
        // The composition's previous text is removed outside the undo history.
        commandManager.executeCommand(e.text ? RemoveCommand.forReplacement() : new RemoveCommand(), false, true);
      }
    } else {
      console.warn('ImeEvent.rangeToReplace is not correct');
    }

    commandManager.executeCommand(new InsertTextCommand(e.content ?? e.text), false, excludeFromHistory);
  }

  /**
   * Focuses the editor element on a primary-button mousedown and prevents
   * native text selection, which the editor draws itself.
   * @param {!BrowserEvent} e Mousedown event.
   * @private
   */
  handleMouseDown_(e) {
    if (e.isMouseActionButton()) {
      /** @type {!HTMLElement} */ (this.getElementStrict()).focus({preventScroll: true});
      e.preventDefault();
    }
  }

  /**
   * Handles focus events on the editor element: hands the focus to the typing
   * handler, which receives the text input.
   * @param {?BrowserEvent} e Focus event to handle.
   */
  handleFocus(e) {
    this.setFocused_(true);

    // The document is added after the fonts are loaded.
    if (!this.document_.isInDocument()) {
      return;
    }

    const typingHandler = this.getTypingHandler();
    if (!typingHandler.isFocused()) {
      typingHandler.focus();
    }
  }

  /**
   * Handles blur events on the editor element.
   * @param {!BrowserEvent} e Blur event to handle.
   * @private
   */
  handleBlur_(e) {
    this.setFocused_(false);
  }

  /**
   * Runs the command for Backspace, Delete, Tab and Enter, and stops the event. After Escape, Tab and Shift+Tab are
   * left to the browser, which moves the keyboard to the next or previous control.
   * @param {!KeyEvent} e The key event.
   * @return {boolean} Whether the editor handled the key.
   * @private
   */
  handleKeyEvent_(e) {
    /** @const {!Document} */
    const doc = this.document_;
    const commandManager = doc.getCommandManager();

    if (e.keyCode === KeyCodes.ESC) {
      this.tabLeaves_ = true;
      return false;
    }
    if (MODIFIER_KEYS.includes(e.keyCode)) {
      return false;
    }
    if (this.tabLeaves_) {
      this.tabLeaves_ = false;
      if (e.keyCode === KeyCodes.TAB) {
        // Shift+Tab from the input would stop at the editor element, which comes before it and hands the focus back:
        // the element leaves the tab order until the browser has moved the focus.
        const element = /** @type {!HTMLElement} */ (this.getElementStrict());
        element.tabIndex = -1;
        setTimeout(() => {
          element.tabIndex = 0;
        });
        return false;
      }
    }

    /** @type {boolean} */
    let isStopPropagation = false;

    switch (e.keyCode) {
      case KeyCodes.BACKSPACE:
        commandManager.executeCommand(new BackspaceCommand());
        isStopPropagation = true;
        break;

      case KeyCodes.DELETE:
        commandManager.executeCommand(new RemoveCommand());
        isStopPropagation = true;
        break;

      case KeyCodes.TAB:
        commandManager.executeCommand(new TabCommand(e.shiftKey));
        isStopPropagation = true;
        break;

      case KeyCodes.ENTER:
        commandManager.executeCommand(new ReturnCommand());
        isStopPropagation = true;
        break;
    }

    if (isStopPropagation) {
      e.stopPropagation();
      e.preventDefault();
    }

    return isStopPropagation;
  }
}
