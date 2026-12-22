// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/ui/component.ts with DEBUG off, as in production builds: getElementStrict() throws
 * while the component has no root element.
 */
import {Component} from '../../src/ui/component.ts';

vi.mock('../../src/debug.ts', () => ({DEBUG: false}));

describe('Component without DEBUG', () => {
  it('throws from getElementStrict() before createDom()', () => {
    const component = new Component();

    expect(() => component.getElementStrict()).toThrow('The component has no root element.');
    component.dispose();
  });

  it('gives the element from getElementStrict() from createDom() until dispose()', () => {
    const component = new Component();
    component.createDom();
    const element = component.getElementStrict();
    expect(element.isConnected).toBe(false);

    component.render();
    expect(component.getElementStrict()).toBe(element);
    expect(element.isConnected).toBe(true);

    component.dispose();
    expect(() => component.getElementStrict()).toThrow('The component has no root element.');
  });
});
