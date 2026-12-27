// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The bridge between the editor and a React interface around it. A session renders the editor
 * into an element, keeps snapshots of the selection's formatting and of the document that components subscribe
 * to, and turns interface actions into editor commands.
 *
 * Create one per document with `new EditorSession(model)`, `mount()` it into an element inside the scroll
 * container, read its snapshots with the hooks in hooks.ts, and `dispose()` it when the document goes away.
 */
import {
  DirectionCommand,
  DocumentType,
  Editor,
  EditorEventType,
  FontDetails,
  FontLoadError,
  FontStylesCommand,
  Identifiers,
  IndentCommand,
  JustifyCommand,
  List,
  ListCommand,
  NodeStyle,
  OutdentCommand,
  PaginatedDocumentContent,
  Range,
  RuntimeTextStylesConfigurationEventType,
  SubscriptCommand,
  SuperscriptCommand,
  TextStyle,
  TextStyleCommand,
  env,
  listen,
  setFocusToEditor,
  unlisten,
} from '../index.ts';
import type {Command, Component, DocumentModel, Node as ContentNode, ParagraphDirection} from '../index.ts';
import {CommandManager} from '../command/command_manager.ts';
import {countWords} from '../content/word_boundaries.ts';
import type {Event} from '../events/event.ts';
import {resolvePaperSizeName} from '../document/paper_size.ts';
import {hasFontFamily} from '../fonts/font_family.ts';
import {toHex} from '../utils/color.ts';
import {getFontFamilies} from './fonts.ts';
import type {FontFamily} from './fonts.ts';

/** A toggle the selection can have in part: null when it mixes both states. */
export type Mixed = boolean | null;

export type Alignment = 'left' | 'center' | 'right' | 'justify';

/** The formatting of the selection, as controls show it. */
export interface Format {
  /** The fonts are loaded and the document can be edited. */
  readonly ready: boolean;
  /** Font loading failed and the document could not open. */
  readonly loadFailed: boolean;
  /** The selection is a caret rather than a range of text. */
  readonly collapsed: boolean;
  /** Changes on every update from the editor, even if the formatting stays the same. */
  readonly version: number;
  /** The top-level node that holds the start of the selection, or -1. */
  readonly currentNode: number;
  readonly fontFamily: string | null;
  /** A CSS weight such as 400 or 700, or null when the selection mixes several. */
  readonly fontWeight: number | null;
  /** In points. */
  readonly fontSize: string | null;
  readonly bold: Mixed;
  readonly italic: Mixed;
  readonly underline: boolean;
  readonly strikethrough: boolean;
  readonly subscript: boolean;
  readonly superscript: boolean;
  /** Lowercase hex, or null. */
  readonly color: string | null;
  /** Lowercase hex, or null for no highlight. */
  readonly highlight: string | null;
  readonly align: Alignment | null;
  /** The paragraph direction, or null when the selection includes both directions. */
  readonly direction: ParagraphDirection | null;
  readonly list: Mixed;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** The page of the caret, from 1; null without pages. */
  readonly page: number | null;
  /** Null without pages. */
  readonly pageCount: number | null;
}

/** A paragraph or a list in reading order. A list contains item text and nested lists. */
export type ReadingBlock = {text: string, direction: ParagraphDirection} | ReadingBlock[];

/** A top-level node of the document. */
export interface OutlineItem {
  readonly index: number;
  readonly kind: 'paragraph' | 'list';
  /** The node's text, with white space collapsed. */
  readonly text: string;
}

/** The document's top-level nodes, and its counts. */
export interface Outline {
  readonly items: readonly OutlineItem[];
  /** Words and numbers in the document text. */
  readonly words: number;
  /** Graphemes including spaces, excluding the breaks between paragraphs and list items. */
  readonly characters: number;
}

interface ParagraphSummary {
  readonly text: string;
  readonly words: number;
  readonly characters: number;
}

/** Page margins, in inches. */
export interface Margins {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** Facts about the document that the interface shows around it. */
export interface DocumentInfo {
  readonly title: string;
  readonly pageless: boolean;
  /** The page size, in inches. */
  readonly pageWidth: number;
  readonly pageHeight: number;
  /** The name of the paper size, such as 'Letter'. */
  readonly paperName: string;
  readonly margins: Margins;
}

/** Where the caret is, to put it back after the document is laid out again. */
interface CaretPosition {
  readonly node: number;
  readonly offset: number;
}

const INITIAL_FORMAT: Format = {
  ready: false,
  loadFailed: false,
  collapsed: true,
  version: 0,
  currentNode: -1,
  fontFamily: null,
  fontWeight: null,
  fontSize: null,
  bold: null,
  italic: null,
  underline: false,
  strikethrough: false,
  subscript: false,
  superscript: false,
  color: null,
  highlight: null,
  align: null,
  direction: null,
  list: false,
  canUndo: false,
  canRedo: false,
  page: null,
  pageCount: null,
};

const EMPTY_OUTLINE: Outline = {items: [], words: 0, characters: 0};

/** The smallest and the largest font sizes the editor accepts, in points. */
export const MIN_FONT_SIZE = 6;
export const MAX_FONT_SIZE = 300;

/** How long the outline waits after a change before it updates, in milliseconds. */
const OUTLINE_DELAY = 250;

export class EditorSession {
  private editor: Editor;
  private readonly listeners = new Set<() => void>();
  private format: Format = INITIAL_FORMAT;
  private outline: Outline = EMPTY_OUTLINE;
  /** Keyed by the original text so changes in spacing still affect the character count. */
  private summaries = new Map<string, ParagraphSummary>();
  private fontFamilies: readonly FontFamily[] = [];
  private info: DocumentInfo;
  private outlineTimer = 0;
  private focusFrame = 0;
  private mountElement: HTMLElement | null = null;
  /** The listeners on the styles configuration, which outlives the editor. */
  private readonly styleListeners: {type: string, listener: () => void}[] = [];
  private caretToRestore: CaretPosition | null = null;

  constructor(model: DocumentModel) {
    this.editor = new Editor(model);
    this.info = this.readInfo();
  }

  /** Renders the editor into the element. Later calls do nothing. */
  mount(element: HTMLElement): void {
    if (this.mountElement) {
      return;
    }
    this.mountElement = element;
    this.start();
  }

  /** Removes the editor and stops every timer. The session can't be used afterwards. */
  dispose(): void {
    clearTimeout(this.outlineTimer);
    cancelAnimationFrame(this.focusFrame);
    this.listeners.clear();
    const configuration = this.editor.getDocument().getRuntimeTextStylesConfiguration();
    for (const {type, listener} of this.styleListeners) {
      unlisten(configuration, type, listener);
    }
    this.styleListeners.length = 0;
    this.editor.dispose();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getFormat = (): Format => this.format;

  readonly getOutline = (): Outline => this.outline;

  readonly getInfo = (): DocumentInfo => this.info;

  /** Reads the live text on demand. The outline collapses spaces and can lag behind an edit. */
  readingText(): ReadingBlock[] {
    const doc = this.editor.getDocument();
    return Array.from({length: doc.getNodeCount()}, (_, index) => readingBlock(doc.getNodeAt(index)!));
  }

  /** The families and weights offered in this session, including changes made while the menu is open. */
  readonly getFontFamilies = (): readonly FontFamily[] => this.fontFamilies;

  /**
   * Replaces the open menu and the list for new sessions on this page. Register any new families first.
   * If a family is unavailable, both lists stay unchanged and a FontLoadError names the missing families.
   */
  setFontFamilies(configuration: Record<string, string[]>): void {
    const missing = Object.keys(configuration).filter((name) => !hasFontFamily(name));
    if (missing.length) {
      throw new FontLoadError(missing);
    }
    this.fontFamilies = getFontFamilies(configuration);
    env.fonts.Custom = configuration;
    this.notify();
  }

  /**
   * Sets the document on pages or on one continuous sheet. The editor starts again on the same content, with the
   * caret where it was. The undo history starts over.
   */
  setLayout(pageless: boolean): void {
    if (this.info.pageless !== pageless) {
      this.relayOut(pageless, this.info.paperName);
    }
  }

  /**
   * Sets the pages on another paper size, by name (see PaperSize); a name not there gives Letter. The editor starts
   * again on the same content, with the caret where it was. The undo history starts over.
   */
  setPaperSize(paperName: string): void {
    const name = resolvePaperSizeName(paperName);
    if (this.info.paperName !== name) {
      this.relayOut(this.info.pageless, name);
    }
  }

  /**
   * Gives the keyboard back to the document on the next frame, once an open popover has closed and stopped
   * holding the focus.
   */
  focus(): void {
    cancelAnimationFrame(this.focusFrame);
    this.focusFrame = requestAnimationFrame(() => {
      const element = this.editor.getElement();
      if (element && !element.contains(document.activeElement)) {
        setFocusToEditor();
      }
    });
  }

  toggleBold(): void {
    this.applyFont(new FontDetails(undefined, undefined, undefined, this.format.bold === true ? '400' : '700'));
  }

  toggleItalic(): void {
    this.applyFont(new FontDetails(undefined, undefined, this.format.italic === true ? 'normal' : 'italic'));
  }

  setFontFamily(family: string): void {
    this.applyFont(new FontDetails(family));
  }

  /** @param weight A CSS weight such as 400 or 700. Italic text stays italic. */
  setFontWeight(weight: number): void {
    this.applyFont(new FontDetails(undefined, undefined, undefined, String(weight)));
  }

  /** @param size In points. It's clamped to the sizes the editor accepts. */
  setFontSize(size: number): void {
    if (!Number.isFinite(size) || size <= 0) {
      return;
    }
    const clamped = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(size * 1000) / 1000));
    this.applyFont(new FontDetails(undefined, clamped));
  }

  toggleUnderline(): void {
    this.execute(new TextStyleCommand(TextStyle.UNDERLINE, this.format.underline ? null : {}));
  }

  toggleStrikethrough(): void {
    this.execute(new TextStyleCommand(TextStyle.STRIKETHROUGH, this.format.strikethrough ? null : {}));
  }

  toggleSubscript(): void {
    this.execute(new SubscriptCommand(this.format.subscript));
  }

  toggleSuperscript(): void {
    this.execute(new SuperscriptCommand(this.format.superscript));
  }

  setColor(color: string): void {
    this.execute(new TextStyleCommand(TextStyle.COLOR, {'color': color}));
  }

  /** @param color The highlight color, or null to remove the highlight. */
  setHighlight(color: string | null): void {
    this.execute(new TextStyleCommand(TextStyle.BACKGROUND_COLOR, color ? {'color': color} : null));
  }

  /** Aligns the selected paragraphs and list items without changing reading direction. */
  setAlignment(alignment: Alignment): void {
    this.execute(new JustifyCommand(alignment));
  }

  /** Sets reading direction on the paragraphs and list items touched by the selection. */
  setDirection(direction: ParagraphDirection): void {
    this.execute(new DirectionCommand(direction));
  }

  toggleList(): void {
    this.execute(new ListCommand());
  }

  indent(): void {
    this.execute(new IndentCommand());
  }

  outdent(): void {
    this.execute(new OutdentCommand());
  }

  undo(): void {
    if (this.format.ready) {
      this.editor.getDocument().getCommandManager().undo();
      this.focus();
    }
  }

  redo(): void {
    if (this.format.ready) {
      this.editor.getDocument().getCommandManager().redo();
      this.focus();
    }
  }

  /** Puts the caret at the start of a page's text, from 0, and scrolls it into view. */
  goToPage(page: number): void {
    const content = this.editor.getDocument().getDocumentContent();
    const start = this.format.ready && content instanceof PaginatedDocumentContent ? content.getPageStart(page) : null;
    const offset = start?.node.getRangeOffsetForOffset(start.offset);
    if (offset) {
      this.editor.getDocument().getSelection().setAndUpdateSelection(new Range(offset, offset), true);
    }
    this.focus();
  }

  /** @return The failed font load, or null if there is no family to retry. */
  getFontLoadError() {
    return this.editor.getFontLoadError();
  }

  /** Retry opening after a font failed to load. */
  retryFontLoad(): void {
    if (this.getFontLoadError()) {
      this.format = INITIAL_FORMAT;
      this.editor.retryFontLoad();
      this.notify();
    }
  }

  /** Starts the editor again on the same content, with other settings. */
  private relayOut(pageless: boolean, paperName: string): void {
    if (!this.format.ready || !this.mountElement) {
      return;
    }
    const document = this.editor.getDocument();
    const content = [];
    for (let i = 0; i < document.getNodeCount(); i++) {
      content.push(document.getNodeAt(i)?.toModel(false));
    }
    const model: DocumentModel = {
      title: document.getDocumentTitle(),
      settings: {
        type: pageless ? DocumentType.PAGELESS : DocumentType.PAGES,
        paperSize: paperName,
        margins: document.getDocumentSettings().getMargins(),
      },
      // A top-level leaf is always a paragraph. The return type of toModel() also includes list items.
      content: content as DocumentModel['content'],
    };

    this.caretToRestore = this.readCaret();
    this.editor.dispose();
    this.editor = new Editor(model);
    this.info = this.readInfo();
    this.format = INITIAL_FORMAT;
    this.notify();
    this.start();
  }

  private applyFont(details: FontDetails): void {
    this.execute(new FontStylesCommand(details));
  }

  private execute(command: Command): void {
    if (!this.format.ready) {
      return;
    }
    this.editor.getDocument().getCommandManager().executeCommand(command);
    this.focus();
  }

  /** Mounts the editor and reports whether the document opens. */
  private start(): void {
    listen(this.editor, EditorEventType.READY, () => this.handleReady());
    listen(this.editor, EditorEventType.FONT_LOAD_ERROR, (event: Event & {error: unknown}) => {
      this.format = {...INITIAL_FORMAT, loadFailed: true};
      this.notify();
      console.error(event.error);
    });
    this.editor.render(this.mountElement);
  }

  /** Connects the document to the session and restores the caret after a layout change. */
  private handleReady(): void {
    // Changing the layout replaces the editor. The menu and the listeners on the shared styles
    // configuration belong to the session and survive that change.
    if (this.styleListeners.length === 0) {
      this.fontFamilies = getFontFamilies();
      const configuration = this.editor.getDocument().getRuntimeTextStylesConfiguration();
      for (const type of Object.values(RuntimeTextStylesConfigurationEventType)) {
        const selectionMoved = type === RuntimeTextStylesConfigurationEventType.SELECTION_CHANGE;
        const listener = () => this.update(selectionMoved);
        listen(configuration, type, listener);
        this.styleListeners.push({type, listener});
      }
    }
    const history = this.editor.getDocument().getCommandManager();
    listen(history, CommandManager.HISTORY_CHANGE, () => {
      this.format = {
        ...this.format,
        version: this.format.version + 1,
        canUndo: history.undoStack().length > 0,
        canRedo: history.redoStack().length > 0,
      };
      this.notify();
    });
    this.registerShortcuts();
    if (this.caretToRestore) {
      this.restoreCaret(this.caretToRestore);
      this.caretToRestore = null;
    }
    this.update(true);
    this.updateOutline();
  }

  private readInfo(): DocumentInfo {
    const document = this.editor.getDocument();
    const settings = document.getDocumentSettings();
    return {
      title: document.getDocumentTitle() || 'Untitled document',
      pageless: settings.getDocumentType() === DocumentType.PAGELESS,
      pageWidth: settings.getPageWidthInch(),
      pageHeight: settings.getPageHeightInch(),
      paperName: settings.getPaperSizeName(),
      margins: settings.getMargins(),
    };
  }

  private readCaret(): CaretPosition | null {
    const document = this.editor.getDocument();
    const offset = document.getSelection().getSelectionRange()?.getEndRangeOffset();
    const info = offset?.getNodeOffsetInfo();
    if (!info) {
      return null;
    }
    return {node: document.indexOfNode(info.getRootNode()), offset: info.getRootNodeOffset()};
  }

  private restoreCaret({node, offset}: CaretPosition): void {
    const document = this.editor.getDocument();
    const rangeOffset = document.getNodeAt(node)?.getRangeOffsetForOffset(offset);
    if (rangeOffset) {
      document.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset), true);
    }
  }

  /** The editor fires these shortcuts and leaves the change to the interface. */
  private registerShortcuts(): void {
    const handler = this.editor.getKeyboardShortcutHandler();
    const on = (identifier: string, action: () => void) => {
      listen(handler, handler.getEventType(identifier), action);
    };
    on(Identifiers.BOLD, () => this.toggleBold());
    on(Identifiers.ITALIC, () => this.toggleItalic());
    on(Identifiers.UNDERLINE, () => this.toggleUnderline());
    on(Identifiers.STRIKETHROUGH, () => this.toggleStrikethrough());
    on(Identifiers.SUPERSCRIPT, () => this.toggleSuperscript());
    on(Identifiers.SUBSCRIPT, () => this.toggleSubscript());
    on(Identifiers.INCREASE_INDENT, () => this.indent());
    on(Identifiers.DECREASE_INDENT, () => this.outdent());
  }

  private update(selectionMoved: boolean): void {
    const next = this.readFormat();
    if (!sameFormat(this.format, next)) {
      this.format = next;
      this.notify();
    }
    if (selectionMoved) {
      // Typing moves the selection too, so this also catches edits.
      clearTimeout(this.outlineTimer);
      this.outlineTimer = window.setTimeout(() => this.updateOutline(), OUTLINE_DELAY);
    }
  }

  /** Reads the selection, page and history state for the formatting controls. */
  private readFormat(): Format {
    const document = this.editor.getDocument();
    const configuration = document.getRuntimeTextStylesConfiguration();
    const selection = document.getSelection();
    const range = selection.getSelectionRange();
    const font = configuration.getFontStyleConfiguration();
    const textStyle = (style: TextStyle) => configuration.getTextStyleConfiguration(style);
    const colorOf = (style: TextStyle): string | null => {
      const value: {color?: string} | null = textStyle(style);
      return toHex(value?.color ?? null);
    };

    // A weight of 0 and a null style mean the selection mixes several.
    const weight = Number(font?.fontWeight ?? 0);
    const style = font?.fontStyle ?? null;
    const alignment = configuration.getNodeStyleConfiguration(NodeStyle.TEXT_ALIGN);

    let list: Mixed = false;
    let first = true;
    selection.forEachNodeInSelection((node: unknown) => {
      const isList = node instanceof List;
      list = first ? isList : list === isList ? list : null;
      first = false;
    });

    return {
      ready: true,
      loadFailed: false,
      collapsed: range ? range.isCollapsed() : true,
      version: this.format.version + 1,
      currentNode: this.currentNodeIndex(),
      fontFamily: font?.fontName ?? null,
      fontWeight: weight > 0 ? weight : null,
      fontSize: font?.fontSize != null ? String(font.fontSize) : null,
      bold: weight > 0 ? weight >= 700 : null,
      italic: style == null ? null : style === 'italic',
      underline: textStyle(TextStyle.UNDERLINE) !== null,
      strikethrough: textStyle(TextStyle.STRIKETHROUGH) !== null,
      subscript: textStyle(TextStyle.SUBSCRIPT) !== null,
      superscript: textStyle(TextStyle.SUPERSCRIPT) !== null,
      color: colorOf(TextStyle.COLOR),
      highlight: colorOf(TextStyle.BACKGROUND_COLOR),
      align: isAlignment(alignment) ? alignment : null,
      direction: configuration.getNodeStyleConfiguration(NodeStyle.DIRECTION) ?? null,
      list,
      canUndo: this.format.canUndo,
      canRedo: this.format.canRedo,
      ...this.readPages(),
    };
  }

  /** The page of the caret and the number of pages, for a document on pages. */
  private readPages(): {page: number | null, pageCount: number | null} {
    const document = this.editor.getDocument();
    const content = document.getDocumentContent();
    if (!(content instanceof PaginatedDocumentContent)) {
      return {page: null, pageCount: null};
    }
    const line = document.getSelection().getSelectionRange()?.getEndRangeOffset()?.getNodeOffsetInfo().getLine();
    const page = line ? content.getPageOfLine(line) : -1;
    return {page: page >= 0 ? page + 1 : null, pageCount: content.getPageCount()};
  }

  private currentNodeIndex(): number {
    const document = this.editor.getDocument();
    let node: Component | null = document.getSelection().getSelectionRange()?.getStartRangeOffset()?.getNode() ?? null;
    while (node) {
      const index = document.indexOfNode(node as ContentNode);
      if (index >= 0) {
        return index;
      }
      node = node.getParent();
    }
    return -1;
  }

  private updateOutline(): void {
    const document = this.editor.getDocument();
    const items: OutlineItem[] = [];
    let words = 0;
    let characters = 0;

    // Reuse counts across edits and repeated paragraphs. Keep only text still in the document.
    const summaries = new Map<string, ParagraphSummary>();
    const textOf = (node: ContentNode): string => {
      if (node instanceof List) {
        const parts: string[] = [];
        for (let i = 0; i < node.getChildCount(); i++) {
          const child = node.getChildNodeAt(i);
          const text = child ? textOf(child) : '';
          if (text) {
            parts.push(text);
          }
        }
        return parts.join(' · ');
      }

      const content = node.getContent();
      const text = content.getText();
      const summary = summaries.get(text) ?? this.summaries.get(text) ?? {
        text: text.replace(/[\s\u200b]+/g, ' ').trim(),
        words: countWords(text),
        characters: content.getGraphemeCount(),
      };
      summaries.set(text, summary);
      words += summary.words;
      characters += summary.characters;
      return summary.text;
    };

    for (let index = 0; index < document.getNodeCount(); index++) {
      const node = document.getNodeAt(index);
      if (!node) {
        continue;
      }
      items.push({index, kind: node instanceof List ? 'list' : 'paragraph', text: textOf(node)});
    }
    this.summaries = summaries;
    const outline = {items, words, characters};
    if (!sameOutline(this.outline, outline)) {
      this.outline = outline;
      this.notify();
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/** Preserves text, direction and nesting without copying the visual formatting. */
function readingBlock(node: ContentNode): ReadingBlock {
  if (node instanceof List) {
    return Array.from({length: node.getChildCount()}, (_, index) => readingBlock(node.getChildNodeAt(index)!));
  }
  const content = node.getContent();
  return {text: content.getText(), direction: content.getDirection()};
}

function isAlignment(value: unknown): value is Alignment {
  return value === 'left' || value === 'center' || value === 'right' || value === 'justify';
}

function sameFormat(a: Format, b: Format): boolean {
  return (Object.keys(a) as Array<keyof Format>).every((key) => a[key] === b[key]);
}

function sameOutline(a: Outline, b: Outline): boolean {
  return a.words === b.words && a.characters === b.characters && a.items.length === b.items.length &&
      a.items.every((item, i) => item.kind === b.items[i].kind && item.text === b.items[i].text);
}
