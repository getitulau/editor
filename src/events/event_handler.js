// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Keeps track of listeners so they can be removed together.
 * Create an EventHandler with the object listeners run on, add listeners
 * through it, and dispose it with its owner.
 */
import {Disposable} from '../utils/disposable.ts';
import {EventSource, listen, listenOnce, unlisten} from './events.js';

/**
 * A listener added through an {@link EventHandler}.
 * @record
 */
class HandlerEntry {
  constructor() {
    /** @type {!EventSource} */
    this.source;

    /** @type {string} */
    this.type;

    /** @type {!Function} */
    this.listener;

    /** @type {boolean} */
    this.capture;
  }
}

/**
 * Adds listeners that run with one 'this' object, and removes all of them on
 * removeAll() or dispose().
 */
export class EventHandler extends Disposable {
  /**
   * @param {?Object=} scope Value of 'this' in the listeners.
   */
  constructor(scope = undefined) {
    super();

    /**
     * @const {?Object|undefined}
     * @private
     */
    this.scope_ = scope;

    /**
     * @type {!Array<!HandlerEntry>}
     * @private
     */
    this.entries_ = [];
  }

  /**
   * Adds a listener.
   * @param {!EventSource} source
   * @param {string|!Array<string>} type Event type, or several.
   * @param {!Function} listener
   * @param {boolean=} capture
   * @return {!EventHandler} This handler, for chaining.
   */
  listen(source, type, listener, capture = false) {
    for (const item of Array.isArray(type) ? type : [type]) {
      listen(source, item, listener, capture, this.scope_);
      this.entries_.push(/** @type {!HandlerEntry} */ ({source, type: item, listener, capture: !!capture}));
    }
    return this;
  }

  /**
   * Adds a listener that is removed after its first call.
   * @param {!EventSource} source
   * @param {string|!Array<string>} type Event type, or several.
   * @param {!Function} listener
   * @param {boolean=} capture
   * @return {!EventHandler} This handler, for chaining.
   */
  listenOnce(source, type, listener, capture = false) {
    for (const item of Array.isArray(type) ? type : [type]) {
      listenOnce(source, item, listener, capture, this.scope_);
      this.entries_.push(/** @type {!HandlerEntry} */ ({source, type: item, listener, capture: !!capture}));
    }
    return this;
  }

  /**
   * Removes a listener added with the same arguments.
   * @param {!EventSource} source
   * @param {string|!Array<string>} type Event type, or several.
   * @param {!Function} listener
   * @param {boolean=} capture
   * @return {!EventHandler} This handler, for chaining.
   */
  unlisten(source, type, listener, capture = false) {
    for (const item of Array.isArray(type) ? type : [type]) {
      unlisten(source, item, listener, capture, this.scope_);
      this.entries_ = this.entries_.filter((entry) =>
          !(entry.source === source && entry.type === item && entry.listener === listener &&
            entry.capture === !!capture));
    }
    return this;
  }

  /**
   * Removes every listener added through this handler.
   */
  removeAll() {
    for (const entry of this.entries_) {
      unlisten(entry.source, entry.type, entry.listener, entry.capture, this.scope_);
    }
    this.entries_ = [];
  }

  /** @override */
  disposeInternal() {
    super.disposeInternal();
    this.removeAll();
  }
}
