// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Event target for editor objects. Events are captured from the
 * root of the parent chain down to the target, then bubble back up, so a
 * component's events reach its ancestors. Extend EventTarget, set a parent with
 * setParentEventTarget() and call dispatchEvent().
 */
import {Disposable} from '../utils/disposable.ts';
import {Event} from './event.ts';

/**
 * Called with the event: an Event, or the subclass its type is dispatched with, which the listener's parameter
 * names. Returning false makes dispatchEvent() return false.
 */
export type Listener<E extends Event = Event> = (event: E) => unknown;

/**
 * What dispatchEvent() takes: an event type, an event, or a plain object with a type whose other fields are copied
 * to the event.
 */
export type EventLike = string | Event | {type: string};

/**
 * A registered listener. It is also the key returned by listen().
 */
export interface ListenerKey {
  type: string;
  listener: Listener<never>;
  capture: boolean;
  scope: object | null | undefined;
  callOnce: boolean;
  removed: boolean;
}

/**
 * Maximum length of a parent chain, to detect cycles.
 */
const MAX_ANCESTORS = 1000;

/**
 * Object that dispatches events to listeners, optionally through a chain of
 * parent event targets.
 */
export class EventTarget extends Disposable {
  /** Listeners by event type. */
  private readonly listeners: Record<string, ListenerKey[]> = {};

  private parentEventTarget: EventTarget | null = null;

  /**
   * @return The parent that events bubble up to.
   */
  getParentEventTarget(): EventTarget | null {
    return this.parentEventTarget;
  }

  /**
   * Sets the parent that events bubble up to.
   */
  setParentEventTarget(parent: EventTarget | null): void {
    this.parentEventTarget = parent;
  }

  /**
   * Adds a listener. Adding the same listener, phase and scope again returns
   * the existing key.
   * @param type Event type.
   * @param listener Called with the event.
   * @param useCapture Listen in the capture phase.
   * @param scope Value of 'this' in the listener; the target by default.
   */
  listen<E extends Event = Event>(type: string, listener: Listener<E>, useCapture = false,
      scope: object | null | undefined = undefined): ListenerKey {
    return this.addListener(type, listener, false, useCapture, scope);
  }

  /**
   * Adds a listener that is removed after its first call.
   * @param type Event type.
   * @param listener Called with the event.
   * @param useCapture Listen in the capture phase.
   * @param scope Value of 'this' in the listener.
   */
  listenOnce<E extends Event = Event>(type: string, listener: Listener<E>, useCapture = false,
      scope: object | null | undefined = undefined): ListenerKey {
    return this.addListener(type, listener, true, useCapture, scope);
  }

  /**
   * Removes a listener added with the same arguments.
   * @param type Event type.
   * @return Whether a listener was removed.
   */
  unlisten<E extends Event = Event>(type: string, listener: Listener<E>, useCapture = false,
      scope: object | null | undefined = undefined): boolean {
    const listeners = this.listeners[type];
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
      delete this.listeners[type];
    }
    return true;
  }

  /**
   * Removes a listener by the key listen() returned.
   * @return Whether a listener was removed.
   */
  unlistenByKey(key: ListenerKey): boolean {
    const listeners = this.listeners[key.type];
    const index = listeners ? listeners.indexOf(key) : -1;
    if (index < 0) {
      return false;
    }

    key.removed = true;
    listeners.splice(index, 1);
    if (listeners.length === 0) {
      delete this.listeners[key.type];
    }
    return true;
  }

  /**
   * Removes all listeners, or all listeners of one type.
   * @return The number of removed listeners.
   */
  removeAllListeners(type: string | undefined = undefined): number {
    let count = 0;
    for (const listenerType of Object.keys(this.listeners)) {
      if (type === undefined || listenerType === type) {
        for (const key of this.listeners[listenerType]) {
          key.removed = true;
          count++;
        }
        delete this.listeners[listenerType];
      }
    }
    return count;
  }

  /**
   * @param type Event type; any type by default.
   * @param capture Phase; any phase by default.
   * @return Whether there are matching listeners.
   */
  hasListener(type: string | undefined = undefined, capture: boolean | undefined = undefined): boolean {
    const types = type === undefined ? Object.keys(this.listeners) : [type];
    return types.some((listenerType) => (this.listeners[listenerType] || []).some(
        (key) => capture === undefined || key.capture === capture));
  }

  /**
   * Dispatches an event to this target and its parent chain.
   * @param e The event. Its type is a parameter so that an object literal can carry fields besides its type.
   * @return False if a listener returned false or called preventDefault(), true
   *     otherwise.
   */
  dispatchEvent<T extends EventLike>(e: T): boolean {
    const ancestors: EventTarget[] = [];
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
   * @param type Event type.
   * @param capture Phase.
   * @return False if a listener returned false or the default was prevented.
   */
  fireListeners(type: string, capture: boolean, event: Event): boolean {
    const listeners = this.listeners[type];
    if (!listeners) {
      return true;
    }

    let result = true;
    for (const key of [...listeners]) {
      if (!key.removed && key.capture === capture) {
        if (key.callOnce) {
          this.unlistenByKey(key);
        }
        result = (key.listener as Listener).call(key.scope || this, event) !== false && result;
      }
    }
    return result && !event.defaultPrevented;
  }

  /**
   * Native EventTarget API, so code that only knows DOM events can listen too.
   */
  addEventListener<E extends Event = Event>(type: string, listener: Listener<E> | {handleEvent: Listener<E>} | null,
      options: boolean | AddEventListenerOptions | undefined = undefined): void {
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
   */
  removeEventListener<E extends Event = Event>(type: string,
      listener: Listener<E> | {handleEvent: Listener<E>} | null,
      options: boolean | EventListenerOptions | undefined = undefined): void {
    if (listener) {
      const fn = typeof listener === 'function' ? listener : listener.handleEvent;
      const capture = typeof options === 'object' ? !!options.capture : !!options;
      this.unlisten(type, fn, capture, typeof listener === 'function' ? undefined : listener);
    }
  }

  protected override disposeInternal(): void {
    super.disposeInternal();
    this.removeAllListeners();
    this.parentEventTarget = null;
  }

  private addListener(type: string, listener: Listener<never>, callOnce: boolean, useCapture: boolean,
      scope: object | null | undefined): ListenerKey {
    const listeners = this.listeners[type] || (this.listeners[type] = []);
    const index = findListenerIndex(listeners, listener, useCapture, scope);

    if (index > -1) {
      const key = listeners[index];
      if (!callOnce) {
        key.callOnce = false;
      }
      return key;
    }

    const key: ListenerKey = {
      type,
      listener,
      capture: !!useCapture,
      scope,
      callOnce,
      removed: false,
    };
    listeners.push(key);
    return key;
  }
}

/**
 * @return Index of the live listener with these arguments, or -1.
 */
function findListenerIndex(listeners: ListenerKey[], listener: Listener<never>, useCapture: boolean,
    scope: object | null | undefined): number {
  return listeners.findIndex((key) =>
      !key.removed && key.listener === listener && key.capture === !!useCapture && key.scope === scope);
}

/**
 * Runs the capture phase from the root ancestor down to the target, then the
 * bubble phase from the target up to the root.
 * @param ancestors Parent chain, closest first.
 */
function dispatchEventInternal(target: EventTarget, e: EventLike, ancestors: EventTarget[]): boolean {
  const type = typeof e === 'string' ? e : e.type;
  let event: Event;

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
