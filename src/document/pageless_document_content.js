// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Content of a pageless document: its top-level nodes in one
 * continuous column, without page frames.
 */
import {DocumentColumn} from './document_column.ts';
import {DocumentContentBase} from './document_content_base.js';
import {removeNode} from '../utils/dom.ts';
import {dispose} from '../utils/disposable.ts';
/** @import {DocumentSettings} from './document_settings.ts' */
/** @import {Node} from '../content/node.js' */

/**
 * Content of a pageless document.
 */
export class PagelessDocumentContent extends DocumentContentBase {
  /**
   * @param {!DocumentSettings} settings
   */
  constructor(settings) {
    super();

    /**
     * @const {!DocumentColumn}
     * @private
     */
    this.component_ = new DocumentColumn(settings, {cssClass: 'itulau-flow-layout', pages: false});
  }

  /** @override */
  render(opt_parentElement) {
    this.component_.render(opt_parentElement);
  }

  /** @override */
  unrender() {
    this.component_.exitDocument();
    removeNode(this.component_.getElement());
  }

  /** @override */
  addNode(node) {
    this.component_.addChild(node, true);
  }

  /** @override */
  addNodeAt(node, index) {
    this.component_.addChildAt(node, index, true);
  }

  /** @override */
  getNode(id) {
    return /** @type {?Node} */(this.component_.getChild(id));
  }

  /** @override */
  getNodeAt(index) {
    return /** @type {?Node} */(this.component_.getChildAt(index));
  }

  /** @override */
  indexOfNode(node) {
    // TODO: indexOfChild scans every node, so this takes longer the longer the document. A map from node to index
    //  would make it constant time.
    return this.component_.indexOfChild(node);
  }

  /** @override */
  removeNodeAt(index) {
    return /** @type {!Node} */(this.component_.removeChildAt(index, true));
  }

  /** @override */
  removeNode(node) {
    return /** @type {!Node} */(this.component_.removeChild(node, true));
  }

  /** @override */
  getNodeCount() {
    return this.component_.getChildCount();
  }

  /** @override */
  disposeInternal() {
    dispose(this.component_);
  }

  /** @override */
  getRootElement() {
    return this.component_.getElement();
  }

  /** @override */
  getNodeNearY(y) {
    return this.component_.getNodeNearY(y);
  }
}
