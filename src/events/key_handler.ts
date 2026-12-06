// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Dispatches a 'key' event for every keydown on an element, with
 * a normalized key code that handlers can read and rewrite. Create a
 * KeyHandler for the element and listen to KeyEventType.KEY on it.
 */
import {BrowserEvent} from './browser_event.ts';
import {EventHandler} from './event_handler.ts';
import {EventTarget} from './event_target.ts';
import {normalizeKeyCode} from './key_codes.ts';
import type {EventSource} from './events.ts';

/**
 * Key handler event types.
 */
export const KeyEventType = {
  KEY: 'key',
} as const;

export type KeyEventType = typeof KeyEventType[keyof typeof KeyEventType];

/**
 * A key event. preventDefault() and stopPropagation() reach the native
 * keydown event.
 */
export class KeyEvent extends BrowserEvent {
  /** Whether the key is held down and repeating. */
  repeat: boolean;

  /**
   * @param browserEvent Native keydown event.
   * @param currentTarget The key handler.
   */
  constructor(browserEvent: globalThis.Event, currentTarget: EventTarget | null = null) {
    super(browserEvent, currentTarget);

    this.type = KeyEventType.KEY;
    this.keyCode = normalizeKeyCode(this.keyCode);
    this.repeat = !!(browserEvent as KeyboardEvent).repeat;
  }
}

/**
 * Listens to keydown events on an element and dispatches {@link KeyEvent}s.
 */
export class KeyHandler extends EventTarget {
  private readonly handler = new EventHandler(this);

  private element: EventSource | null = null;

  /**
   * @param element Element to listen to; attach() can set it later.
   * @param capture Listen in the capture phase.
   */
  constructor(element: EventSource | null = null, capture = false) {
    super();

    if (element) {
      this.attach(element, capture);
    }
  }

  /**
   * Starts listening to an element, replacing the previous one.
   * @param capture Listen in the capture phase.
   */
  attach(element: EventSource, capture = false): void {
    this.detach();
    this.element = element;
    this.handler.listen(element, 'keydown', this.handleKeyDown, capture);
  }

  /**
   * Stops listening to the element.
   */
  detach(): void {
    this.handler.removeAll();
    this.element = null;
  }

  /**
   * @return The element the handler listens to.
   */
  getElement(): EventSource | null {
    return this.element;
  }

  protected override disposeInternal(): void {
    super.disposeInternal();
    this.handler.dispose();
    this.element = null;
  }

  private handleKeyDown(e: BrowserEvent): void {
    const browserEvent = e.getBrowserEvent();
    if (browserEvent) {
      this.dispatchEvent(new KeyEvent(browserEvent, this));
    }
  }
}
