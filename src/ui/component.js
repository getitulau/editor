// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Base class for UI components: a tree of components that own
 * DOM elements, enter and exit the document together, and bubble their events
 * up to their parents. Extend Component, build the element in createDom(), add
 * listeners in enterDocument() and render the root with render().
 */
import {createElement, removeNode} from '../utils/dom.ts';
import {EventHandler} from '../events/event_handler.js';
import {EventTarget} from '../events/event_target.js';
import {assert} from '../utils/asserts.ts';

/**
 * Counter of generated component ids.
 * @type {number}
 */
let nextId = 0;

/**
 * Component errors.
 * @enum {string}
 */
export const ComponentError = {
  NOT_SUPPORTED: 'Method not supported',
  ALREADY_RENDERED: 'Component already rendered',
  PARENT_UNABLE_TO_BE_SET: 'Unable to set parent component',
  CHILD_INDEX_OUT_OF_BOUNDS: 'Child component index out of bounds',
  NOT_OUR_CHILD: 'Child is not in parent component',
  NOT_IN_DOCUMENT: 'Operation not supported while component is not in document',
};

/**
 * A UI component. Subclasses create their element in createDom(), attach
 * listeners in enterDocument() and release them in exitDocument().
 */
export class Component extends EventTarget {
  constructor() {
    super();

    /**
     * @type {?string}
     * @private
     */
    this.id_ = null;

    /**
     * @type {?Element}
     * @private
     */
    this.element_ = null;

    /**
     * @type {?Component}
     * @private
     */
    this.parent_ = null;

    /**
     * @type {?Array<!Component>}
     * @private
     */
    this.children_ = null;

    /**
     * Children by id.
     * @type {?Map<string, !Component>}
     * @private
     */
    this.childIndex_ = null;

    /**
     * @type {boolean}
     * @private
     */
    this.inDocument_ = false;

    /**
     * @type {?EventHandler}
     * @private
     */
    this.handler_ = null;
  }

  /**
   * @return {string} Unique id of the component.
   */
  getId() {
    return this.id_ || (this.id_ = `:${(nextId++).toString(36)}`);
  }

  /**
   * Sets the id; must be called before the component is added to a parent.
   * @param {string} id
   */
  setId(id) {
    if (this.parent_ && this.parent_.childIndex_) {
      this.parent_.childIndex_.delete(this.getId());
      this.parent_.childIndex_.set(id, this);
    }
    this.id_ = id;
  }

  /**
   * @return {?Element} The component's root element.
   */
  getElement() {
    return this.element_;
  }

  /**
   * @return {!Element} The component's root element.
   * @throws {!Error} If the element has not been created yet.
   */
  getElementStrict() {
    return assert(this.element_, 'Can not call getElementStrict before rendering/decorating.');
  }

  /**
   * Sets the root element, from createDom().
   * @param {?Element} element
   * @protected
   */
  setElementInternal(element) {
    this.element_ = element;
  }

  /**
   * @return {?Element} The element children are rendered into; the root
   *     element by default.
   */
  getContentElement() {
    return this.element_;
  }

  /**
   * @return {?Component} The parent component.
   */
  getParent() {
    return this.parent_;
  }

  /**
   * Sets the parent; also the parent event target, so events bubble to it.
   * @param {?Component} parent
   */
  setParent(parent) {
    if (this === parent) {
      throw new Error(ComponentError.PARENT_UNABLE_TO_BE_SET);
    }
    if (parent && this.parent_ && this.id_ && this.parent_.getChild(this.id_) && this.parent_ !== parent) {
      throw new Error(ComponentError.PARENT_UNABLE_TO_BE_SET);
    }
    this.parent_ = parent;
    super.setParentEventTarget(parent);
  }

  /**
   * The parent event target of a component is always its parent.
   * @param {?EventTarget} parent
   * @override
   */
  setParentEventTarget(parent) {
    if (this.parent_ && this.parent_ !== parent) {
      throw new Error(ComponentError.NOT_SUPPORTED);
    }
    super.setParentEventTarget(parent);
  }

  /**
   * @return {boolean} Whether the component is rendered in the document.
   */
  isInDocument() {
    return this.inDocument_;
  }

  /**
   * Creates the root element. The default is an empty div.
   */
  createDom() {
    this.element_ = createElement('div');
  }

  /**
   * Renders the component into a parent element, or into document.body.
   * @param {?Element=} parentElement
   */
  render(parentElement = null) {
    this.render_(parentElement, null);
  }

  /**
   * @param {?Element} parentElement
   * @param {?Node} beforeNode
   * @private
   */
  render_(parentElement, beforeNode) {
    if (this.inDocument_) {
      throw new Error(ComponentError.ALREADY_RENDERED);
    }
    if (!this.element_) {
      this.createDom();
    }

    const element = /** @type {!Element} */ (this.element_);
    if (parentElement) {
      parentElement.insertBefore(element, beforeNode || null);
    } else {
      document.body.appendChild(element);
    }

    if (!this.parent_ || this.parent_.isInDocument()) {
      this.enterDocument();
    }
  }

  /**
   * Called when the element is in the document. Subclasses add listeners here
   * and must call the parent implementation first.
   */
  enterDocument() {
    this.inDocument_ = true;
    this.forEachChild((child) => {
      if (!child.isInDocument() && child.getElement()) {
        child.enterDocument();
      }
    });
  }

  /**
   * Called before the element leaves the document. Removes the listeners added
   * through getHandler(); subclasses must call the parent implementation last.
   */
  exitDocument() {
    this.forEachChild((child) => {
      if (child.isInDocument()) {
        child.exitDocument();
      }
    });
    if (this.handler_) {
      this.handler_.removeAll();
    }
    this.inDocument_ = false;
  }

  /**
   * @return {!EventHandler} Handler for listeners that run with this component
   *     as 'this'; they are removed in exitDocument().
   */
  getHandler() {
    return this.handler_ || (this.handler_ = new EventHandler(this));
  }

  /**
   * Adds a child at the end.
   * @param {?Component} child
   * @param {boolean=} render Whether to render the child into the content
   *     element.
   */
  addChild(child, render = false) {
    this.addChildAt(child, this.getChildCount(), render);
  }

  /**
   * Adds a child at an index, or moves it there if it is already a child.
   * @param {?Component} child
   * @param {number} index 0-based index, at most the number of children.
   * @param {boolean=} render Whether to render the child into the content
   *     element.
   */
  addChildAt(child, index, render = false) {
    if (!child) {
      throw new Error('Provided element must not be null.');
    }

    if (child.inDocument_ && (render || !this.inDocument_)) {
      throw new Error(ComponentError.ALREADY_RENDERED);
    }
    if (index < 0 || index > this.getChildCount()) {
      throw new Error(ComponentError.CHILD_INDEX_OUT_OF_BOUNDS);
    }

    if (!this.childIndex_ || !this.children_) {
      this.childIndex_ = new Map();
      this.children_ = [];
    }

    if (child.getParent() === this) {
      this.childIndex_.set(child.getId(), child);
      this.children_.splice(this.children_.indexOf(child), 1);
    } else {
      if (this.childIndex_.has(child.getId())) {
        throw new Error(`The object already contains the key "${child.getId()}"`);
      }
      this.childIndex_.set(child.getId(), child);
    }

    child.setParent(this);
    this.children_.splice(index, 0, child);

    if (child.inDocument_ && this.inDocument_ && child.getParent() === this) {
      // Moving a rendered child: move its element too.
      const contentElement = /** @type {!Element} */ (this.getContentElement());
      const childElement = /** @type {!Element} */ (child.getElement());
      if ((contentElement.childNodes[index] || null) !== childElement) {
        if (childElement.parentElement === contentElement) {
          contentElement.removeChild(childElement);
        }
        contentElement.insertBefore(childElement, contentElement.childNodes[index] || null);
      }
    } else if (render) {
      if (!this.element_) {
        this.createDom();
      }
      const sibling = this.getChildAt(index + 1);
      child.render_(this.getContentElement(), sibling ? sibling.element_ : null);
    } else if (this.inDocument_ && !child.inDocument_ && child.element_ && child.element_.parentNode &&
        child.element_.parentNode.nodeType === Node.ELEMENT_NODE) {
      child.enterDocument();
    }
  }

  /**
   * Removes a child.
   * @param {string|?Component} child The child or its id.
   * @param {boolean=} unrender Whether to take the child out of the document
   *     and remove its element.
   * @return {?Component} The removed child.
   * @throws {!Error} If it is not a child of this component.
   */
  removeChild(child, unrender = false) {
    if (!child) {
      throw new Error(ComponentError.NOT_OUR_CHILD);
    }
    const id = typeof child === 'string' ? child : child.getId();
    const component = this.getChild(id);

    if (!component) {
      throw new Error(ComponentError.NOT_OUR_CHILD);
    }

    /** @type {!Map<string, !Component>} */ (this.childIndex_).delete(id);
    const children = /** @type {!Array<!Component>} */ (this.children_);
    children.splice(children.indexOf(component), 1);

    if (unrender) {
      component.exitDocument();
      if (component.element_) {
        removeNode(component.element_);
      }
    }

    component.setParent(null);
    return component;
  }

  /**
   * Removes the child at an index.
   * @param {number} index
   * @param {boolean=} unrender
   * @return {?Component} The removed child.
   */
  removeChildAt(index, unrender = false) {
    return this.removeChild(this.getChildAt(index), unrender);
  }

  /**
   * Removes all children.
   * @param {boolean=} unrender
   * @return {!Array<?Component>} The removed children.
   */
  removeChildren(unrender = false) {
    const removed = [];
    while (this.hasChildren()) {
      removed.push(this.removeChildAt(0, unrender));
    }
    return removed;
  }

  /**
   * @param {string} id
   * @return {?Component} The child with the id.
   */
  getChild(id) {
    if (!this.childIndex_ || !id) {
      return null;
    }
    return this.childIndex_.get(id) || null;
  }

  /**
   * @param {number} index
   * @return {?Component} The child at the index.
   */
  getChildAt(index) {
    return this.children_ ? this.children_[index] || null : null;
  }

  /**
   * @return {number} The number of children.
   */
  getChildCount() {
    return this.children_ ? this.children_.length : 0;
  }

  /**
   * @return {boolean} Whether the component has children.
   */
  hasChildren() {
    return !!this.children_ && this.children_.length !== 0;
  }

  /**
   * @param {?Component} child
   * @return {number} The index of the child, or -1.
   */
  indexOfChild(child) {
    return this.children_ && child ? this.children_.indexOf(child) : -1;
  }

  /**
   * Calls a function for each child.
   * @param {function(this:T, ?, number): ?} fn Called with the child and its
   *     index.
   * @param {T=} scope Value of 'this' in fn.
   * @template T
   */
  forEachChild(fn, scope = undefined) {
    if (this.children_) {
      this.children_.forEach(fn, scope);
    }
  }

  /** @override */
  disposeInternal() {
    if (this.inDocument_) {
      this.exitDocument();
    }
    if (this.handler_) {
      this.handler_.dispose();
      this.handler_ = null;
    }
    this.forEachChild((child) => child.dispose());
    if (this.element_) {
      removeNode(this.element_);
    }
    this.children_ = null;
    this.childIndex_ = null;
    this.element_ = null;
    this.parent_ = null;
    super.disposeInternal();
  }
}
