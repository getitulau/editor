// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Element style and geometry helpers: inline and computed
 * styles, visibility, selectability, size and position on the page.
 */
import {Coordinate, Rect, Size} from './math.js';

/**
 * Converts a hyphenated CSS property name to camel case, ex. 'font-size' to
 * 'fontSize'.
 * @param {string} property
 * @return {string}
 */
function toCamelCase(property) {
  return property.replace(/-([a-z])/g, (match, letter) => letter.toUpperCase());
}

/**
 * Sets one inline style property, or several from a map.
 * @param {?Element} element
 * @param {string|!Object<string, string|number>} style Property name, or a map
 *     of property names to values.
 * @param {string|number=} value Value, when a single property name is given.
 */
export function setStyle(element, style, value) {
  const elementStyle = /** @type {!HTMLElement} */ (element).style;
  if (typeof style === 'string') {
    elementStyle[toCamelCase(style)] = value;
  } else {
    for (const property in style) {
      elementStyle[toCamelCase(property)] = style[property];
    }
  }
}

/**
 * Gets an inline style value.
 * @param {?Element} element
 * @param {string} property Property name.
 * @return {string} The value, or '' if not set.
 */
export function getStyle(element, property) {
  return /** @type {!HTMLElement} */ (element).style[toCamelCase(property)] || '';
}

/**
 * Gets a computed style value.
 * @param {?Element} element
 * @param {string} property Property name in camel case.
 * @return {string} The value, or '' if not set.
 */
export function getComputedStyle(element, property) {
  const styles = window.getComputedStyle(/** @type {!Element} */ (element));
  return styles[property] || styles.getPropertyValue(property) || '';
}

/**
 * Shows or hides an element with the display property.
 * @param {?Element} element
 * @param {boolean} isShown
 */
export function setElementShown(element, isShown) {
  /** @type {!HTMLElement} */ (element).style.display = isShown ? '' : 'none';
}

/**
 * Checks whether an element is shown, i.e. its inline display is not 'none'.
 * @param {?Element} element
 * @return {boolean}
 */
export function isElementShown(element) {
  return /** @type {!HTMLElement} */ (element).style.display !== 'none';
}

/**
 * Makes an element and, unless noRecurse is set, its descendants unselectable.
 * @param {?Element} element
 * @param {boolean} unselectable
 * @param {boolean=} noRecurse Only change the element itself.
 */
export function setUnselectable(element, unselectable, noRecurse = false) {
  const value = unselectable ? 'none' : '';
  const root = /** @type {!HTMLElement} */ (element);
  const elements = noRecurse ? [root] : [root, ...root.getElementsByTagName('*')];

  for (const item of elements) {
    if (item.style) {
      item.style['userSelect'] = value;
      item.style['webkitUserSelect'] = value;
    }
  }
}

/**
 * Converts a number to a pixel value, rounding it.
 * @param {string|number} value
 * @return {string}
 */
function toPixels(value) {
  return typeof value === 'number' ? `${Math.round(value)}px` : value;
}

/**
 * Sets the width of an element.
 * @param {?Element} element
 * @param {string|number} width Width as a CSS value, or in pixels.
 */
export function setWidth(element, width) {
  /** @type {!HTMLElement} */ (element).style.width = toPixels(width);
}

/**
 * Sets the height of an element.
 * @param {?Element} element
 * @param {string|number} height Height as a CSS value, or in pixels.
 */
export function setHeight(element, height) {
  /** @type {!HTMLElement} */ (element).style.height = toPixels(height);
}

/**
 * Gets the border-box size of an element, measuring it with a temporary
 * display if it is hidden.
 * @param {?Element} element
 * @return {!Size}
 */
export function getSize(element) {
  const htmlElement = /** @type {!HTMLElement} */ (element);

  if (getComputedStyle(htmlElement, 'display') !== 'none') {
    return getDisplayedSize(htmlElement);
  }

  const style = htmlElement.style;
  const {display, visibility, position} = style;
  style.visibility = 'hidden';
  style.position = 'absolute';
  style.display = 'inline';

  const size = getDisplayedSize(htmlElement);

  style.display = display;
  style.position = position;
  style.visibility = visibility;
  return size;
}

/**
 * Gets the size of a displayed element: its integer offset size, or its
 * bounding box when the offset size is empty (ex. inline SVG).
 * @param {!HTMLElement} element
 * @return {!Size}
 */
function getDisplayedSize(element) {
  const width = element.offsetWidth;
  const height = element.offsetHeight;

  if (width === undefined || (!width && !height)) {
    const rect = element.getBoundingClientRect();
    return new Size(rect.right - rect.left, rect.bottom - rect.top);
  }

  return new Size(width, height);
}

/**
 * Gets the position of an element relative to the document.
 * @param {?Element} element
 * @return {!Coordinate}
 */
export function getPageOffset(element) {
  if (element === document.documentElement) {
    return new Coordinate(0, 0);
  }

  const rect = /** @type {!Element} */ (element).getBoundingClientRect();
  return new Coordinate(rect.left + window.pageXOffset, rect.top + window.pageYOffset);
}

/**
 * Gets the bounds of an element relative to the document.
 * @param {?Element} element
 * @return {!Rect}
 */
export function getBounds(element) {
  const offset = getPageOffset(element);
  const size = getSize(element);
  return new Rect(offset.x, offset.y, size.width, size.height);
}
