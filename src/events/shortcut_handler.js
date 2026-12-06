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
import {BrowserEvent} from './browser_event.js';
import {Event} from './event.js';
import {EventHandler} from './event_handler.js';
import {EventSource} from './events.js';
import {EventTarget} from './event_target.js';
import {KeyCodes, KeyNames, normalizeKeyCode} from './key_codes.js';

/**
 * Shortcut handler event types.
 * @enum {string}
 */
export const ShortcutEventType = {
  /** Dispatched for every triggered shortcut. */
  SHORTCUT_TRIGGERED: 'shortcut',
  /** Prefix of the event type dispatched for one shortcut identifier. */
  SHORTCUT_PREFIX: 'shortcut_',
};

/**
 * Modifier bits of a keystroke.
 * @enum {number}
 */
const Modifiers = {
  NONE: 0,
  SHIFT: 1,
  CTRL: 2,
  ALT: 4,
  META: 8,
};

/**
 * Keys that never trigger a shortcut on their own.
 * @const {!Set<number>}
 */
const MODIFIER_KEYS = new Set([KeyCodes.SHIFT, KeyCodes.CTRL, KeyCodes.ALT, KeyCodes.META, KeyCodes.MAC_FF_META,
  KeyCodes.WIN_KEY_RIGHT]);

/**
 * Key codes by key name, built on first use.
 * @type {?Object<string, number>}
 */
let keyCodesByName = null;

/**
 * @param {string} name Key name.
 * @return {number|undefined} The key code.
 */
function getKeyCode(name) {
  if (!keyCodesByName) {
    keyCodesByName = {};
    for (const keyCode of Object.keys(KeyNames)) {
      keyCodesByName[KeyNames[Number(keyCode)]] = normalizeKeyCode(Number(keyCode));
    }
  }
  return keyCodesByName[name];
}

/**
 * Event for a triggered shortcut.
 */
export class ShortcutEvent extends Event {
  /**
   * @param {string} type Event type.
   * @param {string} identifier Identifier of the triggered shortcut.
   * @param {?Object=} target The element the key was pressed in.
   */
  constructor(type, identifier, target = undefined) {
    super(type, target);

    /**
     * Identifier of the triggered shortcut.
     * @const {string}
     */
    this.identifier = identifier;
  }
}

/**
 * Listens to keydown events on an element and dispatches a
 * {@link ShortcutEvent} when a registered shortcut is pressed. The default
 * browser action of a triggered shortcut is always prevented.
 */
export class ShortcutHandler extends EventTarget {
  /**
   * @param {!EventSource} keyTarget Element to listen to.
   */
  constructor(keyTarget) {
    super();

    /**
     * Shortcut identifiers by keystroke.
     * @const {!Map<string, string>}
     * @private
     */
    this.shortcuts_ = new Map();

    /**
     * @const {!EventHandler}
     * @private
     */
    this.handler_ = new EventHandler(this);
    this.handler_.listen(keyTarget, 'keydown', this.handleKeyDown_);
  }

  /**
   * Registers shortcuts that trigger the same identifier.
   * @param {string} identifier Identifier dispatched with the event.
   * @param {...string} shortcuts Shortcut strings, ex. 'ctrl+shift+z'.
   */
  registerShortcut(identifier, ...shortcuts) {
    for (const shortcut of shortcuts) {
      this.shortcuts_.set(parseShortcut(shortcut), identifier);
    }
  }

  /**
   * Removes all registered shortcuts.
   */
  unregisterAll() {
    this.shortcuts_.clear();
  }

  /**
   * @param {string} identifier Shortcut identifier.
   * @return {string} The type of the event dispatched for this shortcut only.
   */
  getEventType(identifier) {
    return ShortcutEventType.SHORTCUT_PREFIX + identifier;
  }

  /**
   * @param {!BrowserEvent} e
   * @private
   */
  handleKeyDown_(e) {
    const keyCode = normalizeKeyCode(e.keyCode);
    if (MODIFIER_KEYS.has(keyCode)) {
      return;
    }

    const identifier = this.shortcuts_.get(makeStroke(keyCode, getModifiers(e)));
    if (identifier === undefined) {
      return;
    }

    e.preventDefault();
    this.dispatchEvent(new ShortcutEvent(ShortcutEventType.SHORTCUT_TRIGGERED, identifier, e.target));
    this.dispatchEvent(new ShortcutEvent(this.getEventType(identifier), identifier, e.target));
  }

  /** @override */
  disposeInternal() {
    super.disposeInternal();
    this.handler_.dispose();
    this.shortcuts_.clear();
  }
}

/**
 * @param {!BrowserEvent} e
 * @return {number} Modifier bits of the event.
 */
function getModifiers(e) {
  return (e.shiftKey ? Modifiers.SHIFT : 0) |
      (e.ctrlKey ? Modifiers.CTRL : 0) |
      (e.altKey ? Modifiers.ALT : 0) |
      (e.metaKey ? Modifiers.META : 0);
}

/**
 * @param {number} keyCode
 * @param {number} modifiers
 * @return {string} Map key of a keystroke.
 */
function makeStroke(keyCode, modifiers) {
  return `${keyCode}:${modifiers}`;
}

/**
 * Parses a shortcut string into a keystroke.
 * @param {string} shortcut Ex. 'ctrl+shift+z'.
 * @return {string} Map key of the keystroke.
 * @throws {!Error} If the string has no key, several keys or an unknown key.
 */
export function parseShortcut(shortcut) {
  const keys = shortcut.replace(/[ +]*\+[ +]*/g, '+').trim().toLowerCase().split('+');
  let modifiers = Modifiers.NONE;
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
