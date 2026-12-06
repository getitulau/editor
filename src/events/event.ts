// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class for events dispatched by {@link EventTarget}.
 * Extend Event for events that carry data, and pass an instance or a type
 * string to EventTarget#dispatchEvent().
 */

/**
 * Events whose propagation was stopped. The flag stays off the events, so the fields EventTarget#dispatchEvent()
 * copies from a plain object can't set it.
 */
const stoppedEvents = new WeakSet<Event>();

/**
 * An event with a type, the object that dispatched it and the object whose
 * listeners currently handle it.
 */
export class Event {
  /** Event type. */
  type: string;

  /** The object that dispatched the event. */
  target: object | null | undefined;

  /** The object whose listeners currently handle the event. */
  currentTarget: object | null | undefined;

  /** Whether preventDefault() was called. */
  defaultPrevented = false;

  /**
   * @param type Event type.
   * @param target The object that dispatched the event.
   */
  constructor(type: string, target: object | null | undefined = undefined) {
    this.type = type;
    this.target = target;
    this.currentTarget = target;
  }

  /**
   * @return Whether stopPropagation() was called.
   */
  hasPropagationStopped(): boolean {
    return stoppedEvents.has(this);
  }

  /**
   * Stops the event from reaching the remaining capture or bubble targets.
   */
  stopPropagation(): void {
    stoppedEvents.add(this);
  }

  /**
   * Marks the default action as prevented.
   */
  preventDefault(): void {
    this.defaultPrevented = true;
  }
}
