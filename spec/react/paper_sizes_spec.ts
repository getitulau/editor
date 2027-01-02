// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A host can open a custom sheet which is wider than some of the offered sizes.
 */
import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {page, userEvent} from 'vitest/browser';
import {EditorSession, EditorSessionContext, MenuBar, PageView, SidePanel, StatusBar} from '../../src/react/index.ts';
import {waitFor} from '../helpers.ts';

it('shows custom paper in each control and disables sheets too small for the margins', async () => {
  const session = new EditorSession({
    title: 'Sheet', content: [],
    settings: {type: 'pages', paperSize: {width: 12, height: 8}, margins: {left: 3, right: 2}},
  });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    root.render(createElement(EditorSessionContext.Provider, {value: session},
        createElement(MenuBar, {onShowShortcuts: () => {}}), createElement(SidePanel),
        createElement(PageView), createElement(StatusBar)));
    await waitFor(() => session.getFormat().ready);
    await waitFor(() => container.querySelector('footer p')?.textContent?.endsWith(' · Custom') === true);
    const picker = page.getByRole('button', {name: /Page size/});
    expect(picker.element().textContent).toContain('Custom');
    await picker.click();
    await expect.element(page.getByRole('option', {name: 'Pocket Book'})).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
    await page.getByRole('button', {name: 'View', exact: true}).click();
    await page.getByRole('menuitem', {name: 'Page size'}).click();
    const custom = page.getByRole('menuitemradio', {name: 'Custom'});
    await expect.element(custom).toHaveAttribute('aria-checked', 'true');
    await expect.element(custom).toHaveAttribute('aria-disabled', 'true');
    await expect.element(page.getByRole('menuitemradio', {name: 'A5'})).toHaveAttribute('aria-disabled', 'true');
  } finally {
    root.unmount();
    session.dispose();
    container.remove();
  }
});
