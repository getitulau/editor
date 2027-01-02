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
import {Document} from './document/document.ts';
import {EditorRenderer} from './editor_renderer.ts';
import {FontLoadError} from './fonts/font_family.ts';
import {FontsManager, documentFontFamilies} from './fonts/fonts_manager.ts';
import {ImeEventType} from './typing/ime_event_type.ts';
import {InsertContentCommand} from './command/insert_content_command.ts';
import {InsertTextCommand} from './command/insert_text_command.ts';
import {KeyCodes} from './events/key_codes.ts';
import {KeyEventType, KeyHandler} from './events/key_handler.ts';
import {PageSettingsCommand} from './command/page_settings_command.ts';
import {PAGE_SETTINGS_CHANGED} from './document/document_settings.ts';
import {Range} from './range/range.ts';
import {RemoveCommand} from './command/remove_command.ts';
import {ReturnCommand} from './command/return_command.ts';
import {SHORTCUTS_CONFIGURATION_MAP} from './shortcuts.ts';
import {ShortcutHandler} from './events/shortcut_handler.ts';
import {TabCommand} from './command/tab_command.ts';
import {TypingEventType} from './typing/typing_event_type.ts';
import {TypingHandler} from './typing/typing_handler.ts';
import {createDom} from './utils/dom.ts';
import {dispose} from './utils/disposable.ts';
import {env} from './env.ts';
import {measurePerformance} from './base.ts';
import {plainTextNodes} from './utils/clipboard_converter.ts';
import {setUnselectable} from './utils/style.ts';
import type {BrowserEvent} from './events/browser_event.ts';
import type {DocumentModel, DocumentSettingsModel} from './typedefs.ts';
import type {KeyEvent} from './events/key_handler.ts';
import type {InsertTextEvent} from './typing/insert_text_event.ts';
import type {ImeEvent} from './typing/ime_event.ts';

/** A modifier key between Escape and Tab leaves the focus change pending. */
const MODIFIER_KEYS: readonly number[] = [
  KeyCodes.SHIFT, KeyCodes.CTRL, KeyCodes.ALT, KeyCodes.META, KeyCodes.MAC_FF_META,
];

const FOCUSED_CSS_CLASS = `${EditorRenderer.CSS_CLASS}--focused`;

/** Events for opening a document and changes to its pages. */
export const EditorEventType = {
  /** The layout, paper size or margins have changed and the text is in place. */
  PAGE_SETTINGS_CHANGED,
  /** The fonts are loaded and the document can be edited. */
  READY: 'ready',
  /** The fonts or the text shaping engine failed to load. The event's error gives the reason. */
  FONT_LOAD_ERROR: 'fontloaderror',
} as const;

export type EditorEventType = typeof EditorEventType[keyof typeof EditorEventType];

/** The root receives keyboard events. The native editing field receives text. */
export class Editor extends Component {
  /** The root is a focusable div. */
  declare getElementStrict: () => HTMLDivElement;

  private keyboardShortcutHandler: ShortcutHandler | null = null;
  private typingHandler: TypingHandler | null = null;
  private readonly keyHandler = new KeyHandler();
  private readonly document: Document;
  private readonly pendingPageChanges = new Set<(accepted: boolean) => void>();
  /** Page changes asked for while an input method holds a draft. They follow its text in the history. */
  private readonly heldPageChanges: Array<() => void> = [];

  /** The saved families can include fonts outside the menu. */
  private readonly documentFonts: string[];
  private ready = false;
  private fontLoadError: FontLoadError | null = null;

  /** Escape lets the next Tab or Shift+Tab leave the editor so the keyboard is never trapped (WCAG 2.1.2). */
  private tabLeaves = false;

  /** Creates an editor for the supplied model or a blank document. */
  constructor(model?: DocumentModel) {
    super();
    this.document = new Document(this.keyHandler, model);
    this.documentFonts = documentFontFamilies(model?.content ?? []);
  }

  /** Creates a focusable root for the editor. */
  override createDom(): void {
    const element = createDom('div', EditorRenderer.CSS_CLASS);
    element.tabIndex = 0;
    this.setElementInternal(element);
  }

  /** Connects keyboard and focus handling and starts loading the fonts. */
  override enterDocument(): void {
    super.enterDocument();

    const element = this.getElementStrict();

    this.keyHandler.attach(element);
    this.getHandler()
        .listen(element, 'mousedown', this.handleMouseDown)
        .listen(element, 'focus', this.handleFocus)
        .listen(element, 'blur', this.handleBlur);

    setUnselectable(element, true, true);

    this.loadFonts();
  }

  /** Returns the failed download, or null when there is no font to retry. */
  getFontLoadError(): FontLoadError | null {
    return this.fontLoadError;
  }

  /** Retries opening the document after a failed font download. */
  retryFontLoad(): void {
    if (this.fontLoadError && this.isInDocument()) {
      this.fontLoadError = null;
      const element = this.getElementStrict();
      element.removeAttribute('role');
      element.removeAttribute('lang');
      element.textContent = '';
      this.loadFonts();
    }
  }

  /** Returns the edited document. */
  getDocument(): Document {
    return this.document;
  }

  /** Copies the complete document for saving. Returns null unless the editor is open and the edit is complete. */
  toModel(): DocumentModel | null {
    const doc = this.document;
    if (!this.ready || this.isDisposed() || this.typingHandler?.hasPendingInput() ||
        doc.getCommandManager().executionInProgress()) {
      return null;
    }

    const content = Array.from({length: doc.getNodeCount()}, (_, index) => doc.getNodeAt(index)!.toModel());
    return {
      title: doc.getDocumentTitle(),
      settings: doc.getDocumentSettings().toModel(),
      // Every top-level leaf is a paragraph. A leaf's return type also includes list items.
      content: content as DocumentModel['content'],
    };
  }

  /**
   * Apply a page change in order with edits. During a composition it waits for the text to be committed or cancelled.
   * Report whether it was accepted once the queue is idle.
   */
  setPageSettings(changes: Partial<DocumentSettingsModel>): Promise<boolean> {
    if (!this.ready || this.isDisposed()) {
      return Promise.resolve(false);
    }
    const manager = this.document.getCommandManager();
    const command = new PageSettingsCommand(changes);
    return new Promise(resolve => {
      this.pendingPageChanges.add(resolve);
      const run = () => {
        manager.executeCommand(command);
        manager.whenIdle(() => {
          this.pendingPageChanges.delete(resolve);
          resolve(command.accepted);
        });
      };
      if (this.typingHandler!.isImeActive()) {
        this.heldPageChanges.push(run);
      } else {
        run();
      }
    });
  }

  /** Reports whether the fonts are loaded and the document can be edited. */
  isReady(): boolean {
    return this.ready;
  }

  /** Returns the handler that dispatches registered keyboard shortcuts. */
  getKeyboardShortcutHandler(): ShortcutHandler {
    return this.keyboardShortcutHandler ||
        (this.keyboardShortcutHandler = new ShortcutHandler(this.getElementStrict()));
  }

  /** Returns the typing handler, creating it only after the document is attached. */
  protected getTypingHandler(): TypingHandler {
    if (!this.document.isInDocument()) {
      throw new Error(ComponentError.NOT_IN_DOCUMENT);
    }

    return this.typingHandler || (this.typingHandler = new TypingHandler(this.document));
  }

  /** Releases the document and its input and shortcut handlers. */
  protected override disposeInternal(): void {
    for (const resolve of this.pendingPageChanges) {
      resolve(false);
    }
    this.pendingPageChanges.clear();
    this.heldPageChanges.length = 0;
    super.disposeInternal();

    dispose(this.keyHandler);
    dispose(this.document);
    dispose(this.keyboardShortcutHandler);
    dispose(this.typingHandler);
  }

  /** Opens the document when its fonts are ready or reports why it could not open. */
  private loadFonts(): void {
    FontsManager.getInstance().preloadFonts(env.fonts, this.documentFonts).then(() => {
      if (!this.isDisposed()) {
        this.initializeDocument();
      }
    }, (error) => {
      if (!this.isDisposed()) {
        this.fontLoadError = error instanceof FontLoadError ? error : null;
        const element = this.getElementStrict();
        element.setAttribute('role', 'alert');
        element.lang = 'en';
        element.textContent = this.fontLoadError ?
            `The document could not open because ${this.fontLoadError.families.join(', ')} failed to load.` :
            'The document could not open. Reload the page to try again.';
        this.dispatchEvent({type: EditorEventType.FONT_LOAD_ERROR, error});
      }
    });
  }

  /** Attaches the document and its input, then announces that editing can begin. */
  private initializeDocument(): void {
    this.addChild(this.document, true);

    // The typing handler renders inside the document content, so its input can be positioned with the caret.
    this.getTypingHandler().render(this.document.getDocumentContent().getRootElement());

    this.initializeEvents();

    // The selection already scrolls the caret into view. Focusing the root must leave the view in place.
    // A root focused while the fonts loaded gives the focus up first. Only a new focus reaches the input.
    const element = this.getElementStrict();
    element.blur();
    element.focus({preventScroll: true});

    this.ready = true;
    this.dispatchEvent(EditorEventType.READY);
  }

  /** Connects the keyboard, typing and composition events to the editor. */
  private initializeEvents(): void {
    const typingHandler = this.getTypingHandler();
    const typingHandlerElement = typingHandler.getElement()!;

    this.getHandler()
        .listen(typingHandlerElement, 'blur', this.handleTypingHandlerBlur)
        .listen(typingHandlerElement, 'focus', this.handleTypingHandlerFocus)
        .listen(this.keyHandler, KeyEventType.KEY, this.handleKeyEvent)
        .listen(typingHandler, TypingEventType.INSERT_TEXT, this.handleInsertTextEvent)
        .listen(typingHandler, TypingEventType.UPDATE_IME, this.handleUpdateImeEvent)
        .listen(typingHandler, TypingEventType.UPDATE_IME, this.runHeldPageChanges);

    this.registerKeyboardShortcuts();
  }

  /** Updates the focus indicator on the editor root. */
  private setFocused(focused: boolean): void {
    this.getElementStrict().classList.toggle(FOCUSED_CSS_CLASS, focused);
  }

  /** Registers shortcuts for the document and its selection. */
  private registerKeyboardShortcuts(): void {
    const shortcutsConfiguration = SHORTCUTS_CONFIGURATION_MAP;
    const handler = this.getKeyboardShortcutHandler();

    shortcutsConfiguration.forEach((value, key) => {
      handler.registerShortcut(key, value);
    });

    this.document.registerKeyboardShortcuts(handler, () => this.getTypingHandler().isImeActive());
    this.document.getSelection().registerKeyboardShortcuts(handler);
  }

  /** Clears the focus indicator and any pending Tab escape when the input loses focus. */
  private handleTypingHandlerBlur(): void {
    this.setFocused(false);
    this.tabLeaves = false;
  }

  /** Marks the editor as focused when its input receives focus. */
  private handleTypingHandlerFocus(): void {
    this.setFocused(true);
  }

  /** Inserts typed text at the selection. */
  private handleInsertTextEvent(e: InsertTextEvent): void {
    measurePerformance('Rendering', () =>
        this.document.getCommandManager().executeCommand(new InsertTextCommand(e.text)));
  }

  /** Replaces the composition draft. Only the committed text enters the undo history. */
  private handleUpdateImeEvent(e: ImeEvent): void {
    const doc = this.document;
    const selection = doc.getSelection();
    const commandManager = doc.getCommandManager();
    const rangeToReplace = e.rangeToReplace;
    const ended = e.imeEventType === ImeEventType.END;

    const replaceStartNode = doc.getNodeAt(rangeToReplace.startNodeIndex)!;
    const replaceEndNode = doc.getNodeAt(rangeToReplace.endNodeIndex)!;
    const replaceStartRangeOffset = replaceStartNode.getRangeOffsetForOffset(rangeToReplace.startNodeOffset);
    const replaceEndRangeOffset = replaceEndNode.getRangeOffsetForOffset(rangeToReplace.endNodeOffset);

    if (replaceStartRangeOffset != null && replaceEndRangeOffset != null) {
      const range = new Range(replaceStartRangeOffset, replaceEndRangeOffset);
      if (ended && !e.text && range.isCollapsed()) {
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

    // Once the draft is removed, the caret can lose the styles chosen there or keep the draft's underline.
    const command = ended && /[\r\n]/.test(e.text) ?
        new InsertContentCommand(plainTextNodes(e.text, selection, e.content?.getDefaultStyles())) :
        InsertTextCommand.forComposition(e.content ?? e.text);
    commandManager.executeCommand(command, false, !ended);
  }

  /** Runs the page changes that waited, in order, once the composition has ended. */
  private runHeldPageChanges(e: ImeEvent): void {
    if (e.imeEventType === ImeEventType.END) {
      for (const run of this.heldPageChanges.splice(0)) {
        run();
      }
    }
  }

  /** Passes focus from the root to the typing input once the document is attached. */
  private handleFocus(): void {
    this.setFocused(true);

    if (!this.document.isInDocument()) {
      return;
    }

    const typingHandler = this.getTypingHandler();
    if (!typingHandler.isFocused()) {
      typingHandler.focus();
    }
  }

  /** Focuses the editor on a primary press and prevents native text selection. */
  private handleMouseDown(e: BrowserEvent): void {
    if (e.isMouseActionButton()) {
      this.getElementStrict().focus({preventScroll: true});
      e.preventDefault();
    }
  }

  /** Clears the focus indicator when the root loses focus. */
  private handleBlur(): void {
    this.setFocused(false);
  }

  /**
   * Handles Backspace, Delete, Tab and Enter. After Escape, Tab and Shift+Tab pass to the browser.
   * Returns whether the editor handled the key.
   */
  private handleKeyEvent(e: KeyEvent): boolean {
    const doc = this.document;
    const commandManager = doc.getCommandManager();

    if (e.keyCode === KeyCodes.ESC) {
      this.tabLeaves = true;
      return false;
    }
    if (MODIFIER_KEYS.includes(e.keyCode)) {
      return false;
    }
    if (this.tabLeaves) {
      this.tabLeaves = false;
      if (e.keyCode === KeyCodes.TAB) {
        // Skip the editor root for this key. Otherwise Shift+Tab focuses it and sends focus back to the input.
        const element = this.getElementStrict();
        element.tabIndex = -1;
        setTimeout(() => {
          element.tabIndex = 0;
        });
        return false;
      }
    }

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
