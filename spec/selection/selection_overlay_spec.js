// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/selection/selection_overlay.ts.
 */
import {getStyle} from '../../src/utils/style.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {SelectionOverlay} from '../../src/selection/selection_overlay.ts';


describe('SelectionOverlay', () => {
  it('should render', () => {
    let overlay = new SelectionOverlay(50, 60, 150);
    overlay.render(document.body);

    let overlayElement =
        document.querySelector('.' + SelectionOverlay.CSS_CLASS);

    expect(overlayElement).toEqual(expect.any(Element));
    expect(getStyle(overlayElement, 'left')).toEqual('50px');
    expect(getStyle(overlayElement, 'right')).toEqual('60px');
    expect(getStyle(overlayElement, 'width')).toEqual('150px');

    dispose(overlay);
  });
});
