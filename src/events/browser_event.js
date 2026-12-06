// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Wrapper for native DOM events, with the fields the editor's
 * handlers read and a writable keyCode. Listeners added with listen() receive
 * a BrowserEvent; getBrowserEvent() returns the native event.
 */
import {Event} from './event.js';
import {IS_WEBKIT, platform} from '../utils/user_agent.ts';

/**
 * Mouse buttons, as in MouseEvent.button.
 * @enum {number}
 */
export const MouseButton = {
  LEFT: 0,
  MIDDLE: 1,
  RIGHT: 2,
};

/**
 * A native DOM event wrapped for editor handlers.
 */
export class BrowserEvent extends Event {
  /**
   * @param {?Event|?globalThis.Event=} event The native event.
   * @param {?EventTarget|?Object=} currentTarget The object whose listener
   *     handles the event.
   */
  constructor(event = null, currentTarget = null) {
    super(event ? event.type : '');

    /**
     * Element that the pointer moved from or to, for mouseover and mouseout.
     * @type {?Node}
     */
    this.relatedTarget = null;

    /** @type {number} */
    this.offsetX = 0;

    /** @type {number} */
    this.offsetY = 0;

    /** @type {number} */
    this.clientX = 0;

    /** @type {number} */
    this.clientY = 0;

    /** @type {number} */
    this.screenX = 0;

    /** @type {number} */
    this.screenY = 0;

    /** @type {number} */
    this.button = 0;

    /** @type {string} */
    this.key = '';

    /**
     * Legacy key code. Handlers may rewrite it to hand an event to another
     * handler.
     * @type {number}
     */
    this.keyCode = 0;

    /** @type {number} */
    this.charCode = 0;

    /** @type {boolean} */
    this.ctrlKey = false;

    /** @type {boolean} */
    this.altKey = false;

    /** @type {boolean} */
    this.shiftKey = false;

    /** @type {boolean} */
    this.metaKey = false;

    /**
     * Whether the platform's shortcut modifier is pressed: Cmd on macOS, Ctrl
     * elsewhere.
     * @type {boolean}
     */
    this.platformModifierKey = false;

    /**
     * @type {?globalThis.Event}
     * @private
     */
    this.event_ = null;

    if (event) {
      this.init(/** @type {!globalThis.Event} */ (event), currentTarget);
    }
  }

  /**
   * Copies the fields of a native event.
   * @param {!globalThis.Event} event
   * @param {?EventTarget|?Object=} currentTarget
   */
  init(event, currentTarget = null) {
    const e = /** @type {?} */ (event);
    const touch = e.changedTouches && e.changedTouches.length ? e.changedTouches[0] : null;

    this.type = e.type;
    this.target = e.target;
    this.currentTarget = currentTarget;
    this.relatedTarget = e.relatedTarget || null;

    if (touch) {
      this.clientX = touch.clientX !== undefined ? touch.clientX : touch.pageX;
      this.clientY = touch.clientY !== undefined ? touch.clientY : touch.pageY;
      this.screenX = touch.screenX || 0;
      this.screenY = touch.screenY || 0;
    } else {
      this.offsetX = e.offsetX || 0;
      this.offsetY = e.offsetY || 0;
      this.clientX = e.clientX !== undefined ? e.clientX : (e.pageX || 0);
      this.clientY = e.clientY !== undefined ? e.clientY : (e.pageY || 0);
      this.screenX = e.screenX || 0;
      this.screenY = e.screenY || 0;
    }

    this.button = e.button || 0;
    this.keyCode = e.keyCode || 0;
    this.key = e.key || '';
    this.charCode = e.charCode || (e.type === 'keypress' ? e.keyCode : 0);
    this.ctrlKey = !!e.ctrlKey;
    this.altKey = !!e.altKey;
    this.shiftKey = !!e.shiftKey;
    this.metaKey = !!e.metaKey;
    this.platformModifierKey = platform.isMac ? !!e.metaKey : !!e.ctrlKey;
    this.event_ = event;

    if (event.defaultPrevented) {
      super.preventDefault();
    }
  }

  /**
   * @return {?globalThis.Event} The native event.
   */
  getBrowserEvent() {
    return this.event_;
  }

  /** @override */
  stopPropagation() {
    super.stopPropagation();
    if (this.event_) {
      this.event_.stopPropagation();
    }
  }

  /** @override */
  preventDefault() {
    super.preventDefault();
    if (this.event_) {
      this.event_.preventDefault();
    }
  }

  /**
   * @param {!MouseButton} button
   * @return {boolean} Whether the event was caused by the mouse button.
   */
  isButton(button) {
    return this.button === button;
  }

  /**
   * Whether the event was caused by the primary button, not counting Ctrl+click
   * on macOS, which opens the context menu.
   * @return {boolean}
   */
  isMouseActionButton() {
    return this.isButton(MouseButton.LEFT) && !(IS_WEBKIT && platform.isMac && this.ctrlKey);
  }
}
