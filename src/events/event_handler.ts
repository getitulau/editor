// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Keeps track of listeners so they can be removed together.
 * Create an EventHandler with the object listeners run on, add listeners
 * through it, and dispose it with its owner.
 */
import {Disposable} from '../utils/disposable.ts';
import {listen, listenOnce, unlisten} from './events.ts';
import type {Event} from './event.ts';
import type {EventSource, SourceListener} from './events.ts';
import type {Listener} from './event_target.ts';

/**
 * A listener added through an {@link EventHandler}.
 */
interface HandlerEntry {
  source: EventSource;
  type: string;
  listener: Listener<never>;
  capture: boolean;
}

/**
 * Adds listeners that run with one 'this' object, and removes all of them on
 * removeAll() or dispose().
 */
export class EventHandler extends Disposable {
  private readonly scope: object | null | undefined;

  private entries: HandlerEntry[] = [];

  /**
   * @param scope Value of 'this' in the listeners.
   */
  constructor(scope: object | null | undefined = undefined) {
    super();
    this.scope = scope;
  }

  /**
   * Adds a listener.
   * @param type Event type, or several.
   * @return This handler, for chaining.
   */
  listen<S extends EventSource, E extends Event = Event>(source: S, type: string | string[],
      listener: SourceListener<S, E>, capture = false): EventHandler {
    for (const item of Array.isArray(type) ? type : [type]) {
      listen(source, item, listener, capture, this.scope);
      this.entries.push({source, type: item, listener, capture: !!capture});
    }
    return this;
  }

  /**
   * Adds a listener that is removed after its first call.
   * @param type Event type, or several.
   * @return This handler, for chaining.
   */
  listenOnce<S extends EventSource, E extends Event = Event>(source: S, type: string | string[],
      listener: SourceListener<S, E>, capture = false): EventHandler {
    for (const item of Array.isArray(type) ? type : [type]) {
      listenOnce(source, item, listener, capture, this.scope);
      this.entries.push({source, type: item, listener, capture: !!capture});
    }
    return this;
  }

  /**
   * Removes a listener added with the same arguments.
   * @param type Event type, or several.
   * @param listener The listener, compared by identity.
   * @return This handler, for chaining.
   */
  unlisten(source: EventSource, type: string | string[], listener: Listener<never>, capture = false): EventHandler {
    for (const item of Array.isArray(type) ? type : [type]) {
      unlisten(source, item, listener, capture, this.scope);
      this.entries = this.entries.filter((entry) =>
          !(entry.source === source && entry.type === item && entry.listener === listener &&
            entry.capture === !!capture));
    }
    return this;
  }

  /**
   * Removes every listener added through this handler.
   */
  removeAll(): void {
    for (const entry of this.entries) {
      unlisten(entry.source, entry.type, entry.listener, entry.capture, this.scope);
    }
    this.entries = [];
  }

  protected override disposeInternal(): void {
    super.disposeInternal();
    this.removeAll();
  }
}
