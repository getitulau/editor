// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Dispatches a 'key' event for every keydown on an element, with
 * a normalized key code that handlers can read and rewrite. Create a
 * KeyHandler for the element and listen to KeyEventType.KEY on it.
 */
import {BrowserEvent} from './browser_event.js';
import {EventHandler} from './event_handler.js';
import {EventSource} from './events.js';
import {EventTarget} from './event_target.js';
import {normalizeKeyCode} from './key_codes.js';

/**
 * Key handler event types.
 * @enum {string}
 */
export const KeyEventType = {
  KEY: 'key',
};

/**
 * A key event. preventDefault() and stopPropagation() reach the native
 * keydown event.
 */
export class KeyEvent extends BrowserEvent {
  /**
   * @param {!globalThis.Event} browserEvent Native keydown event.
   * @param {?EventTarget=} currentTarget The key handler.
   */
  constructor(browserEvent, currentTarget = null) {
    super(browserEvent, currentTarget);

    this.type = KeyEventType.KEY;
    this.keyCode = normalizeKeyCode(this.keyCode);

    /**
     * Whether the key is held down and repeating.
     * @type {boolean}
     */
    this.repeat = !!(/** @type {!KeyboardEvent} */ (browserEvent)).repeat;
  }
}

/**
 * Listens to keydown events on an element and dispatches {@link KeyEvent}s.
 */
export class KeyHandler extends EventTarget {
  /**
   * @param {?EventSource=} element Element to listen to; attach() can set it
   *     later.
   * @param {boolean=} capture Listen in the capture phase.
   */
  constructor(element = null, capture = false) {
    super();

    /**
     * @const {!EventHandler}
     * @private
     */
    this.handler_ = new EventHandler(this);

    /**
     * @type {?EventSource}
     * @private
     */
    this.element_ = null;

    if (element) {
      this.attach(element, capture);
    }
  }

  /**
   * Starts listening to an element, replacing the previous one.
   * @param {!EventSource} element
   * @param {boolean=} capture Listen in the capture phase.
   */
  attach(element, capture = false) {
    this.detach();
    this.element_ = element;
    this.handler_.listen(element, 'keydown', this.handleKeyDown_, capture);
  }

  /**
   * Stops listening to the element.
   */
  detach() {
    this.handler_.removeAll();
    this.element_ = null;
  }

  /**
   * @return {?EventSource} The element the handler listens to.
   */
  getElement() {
    return this.element_;
  }

  /**
   * @param {!BrowserEvent} e
   * @private
   */
  handleKeyDown_(e) {
    const browserEvent = e.getBrowserEvent();
    if (browserEvent) {
      this.dispatchEvent(new KeyEvent(browserEvent, this));
    }
  }

  /** @override */
  disposeInternal() {
    super.disposeInternal();
    this.handler_.dispose();
    this.element_ = null;
  }
}
