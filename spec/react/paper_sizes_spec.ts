// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Paper controls in a host layout, with custom page sizes and the host's language.
 */
import {createElement} from 'react';
import type {SubmitEvent} from 'react';
import {I18nProvider} from 'react-aria-components';
import {createRoot} from 'react-dom/client';
import {page, userEvent} from 'vitest/browser';
import {EditorSession, EditorSessionContext, MenuBar, PageView, SidePanel, StatusBar} from '../../src/react/index.ts';
import {waitFor} from '../helpers.ts';

it('shows custom paper in each control and disables sheets too small for the margins', async () => {
  const session = new EditorSession({
    title: 'Sheet', content: [],
    settings: {type: 'pages', paperSize: {width: 12, height: 8}, margins: {left: 4, right: 3.5}},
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
    await expect.element(page.getByRole('menuitemradio', {name: 'A4'})).not.toHaveAttribute('aria-disabled');
    await expect.element(page.getByRole('menuitemradio', {name: 'A5'})).toHaveAttribute('aria-disabled', 'true');
  } finally {
    root.unmount();
    session.dispose();
    container.remove();
  }
});

it('opens Page size to the right in a host with an Arabic locale', async () => {
  const session = new EditorSession({title: 'Sheet', content: [], settings: {type: 'pages'}});
  const container = document.createElement('div');
  container.className = 'itulau-ui';
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    const controls = createElement(EditorSessionContext.Provider, {value: session},
        createElement(MenuBar, {onShowShortcuts: () => {}}), createElement(PageView));
    root.render(createElement(I18nProvider, {locale: 'ar', children: controls}));
    await waitFor(() => session.getFormat().ready);
    await page.getByRole('button', {name: 'View', exact: true}).click();
    await expect.element(page.getByRole('menu', {name: 'View', exact: true})).toHaveFocus();
    await userEvent.keyboard('{End}{ArrowRight}');
    await expect.element(page.getByRole('menu', {name: 'Page size'})).toBeVisible();
    await userEvent.keyboard('{ArrowLeft}');
    await expect.element(page.getByRole('menuitem', {name: 'Page size'})).toHaveFocus();
  } finally {
    root.unmount();
    session.dispose();
    container.remove();
  }
});

it('applies Page setup without submitting a host form around the editor', async () => {
  const session = new EditorSession({title: 'Sheet', content: [], settings: {type: 'pages'}});
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const submit = vi.fn((event: SubmitEvent<HTMLFormElement>) => event.preventDefault());
  try {
    root.render(createElement('form', {onSubmit: submit}, createElement(EditorSessionContext.Provider, {value: session},
        createElement(SidePanel), createElement(PageView))));
    await waitFor(() => session.getFormat().ready);
    await page.getByRole('button', {name: 'Page setup…'}).click();
    await userEvent.fill(page.getByRole('textbox', {name: 'Left in'}), '2');
    await page.getByRole('button', {name: 'Apply'}).click();
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    expect(session.getInfo().margins.left).toBe(2);
    expect(submit).not.toHaveBeenCalled();
  } finally {
    root.unmount();
    session.dispose();
    container.remove();
  }
});
