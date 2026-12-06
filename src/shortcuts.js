// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The editor's keyboard shortcuts: an identifier for each, its keys for the current
 * platform, and the readable form of those keys. The editor registers SHORTCUTS_CONFIGURATION_MAP with
 * its shortcut handler.
 */
import {platform} from './utils/user_agent.ts';

/**
 * Readable forms of the key names that shortcut strings use.
 * @type {!Map<string, string>}
 */
const KeyNamesToReadableString = new Map([
  ['meta', '⌘'],
  ['win', '⊞'],
  ['open-square-bracket', '['],
  ['close-square-bracket', ']'],
  ['single-quote', '\''],
  ['semicolon', ';'],
  ['pg-up', 'Page up'],
  ['pg-down', 'Page down'],
  ['equals', '='],
  ['num-0', '0'],
  ['num-1', '1'],
  ['num-2', '2'],
  ['num-3', '3'],
  ['num-4', '4'],
  ['num-5', '5'],
  ['num-6', '6'],
  ['num-7', '7'],
  ['num-8', '8'],
  ['num-9', '9'],
  ['num-multiply', '*'],
  ['num-plus', '+'],
  ['num-minus', '-'],
  ['num-period', '.'],
  ['num-division', '/'],
]);

/**
 * The command key: Command on macOS, Control elsewhere.
 * @const {string}
 */
const CMD_BUTTON = platform.isMac ? 'meta' : 'ctrl';

/**
 * Shortcut identifiers, which are also their readable names.
 * @enum {string}
 */
export const Identifiers = {
  BOLD: 'Bold',
  ITALIC: 'Italic',
  SELECT_ALL: 'Select all',
  INCREASE_INDENT: 'Increase indent',
  DECREASE_INDENT: 'Decrease indent',
  UNDO: 'Undo',
  REDO: 'Redo',
  STRIKETHROUGH: 'Strikethrough',
  UNDERLINE: 'Underline',
  SUPERSCRIPT: 'Superscript',
  SUBSCRIPT: 'Subscript'
};

/**
 * The keys of each shortcut.
 * @const {!Map<string, string>}
 */
export const SHORTCUTS_CONFIGURATION_MAP = new Map([
  [Identifiers.BOLD, `${CMD_BUTTON}+b`],
  [Identifiers.ITALIC, `${CMD_BUTTON}+i`],
  [Identifiers.SELECT_ALL, `${CMD_BUTTON}+a`],
  [Identifiers.INCREASE_INDENT, `${CMD_BUTTON}+close-square-bracket`],
  [Identifiers.DECREASE_INDENT, `${CMD_BUTTON}+open-square-bracket`],
  [Identifiers.UNDO, `${CMD_BUTTON}+z`],
  [Identifiers.REDO, `${CMD_BUTTON}+shift+z`],
  [Identifiers.STRIKETHROUGH, `${CMD_BUTTON}+\\`],
  [Identifiers.UNDERLINE, `${CMD_BUTTON}+u`],
  [Identifiers.SUPERSCRIPT, `${CMD_BUTTON}+.`],
  [Identifiers.SUBSCRIPT, `${CMD_BUTTON}+,`],
]);

/**
 * @param {!Identifiers} identifier The shortcut.
 * @return {string} Its keys as people read them, such as '⌘+B'.
 */
export const getReadableShortcut = (identifier) => {
  const shortcut = SHORTCUTS_CONFIGURATION_MAP.get(identifier);
  return shortcut.split('+').map(value =>
    KeyNamesToReadableString.has(value) ? KeyNamesToReadableString.get(value) : value
  ).join('+').toUpperCase();
};
