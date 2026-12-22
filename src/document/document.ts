// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The edited document owns the layout, nodes, selection and undo history.
 * Use Editor#getDocument() to read and edit it once the editor is ready.
 */
import {CommandManager} from '../command/command_manager.ts';
import {Content} from '../content/content.ts';
import {DocumentSettings, setActiveDocumentSettings} from './document_settings.ts';
import {DocumentType} from './document_type.ts';
import {Identifiers} from '../shortcuts.ts';
import {LeafNode} from '../content/leaf_node.ts';
import {ListItem} from '../content/list_item.ts';
import {List} from '../content/list.ts';
import {NodeType} from '../content/node_type.ts';
import {PagelessDocumentContent} from './pageless_document_content.ts';
import {PaginatedDocumentContent} from './paginated_document_content.ts';
import {Paragraph} from '../content/paragraph.ts';
import {Range} from '../range/range.ts';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.ts';
import {Selection} from '../selection/selection.ts';
import {unsafeClone} from '../utils/object.ts';
import {assert} from '../utils/asserts.ts';
import {dispose} from '../utils/disposable.ts';
import {Component} from '../ui/component.ts';
import {listen} from '../events/events.ts';
import {createElement} from '../utils/dom.ts';
import type {BranchNodeModel, DocumentModel, LeafNodeModel} from '../typedefs.ts';
import type {KeyHandler} from '../events/key_handler.ts';
import type {ShortcutHandler} from '../events/shortcut_handler.ts';
import type {DocumentContentBase} from './document_content_base.ts';
import type {Node} from '../content/node.ts';

export class Document extends Component {
  static readonly CSS_CLASS = 'itulau-document';

  private readonly keyHandler: KeyHandler;
  private documentTitle: string;
  private readonly documentSettings: DocumentSettings;
  private readonly documentContent: DocumentContentBase;
  private initialContent?: DocumentModel['content'];
  private readonly runtimeTextStylesConfiguration: RuntimeTextStylesConfiguration;
  private readonly commandManager: CommandManager;

  /** Created when the document enters the page, before the first node is laid out. */
  private selection!: Selection;

  /** Sets up the layout and history. The nodes are built when the document enters the page. */
  constructor(keyHandler: KeyHandler, model?: DocumentModel) {
    super();
    this.keyHandler = keyHandler;
    this.documentTitle = model != null ? model.title : 'My book';
    this.documentSettings = new DocumentSettings(model?.settings);
    this.documentContent = this.documentSettings.getDocumentType() === DocumentType.PAGELESS ?
        new PagelessDocumentContent(this.documentSettings) :
        new PaginatedDocumentContent(this.documentSettings);
    this.initialContent = model?.content;
    this.runtimeTextStylesConfiguration = RuntimeTextStylesConfiguration.getInstance();
    this.commandManager = new CommandManager(this);
  }

  /** Renders the layout inside the document element. */
  override createDom(): void {
    const element = createElement('div');
    this.setElementInternal(element);
    element.classList.add(Document.CSS_CLASS);
    this.documentContent.render(element);
  }

  /** Builds the document and places the caret at its start. An empty document gets one paragraph. */
  override enterDocument(): void {
    super.enterDocument();
    const runtimeTextStyles = this.runtimeTextStylesConfiguration;
    this.selection = new Selection(this.keyHandler, this);
    runtimeTextStyles.initialize(this);
    setActiveDocumentSettings(this.documentSettings);

    if (this.initialContent?.length) {
      this.initialContent.forEach(model => this.appendNode(this.nodeFromModel(model)));
      this.initialContent = undefined;
    } else {
      const defaultStyles = runtimeTextStyles.getTextStyleConfigurationMap(true);
      this.appendNode(new Paragraph(new Content('', {}, null, defaultStyles)));
    }

    const start = this.getNodeAt(0)!.getRangeOffsetForOffset(0)!;
    this.selection.setAndUpdateSelection(new Range(start, start));
  }

  /** Returns the active styles for typing and formatting. */
  getRuntimeTextStylesConfiguration(): RuntimeTextStylesConfiguration {
    return this.runtimeTextStylesConfiguration;
  }

  /** Returns the layout that holds the top-level nodes. */
  getDocumentContent(): DocumentContentBase {
    return this.documentContent;
  }

  /** Returns the selection once the document has entered the page. */
  getSelection(): Selection {
    return this.selection;
  }

  /** Returns the manager that runs edits and keeps their history. */
  getCommandManager(): CommandManager {
    return this.commandManager;
  }

  /** Handles undo and redo shortcuts outside input method composition. */
  registerKeyboardShortcuts(handler: ShortcutHandler, isImeActive: () => boolean): void {
    const undoEventType = handler.getEventType(Identifiers.UNDO);
    const redoEventType = handler.getEventType(Identifiers.REDO);

    listen(handler, undoEventType, () => {
      if (!isImeActive()) {
        this.commandManager.undo();
      }
    });
    listen(handler, redoEventType, () => {
      if (!isImeActive()) {
        this.commandManager.redo();
      }
    });
  }

  /**
   * Joins adjacent nodes at their boundary. The first item of a lower list joins the text above it.
   * Two lists also combine their remaining items. Returns whether the merge succeeded.
   */
  mergeNodes(topNode: Node, bottomNode: Node): boolean {
    switch (topNode.getNodeType()) {
      case NodeType.PARAGRAPH:
        if (bottomNode instanceof LeafNode) {
          if (bottomNode.hasContent()) {
            topNode.appendText(bottomNode.getContent());
          }
          this.removeNode(bottomNode);
          return true;
        } else if (bottomNode instanceof List) {
          const firstLineContent = bottomNode.shiftLine()?.getContent();
          if (firstLineContent != null) {
            topNode.appendText(firstLineContent);
          }

          List.removeParentEmptyList(bottomNode);
          return true;
        }
        break;

      case NodeType.LIST:
        if (bottomNode instanceof LeafNode) {
          if (bottomNode.hasContent()) {
            topNode.appendText(bottomNode.getContent());
          }
          this.removeNode(bottomNode);
          return true;
        } else if (bottomNode instanceof List) {
          const firstLineContent = bottomNode.shiftLine()?.getContent();
          if (firstLineContent != null) {
            topNode.appendText(firstLineContent);

            if (bottomNode.isInDocument()) {
              (topNode as List).merge(bottomNode);
              this.removeNode(bottomNode);
            }
            return true;
          }
        }
        break;
    }
    return false;
  }

  /** Adds a top-level node at the end of the document. */
  appendNode(node: Node): void {
    this.documentContent.addNode(node);
  }

  /** Replaces an attached node with a detached one at the same index. */
  replaceNode(nodeInDocument: Node, nodeToReplace: Node): void {
    assert(nodeInDocument.isInDocument(), 'Origin node should be in the document.');
    assert(!nodeToReplace.isInDocument(), 'Node to replace should not be in the document.');

    const index = this.indexOfNode(nodeInDocument);
    this.removeNode(nodeInDocument);
    this.insertNodeAt(nodeToReplace, index);
  }

  /** Inserts a top-level node at a zero-based index, including the end. */
  insertNodeAt(node: Node, index: number): void {
    this.documentContent.addNodeAt(node, index);
  }

  /** Returns a top-level node's index, or -1 if it is outside the document. */
  indexOfNode(node: Node): number {
    return this.documentContent.indexOfNode(node);
  }

  /** Returns the top-level node at an index, or null outside the document. */
  getNodeAt(index: number): Node | null {
    return this.documentContent.getNodeAt(index);
  }

  /** Removes and returns a top-level node. Throws if the index is out of range. */
  removeNodeAt(index: number): Node {
    return this.documentContent.removeNodeAt(index);
  }

  /** Removes and returns a top-level node. Throws if it is outside the document. */
  removeNode(node: Node): Node {
    return this.documentContent.removeNode(node);
  }

  /** Counts the document's top-level nodes. */
  getNodeCount(): number {
    return this.documentContent.getNodeCount();
  }

  /** Finds a top-level node by component id, or returns null. */
  getNodeById(id: string): Node | null {
    return this.documentContent.getNode(id);
  }

  /** Builds a paragraph or a list from its model. Throws for an unsupported node type. */
  nodeFromModel(model: BranchNodeModel | LeafNodeModel): Node {
    switch (model.nodeType) {
      case NodeType.PARAGRAPH:
        return new Paragraph(Content.createFromModel(model.content));
      case NodeType.LIST:
        return this.listFromModel(model);
      default:
        throw new Error('Unknown node type');
    }
  }

  /** Returns the layout and page settings. */
  getDocumentSettings(): DocumentSettings {
    return this.documentSettings;
  }

  /** Reads the title stored with the document. */
  getDocumentTitle(): string {
    return this.documentTitle;
  }

  /** Sets the title without changing the document's text. */
  setDocumentTitle(value: string): void {
    this.documentTitle = value;
  }

  /** Releases the selection, layout and history and detaches the document's column. */
  protected override disposeInternal(): void {
    super.disposeInternal();
    dispose(this.selection);
    dispose(this.documentContent);
    dispose(this.commandManager);
    this.documentContent.unrender();
  }

  /** Builds the list's items and nested lists with their own copies of the styles. */
  private listFromModel(model: BranchNodeModel): List {
    const items = model.childNodes.map(item => {
      switch (item.nodeType) {
        case NodeType.LIST:
          return this.listFromModel(item);
        case NodeType.LIST_ITEM:
          return new ListItem(Content.createFromModel(item.content));
        default:
          throw new Error('Not supported node type');
      }
    });
    return new List(items, unsafeClone(model.nodeStyles));
  }
}
