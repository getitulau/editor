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
import {EventHandler} from '../events/event_handler.ts';
import {EventTarget} from '../events/event_target.ts';

/**
 * Counter of generated component ids.
 */
let nextId = 0;

/**
 * Component errors.
 */
export const ComponentError = {
  NOT_SUPPORTED: 'Method not supported',
  ALREADY_RENDERED: 'Component already rendered',
  PARENT_UNABLE_TO_BE_SET: 'Unable to set parent component',
  CHILD_INDEX_OUT_OF_BOUNDS: 'Child component index out of bounds',
  NOT_OUR_CHILD: 'Child is not in parent component',
  NOT_IN_DOCUMENT: 'Operation not supported while component is not in document',
} as const;

export type ComponentError = typeof ComponentError[keyof typeof ComponentError];

/**
 * A UI component. Subclasses create their element in createDom(), attach
 * listeners in enterDocument() and release them in exitDocument().
 */
export class Component extends EventTarget {
  private id: string | null = null;

  private element: Element | null = null;

  private parent: Component | null = null;

  private children: Component[] | null = null;

  /** Children by id. */
  private childIndex: Map<string, Component> | null = null;

  private inDocument = false;

  private handler: EventHandler | null = null;

  /**
   * @return Unique id of the component.
   */
  getId(): string {
    return this.id || (this.id = `:${(nextId++).toString(36)}`);
  }

  /**
   * Sets the id; must be called before the component is added to a parent.
   */
  setId(id: string): void {
    if (this.parent && this.parent.childIndex) {
      this.parent.childIndex.delete(this.getId());
      this.parent.childIndex.set(id, this);
    }
    this.id = id;
  }

  /**
   * @return The component's root element.
   */
  getElement(): Element | null {
    return this.element;
  }

  /**
   * @return The component's root element.
   * @throws {Error} If the component has no root element: before createDom() and after dispose().
   */
  getElementStrict(): Element {
    if (!this.element) {
      throw new Error('The component has no root element.');
    }
    return this.element;
  }

  /**
   * Sets the root element, from createDom().
   */
  protected setElementInternal(element: Element | null): void {
    this.element = element;
  }

  /**
   * @return The element children are rendered into; the root
   *     element by default.
   */
  getContentElement(): Element | null {
    return this.element;
  }

  /**
   * @return The parent component.
   */
  getParent(): Component | null {
    return this.parent;
  }

  /**
   * Sets the parent; also the parent event target, so events bubble to it.
   */
  setParent(parent: Component | null): void {
    if (this === parent) {
      throw new Error(ComponentError.PARENT_UNABLE_TO_BE_SET);
    }
    if (parent && this.parent && this.id && this.parent.getChild(this.id) && this.parent !== parent) {
      throw new Error(ComponentError.PARENT_UNABLE_TO_BE_SET);
    }
    this.parent = parent;
    super.setParentEventTarget(parent);
  }

  /**
   * The parent event target of a component is always its parent.
   */
  override setParentEventTarget(parent: EventTarget | null): void {
    if (this.parent && this.parent !== parent) {
      throw new Error(ComponentError.NOT_SUPPORTED);
    }
    super.setParentEventTarget(parent);
  }

  /**
   * @return Whether the component is rendered in the document.
   */
  isInDocument(): boolean {
    return this.inDocument;
  }

  /**
   * Creates the root element. The default is an empty div.
   */
  createDom(): void {
    this.element = createElement('div');
  }

  /**
   * Renders the component into a parent element, or into document.body.
   */
  render(parentElement: Element | null = null): void {
    this.renderBefore(parentElement, null);
  }

  /**
   * Called when the element is in the document. Subclasses add listeners here
   * and must call the parent implementation first.
   */
  enterDocument(): void {
    this.inDocument = true;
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
  exitDocument(): void {
    this.forEachChild((child) => {
      if (child.isInDocument()) {
        child.exitDocument();
      }
    });
    if (this.handler) {
      this.handler.removeAll();
    }
    this.inDocument = false;
  }

  /**
   * @return Handler for listeners that run with this component
   *     as 'this'; they are removed in exitDocument().
   */
  getHandler(): EventHandler {
    return this.handler || (this.handler = new EventHandler(this));
  }

  /**
   * Adds a child at the end.
   * @param render Whether to render the child into the content
   *     element.
   */
  addChild(child: Component | null, render = false): void {
    this.addChildAt(child, this.getChildCount(), render);
  }

  /**
   * Adds a child at an index, or moves it there if it is already a child.
   * @param index 0-based index, at most the number of children.
   * @param render Whether to render the child into the content
   *     element.
   */
  addChildAt(child: Component | null, index: number, render = false): void {
    if (!child) {
      throw new Error('Provided element must not be null.');
    }

    if (child.inDocument && (render || !this.inDocument)) {
      throw new Error(ComponentError.ALREADY_RENDERED);
    }
    if (index < 0 || index > this.getChildCount()) {
      throw new Error(ComponentError.CHILD_INDEX_OUT_OF_BOUNDS);
    }

    if (!this.childIndex || !this.children) {
      this.childIndex = new Map();
      this.children = [];
    }

    if (child.getParent() === this) {
      this.childIndex.set(child.getId(), child);
      this.children.splice(this.children.indexOf(child), 1);
    } else {
      if (this.childIndex.has(child.getId())) {
        throw new Error(`The object already contains the key "${child.getId()}"`);
      }
      this.childIndex.set(child.getId(), child);
    }

    child.setParent(this);
    this.children.splice(index, 0, child);

    if (child.inDocument && this.inDocument && child.getParent() === this) {
      // Moving a rendered child: move its element too.
      const contentElement = this.getContentElement() as Element;
      const childElement = child.getElement() as Element;
      if ((contentElement.childNodes[index] || null) !== childElement) {
        if (childElement.parentElement === contentElement) {
          contentElement.removeChild(childElement);
        }
        contentElement.insertBefore(childElement, contentElement.childNodes[index] || null);
      }
    } else if (render) {
      if (!this.element) {
        this.createDom();
      }
      const sibling = this.getChildAt(index + 1);
      child.renderBefore(this.getContentElement(), sibling ? sibling.element : null);
    } else if (this.inDocument && !child.inDocument && child.element && child.element.parentNode &&
        child.element.parentNode.nodeType === Node.ELEMENT_NODE) {
      child.enterDocument();
    }
  }

  /**
   * Removes a child.
   * @param child The child or its id.
   * @param unrender Whether to take the child out of the document
   *     and remove its element.
   * @return The removed child.
   * @throws {Error} If it is not a child of this component.
   */
  removeChild(child: string | Component | null, unrender = false): Component | null {
    if (!child) {
      throw new Error(ComponentError.NOT_OUR_CHILD);
    }
    const id = typeof child === 'string' ? child : child.getId();
    const component = this.getChild(id);

    if (!component) {
      throw new Error(ComponentError.NOT_OUR_CHILD);
    }

    (this.childIndex as Map<string, Component>).delete(id);
    const children = this.children as Component[];
    children.splice(children.indexOf(component), 1);

    if (unrender) {
      component.exitDocument();
      if (component.element) {
        removeNode(component.element);
      }
    }

    component.setParent(null);
    return component;
  }

  /**
   * Removes the child at an index.
   * @return The removed child.
   */
  removeChildAt(index: number, unrender = false): Component | null {
    return this.removeChild(this.getChildAt(index), unrender);
  }

  /**
   * Removes all children.
   * @return The removed children.
   */
  removeChildren(unrender = false): Array<Component | null> {
    const removed = [];
    while (this.hasChildren()) {
      removed.push(this.removeChildAt(0, unrender));
    }
    return removed;
  }

  /**
   * @return The child with the id.
   */
  getChild(id: string): Component | null {
    if (!this.childIndex || !id) {
      return null;
    }
    return this.childIndex.get(id) || null;
  }

  /**
   * @return The child at the index.
   */
  getChildAt(index: number): Component | null {
    return this.children ? this.children[index] || null : null;
  }

  /**
   * @return The number of children.
   */
  getChildCount(): number {
    return this.children ? this.children.length : 0;
  }

  /**
   * @return Whether the component has children.
   */
  hasChildren(): boolean {
    return !!this.children && this.children.length !== 0;
  }

  /**
   * @return The index of the child, or -1.
   */
  indexOfChild(child: Component | null): number {
    return this.children && child ? this.children.indexOf(child) : -1;
  }

  /**
   * Calls a function for each child.
   * @param fn Called with the child and its index.
   * @param scope Value of 'this' in fn.
   */
  forEachChild<T = unknown>(fn: (this: T, child: Component, index: number) => unknown,
      scope: T | undefined = undefined): void {
    if (this.children) {
      this.children.forEach(fn, scope);
    }
  }

  protected override disposeInternal(): void {
    if (this.inDocument) {
      this.exitDocument();
    }
    if (this.handler) {
      this.handler.dispose();
      this.handler = null;
    }
    this.forEachChild((child) => child.dispose());
    if (this.element) {
      removeNode(this.element);
    }
    this.children = null;
    this.childIndex = null;
    this.element = null;
    this.parent = null;
    super.disposeInternal();
  }

  /**
   * Inserts the element into a parent element before a node, or appends it to document.body, and enters the
   * document if the parent component is in it.
   */
  private renderBefore(parentElement: Element | null, beforeNode: Node | null): void {
    if (this.inDocument) {
      throw new Error(ComponentError.ALREADY_RENDERED);
    }
    if (!this.element) {
      this.createDom();
    }

    const element = this.element as Element;
    if (parentElement) {
      parentElement.insertBefore(element, beforeNode || null);
    } else {
      document.body.appendChild(element);
    }

    if (!this.parent || this.parent.isInDocument()) {
      this.enterDocument();
    }
  }
}
