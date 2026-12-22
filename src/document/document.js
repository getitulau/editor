// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The edited document: its settings, top-level nodes, selection
 * and undo history. The editor creates it from a document model; read and
 * change the document through Editor#getDocument().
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
import {PagelessDocumentContent} from './pageless_document_content.js';
import {PaginatedDocumentContent} from './paginated_document_content.ts';
import {Paragraph} from '../content/paragraph.ts';
import {Range} from '../range/range.ts';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.ts';
import {Selection} from '../selection/selection.ts';
import {isEmpty, isObject, unsafeClone} from '../utils/object.ts';
import {assert} from '../utils/asserts.ts';
import {dispose} from '../utils/disposable.ts';
import {Component} from '../ui/component.ts';
import {listen} from '../events/events.ts';
import {createElement} from '../utils/dom.ts';
/** @import {BranchNodeModel, DocumentModel, LeafNodeModel, NodeModel} from '../typedefs.ts' */
/** @import {KeyHandler} from '../events/key_handler.ts' */
/** @import {ShortcutHandler} from '../events/shortcut_handler.ts' */
/** @import {DocumentContentBase} from './document_content_base.js' */
/** @import {Node} from '../content/node.ts' */
/** @import {RangeOffset} from '../range/range_offset.ts' */

/**
 * The edited document as a component. It builds its nodes from the document
 * model when it enters the page, and owns the selection and the command manager.
 * @extends {Component}
 */
export class Document extends Component {
  /**
   * @param {!KeyHandler} keyHandler
   * @param {!DocumentModel=} opt_content Document model.
   */
  constructor(keyHandler, opt_content) {
    super();

    /**
     * Key events of the editor element.
     * @const {!KeyHandler}
     * @private
     */
    this.keyHandler_ = keyHandler;

    /**
     * @type {string}
     * @private
     */
    this.documentTitle_ = opt_content != null ? opt_content.title : 'My book';

    /**
     * @const {!DocumentSettings}
     * @private
     */
    this.documentSettings_ = new DocumentSettings(opt_content?.settings);

    /**
     * Top-level nodes, laid out for the document type.
     * @const {!DocumentContentBase}
     */
    this.documentContent_ = this.documentSettings_.getDocumentType() === DocumentType.PAGELESS ?
        new PagelessDocumentContent(this.documentSettings_) :
        new PaginatedDocumentContent(this.documentSettings_);

    /**
     * Models of the nodes to build when the document enters the page.
     * @type {!Array<!NodeModel>}
     * @private
     */
    this.initialContent_ = opt_content?.content ?? [];

    /**
     * @const {!RuntimeTextStylesConfiguration}
     * @private
     */
    this.runtimeTextStylesConfiguration_ = RuntimeTextStylesConfiguration.getInstance();

    /**
     * Created when the document enters the page.
     * @const {!Selection}
     * @private
     */
    this.selection_;

    /**
     * @const {!CommandManager}
     * @private
     */
    this.commandManager_ = new CommandManager(this);
  }

  /** @override */
  createDom() {
    let element = createElement('div');
    this.setElementInternal(element);
    element.classList.add(Document.CSS_CLASS);

    this.documentContent_.render(element);
  }

  /** @override */
  enterDocument() {
    super.enterDocument();
    const runtimeTextStyles = this.runtimeTextStylesConfiguration_;

    this.selection_ = new Selection(this.keyHandler_, this);

    runtimeTextStyles.initialize(this);
    setActiveDocumentSettings(this.documentSettings_);

    // Build the nodes of the model, or an empty paragraph for an empty document.
    if (this.initialContent_.length > 0) {
      this.modelsToTypes_(this.initialContent_);
      delete this.initialContent_;
    } else {
      const defaultStyles = runtimeTextStyles.getTextStyleConfigurationMap(true);
      const text = new Content('', {}, null, defaultStyles);
      const initialParagraph = new Paragraph(text);

      this.appendNode(initialParagraph);
    }

    // Put the caret at the start.
    let firstNode = this.getNodeAt(0);
    let rangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(0));
    let range = new Range(rangeOffset, rangeOffset);
    this.selection_.setAndUpdateSelection(range);
  }

  /** @override */
  disposeInternal() {
    super.disposeInternal();

    dispose(this.selection_);
    dispose(this.documentContent_);
    dispose(this.commandManager_);

    this.documentContent_.unrender();
  }

  /**
   * @return {!RuntimeTextStylesConfiguration}
   */
  getRuntimeTextStylesConfiguration() {
    return this.runtimeTextStylesConfiguration_;
  }

  /**
   * @return {!DocumentContentBase} The top-level nodes and their element.
   */
  getDocumentContent() {
    return this.documentContent_;
  }

  /**
   * @return {!Selection} The selection in the document.
   */
  getSelection() {
    return this.selection_;
  }

  /**
   * Gets command manager.
   * @return {!CommandManager}
   */
  getCommandManager() {
    return this.commandManager_;
  }

  /**
   * Undoes and redoes on their shortcuts, except during an IME composition.
   * @param {!ShortcutHandler} handler Handler the shortcuts are registered on.
   * @param {function(): boolean} isImeActive Whether an IME composition is in progress.
   */
  registerKeyboardShortcuts(handler, isImeActive) {
    const undoEventType = handler.getEventType(Identifiers.UNDO);
    const redoEventType = handler.getEventType(Identifiers.REDO);

    listen(handler, undoEventType, () => {
      if (!isImeActive()) {
        this.commandManager_.undo();
      }
    });
    listen(handler, redoEventType, () => {
      if (!isImeActive()) {
        this.commandManager_.redo();
      }
    });
  }

  /**
   * Merges a node into the node above it. The text of a leaf node, or of a
   * list's first item, moves to the end of the top node; a list below a list
   * joins it.
   * @param {!Node} topNode The upper of two adjacent nodes.
   * @param {!Node} bottomNode The lower of the two.
   * @return {boolean} Whether the nodes were merged.
   */
  mergeNodes(topNode, bottomNode) {
    switch (topNode.getNodeType()) {
      case NodeType.PARAGRAPH:
        if (bottomNode instanceof LeafNode) { // Paragraph + any LeafNode
          if (bottomNode.hasContent()) {
            topNode.appendText(bottomNode.getContent());
          }
          this.removeNode(bottomNode);
          return true;
        } else if (bottomNode instanceof List) { // Paragraph + List
          // Append first item content to the end of the paragraph
          const firstLineContent = bottomNode.shiftLine()?.getContent();
          if (firstLineContent != null) {
            topNode.appendText(firstLineContent);
          }

          // Remove empty list
          List.removeParentEmptyList(bottomNode);
          return true;
        }
        break;

      case NodeType.LIST:
        if (bottomNode instanceof LeafNode) { // List + any LeafNode
          if (bottomNode.hasContent()) {
            topNode.appendText(bottomNode.getContent());
          }
          this.removeNode(bottomNode);
          return true;
        } else if (bottomNode instanceof List) { // List + List
          // Append first item content to the end of the list
          const firstLineContent = bottomNode.shiftLine()?.getContent();
          if (firstLineContent != null) {
            topNode.appendText(firstLineContent);

            // Merge lists and remove bottom list
            if (bottomNode.isInDocument()) {
              (/** @type {!List} */ (topNode)).merge(bottomNode);
              this.removeNode(bottomNode);
            }
            return true;
          }
        }
        break;
    }
    return false;
  }

  /**
   * Adds a node at the end of the document.
   * @param {!Node} node
   */
  appendNode(node) {
    this.documentContent_.addNode(node);
  }

  /**
   * Replaces a node in the document with a node that is not in it yet.
   * @param {!Node} nodeInDocument
   * @param {!Node} nodeToReplace The node to put in its place.
   */
  replaceNode(nodeInDocument, nodeToReplace) {
    assert(nodeInDocument.isInDocument(), 'Origin node should be in the document.');
    assert(!nodeToReplace.isInDocument(), 'Node to replace should not be in the document.');

    const index = this.indexOfNode(nodeInDocument);
    this.removeNode(nodeInDocument);
    this.insertNodeAt(nodeToReplace, index);
  }

  /**
   * Inserts a node at an index, from 0 to the number of nodes.
   * @param {!Node} node
   * @param {number} index
   */
  insertNodeAt(node, index) {
    this.documentContent_.addNodeAt(node, index);
  }

  /**
   * @param {!Node} node A top-level node.
   * @return {number} The index of the node from 0, or -1 if it is not in the document.
   */
  indexOfNode(node) {
    return this.documentContent_.indexOfNode(node);
  }

  /**
   * @param {number} index Index from 0.
   * @return {?Node} The top-level node at the index, or null if there is none.
   */
  getNodeAt(index) {
    return this.documentContent_.getNodeAt(index);
  }

  /**
   * Removes the top-level node at an index.
   * @param {number} index Index from 0.
   * @return {!Node} The removed node.
   * @throws {!Error} If there is no node at the index.
   */
  removeNodeAt(index) {
    return this.documentContent_.removeNodeAt(index);
  }

  /**
   * Removes a top-level node.
   * @param {!Node} node
   * @return {!Node} The removed node.
   * @throws {!Error} If the node is not in the document.
   */
  removeNode(node) {
    return this.documentContent_.removeNode(node);
  }

  /**
   * @return {number} The number of top-level nodes.
   */
  getNodeCount() {
    return this.documentContent_.getNodeCount();
  }

  /**
   * @param {string} id Component id of a top-level node.
   * @return {?Node} The node with the id, or null.
   */
  getNodeById(id) {
    return this.documentContent_.getNode(id);
  }

  /**
   * Builds a node from its model: a paragraph, or a list with its items and
   * nested lists.
   * @param {!BranchNodeModel|!LeafNodeModel} nodeModel
   * @return {!Node}
   * @throws {!Error} If the model has a node type the document doesn't support.
   */
  nodeFromModel(nodeModel) {
    switch (nodeModel.nodeType) {
      case NodeType.PARAGRAPH:
        const contentModel = (/** @type {!LeafNodeModel} */(nodeModel)).content;
        const content = Content.createFromModel(contentModel);
        return new Paragraph(content);

      case NodeType.LIST:
        const listItems = [];
        const model = /** @type {!BranchNodeModel} */(nodeModel);

        model.childNodes.forEach(item => {
          switch (item.nodeType) {
            case NodeType.LIST:
              listItems.push(this.nodeFromModel(/** @type {!BranchNodeModel} */(item)));
              break;

            case NodeType.LIST_ITEM:
              const contentModel = (/** @type {!LeafNodeModel} */(item)).content;
              const content = Content.createFromModel(contentModel);
              listItems.push(new ListItem(content));
              break;

            default:
              throw new Error('Not supported node type');
          }
        });

        return new List(listItems, unsafeClone(model.nodeStyles));
    }

    throw new Error('Unknown node type');
  }

  /**
   * Builds nodes from one model or a list of models and adds them at the end.
   * @param {!Array<!LeafNodeModel>|!LeafNodeModel|!Array<!BranchNodeModel>|!BranchNodeModel} models
   * @private
   */
  modelsToTypes_(models) {
    if (Array.isArray(models)) {
      models.forEach(nodeModel => {
        const node = this.nodeFromModel(nodeModel);
        this.appendNode(node);
      });
    } else if (isObject(models) && !isEmpty(models)) {
      let node = this.nodeFromModel(models);
      this.appendNode(node);
    }
  }

  /**
   * @return {!DocumentSettings}
   */
  getDocumentSettings() {
    return this.documentSettings_;
  }

  /**
   * @return {string} The document title.
   */
  getDocumentTitle() {
    return this.documentTitle_;
  }

  /**
   * @param {string} value The document title.
   */
  setDocumentTitle(value) {
    this.documentTitle_ = value;
  }
}

/**
 * CSS class of the document element.
 * @const {string}
 */
Document.CSS_CLASS = 'itulau-document';
