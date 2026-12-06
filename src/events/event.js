// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class for events dispatched by {@link EventTarget}.
 * Extend Event for events that carry data, and pass an instance or a type
 * string to EventTarget#dispatchEvent().
 */

/**
 * An event with a type, the object that dispatched it and the object whose
 * listeners currently handle it.
 */
export class Event {
  /**
   * @param {string} type Event type.
   * @param {?Object=} target The object that dispatched the event.
   */
  constructor(type, target = undefined) {
    /**
     * Event type.
     * @type {string}
     */
    this.type = type;

    /**
     * The object that dispatched the event.
     * @type {?Object|undefined}
     */
    this.target = target;

    /**
     * The object whose listeners currently handle the event.
     * @type {?Object|undefined}
     */
    this.currentTarget = target;

    /**
     * Whether preventDefault() was called.
     * @type {boolean}
     */
    this.defaultPrevented = false;

    /**
     * @type {boolean}
     * @private
     */
    this.propagationStopped_ = false;
  }

  /**
   * @return {boolean} Whether stopPropagation() was called.
   */
  hasPropagationStopped() {
    return this.propagationStopped_;
  }

  /**
   * Stops the event from reaching the remaining capture or bubble targets.
   */
  stopPropagation() {
    this.propagationStopped_ = true;
  }

  /**
   * Marks the default action as prevented.
   */
  preventDefault() {
    this.defaultPrevented = true;
  }
}
