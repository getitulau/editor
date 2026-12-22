// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/selection/selection_overlay.ts.
 */
import {dispose} from '../../src/utils/disposable.ts';
import {SelectionOverlay} from '../../src/selection/selection_overlay.ts';

describe('SelectionOverlay', () => {
  it('should render', () => {
    let overlay = new SelectionOverlay(50, 60, 150);
    overlay.render(document.body);

    const element = document.querySelector<HTMLElement>('.' + SelectionOverlay.CSS_CLASS);
    expect(element).toBeInstanceOf(HTMLElement);
    expect(element!.style.left).toBe('50px');
    expect(element!.style.right).toBe('60px');
    expect(element!.style.width).toBe('150px');

    dispose(overlay);
  });
});
