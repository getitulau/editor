// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Small DOM helpers: create elements with attributes and
 * children, remove nodes, find elements by class and parse HTML.
 */
import {Size} from './math.ts';

/**
 * Child accepted by {@link createDom} and {@link append}. Strings become text
 * nodes; arrays and node lists are flattened; empty values are skipped.
 */
export type DomChild = Node | string | Array<Node | string | null> | NodeList | null | undefined;

/**
 * Attributes that {@link createDom} sets with setAttribute(), mapped to their
 * attribute names.
 */
const DIRECT_ATTRIBUTES: Record<string, string> = {
  'cellpadding': 'cellPadding',
  'cellspacing': 'cellSpacing',
  'colspan': 'colSpan',
  'frameborder': 'frameBorder',
  'height': 'height',
  'maxlength': 'maxLength',
  'nonce': 'nonce',
  'role': 'role',
  'rowspan': 'rowSpan',
  'type': 'type',
  'usemap': 'useMap',
  'valign': 'vAlign',
  'width': 'width',
};

/**
 * Creates an HTML element.
 * @param tagName Tag name, ex. 'div'.
 */
export function createElement(tagName: string): HTMLElement {
  return document.createElement(tagName);
}

/**
 * Creates an HTML element with attributes and children.
 * @param tagName Tag name, ex. 'div'.
 * @param attributes Class name, list of class names, or a map of attributes and
 *     properties. In a map, 'style' sets the inline style text, 'class' the
 *     class name and 'for' the label target.
 * @param children Children to append.
 */
export function createDom(tagName: string, attributes: Record<string, unknown> | string | string[] | null = null,
    ...children: DomChild[]): HTMLElement {
  const element = createElement(tagName);

  if (attributes) {
    if (typeof attributes === 'string') {
      element.className = attributes;
    } else if (Array.isArray(attributes)) {
      element.className = attributes.join(' ');
    } else {
      setProperties(element, attributes);
    }
  }

  append(element, ...children);
  return element;
}

/**
 * Sets attributes and properties of an element.
 */
export function setProperties(element: HTMLElement, properties: Record<string, unknown>): void {
  for (const key in properties) {
    const value = properties[key];

    if (key === 'style') {
      element.style.cssText = value as string;
    } else if (key === 'class') {
      element.className = value as string;
    } else if (key === 'for') {
      (element as HTMLLabelElement).htmlFor = value as string;
    } else if (DIRECT_ATTRIBUTES.hasOwnProperty(key)) {
      element.setAttribute(DIRECT_ATTRIBUTES[key], value as string);
    } else if (key.startsWith('aria-') || key.startsWith('data-')) {
      element.setAttribute(key, value as string);
    } else {
      (element as unknown as Record<string, unknown>)[key] = value;
    }
  }
}

/**
 * Appends children to a parent node.
 */
export function append(parent: Node, ...children: DomChild[]): void {
  for (const child of children) {
    if (Array.isArray(child) || child instanceof NodeList) {
      for (const item of [...child]) {
        appendChild(parent, item);
      }
    } else {
      appendChild(parent, child);
    }
  }
}

/**
 * Removes a node from its parent.
 * @return The removed node, or null if it had no parent.
 */
export function removeNode(node: Node | null): Node | null {
  return node && node.parentNode ? node.parentNode.removeChild(node) : null;
}

/**
 * Removes all children of a node.
 */
export function removeChildren(node: Node): void {
  let child;
  while ((child = node.firstChild)) {
    node.removeChild(child);
  }
}

/**
 * Gets the first element with the class name.
 * @param root Where to search; the document by default.
 */
export function getElementByClass(className: string, root: Element | Document | null = document): HTMLElement | null {
  return (root || document).querySelector(`.${className}`) as HTMLElement | null;
}

/**
 * Gets the closest element with the class name, starting with the node itself.
 */
export function getAncestorByClass(node: Node | null, className: string): HTMLElement | null {
  for (let current = node; current; current = current.parentNode) {
    if (current.nodeType === Node.ELEMENT_NODE && (current as Element).classList.contains(className)) {
      return current as HTMLElement;
    }
  }
  return null;
}

/**
 * Converts an HTML string to a node: the element itself when the HTML has a
 * single root, otherwise a document fragment.
 * @param html Trusted HTML.
 */
export function htmlToNode(html: string): Node {
  const template = document.createElement('template');
  template.innerHTML = html;
  const content = template.content;
  return content.childNodes.length === 1 ? content.removeChild(content.firstChild as ChildNode) : content;
}

/**
 * Gets the size of the viewport, without scrollbars.
 */
export function getViewportSize(): Size {
  const root = document.documentElement;
  return new Size(root.clientWidth, root.clientHeight);
}

/**
 * Appends a single child, converting strings to text nodes.
 */
function appendChild(parent: Node, child: Node | string | null | undefined): void {
  if (child) {
    parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
}
