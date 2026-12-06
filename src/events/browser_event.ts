// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Wrapper for native DOM events, with the fields the editor's
 * handlers read and a writable keyCode. Listeners added with listen() receive
 * a BrowserEvent; getBrowserEvent() returns the native event.
 */
import {Event} from './event.ts';
import {IS_WEBKIT, platform} from '../utils/user_agent.ts';

/**
 * Fields read from a native event of any kind: mouse, keyboard or touch.
 */
type NativeEventFields = Partial<MouseEvent & KeyboardEvent & TouchEvent>;

/**
 * Mouse buttons, as in MouseEvent.button.
 */
export const MouseButton = {
  LEFT: 0,
  MIDDLE: 1,
  RIGHT: 2,
} as const;

export type MouseButton = typeof MouseButton[keyof typeof MouseButton];

/**
 * A native DOM event wrapped for editor handlers.
 */
export class BrowserEvent extends Event {
  /** Element that the pointer moved from or to, for mouseover and mouseout. */
  relatedTarget: Node | null = null;

  offsetX = 0;

  offsetY = 0;

  clientX = 0;

  clientY = 0;

  screenX = 0;

  screenY = 0;

  button = 0;

  key = '';

  /**
   * Legacy key code. Handlers may rewrite it to hand an event to another
   * handler.
   */
  keyCode = 0;

  charCode = 0;

  ctrlKey = false;

  altKey = false;

  shiftKey = false;

  metaKey = false;

  /**
   * Whether the platform's shortcut modifier is pressed: Cmd on macOS, Ctrl
   * elsewhere.
   */
  platformModifierKey = false;

  private event: globalThis.Event | null = null;

  /**
   * @param event The native event.
   * @param currentTarget The object whose listener handles the event.
   */
  constructor(event: Event | globalThis.Event | null = null, currentTarget: object | null = null) {
    super(event ? event.type : '');

    if (event) {
      this.init(event as globalThis.Event, currentTarget);
    }
  }

  /**
   * Copies the fields of a native event.
   */
  init(event: globalThis.Event, currentTarget: object | null = null): void {
    const e = event as NativeEventFields;
    const touch = e.changedTouches && e.changedTouches.length ? e.changedTouches[0] : null;

    this.type = event.type;
    this.target = event.target;
    this.currentTarget = currentTarget;
    this.relatedTarget = (e.relatedTarget as Node | null | undefined) || null;

    if (touch) {
      this.clientX = touch.clientX !== undefined ? touch.clientX : touch.pageX;
      this.clientY = touch.clientY !== undefined ? touch.clientY : touch.pageY;
      this.screenX = touch.screenX || 0;
      this.screenY = touch.screenY || 0;
    } else {
      this.offsetX = e.offsetX || 0;
      this.offsetY = e.offsetY || 0;
      this.clientX = e.clientX !== undefined ? e.clientX : (e.pageX || 0);
      this.clientY = e.clientY !== undefined ? e.clientY : (e.pageY || 0);
      this.screenX = e.screenX || 0;
      this.screenY = e.screenY || 0;
    }

    this.button = e.button || 0;
    this.keyCode = e.keyCode || 0;
    this.key = e.key || '';
    this.charCode = e.charCode || (event.type === 'keypress' ? e.keyCode! : 0);
    this.ctrlKey = !!e.ctrlKey;
    this.altKey = !!e.altKey;
    this.shiftKey = !!e.shiftKey;
    this.metaKey = !!e.metaKey;
    this.platformModifierKey = platform.isMac ? !!e.metaKey : !!e.ctrlKey;
    this.event = event;

    if (event.defaultPrevented) {
      super.preventDefault();
    }
  }

  /**
   * @return The native event.
   */
  getBrowserEvent(): globalThis.Event | null {
    return this.event;
  }

  override stopPropagation(): void {
    super.stopPropagation();
    if (this.event) {
      this.event.stopPropagation();
    }
  }

  override preventDefault(): void {
    super.preventDefault();
    if (this.event) {
      this.event.preventDefault();
    }
  }

  /**
   * @return Whether the event was caused by the mouse button.
   */
  isButton(button: MouseButton): boolean {
    return this.button === button;
  }

  /**
   * Whether the event was caused by the primary button, not counting Ctrl+click
   * on macOS, which opens the context menu.
   */
  isMouseActionButton(): boolean {
    return this.isButton(MouseButton.LEFT) && !(IS_WEBKIT && platform.isMac && this.ctrlKey);
  }
}
