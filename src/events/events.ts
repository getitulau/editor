// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Listening to events on DOM nodes, windows and editor event
 * targets with one API: listen(), listenOnce() and unlisten(). Native DOM
 * events reach listeners wrapped in a {@link BrowserEvent}.
 */
import {BrowserEvent} from './browser_event.ts';
import {EventTarget} from './event_target.ts';
import type {Event} from './event.ts';
import type {Listener} from './event_target.ts';

/**
 * An object events can be listened to on.
 */
export type EventSource = EventTarget | Node | Window | globalThis.EventTarget;

/**
 * The listener a source takes. On an editor event target it receives an Event, or the subclass its type is
 * dispatched with, which the listener's parameter names. On a DOM node, a window or another native event target it
 * receives a BrowserEvent.
 */
export type SourceListener<S extends EventSource, E extends Event> =
    Listener<S extends EventTarget ? E : BrowserEvent>;

/**
 * A listener on a native event target.
 */
interface NativeListener {
  type: string;
  listener: Listener<never>;
  capture: boolean;
  scope: object | null | undefined;
  callOnce: boolean;
  proxy: (event: globalThis.Event) => void;
}

/**
 * Listeners added to native event targets.
 */
const nativeListeners = new WeakMap<object, NativeListener[]>();

/**
 * Adds a listener.
 * @param type Event type, or several.
 * @param listener Called with the event.
 * @param capture Listen in the capture phase.
 * @param scope Value of 'this' in the listener; the source by default.
 */
export function listen<S extends EventSource, E extends Event = Event>(source: S, type: string | string[],
    listener: SourceListener<S, E>, capture = false, scope: object | null | undefined = undefined): void {
  addListener(source, type, listener, false, capture, scope);
}

/**
 * Adds a listener that is removed after its first call.
 * @param type Event type, or several.
 * @param listener Called with the event.
 * @param capture Listen in the capture phase.
 * @param scope Value of 'this' in the listener.
 */
export function listenOnce<S extends EventSource, E extends Event = Event>(source: S, type: string | string[],
    listener: SourceListener<S, E>, capture = false, scope: object | null | undefined = undefined): void {
  addListener(source, type, listener, true, capture, scope);
}

/**
 * Removes a listener added with the same arguments.
 * @param type Event type, or several.
 * @param listener The listener, compared by identity.
 * @return Whether a listener was removed.
 */
export function unlisten(source: EventSource, type: string | string[], listener: Listener<never>, capture = false,
    scope: object | null | undefined = undefined): boolean {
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
  const eventType = type;
  const index = listeners.findIndex((item) => matches(item, eventType, listener, !!capture, scope));
  if (index < 0) {
    return false;
  }

  const [item] = listeners.splice(index, 1);
  (source as globalThis.EventTarget).removeEventListener(eventType, item.proxy, item.capture);
  return true;
}

/**
 * Adds a listener once per source, type, listener, phase and scope. Adding it
 * again with listen() makes a pending one-time listener permanent.
 */
function addListener(source: EventSource, type: string | string[], listener: Listener<never>, callOnce: boolean,
    capture: boolean, scope: object | null | undefined): void {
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

  const eventType = type;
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

  const item = {type: eventType, listener, capture: !!capture, scope, callOnce} as NativeListener;
  item.proxy = (nativeEvent) => {
    if (item.callOnce) {
      unlisten(source, eventType, listener, capture, scope);
    }
    (item.listener as Listener<BrowserEvent>).call(scope || source, new BrowserEvent(nativeEvent, source));
  };
  listeners.push(item);
  (source as globalThis.EventTarget).addEventListener(eventType, item.proxy, !!capture);
}

function matches(item: NativeListener, type: string, listener: Listener<never>, capture: boolean,
    scope: object | null | undefined): boolean {
  return item.type === type && item.listener === listener && item.capture === !!capture && item.scope === scope;
}
