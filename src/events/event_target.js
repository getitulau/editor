// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Event target for editor objects. Events are captured from the
 * root of the parent chain down to the target, then bubble back up, so a
 * component's events reach its ancestors. Extend EventTarget, set a parent with
 * setParentEventTarget() and call dispatchEvent().
 */
import {Disposable} from '../utils/disposable.js';
import {Event} from './event.js';

/**
 * Maximum length of a parent chain, to detect cycles.
 * @const {number}
 */
const MAX_ANCESTORS = 1000;

/**
 * A registered listener. It is also the key returned by listen().
 * @record
 */
export class ListenerKey {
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

    /** @type {boolean} */
    this.removed;
  }
}

/**
 * Object that dispatches events to listeners, optionally through a chain of
 * parent event targets.
 */
export class EventTarget extends Disposable {
  constructor() {
    super();

    /**
     * Listeners by event type.
     * @const {!Object<string, !Array<!ListenerKey>>}
     * @private
     */
    this.listeners_ = {};

    /**
     * @type {?EventTarget}
     * @private
     */
    this.parentEventTarget_ = null;
  }

  /**
   * @return {?EventTarget} The parent that events bubble up to.
   */
  getParentEventTarget() {
    return this.parentEventTarget_;
  }

  /**
   * Sets the parent that events bubble up to.
   * @param {?EventTarget} parent
   */
  setParentEventTarget(parent) {
    this.parentEventTarget_ = parent;
  }

  /**
   * Adds a listener. Adding the same listener, phase and scope again returns
   * the existing key.
   * @param {string} type Event type.
   * @param {!Function} listener Called with the event.
   * @param {boolean=} useCapture Listen in the capture phase.
   * @param {?Object=} scope Value of 'this' in the listener; the target by
   *     default.
   * @return {!ListenerKey}
   */
  listen(type, listener, useCapture = false, scope = undefined) {
    return this.addListener_(type, listener, false, useCapture, scope);
  }

  /**
   * Adds a listener that is removed after its first call.
   * @param {string} type Event type.
   * @param {!Function} listener Called with the event.
   * @param {boolean=} useCapture Listen in the capture phase.
   * @param {?Object=} scope Value of 'this' in the listener.
   * @return {!ListenerKey}
   */
  listenOnce(type, listener, useCapture = false, scope = undefined) {
    return this.addListener_(type, listener, true, useCapture, scope);
  }

  /**
   * @param {string} type
   * @param {!Function} listener
   * @param {boolean} callOnce
   * @param {boolean} useCapture
   * @param {?Object|undefined} scope
   * @return {!ListenerKey}
   * @private
   */
  addListener_(type, listener, callOnce, useCapture, scope) {
    const listeners = this.listeners_[type] || (this.listeners_[type] = []);
    const index = findListenerIndex(listeners, listener, useCapture, scope);

    if (index > -1) {
      const key = listeners[index];
      if (!callOnce) {
        key.callOnce = false;
      }
      return key;
    }

    const key = /** @type {!ListenerKey} */ ({
      type,
      listener,
      capture: !!useCapture,
      scope,
      callOnce,
      removed: false,
    });
    listeners.push(key);
    return key;
  }

  /**
   * Removes a listener added with the same arguments.
   * @param {string} type Event type.
   * @param {!Function} listener
   * @param {boolean=} useCapture
   * @param {?Object=} scope
   * @return {boolean} Whether a listener was removed.
   */
  unlisten(type, listener, useCapture = false, scope = undefined) {
    const listeners = this.listeners_[type];
    if (!listeners) {
      return false;
    }

    const index = findListenerIndex(listeners, listener, useCapture, scope);
    if (index < 0) {
      return false;
    }

    listeners[index].removed = true;
    listeners.splice(index, 1);
    if (listeners.length === 0) {
      delete this.listeners_[type];
    }
    return true;
  }

  /**
   * Removes a listener by the key listen() returned.
   * @param {!ListenerKey} key
   * @return {boolean} Whether a listener was removed.
   */
  unlistenByKey(key) {
    const listeners = this.listeners_[key.type];
    const index = listeners ? listeners.indexOf(key) : -1;
    if (index < 0) {
      return false;
    }

    key.removed = true;
    listeners.splice(index, 1);
    if (listeners.length === 0) {
      delete this.listeners_[key.type];
    }
    return true;
  }

  /**
   * Removes all listeners, or all listeners of one type.
   * @param {string=} type
   * @return {number} The number of removed listeners.
   */
  removeAllListeners(type = undefined) {
    let count = 0;
    for (const listenerType of Object.keys(this.listeners_)) {
      if (type === undefined || listenerType === type) {
        for (const key of this.listeners_[listenerType]) {
          key.removed = true;
          count++;
        }
        delete this.listeners_[listenerType];
      }
    }
    return count;
  }

  /**
   * @param {string=} type Event type; any type by default.
   * @param {boolean=} capture Phase; any phase by default.
   * @return {boolean} Whether there are matching listeners.
   */
  hasListener(type = undefined, capture = undefined) {
    const types = type === undefined ? Object.keys(this.listeners_) : [type];
    return types.some((listenerType) => (this.listeners_[listenerType] || []).some(
        (key) => capture === undefined || key.capture === capture));
  }

  /**
   * Dispatches an event to this target and its parent chain.
   * @param {string|!Event|!Object} e Event type, event, or a plain object with
   *     a type whose properties are copied to the event.
   * @return {boolean} False if a listener returned false or called
   *     preventDefault(), true otherwise.
   */
  dispatchEvent(e) {
    const ancestors = [];
    for (let ancestor = this.getParentEventTarget(); ancestor; ancestor = ancestor.getParentEventTarget()) {
      ancestors.push(ancestor);
      if (ancestors.length >= MAX_ANCESTORS) {
        throw new Error('Event target parent chain is too long, it probably has a cycle');
      }
    }
    return dispatchEventInternal(this, e, ancestors);
  }

  /**
   * Calls the listeners of one phase on this target.
   * @param {string} type Event type.
   * @param {boolean} capture Phase.
   * @param {!Event} event
   * @return {boolean} False if a listener returned false or the default was
   *     prevented.
   */
  fireListeners(type, capture, event) {
    const listeners = this.listeners_[type];
    if (!listeners) {
      return true;
    }

    let result = true;
    for (const key of [...listeners]) {
      if (!key.removed && key.capture === capture) {
        if (key.callOnce) {
          this.unlistenByKey(key);
        }
        result = key.listener.call(key.scope || this, event) !== false && result;
      }
    }
    return result && !event.defaultPrevented;
  }

  /**
   * Native EventTarget API, so code that only knows DOM events can listen too.
   * @param {string} type
   * @param {?Function|?{handleEvent: !Function}} listener
   * @param {boolean|!AddEventListenerOptions=} options
   */
  addEventListener(type, listener, options = undefined) {
    if (listener) {
      const fn = typeof listener === 'function' ? listener : listener.handleEvent;
      const capture = typeof options === 'object' ? !!options.capture : !!options;
      const once = typeof options === 'object' && !!options.once;
      once ? this.listenOnce(type, fn, capture, typeof listener === 'function' ? undefined : listener) :
          this.listen(type, fn, capture, typeof listener === 'function' ? undefined : listener);
    }
  }

  /**
   * Native EventTarget API counterpart of {@link addEventListener}.
   * @param {string} type
   * @param {?Function|?{handleEvent: !Function}} listener
   * @param {boolean|!EventListenerOptions=} options
   */
  removeEventListener(type, listener, options = undefined) {
    if (listener) {
      const fn = typeof listener === 'function' ? listener : listener.handleEvent;
      const capture = typeof options === 'object' ? !!options.capture : !!options;
      this.unlisten(type, fn, capture, typeof listener === 'function' ? undefined : listener);
    }
  }

  /** @override */
  disposeInternal() {
    super.disposeInternal();
    this.removeAllListeners();
    this.parentEventTarget_ = null;
  }
}

/**
 * @param {!Array<!ListenerKey>} listeners
 * @param {!Function} listener
 * @param {boolean} useCapture
 * @param {?Object|undefined} scope
 * @return {number} Index of the live listener with these arguments, or -1.
 */
function findListenerIndex(listeners, listener, useCapture, scope) {
  return listeners.findIndex((key) =>
      !key.removed && key.listener === listener && key.capture === !!useCapture && key.scope === scope);
}

/**
 * Runs the capture phase from the root ancestor down to the target, then the
 * bubble phase from the target up to the root.
 * @param {!EventTarget} target
 * @param {string|!Event|!Object} e
 * @param {!Array<!EventTarget>} ancestors Parent chain, closest first.
 * @return {boolean}
 */
function dispatchEventInternal(target, e, ancestors) {
  const type = typeof e === 'string' ? e : /** @type {{type: string}} */ (e).type;
  /** @type {!Event} */
  let event;

  if (typeof e === 'string') {
    event = new Event(e, target);
  } else if (!(e instanceof Event)) {
    event = new Event(type, target);
    Object.assign(event, e);
  } else {
    event = e;
    event.target = event.target || target;
  }

  let result = true;

  for (let i = ancestors.length - 1; !event.hasPropagationStopped() && i >= 0; i--) {
    event.currentTarget = ancestors[i];
    result = ancestors[i].fireListeners(type, true, event) && result;
  }

  if (!event.hasPropagationStopped()) {
    event.currentTarget = target;
    result = target.fireListeners(type, true, event) && result;
    if (!event.hasPropagationStopped()) {
      result = target.fireListeners(type, false, event) && result;
    }
  }

  for (let i = 0; !event.hasPropagationStopped() && i < ancestors.length; i++) {
    event.currentTarget = ancestors[i];
    result = ancestors[i].fireListeners(type, false, event) && result;
  }

  return result;
}
