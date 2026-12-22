// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Opens the font controls in a host layout. Checks that a host can offer a newly registered
 * family while the picker is open and keep a document font outside the menu.
 */
import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {page} from 'vitest/browser';
import {FontLoadError, env, registerFontFamily} from '../../src/index.ts';
import {EditorSession, EditorSessionContext, FontFamilyPicker, FontWeightPicker, PageView}
  from '../../src/react/index.ts';
import {waitFor} from '../helpers.ts';
import regular from '../../assets/fonts/liberation_serif/LiberationSerif-Regular.ttf?no-inline';
import bold from '../../assets/fonts/liberation_serif/LiberationSerif-Bold.ttf?no-inline';

describe('Font controls in a host layout', () => {
  let container: HTMLElement;
  let root: ReturnType<typeof createRoot>;
  let session: EditorSession;
  const fonts = env.fonts;

  beforeEach(async () => {
    env.fonts = {Custom: {'Liberation Sans': ['n4']}, LoadOnly: {Roboto: ['n4']}};
    const font = [{variation: 'Liberation Serif:n4', size: 12, offsets: [{start: 0, end: 5}]}];
    session = new EditorSession({title: 'Spec', settings: {type: 'pages'}, content: [
      {nodeType: 'paragraph' as const, content: {text: 'Hello', styles: {font}}},
    ]});
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    root.render(createElement(EditorSessionContext.Provider, {value: session},
        createElement(FontFamilyPicker), createElement(FontWeightPicker), createElement(PageView)));
    await waitFor(() => session.getFormat().ready);
  });

  afterEach(() => {
    root.unmount();
    session.dispose();
    container.remove();
    env.fonts = fonts;
  });

  it('names a document font outside the menu without offering it', async () => {
    const picker = page.getByRole('button', {name: /Font$/});
    await expect.element(picker).toHaveTextContent('Liberation Serif');
    await expect.element(page.getByRole('button', {name: /Weight$/})).toBeDisabled();
    await picker.click();
    await expect.element(page.getByRole('option', {name: 'Liberation Sans'})).toBeVisible();
    expect(page.getByRole('option').elements()).toHaveLength(1);
  });

  it('updates an open picker and its weights only after the host offers a loaded family', async () => {
    const menu = {...env.fonts.Custom, Book: ['n4', 'n7']};
    await page.getByRole('button', {name: /Font$/}).click();
    const option = page.getByRole('option', {name: 'Book'});
    expect(() => session.setFontFamilies(menu)).toThrow(FontLoadError);
    expect(env.fonts.Custom).toEqual({'Liberation Sans': ['n4']});
    expect(option.elements()).toHaveLength(0);

    await registerFontFamily('Book', [{source: regular}, {source: bold, weight: 700}]);
    expect(option.elements()).toHaveLength(0);
    session.setFontFamilies(menu);
    expect(env.fonts).toEqual({Custom: menu, LoadOnly: {Roboto: ['n4']}});
    await option.click();
    await waitFor(() => session.getFormat().fontFamily === 'Book');
    await page.getByRole('button', {name: /Weight$/}).click();
    await expect.element(page.getByRole('option', {name: 'Bold'})).toBeVisible();
    expect(page.getByRole('option').elements()).toHaveLength(2);
  });
});
