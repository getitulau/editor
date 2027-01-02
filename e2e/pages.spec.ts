// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Checks for a failed opening and for edits that change page layout. The tests also cover
 * switching paper sizes, opening an unknown size on Letter and navigating with page thumbnails.
 */
import {expect, test} from '@playwright/test';
import type {JSHandle, Route} from '@playwright/test';
import {clickAt, linesOutsidePages, open, texts} from './helpers.ts';

test('sets the lines and caret to the heights in the syllabus font', async ({page}) => {
  const errors = await open(page);
  // Atkinson Hyperlegible Next has 984 units above the baseline and 316 below, in a 1000-unit em.
  const lines = page.locator('.itulau-line');
  const heights = await lines.evaluateAll((lines) =>
    lines.slice(0, 4).map((line) => line.getBoundingClientRect().height));
  expect(heights).toEqual([39, 20, 28, 21]);
  await clickAt(page, 'This course introduces', 4);
  const caret = (await page.locator('.itulau-caret').boundingBox())!;
  const body = (await lines.nth(3).boundingBox())!;
  expect([caret.y, caret.height]).toEqual([body.y, body.height]);
  expect(errors).toEqual([]);
});

test('waits for a font retry before showing the first line', async ({page}) => {
  const retry = Promise.withResolvers<Route>();
  let requests = 0;
  await page.route('**/AtkinsonHyperlegibleNext-*.ttf', (route) => {
    if (route.request().url().includes('-Italic-')) {
      return route.continue();
    }
    return ++requests === 1 ? route.fulfill({status: 503}) : retry.resolve(route);
  });
  await page.goto('/?doc=syllabus');
  await expect.poll(() => requests).toBe(2);
  await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('.itulau-line')).toHaveCount(0);
  await expect(page.getByRole('button', {name: /Font$/}).first()).toBeDisabled();
  await (await retry.promise).continue();
  await expect(page.getByRole('contentinfo')).toContainText('words');
  const title = page.locator('.itulau-line').getByText(/Biology 101/).first();
  await expect(title).toHaveCSS('font-family', /Atkinson/);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('names a failed font and retries opening the same document', async ({page}) => {
  const messages: JSHandle<unknown>[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      messages.push(...message.args());
    }
  });
  let requests = 0;
  await page.route('**/LiberationSans-Regular*.ttf', (route) =>
    ++requests <= 2 ? route.fulfill({status: 503}) : route.continue());
  await page.goto('/?doc=syllabus');

  const view = page.getByRole('main');
  await expect(view.getByRole('alert')).toContainText('Liberation Sans');
  await expect(view.getByRole('alert')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.itulau-line')).toHaveCount(0);
  expect(requests).toBe(2);
  await expect(view).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByRole('contentinfo')).toHaveText('Document unavailable');
  // Firefox reports just "Error" in the console preview. Read the logged error itself.
  const errors = await Promise.all(messages.map((arg) => arg.evaluate((value) => String(value))));
  expect(errors.some((message) => message.includes('503'))).toBe(true);

  await view.getByRole('button', {name: 'Try again'}).click();
  await expect(page.getByRole('contentinfo')).toContainText('words');
  await expect(view.getByRole('alert')).toHaveCount(0);
  await expect(view.getByRole('button', {name: 'Try again'})).toHaveCount(0);
  await expect(view.locator('[lang]')).toHaveCount(0);
  await expect(page.locator('.itulau-input')).toBeFocused();
  await page.keyboard.type('X');
  expect((await texts(page))[0]).toMatch(/^XBiology/);
  expect(requests).toBe(3);
});

for (const paper of ['Letter', 'A4', 'Legal', 'Pocket Book', 'A3', 'A5']) {
  test(`keeps every line inside a ${paper} page after lists and new paragraphs`, async ({page}) => {
    const errors = await open(page, `?copies=3&paper=${encodeURIComponent(paper)}`);
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.press('ControlOrMeta+a');
    await page.getByRole('button', {name: 'Bulleted list', exact: true}).click();
    await clickAt(page, 'Explain how cells', 'Explain how cells'.length);
    await page.keyboard.press('End');
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Enter');
    }

    expect(await linesOutsidePages(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('fits a deeply nested item on smaller paper and restores its indent on wider paper', async ({page}) => {
  const errors = await open(page);
  await clickAt(page, 'Labs: 30%', 0);
  const indent = page.getByRole('button', {name: 'Increase indent'});
  for (let i = 0; i < 10; i++) {
    await indent.click();
  }
  const item = page.locator('.itulau-list-item').filter({hasText: 'Labs:'});
  await expect(item).toHaveCSS('margin-left', '530px');
  for (const name of ['Pocket Book', 'Letter']) {
    await page.getByRole('button', {name: /Page size/}).click();
    await page.getByRole('option', {name, exact: true}).click();
    await expect(page.getByRole('contentinfo')).toContainText(name);
    const box = (await item.boundingBox())!;
    const column = (await page.locator('.itulau-column').boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(50);
    expect(box.x + box.width).toBeCloseTo(column.x + column.width);
    expect((await page.locator('.itulau-caret').boundingBox())!.x).toBeCloseTo(box.x, 0);
  }
  await expect(item).toHaveCSS('margin-left', '530px');
  expect(errors).toEqual([]);
});

test('keeps the page margins after a large trailing tab, undo and redo', async ({page}) => {
  const errors = await open(page, '?copies=3');
  const heading = 'Course description';
  await clickAt(page, heading, heading.length);
  const size = page.getByRole('combobox', {name: 'Font size'});
  await expect(size).toHaveValue('16');
  await size.fill('30');
  await size.press('Enter');
  await expect(page.locator('.itulau-input')).toBeFocused();
  await expect(size).toHaveValue('30');

  // A trailing tab is invisible. Check the caret to tell whether the tab is there.
  const caret = page.locator('.itulau-caret');
  const before = (await caret.boundingBox())!.x;
  await page.keyboard.press('Tab');
  const after = (await caret.boundingBox())!.x;
  expect(after).toBeGreaterThan(before);
  expect(await linesOutsidePages(page)).toEqual([]);

  await page.keyboard.press('ControlOrMeta+z');
  expect((await caret.boundingBox())!.x).toBe(before);
  expect(await linesOutsidePages(page)).toEqual([]);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect((await caret.boundingBox())!.x).toBe(after);
  expect(await linesOutsidePages(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('keeps the page margins after a line of two spaces in different sizes', async ({page}) => {
  const errors = await open(page, '?copies=3');
  const heading = 'Course description';
  await clickAt(page, heading, heading.length);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  const size = page.getByRole('combobox', {name: 'Font size'});
  await size.fill('30');
  await size.press('Enter');
  await expect(page.locator('.itulau-input')).toBeFocused();
  await expect(size).toHaveValue('30');

  const caret = page.locator('.itulau-caret');
  const before = (await caret.boundingBox())!.x;
  await page.keyboard.press('Space');

  expect((await caret.boundingBox())!.x).toBeGreaterThan(before);
  expect(await linesOutsidePages(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('opens a paper size it does not know on Letter, switches the paper from the side panel and keeps editing',
    async ({page}) => {
  // The URL names any paper; the side panel offers only the sizes the editor knows.
  const errors = await open(page, '?copies=3&paper=B5');
  await expect(page.getByRole('contentinfo')).toContainText('Letter');
  const frame = (await page.locator('.itulau-page').first().boundingBox())!;
  expect([frame.width, frame.height]).toEqual([816, 1056]);

  await page.getByRole('button', {name: /Page size/}).click();
  await page.getByRole('option', {name: 'A4', exact: true}).click();
  await expect(page.getByRole('contentinfo')).toContainText('A4');

  await clickAt(page, 'Labs: 30%', 0);
  await page.keyboard.type('New ');
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Shift+ArrowLeft');
  }
  await page.getByRole('button', {name: 'Bold', exact: true}).click();
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');

  expect(await texts(page)).toContain('Labs: 30%');
  expect(await linesOutsidePages(page)).toEqual([]);
  expect(errors).toEqual([]);
});

for (const [width, height] of [[1440, 900], [320, 256]]) {
  test(`keeps keyboard choices on the side panel and returns pointer choices to the text at ${width}×${height}`,
      async ({page}) => {
    await page.setViewportSize({width, height});
    const errors = await open(page);
    const tools = page.getByRole('button', {name: 'Tools', exact: true});
    const showPanel = async () => {
      if (await tools.isVisible()) {
        await tools.click();
      }
    };
    const input = page.getByRole('textbox', {name: 'Document text'});
    const status = page.getByRole('contentinfo');
    const side = page.getByRole('complementary');
    const flow = side.getByRole('radio', {name: 'Flow'});
    const pages = side.getByRole('radio', {name: 'Pages'});
    const picker = side.getByRole('button', {name: /Page size/});
    await showPanel();
    await flow.press('Space');
    await expect(status).toContainText('Flow');
    await expect(flow).toBeFocused();
    await picker.press('Enter');
    await expect(page.getByRole('option', {name: 'Letter'})).toBeVisible();
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
    await expect(picker).toContainText('Pocket Book');
    await expect(picker).toBeFocused();

    await pages.click();
    await expect(input).toBeFocused();
    await expect(status).toContainText('Pocket Book');
    await showPanel();
    await picker.click();
    await page.getByRole('option', {name: 'A4', exact: true}).click();
    await expect(input).toBeFocused();
    await expect(status).toContainText('A4');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(status).toContainText('Pocket Book');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(status).toContainText('Flow');
    await showPanel();
    await expect(flow).toBeChecked();
    await expect(picker).toContainText('Pocket Book');
    expect(errors).toEqual([]);
  });
}

test('returns View choices to the same caret and undoes page settings between typed letters', async ({page}) => {
  const errors = await open(page);
  await clickAt(page, 'Labs: 30%', 4);
  const input = page.getByRole('textbox', {name: 'Document text'});
  const view = page.getByRole('button', {name: 'View', exact: true});
  const status = page.getByRole('contentinfo');
  await page.keyboard.type('X');
  await view.click();
  await page.getByRole('menuitem', {name: 'Page size'}).click();
  await page.getByRole('menuitemradio', {name: 'A5'}).click();
  await expect(input).toBeFocused();
  await expect(status).toContainText('A5');
  // The second time the document already has that layout.
  for (let i = 0; i < 2; i++) {
    await view.click();
    await page.getByRole('menuitemradio', {name: 'Flow'}).click();
    await expect(input).toBeFocused();
    await expect(status).toContainText('Flow');
  }
  await page.keyboard.type('Y');
  expect(await texts(page)).toContain('LabsXY: 30%');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await texts(page)).toContain('LabsX: 30%');
  for (const name of ['A5', 'Letter']) {
    await page.keyboard.press('ControlOrMeta+z');
    await expect(status).toContainText(name);
  }
  await page.keyboard.press('ControlOrMeta+z');
  expect(await texts(page)).toContain('Labs: 30%');
  expect(errors).toEqual([]);
});

test('returns to the same caret when a clicked header menu closes without a choice', async ({page}) => {
  const errors = await open(page);
  await clickAt(page, 'Labs: 30%', 4);
  const input = page.getByRole('textbox', {name: 'Document text'});
  const view = page.getByRole('button', {name: 'View', exact: true});
  await view.click();
  await expect(page.getByRole('menu', {name: 'View'})).toBeVisible();
  // The popover covers the button. Click where it stands to dismiss the menu.
  const box = (await view.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(input).toBeFocused();
  await expect(view).toHaveCSS('outline-style', 'none');
  await page.keyboard.type('X');
  await view.click();
  await page.keyboard.press('Escape');
  await expect(input).toBeFocused();
  await page.keyboard.type('Y');
  expect(await texts(page)).toContain('LabsXY: 30%');
  expect(errors).toEqual([]);
});

test('returns to the text after Escape in a list or dialog opened by mouse', async ({page}) => {
  const errors = await open(page);
  await clickAt(page, 'Labs: 30%', 4);
  const input = page.getByRole('textbox', {name: 'Document text'});
  const toolbar = page.getByRole('toolbar');
  const help = page.getByRole('button', {name: 'Help', exact: true});
  for (const button of [toolbar.getByRole('button', {name: /Font$/}), toolbar.getByRole('button', {name: 'Weight'}),
    page.getByRole('complementary').getByRole('button', {name: /Page size/}), help]) {
    await button.click();
    if (button === help) {
      await page.getByRole('menuitem', {name: 'Keyboard shortcuts'}).click();
    }
    const opened = page.getByRole(button === help ? 'dialog' : 'listbox');
    await expect(opened).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(opened).toBeHidden();
    await expect(input).toBeFocused();
    await expect(button).toHaveCSS('outline-style', 'none');
  }
  await page.keyboard.type('X');
  expect(await texts(page)).toContain('LabsX: 30%');
  expect(errors).toEqual([]);
});

test('shows keyboard focus on the header menu button after Tab and Escape', async ({page}) => {
  const errors = await open(page);
  const view = page.getByRole('button', {name: 'View', exact: true});
  await page.getByRole('button', {name: 'Edit', exact: true}).press('Tab');
  await expect(view).toBeFocused();
  await expect(view).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menu', {name: 'View'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(view).toBeFocused();
  await expect(view).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', {name: 'Format', exact: true})).toBeFocused();
  expect(errors).toEqual([]);
});

test('opens every menu below the start of its button, even with room above the editor', async ({page}) => {
  const errors = await open(page);
  await page.addStyleTag({content: 'body { box-sizing: border-box; padding-top: 200px; }'});
  for (const name of ['Edit', 'View', 'Format', 'Help']) {
    const button = page.getByRole('button', {name, exact: true});
    await button.click();
    const menu = page.getByRole('menu', {name, exact: true});
    await expect(menu).toBeVisible();
    const from = (await button.boundingBox())!;
    const box = (await menu.locator('..').boundingBox())!;
    expect(Math.abs(box.x - from.x), name).toBeLessThan(1);
    expect(box.y, name).toBeGreaterThan(from.y + from.height);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test.describe('English controls in a Hebrew browser', () => {
  test.use({locale: 'he-IL'});

  test('follows the visible order of the toolbar and Page size submenu', async ({page}) => {
    const errors = await open(page);
    const button = (name: string) => page.getByRole('button', {name, exact: true});
    const italic = button('Italic');
    await italic.press('ArrowRight');
    const underline = button('Underline');
    await expect(underline).toBeFocused();
    expect((await underline.boundingBox())!.x).toBeGreaterThan((await italic.boundingBox())!.x);

    await page.evaluate(() => document.documentElement.dir = 'rtl');
    await expect(page.locator('.itulau-ui')).toHaveCSS('direction', 'ltr');
    await button('View').press('Enter');
    await page.keyboard.press('End');
    const trigger = page.getByRole('menuitem', {name: 'Page size'});
    await expect(trigger).toBeFocused();
    await page.keyboard.press('ArrowRight');
    const sizes = page.getByRole('menu', {name: 'Page size'});
    await expect(sizes).toBeVisible();
    await expect(sizes).toHaveCSS('direction', 'ltr');
    expect((await sizes.boundingBox())!.x).toBeGreaterThan((await trigger.boundingBox())!.x);
    await page.keyboard.press('ArrowLeft');
    await expect(trigger).toBeFocused();
    await expect(sizes).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    expect(errors).toEqual([]);
  });
});

test.describe('English controls in an Arabic browser', () => {
  test.use({locale: 'ar-SA'});

  test('keeps the status bar and the hidden buttons of both dialogs in English', async ({page}) => {
    const errors = await open(page, '?copies=12');
    await page.evaluate(() => {
      document.documentElement.lang = 'ar';
    });
    const english = page.locator(':lang(en)');
    await expect(page.getByRole('toolbar').and(english)).toBeVisible();
    await expect(page.getByRole('textbox', {name: 'Document text'}).and(page.locator(':lang(ar)'))).toBeVisible();
    await expect(page.getByRole('contentinfo').and(english)).toContainText('Page 1 of 9 · 1,968 words');
    const dismiss = page.getByRole('button', {name: 'Dismiss', exact: true});
    await page.getByRole('button', {name: 'Read document'}).click();
    await expect(page.getByRole('article').and(page.locator(':lang(ar)'))).toBeVisible();
    await expect(dismiss.and(english)).toHaveCount(1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', {name: 'Help', exact: true}).click();
    await page.getByRole('menuitem', {name: 'Keyboard shortcuts'}).and(english).click();
    await expect(page.getByRole('dialog', {name: 'Keyboard shortcuts'})).toBeVisible();
    await expect(dismiss.and(english)).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});

test('can move the pointer straight to the first page size in a short window', async ({page}) => {
  await page.setViewportSize({width: 320, height: 256});
  const errors = await open(page);
  await page.getByRole('button', {name: 'Tools', exact: true}).click();
  await page.getByRole('button', {name: 'View', exact: true}).click();
  await page.getByRole('menuitem', {name: 'Page size'}).hover();
  const first = page.getByRole('menuitemradio', {name: 'Pocket Book'});
  await expect(first).toBeInViewport({ratio: 1});
  const box = (await first.boundingBox())!;
  // Move over each intervening row so a menu that closes on the way cannot pass.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {steps: 12});
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByRole('contentinfo')).toContainText('Pocket Book');
  await expect(page.getByRole('textbox', {name: 'Document text'})).toBeFocused();
  expect(errors).toEqual([]);
});

test('keeps the Page size submenu on screen and usable by keyboard at 320×256', async ({page}) => {
  await page.setViewportSize({width: 320, height: 256});
  const errors = await open(page);
  await page.getByRole('button', {name: 'Tools', exact: true}).press('Space');
  await page.getByRole('button', {name: 'View', exact: true}).press('Enter');
  await page.keyboard.press('End');
  const trigger = page.getByRole('menuitem', {name: 'Page size'});
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('menuitemradio', {name: 'Pages'})).toBeInViewport({ratio: 1});
  const sizes = page.getByRole('menu', {name: 'Page size'});
  for (const key of ['ArrowLeft', 'Escape']) {
    await page.keyboard.press('ArrowRight');
    await expect(sizes).toBeInViewport({ratio: 1});
    await page.keyboard.press(key);
    await expect(sizes).toBeHidden();
    await expect(trigger).toBeFocused();
  }
  await page.keyboard.press('ArrowRight');
  await expect(sizes.getByRole('menuitemradio')).toHaveText(['Pocket Book', 'A5', 'A4', 'A3', 'Letter', 'Legal']);
  await expect(sizes.getByRole('menuitemradio', {name: 'Letter'})).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('End');
  await expect(sizes.getByRole('menuitem', {name: 'Page setup…'})).toBeFocused();
  const start = async (name: string) => (await sizes.getByText(name, {exact: true}).boundingBox())!.x;
  expect(await start('Page setup…')).toBe(await start('Letter'));
  await page.keyboard.press('ArrowUp');
  const legal = sizes.getByRole('menuitemradio', {name: 'Legal'});
  await expect(legal).toBeFocused();
  await expect(legal).toBeInViewport({ratio: 1});
  await page.keyboard.press('Space');
  await expect(sizes).toBeHidden();
  await expect(page.getByRole('contentinfo')).toContainText('Legal');
  await expect(page.getByRole('textbox', {name: 'Document text'})).toBeFocused();
  expect(errors).toEqual([]);
});

test('keeps the focused page number visible inside the tools and in a short side panel', async ({page}) => {
  await page.setViewportSize({width: 320, height: 256});
  const errors = await open(page, '?copies=12');
  await page.getByRole('button', {name: 'Tools', exact: true}).click();
  const first = page.getByRole('button', {name: 'Page 1', exact: true});
  await first.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const third = page.getByRole('button', {name: 'Page 3', exact: true});
  await expect(third).toBeFocused();
  await expect(third.getByText('3', {exact: true})).toBeInViewport({ratio: 1});

  await page.setViewportSize({width: 1366, height: 540});
  await first.focus();
  await expect(first.getByText('1', {exact: true})).toBeInViewport({ratio: 1});
  expect(errors).toEqual([]);
});

test('leaves the page list in place when the window gets the focus back', async ({page}) => {
  const errors = await open(page, '?copies=12');
  const first = page.getByRole('button', {name: 'Page 1', exact: true});
  await first.focus();
  // The browser repeats the focus event for the same button, without a related target.
  const scrollTop = await first.evaluate((button) => {
    const list = button.closest('ol')!;
    list.scrollTop = 60;
    button.dispatchEvent(new FocusEvent('focusin', {bubbles: true}));
    return list.scrollTop;
  });
  expect(scrollTop).toBe(60);
  expect(errors).toEqual([]);
});

test('moves the caret to the page of a thumbnail', async ({page}) => {
  const errors = await open(page, '?copies=3');
  await page.getByRole('button', {name: 'Page 2', exact: true}).click();

  await expect(page.getByRole('contentinfo')).toContainText('Page 2 of');
  await expect(page.getByRole('button', {name: 'Page 2', exact: true})).toHaveAttribute('aria-current', 'page');
  expect(errors).toEqual([]);
});
