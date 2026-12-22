// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Keyboard shortcuts. A shortcut is a string such as
 * 'meta+shift+z': modifiers (shift, ctrl, alt, meta) and one key named as in
 * {@link KeyNames}. Create a ShortcutHandler for an element, register
 * shortcuts with an identifier and listen to the event type getEventType()
 * returns for it.
 */
import {Event} from './event.ts';
import {EventHandler} from './event_handler.ts';
import {EventTarget} from './event_target.ts';
import {KeyCodes, KeyNames, normalizeKeyCode} from './key_codes.ts';
import type {BrowserEvent} from './browser_event.ts';
import type {EventSource} from './events.ts';

/**
 * Modifier bits of a keystroke.
 */
const Modifiers = {
  NONE: 0,
  SHIFT: 1,
  CTRL: 2,
  ALT: 4,
  META: 8,
} as const;

/**
 * Keys that never trigger a shortcut on their own.
 */
const MODIFIER_KEYS = new Set<number>([KeyCodes.SHIFT, KeyCodes.CTRL, KeyCodes.ALT, KeyCodes.META,
  KeyCodes.MAC_FF_META, KeyCodes.WIN_KEY_RIGHT]);

/**
 * Key codes by key name, built on first use.
 */
let keyCodesByName: Record<string, number> | null = null;

/**
 * Dispatches an event for a registered shortcut and prevents the browser's default action.
 */
export class ShortcutHandler extends EventTarget {
  /** Shortcut identifiers by keystroke. */
  private readonly shortcuts = new Map<string, string>();

  private readonly handler = new EventHandler(this);

  /**
   * @param keyTarget Element to listen to.
   */
  constructor(keyTarget: EventSource) {
    super();
    this.handler.listen(keyTarget, 'keydown', this.handleKeyDown);
  }

  /**
   * Registers shortcuts that trigger the same identifier.
   * @param identifier Name that determines the event type.
   * @param shortcuts Shortcut strings, ex. 'ctrl+shift+z'.
   */
  registerShortcut(identifier: string, ...shortcuts: string[]): void {
    for (const shortcut of shortcuts) {
      this.shortcuts.set(parseShortcut(shortcut), identifier);
    }
  }

  /**
   * @param identifier Shortcut identifier.
   * @return The type of the event dispatched for this shortcut only.
   */
  getEventType(identifier: string): string {
    return 'shortcut_' + identifier;
  }

  protected override disposeInternal(): void {
    super.disposeInternal();
    this.handler.dispose();
    this.shortcuts.clear();
  }

  /** Sends the shortcut event with the element where the key was pressed as its target. */
  private handleKeyDown(e: BrowserEvent): void {
    const keyCode = normalizeKeyCode(e.keyCode);
    if (MODIFIER_KEYS.has(keyCode)) {
      return;
    }

    const identifier = this.shortcuts.get(makeStroke(keyCode, getModifiers(e)));
    if (identifier === undefined) {
      return;
    }

    e.preventDefault();
    this.dispatchEvent(new Event(this.getEventType(identifier), e.target));
  }
}

/**
 * Parses a shortcut string into a keystroke.
 * @param shortcut Ex. 'ctrl+shift+z'.
 * @return Map key of the keystroke.
 * @throws {Error} If the string has no key, several keys or an unknown key.
 */
export function parseShortcut(shortcut: string): string {
  const keys = shortcut.replace(/[ +]*\+[ +]*/g, '+').trim().toLowerCase().split('+');
  let modifiers: number = Modifiers.NONE;
  let keyCode;

  for (const key of keys) {
    switch (key) {
      case 'shift':
        modifiers |= Modifiers.SHIFT;
        continue;
      case 'ctrl':
        modifiers |= Modifiers.CTRL;
        continue;
      case 'alt':
        modifiers |= Modifiers.ALT;
        continue;
      case 'meta':
        modifiers |= Modifiers.META;
        continue;
    }

    if (keyCode !== undefined) {
      throw new Error(`A shortcut can have only one non-modifier key: ${shortcut}`);
    }
    keyCode = getKeyCode(key);
    if (keyCode === undefined) {
      throw new Error(`Unknown key "${key}" in shortcut ${shortcut}`);
    }
  }

  if (keyCode === undefined) {
    throw new Error(`Shortcut has no key: ${shortcut}`);
  }
  return makeStroke(keyCode, modifiers);
}

/**
 * @param name Key name.
 * @return The key code.
 */
function getKeyCode(name: string): number | undefined {
  if (!keyCodesByName) {
    keyCodesByName = {};
    for (const keyCode of Object.keys(KeyNames)) {
      keyCodesByName[KeyNames[Number(keyCode)]] = normalizeKeyCode(Number(keyCode));
    }
  }
  return keyCodesByName[name];
}

/**
 * @return Modifier bits of the event.
 */
function getModifiers(e: BrowserEvent): number {
  return (e.shiftKey ? Modifiers.SHIFT : 0) |
      (e.ctrlKey ? Modifiers.CTRL : 0) |
      (e.altKey ? Modifiers.ALT : 0) |
      (e.metaKey ? Modifiers.META : 0);
}

/**
 * @return Map key of a keystroke.
 */
function makeStroke(keyCode: number, modifiers: number): string {
  return `${keyCode}:${modifiers}`;
}
