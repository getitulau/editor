// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Helpers that dispatch real DOM mouse and keyboard events in
 * specs.
 */
import {MouseButton} from '../src/events/browser_event.ts';
/** @import {Coordinate} from '../src/utils/math.ts' */

/**
 * Dispatches a mouse event.
 * @param {string} type Event type.
 * @param {!EventTarget} target
 * @param {!MouseButton=} button
 * @param {?Coordinate=} coordinate Client coordinates.
 * @param {!Object=} properties Extra MouseEventInit properties.
 * @return {boolean} False if a listener prevented the default action.
 */
function fireMouseEvent(type, target, button = MouseButton.LEFT, coordinate = null, properties = {}) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    view: window,
    button,
    buttons: type === 'mouseup' ? 0 : 1 << button,
    clientX: coordinate ? coordinate.x : 0,
    clientY: coordinate ? coordinate.y : 0,
    ...properties,
  });
  return target.dispatchEvent(event);
}

/**
 * @param {!EventTarget} target
 * @param {!MouseButton=} button
 * @param {?Coordinate=} coordinate
 * @param {!Object=} properties
 * @return {boolean}
 */
export const fireMouseDownEvent = (target, button, coordinate, properties) =>
    fireMouseEvent('mousedown', target, button, coordinate, properties);

/**
 * @param {!EventTarget} target
 * @param {!MouseButton=} button
 * @param {?Coordinate=} coordinate
 * @param {!Object=} properties
 * @return {boolean}
 */
export const fireMouseUpEvent = (target, button, coordinate, properties) =>
    fireMouseEvent('mouseup', target, button, coordinate, properties);

/**
 * @param {!EventTarget} target
 * @param {?Coordinate=} coordinate
 * @param {!Object=} properties
 * @return {boolean}
 */
export const fireMouseMoveEvent = (target, coordinate, properties) =>
    fireMouseEvent('mousemove', target, MouseButton.LEFT, coordinate, properties);

/**
 * Creates a keyboard event with a legacy key code, which KeyboardEventInit
 * can't set.
 * @param {string} type Event type.
 * @param {number} keyCode
 * @param {!Object} properties KeyboardEventInit properties.
 * @return {!KeyboardEvent}
 */
function createKeyboardEvent(type, keyCode, properties) {
  const event = new KeyboardEvent(type, {bubbles: true, cancelable: true, view: window, ...properties});
  Object.defineProperty(event, 'keyCode', {get: () => keyCode});
  Object.defineProperty(event, 'which', {get: () => keyCode});
  return event;
}

/**
 * Presses and releases a key: dispatches keydown and keyup.
 * @param {!EventTarget} target
 * @param {number} keyCode
 * @param {!Object=} properties Modifier flags and other KeyboardEventInit
 *     properties.
 * @return {boolean} False if a listener prevented the keydown default action.
 */
export function fireKeySequence(target, keyCode, properties = {}) {
  const result = target.dispatchEvent(createKeyboardEvent('keydown', keyCode, properties));
  target.dispatchEvent(createKeyboardEvent('keyup', keyCode, properties));
  return result;
}
