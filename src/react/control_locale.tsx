// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Keep the English controls' arrow keys and popovers in the same order as their labels.
 * A host can render the controls separately and use a different language for its own interface.
 */
import type {ReactElement} from 'react';
import {I18nProvider} from 'react-aria-components';

/**
 * React Aria gets its arrow direction from the locale, independently of the direction in CSS. Its own labels for
 * screen readers, such as Dismiss, follow the locale too.
 */
export function englishControls(controls: ReactElement) {
  return <I18nProvider locale="en-US">{controls}</I18nProvider>;
}
