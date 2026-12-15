// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Browser and platform detection, for the few places where
 * feature detection is not possible. Import the flags you need, such as
 * IS_FIREFOX or platform.isMac.
 */

const USER_AGENT = navigator.userAgent;

/**
 * Platform flags. Tests may override them to exercise platform-specific code.
 */
export const platform = {
  /**
   * Whether the platform is macOS, where Cmd replaces Ctrl in shortcuts. iPads
   * that request desktop sites report a Macintosh user agent too.
   */
  isMac: USER_AGENT.includes('Macintosh'),

  /** Whether the platform is Windows, where Ctrl+Right moves to the start of the next word. */
  isWindows: USER_AGENT.includes('Windows NT'),
};

/** Whether the browser is Firefox. */
export const IS_FIREFOX = /Firefox\//.test(USER_AGENT);

/** Whether the browser engine is WebKit or Blink (Safari, Chrome, Edge). */
export const IS_WEBKIT = /AppleWebKit\//.test(USER_AGENT);

/** Whether the browser is Chrome or another Chromium-based browser. */
export const IS_CHROME = /Chrome\/|CriOS\//.test(USER_AGENT);
