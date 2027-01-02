// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Page setup from the document panel and View, including errors, focus and the space at 400% zoom.
 */
import {expect, test} from '@playwright/test';
import type {Page} from '@playwright/test';
import {clickAt, linesOutsidePages, open, texts} from './helpers.ts';

/** Open the form by keyboard through the last item of the Page size submenu. */
async function fromView(page: Page) {
  await page.getByRole('button', {name: 'View', exact: true}).press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('End');
  const setup = page.getByRole('menuitem', {name: 'Page setup…'});
  await expect(setup).toBeFocused();
  await expect(setup).toBeInViewport({ratio: 1});
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', {name: 'Page setup'});
  await expect(dialog).toBeVisible();
  return dialog;
}

for (const [width, height] of [[1340, 832], [320, 256]]) {
  test(`Page setup corrects a margin on the first press of Apply at ${width}×${height}`, async ({page}) => {
    await page.setViewportSize({width, height});
    const errors = await open(page);
    if (width === 320) {
      await page.getByRole('button', {name: 'Tools', exact: true}).click();
    }
    const button = page.getByRole('button', {name: 'Page setup…'});
    await button.click();
    const dialog = page.getByRole('dialog', {name: 'Page setup'});
    const margins = dialog.getByRole('group', {name: 'Margins'});
    const left = margins.getByRole('textbox', {name: 'Left in'});
    const textArea = dialog.getByRole('status', {name: 'Text area'});
    const apply = dialog.getByRole('button', {name: 'Apply'});
    const error = dialog.getByRole('alert');
    await margins.getByRole('textbox', {name: 'Right in'}).fill('0.75');
    await left.fill('7,25');
    await expect(error).toBeEmpty();
    await expect(textArea).toContainText('6.75 × 9 in');
    await left.press('Tab');
    await expect(textArea).toContainText('0.5 × 9 in');
    await expect(error).toHaveText('Use 6.75 in or less for the left margin.');
    await expect(left).toHaveAccessibleDescription(await error.innerText());
    await expect(apply).toBeEnabled();
    await apply.click();
    await expect(left).toBeFocused();
    await expect(left).toHaveAttribute('aria-invalid', 'true');
    for (const element of [left, error, textArea, apply]) {
      await expect(element).toBeInViewport({ratio: 1});
    }
    await expect(left).toHaveCSS('outline-style', 'solid');
    const before = (await apply.boundingBox())!;
    await left.fill('1,25');
    await expect(error).toBeEmpty();
    await expect(textArea).toContainText('6.5 × 9 in');
    await expect(left).toBeFocused();
    await page.mouse.click(before.x + before.width / 2, before.y + before.height / 2);
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
    const sides = page.getByRole('complementary').locator('dd dl');
    await expect(sides.locator('dt')).toHaveText(['Top', 'Bottom', 'Left', 'Right']);
    await expect(sides.locator('dd')).toHaveText(['1 in', '1 in', '1.25 in', '0.75 in']);
    expect(errors).toEqual([]);
  });

  test(`Page setup from View returns to the caret at ${width}×${height}`, async ({page, browserName}) => {
    const errors = await open(page);
    await clickAt(page, 'Labs: 30%', 4);
    await page.setViewportSize({width, height});
    if (width === 320) {
      await page.getByRole('button', {name: 'Tools', exact: true}).press('Space');
    }
    const dialog = await fromView(page);
    const input = page.getByRole('textbox', {name: 'Document text'});
    const widthField = dialog.getByRole('textbox', {name: 'Width in'});
    await widthField.fill('6');
    await dialog.getByRole('textbox', {name: 'Height in'}).fill('9');
    await dialog.getByRole('textbox', {name: 'Left in'}).fill('.5');
    await expect(page.locator('.itulau-page').first()).toHaveCSS('width', '816px');
    await page.keyboard.press('Enter');
    await expect(input).toBeFocused();
    await expect(page.getByRole('contentinfo')).toContainText('Custom');
    await expect(page.locator('.itulau-page').first()).toHaveCSS('width', '576px');
    await page.keyboard.type('X');
    expect(await texts(page)).toContain('LabsX: 30%');
    const undo = browserName === 'webkit' ? 'Meta+z' : 'ControlOrMeta+z';
    await page.keyboard.press(undo);
    expect(await texts(page)).toContain('Labs: 30%');
    await page.keyboard.press(undo);
    await expect(page.getByRole('contentinfo')).toContainText('Letter');
    expect(errors).toEqual([]);
  });
}

test('Page setup keeps landscape in the quick picker and View, including after Undo', async ({page}) => {
  const errors = await open(page);
  const panel = page.getByRole('complementary');
  const status = page.getByRole('contentinfo');
  await panel.getByRole('button', {name: 'Page setup…'}).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', {name: 'Landscape'}).click();
  await expect(dialog.getByRole('button', {name: /Page size/})).toContainText('Letter');
  await dialog.getByRole('button', {name: /Units/}).click();
  await page.getByRole('option', {name: 'Millimeters'}).click();
  await expect(dialog.getByRole('textbox', {name: 'Width mm'})).toHaveValue('279.4');
  await dialog.getByRole('button', {name: 'Apply'}).click();
  await expect(panel).toContainText('Landscape');
  await expect(panel).toContainText('25.4 mm');
  await expect(status).toContainText('Letter');
  const sheet = page.locator('.itulau-page').first();
  await expect(sheet).toHaveCSS('width', '1056px');
  const picker = panel.getByRole('button', {name: /Page size/});
  await expect(picker).toContainText('Letter');
  await picker.click();
  await page.getByRole('option', {name: 'A4'}).click();
  await expect(panel).toContainText('Landscape');
  await expect(status).toContainText('A4');
  await page.getByRole('button', {name: 'View', exact: true}).click();
  await page.getByRole('menuitem', {name: 'Page size'}).click();
  await expect(page.getByRole('menuitemradio', {name: 'A4'})).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('menuitemradio', {name: 'Legal'}).click();
  await expect(sheet).toHaveCSS('width', '1344px');
  const undo = page.getByRole('button', {name: 'Undo', exact: true});
  await undo.click();
  await expect(status).toContainText('A4');
  await undo.click();
  await expect(sheet).toHaveCSS('width', '1056px');
  await undo.click();
  await expect(panel).toContainText('Portrait');
  await expect(panel).toContainText('25.4 mm');
  expect(await linesOutsidePages(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('Page setup keeps a draft on an outside click and discards it on Escape, Cancel or Close', async ({page}) => {
  const errors = await open(page, '?layout=flow');
  const button = page.getByRole('button', {name: 'Page setup…'});
  const dialog = page.getByRole('dialog');
  for (const close of ['Escape', 'Cancel', 'Close']) {
    await button.press('Space');
    await expect(dialog.getByRole('textbox', {name: 'Width in'})).toHaveValue('8.5');
    await expect(dialog.getByRole('group', {name: 'Margins'})).toHaveAccessibleDescription('Margins apply in Pages.');
    await dialog.getByRole('button', {name: /Units/}).click();
    await page.getByRole('option', {name: 'Millimeters'}).click();
    const field = dialog.getByRole('textbox', {name: 'Width mm'});
    await field.fill('120');
    // Even a brief blur can send Escape to the page before the dialog gets focus back.
    await field.evaluate(input => {
      input.addEventListener('blur', () => input.setAttribute('data-blurred', 'true'), {once: true});
    });
    await page.mouse.click(10, 10);
    await expect(field).not.toHaveAttribute('data-blurred');
    await expect(field).toHaveValue('120');
    if (close === 'Escape') {
      await page.keyboard.press('Escape');
    } else {
      await dialog.getByRole('button', {name: close}).click();
    }
    await expect(button).toBeFocused();
  }
  await expect(page.getByRole('button', {name: 'Undo', exact: true})).toBeDisabled();
  expect(errors).toEqual([]);
});

test('Page setup changes the display unit without rounding A4 or adding an undo step', async ({page}) => {
  const errors = await open(page, '?paper=A4');
  const opener = page.getByRole('button', {name: 'Page setup…'});
  const sheet = page.locator('.itulau-page').first();
  const initial = await sheet.boundingBox();
  await opener.click();
  const dialog = page.getByRole('dialog');
  for (const name of ['Millimeters', 'Inches', 'Millimeters']) {
    await dialog.getByRole('button', {name: /Units/}).click();
    await page.getByRole('option', {name}).click();
  }
  await expect(dialog.getByRole('textbox', {name: 'Width mm'})).toHaveValue('210');
  await expect(dialog.getByRole('textbox', {name: 'Height mm'})).toHaveValue('297');
  await dialog.getByRole('button', {name: 'Apply'}).click();
  await expect(opener).toBeFocused();
  await expect(page.getByRole('button', {name: 'Undo', exact: true})).toBeDisabled();
  expect(await sheet.boundingBox()).toEqual(initial);
  await fromView(page);
  await expect(dialog.getByRole('textbox', {name: 'Top mm'})).toHaveValue('25.4');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', {name: 'Document text'})).toBeFocused();
  expect(errors).toEqual([]);
});

test('Page setup validates a custom sheet before applying it in Flow', async ({page}) => {
  const errors = await open(page, '?layout=flow');
  const dialog = await fromView(page);
  await dialog.getByRole('button', {name: /Page size/}).click();
  await page.getByRole('option', {name: 'Custom'}).click();
  const width = dialog.getByRole('textbox', {name: 'Width in'});
  const height = dialog.getByRole('textbox', {name: 'Height in'});
  const error = dialog.getByRole('alert');
  await width.fill('22.1');
  await height.fill('');
  await height.press('Enter');
  await expect(width).toBeFocused();
  await expect(error).toContainText('1 to 22 in');
  await width.fill('3.05');
  await width.press('Enter');
  await expect(height).toBeFocused();
  await expect(error).toContainText('height');
  await height.fill('9');
  await dialog.getByRole('textbox', {name: 'Left in'}).fill('1,85');
  await dialog.getByRole('textbox', {name: 'Right in'}).fill('0.2');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', {name: 'Document text'})).toBeFocused();
  await page.getByRole('radio', {name: 'Pages', exact: true}).click();
  await expect(page.getByRole('contentinfo')).toContainText('Custom');
  expect(await linesOutsidePages(page)).toEqual([]);
  expect(errors).toEqual([]);
});
