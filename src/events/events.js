// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Listening to events on DOM nodes, windows and editor event
 * targets with one API: listen(), listenOnce() and unlisten(). Native DOM
 * events reach listeners wrapped in a {@link BrowserEvent}.
 */
import {BrowserEvent} from './browser_event.js';
import {EventTarget} from './event_target.js';

/**
 * A listener on a native event target.
 * @record
 */
class NativeListener {
  constructor() {
    /** @type {string} */
    this.type;

    /** @type {!Function} */
    this.listener;

    /** @type {boolean} */
    this.capture;

    /** @type {?Object|undefined} */
    this.scope;

    /** @type {boolean} */
    this.callOnce;

    /** @type {function(!globalThis.Event)} */
    this.proxy;
  }
}

/**
 * Listeners added to native event targets.
 * @const {!WeakMap<!Object, !Array<!NativeListener>>}
 */
const nativeListeners = new WeakMap();

/**
 * An object events can be listened to on.
 * @typedef {!EventTarget|!Node|!Window|!globalThis.EventTarget} EventSource
 */
export let EventSource;

/**
 * Adds a listener.
 * @param {!EventSource} source
 * @param {string|!Array<string>} type Event type, or several.
 * @param {!Function} listener Called with the event.
 * @param {boolean=} capture Listen in the capture phase.
 * @param {?Object=} scope Value of 'this' in the listener; the source by
 *     default.
 */
export function listen(source, type, listener, capture = false, scope = undefined) {
  addListener(source, type, listener, false, capture, scope);
}

/**
 * Adds a listener that is removed after its first call.
 * @param {!EventSource} source
 * @param {string|!Array<string>} type Event type, or several.
 * @param {!Function} listener Called with the event.
 * @param {boolean=} capture Listen in the capture phase.
 * @param {?Object=} scope Value of 'this' in the listener.
 */
export function listenOnce(source, type, listener, capture = false, scope = undefined) {
  addListener(source, type, listener, true, capture, scope);
}

/**
 * Removes a listener added with the same arguments.
 * @param {!EventSource} source
 * @param {string|!Array<string>} type Event type, or several.
 * @param {!Function} listener
 * @param {boolean=} capture
 * @param {?Object=} scope
 * @return {boolean} Whether a listener was removed.
 */
export function unlisten(source, type, listener, capture = false, scope = undefined) {
  if (Array.isArray(type)) {
    let removed = false;
    for (const item of type) {
      removed = unlisten(source, item, listener, capture, scope) || removed;
    }
    return removed;
  }

  if (source instanceof EventTarget) {
    return source.unlisten(type, listener, capture, scope);
  }

  const listeners = nativeListeners.get(source) || [];
  const eventType = /** @type {string} */ (type);
  const index = listeners.findIndex((item) => matches(item, eventType, listener, !!capture, scope));
  if (index < 0) {
    return false;
  }

  const [item] = listeners.splice(index, 1);
  /** @type {!globalThis.EventTarget} */ (source).removeEventListener(eventType, item.proxy, item.capture);
  return true;
}

/**
 * Adds a listener once per source, type, listener, phase and scope. Adding it
 * again with listen() makes a pending one-time listener permanent.
 * @param {!EventSource} source
 * @param {string|!Array<string>} type
 * @param {!Function} listener
 * @param {boolean} callOnce
 * @param {boolean} capture
 * @param {?Object|undefined} scope
 */
function addListener(source, type, listener, callOnce, capture, scope) {
  if (Array.isArray(type)) {
    for (const item of type) {
      addListener(source, item, listener, callOnce, capture, scope);
    }
    return;
  }

  if (source instanceof EventTarget) {
    callOnce ? source.listenOnce(type, listener, capture, scope) : source.listen(type, listener, capture, scope);
    return;
  }

  const eventType = /** @type {string} */ (type);
  let listeners = nativeListeners.get(source);
  if (!listeners) {
    listeners = [];
    nativeListeners.set(source, listeners);
  }

  const existing = listeners.find((item) => matches(item, eventType, listener, !!capture, scope));
  if (existing) {
    if (!callOnce) {
      existing.callOnce = false;
    }
    return;
  }

  const item = /** @type {!NativeListener} */ ({type: eventType, listener, capture: !!capture, scope, callOnce});
  item.proxy = (nativeEvent) => {
    if (item.callOnce) {
      unlisten(source, eventType, listener, capture, scope);
    }
    item.listener.call(scope || source, new BrowserEvent(nativeEvent, source));
  };
  listeners.push(item);
  /** @type {!globalThis.EventTarget} */ (source).addEventListener(eventType, item.proxy, !!capture);
}

/**
 * @param {!NativeListener} item
 * @param {string} type
 * @param {!Function} listener
 * @param {boolean} capture
 * @param {?Object|undefined} scope
 * @return {boolean}
 */
function matches(item, type, listener, capture, scope) {
  return item.type === type && item.listener === listener && item.capture === !!capture && item.scope === scope;
}
