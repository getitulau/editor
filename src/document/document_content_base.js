// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class of a document's content: the top-level nodes and
 * the element they are rendered in. Each layout type has a subclass.
 */
import {Disposable} from '../utils/disposable.ts';
/** @import {Node} from '../content/node.js' */

/**
 * The top-level nodes of a document and their element. Nodes added here are
 * rendered right away.
 * @abstract
 */
export class DocumentContentBase extends Disposable {
  /**
   * Renders the content into a parent element, or into the document body.
   * @param {!Element=} opt_parentElement
   * @abstract
   */
  render(opt_parentElement) {}

  /**
   * Takes the content and its nodes out of the document and removes its element.
   * @abstract
   */
  unrender() {}

  /**
   * Adds a node at the end.
   * @param {!Node} node
   * @abstract
   */
  addNode(node) {}

  /**
   * Adds a node at an index, from 0 to the number of nodes.
   * @param {!Node} node
   * @param {number} index
   * @abstract
   */
  addNodeAt(node, index) {}

  /**
   * @param {string} id Component id of the node.
   * @return {?Node} The node with the id, or null.
   * @abstract
   */
  getNode(id) {}

  /**
   * @param {number} index Index from 0.
   * @return {?Node} The node at the index, or null if there is none.
   * @abstract
   */
  getNodeAt(index) {}

  /**
   * @param {!Node} node
   * @return {number} The index of the node from 0, or -1 if it is not here.
   * @abstract
   */
  indexOfNode(node) {}

  /**
   * Removes the node at an index and its element.
   * @param {number} index
   * @return {!Node} The removed node.
   * @abstract
   */
  removeNodeAt(index) {}

  /**
   * Removes a node and its element.
   * @param {!Node} node
   * @return {!Node} The removed node.
   * @abstract
   */
  removeNode(node) {}

  /**
   * @return {number} The number of top-level nodes.
   * @abstract
   */
  getNodeCount() {}

  /**
   * @return {?Element} The element the nodes are rendered in.
   * @abstract
   */
  getRootElement() {}

  /**
   * Gets the top-level node closest to a point where no node is, such as between
   * pages. Content without such gaps has none.
   * @param {number} y Vertical coordinate in the viewport.
   * @return {?Node}
   */
  getNodeNearY(y) {
    return null;
  }
}
