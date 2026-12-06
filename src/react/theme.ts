// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The interface's theme. Menus, tooltips and dialogs render at the end of the page, outside the
 * editor's root element, so they read the theme from this context and add its class themselves.
 */
import {createContext, useContext} from 'react';

export type Theme = 'light' | 'dark';

export const ThemeContext = createContext<Theme>('light');

/** @return The classes of an element rendered outside the editor's root: its own, the layer's and the theme's. */
export function useLayerClass(className: string): string {
  const theme = useContext(ThemeContext);
  return `${className} itulau-ui-layer itulau-ui--${theme}`;
}
