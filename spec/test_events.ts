// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Helpers that dispatch real DOM mouse and keyboard events in
 * specs.
 */
import {MouseButton} from '../src/events/browser_event.ts';
import type {Coordinate} from '../src/utils/math.ts';

/** Dispatches a mouse event and returns false if the default action was prevented. */
function fireMouseEvent(type: string, target: EventTarget, button: MouseButton = MouseButton.LEFT,
    coordinate: Coordinate | null = null, properties: MouseEventInit = {}) {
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

/** Presses a mouse button at the given coordinates. */
export const fireMouseDownEvent = (target: EventTarget, button?: MouseButton,
    coordinate?: Coordinate | null, properties?: MouseEventInit) =>
    fireMouseEvent('mousedown', target, button, coordinate, properties);

/** Releases a mouse button at the given coordinates. */
export const fireMouseUpEvent = (target: EventTarget, button?: MouseButton,
    coordinate?: Coordinate | null, properties?: MouseEventInit) =>
    fireMouseEvent('mouseup', target, button, coordinate, properties);

/** Moves the pointer with the left button held down. */
export const fireMouseMoveEvent = (target: EventTarget, coordinate?: Coordinate | null,
    properties?: MouseEventInit) =>
    fireMouseEvent('mousemove', target, MouseButton.LEFT, coordinate, properties);

/** Includes the numeric key code that KeyboardEventInit cannot set. */
function createKeyboardEvent(type: string, keyCode: number, properties: KeyboardEventInit) {
  const event = new KeyboardEvent(type, {bubbles: true, cancelable: true, view: window, ...properties});
  Object.defineProperty(event, 'keyCode', {get: () => keyCode});
  Object.defineProperty(event, 'which', {get: () => keyCode});
  return event;
}

/** Presses and releases a key. Returns false if a listener prevented the keydown default action. */
export function fireKeySequence(target: EventTarget, keyCode: number, properties: KeyboardEventInit = {}) {
  const result = target.dispatchEvent(createKeyboardEvent('keydown', keyCode, properties));
  target.dispatchEvent(createKeyboardEvent('keyup', keyCode, properties));
  return result;
}
