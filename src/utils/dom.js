// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Small DOM helpers: create elements with attributes and
 * children, remove nodes, find elements by class and parse HTML.
 */
import {Size} from './math.js';

/**
 * Attributes that {@link createDom} sets with setAttribute(), mapped to their
 * attribute names.
 * @const {!Object<string, string>}
 */
const DIRECT_ATTRIBUTES = {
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
 * Child accepted by {@link createDom} and {@link append}. Strings become text
 * nodes; arrays and node lists are flattened; empty values are skipped.
 * @typedef {?Node|string|!Array<?Node|string>|!NodeList|undefined} DomChild
 */
export let DomChild;

/**
 * Creates an HTML element.
 * @param {string} tagName Tag name, ex. 'div'.
 * @return {!HTMLElement}
 */
export function createElement(tagName) {
  return /** @type {!HTMLElement} */ (document.createElement(tagName));
}

/**
 * Creates an HTML element with attributes and children.
 * @param {string} tagName Tag name, ex. 'div'.
 * @param {?Object|string|!Array<string>=} attributes Class name, list of class
 *     names, or a map of attributes and properties. In a map, 'style' sets the
 *     inline style text, 'class' the class name and 'for' the label target.
 * @param {...?DomChild} children Children to append.
 * @return {!HTMLElement}
 */
export function createDom(tagName, attributes = null, ...children) {
  const element = createElement(tagName);

  if (attributes) {
    if (typeof attributes === 'string') {
      element.className = attributes;
    } else if (Array.isArray(attributes)) {
      element.className = attributes.join(' ');
    } else {
      setProperties(element, /** @type {!Object} */ (attributes));
    }
  }

  append(element, ...children);
  return element;
}

/**
 * Sets attributes and properties of an element.
 * @param {!HTMLElement} element
 * @param {!Object} properties
 */
export function setProperties(element, properties) {
  for (const key in properties) {
    const value = properties[key];

    if (key === 'style') {
      element.style.cssText = value;
    } else if (key === 'class') {
      element.className = value;
    } else if (key === 'for') {
      /** @type {!HTMLLabelElement} */ (element).htmlFor = value;
    } else if (DIRECT_ATTRIBUTES.hasOwnProperty(key)) {
      element.setAttribute(DIRECT_ATTRIBUTES[key], value);
    } else if (key.startsWith('aria-') || key.startsWith('data-')) {
      element.setAttribute(key, value);
    } else {
      element[key] = value;
    }
  }
}

/**
 * Appends children to a parent node.
 * @param {!Node} parent
 * @param {...?DomChild} children
 */
export function append(parent, ...children) {
  for (const child of children) {
    if (Array.isArray(child) || child instanceof NodeList) {
      for (const item of [...child]) {
        appendChild(parent, item);
      }
    } else {
      appendChild(parent, /** @type {?Node|string|undefined} */ (child));
    }
  }
}

/**
 * Appends a single child, converting strings to text nodes.
 * @param {!Node} parent
 * @param {?Node|string|undefined} child
 */
function appendChild(parent, child) {
  if (child) {
    parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
}

/**
 * Removes a node from its parent.
 * @param {?Node} node
 * @return {?Node} The removed node, or null if it had no parent.
 */
export function removeNode(node) {
  return node && node.parentNode ? node.parentNode.removeChild(node) : null;
}

/**
 * Removes all children of a node.
 * @param {!Node} node
 */
export function removeChildren(node) {
  let child;
  while ((child = node.firstChild)) {
    node.removeChild(child);
  }
}

/**
 * Gets the first element with the class name.
 * @param {string} className
 * @param {?Element|?Document=} root Where to search; the document by default.
 * @return {?HTMLElement}
 */
export function getElementByClass(className, root = document) {
  return /** @type {?HTMLElement} */ ((root || document).querySelector(`.${className}`));
}

/**
 * Gets the closest element with the class name, starting with the node itself.
 * @param {?Node} node
 * @param {string} className
 * @return {?HTMLElement}
 */
export function getAncestorByClass(node, className) {
  for (let current = node; current; current = current.parentNode) {
    if (current.nodeType === Node.ELEMENT_NODE && /** @type {!Element} */ (current).classList.contains(className)) {
      return /** @type {!HTMLElement} */ (current);
    }
  }
  return null;
}

/**
 * Converts an HTML string to a node: the element itself when the HTML has a
 * single root, otherwise a document fragment.
 * @param {string} html Trusted HTML.
 * @return {!Node}
 */
export function htmlToNode(html) {
  const template = /** @type {!HTMLTemplateElement} */ (document.createElement('template'));
  template.innerHTML = html;
  const content = template.content;
  return content.childNodes.length === 1 ? content.removeChild(/** @type {!Node} */ (content.firstChild)) : content;
}

/**
 * Gets the size of the viewport, without scrollbars.
 * @return {!Size}
 */
export function getViewportSize() {
  const root = document.documentElement;
  return new Size(root.clientWidth, root.clientHeight);
}
