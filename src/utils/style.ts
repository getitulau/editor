// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Element style and geometry helpers: inline and computed
 * styles, visibility, selectability, size and position on the page.
 */
import {Coordinate, Rect, Size} from './math.ts';

/**
 * Sets one inline style property, or several from a map.
 * @param style Property name, or a map of property names to values.
 * @param value Value, when a single property name is given.
 */
export function setStyle(element: Element | null, style: string | Record<string, string | number>,
    value?: string | number): void {
  const elementStyle = (element as HTMLElement).style as unknown as Record<string, unknown>;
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
 * @param property Property name.
 * @return The value, or '' if not set.
 */
export function getStyle(element: Element | null, property: string): string {
  return ((element as HTMLElement).style as unknown as Record<string, string>)[toCamelCase(property)] || '';
}

/**
 * Gets a computed style value.
 * @param property Property name in camel case.
 * @return The value, or '' if not set.
 */
export function getComputedStyle(element: Element | null, property: string): string {
  const styles = window.getComputedStyle(element as Element);
  return (styles as unknown as Record<string, string>)[property] || styles.getPropertyValue(property) || '';
}

/**
 * Shows or hides an element with the display property.
 */
export function setElementShown(element: Element | null, isShown: boolean): void {
  (element as HTMLElement).style.display = isShown ? '' : 'none';
}

/**
 * Checks whether an element is shown, i.e. its inline display is not 'none'.
 */
export function isElementShown(element: Element | null): boolean {
  return (element as HTMLElement).style.display !== 'none';
}

/**
 * Makes an element and, unless noRecurse is set, its descendants unselectable.
 * @param noRecurse Only change the element itself.
 */
export function setUnselectable(element: Element | null, unselectable: boolean, noRecurse = false): void {
  const value = unselectable ? 'none' : '';
  const root = element as HTMLElement;
  const elements = (noRecurse ? [root] : [root, ...root.getElementsByTagName('*')]) as HTMLElement[];

  for (const item of elements) {
    if (item.style) {
      item.style['userSelect'] = value;
      item.style['webkitUserSelect'] = value;
    }
  }
}

/**
 * Sets the width of an element.
 * @param width Width as a CSS value, or in pixels.
 */
export function setWidth(element: Element | null, width: string | number): void {
  (element as HTMLElement).style.width = toPixels(width);
}

/**
 * Sets the height of an element.
 * @param height Height as a CSS value, or in pixels.
 */
export function setHeight(element: Element | null, height: string | number): void {
  (element as HTMLElement).style.height = toPixels(height);
}

/**
 * Gets the border-box size of an element, measuring it with a temporary
 * display if it is hidden.
 */
export function getSize(element: Element | null): Size {
  const htmlElement = element as HTMLElement;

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
 * Gets the position of an element relative to the document.
 */
export function getPageOffset(element: Element | null): Coordinate {
  if (element === document.documentElement) {
    return new Coordinate(0, 0);
  }

  const rect = (element as Element).getBoundingClientRect();
  return new Coordinate(rect.left + window.pageXOffset, rect.top + window.pageYOffset);
}

/**
 * Gets the bounds of an element relative to the document.
 */
export function getBounds(element: Element | null): Rect {
  const offset = getPageOffset(element);
  const size = getSize(element);
  return new Rect(offset.x, offset.y, size.width, size.height);
}

/**
 * Converts a hyphenated CSS property name to camel case, ex. 'font-size' to
 * 'fontSize'.
 */
function toCamelCase(property: string): string {
  return property.replace(/-([a-z])/g, (match, letter: string) => letter.toUpperCase());
}

/**
 * Converts a number to a pixel value, rounding it.
 */
function toPixels(value: string | number): string {
  return typeof value === 'number' ? `${Math.round(value)}px` : value;
}

/**
 * Gets the size of a displayed element: its integer offset size, or its
 * bounding box when the offset size is empty (ex. inline SVG).
 */
function getDisplayedSize(element: HTMLElement): Size {
  const width = element.offsetWidth;
  const height = element.offsetHeight;

  if (width === undefined || (!width && !height)) {
    const rect = element.getBoundingClientRect();
    return new Size(rect.right - rect.left, rect.bottom - rect.top);
  }

  return new Size(width, height);
}
