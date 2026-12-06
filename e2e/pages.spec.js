// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Interface tests of the pages: every line stays inside a page's text area at each paper size, after
 * edits that change line heights; the paper can be switched from the side panel; and the page thumbnails move the
 * caret to their page.
 */
import {expect, test} from '@playwright/test';
import {clickAt, linesOutsidePages, open, texts} from './helpers.js';

for (const paper of ['Letter', 'A4', 'Legal', 'Pocket Book']) {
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

test('switches the paper from the side panel and keeps editing', async ({page}) => {
  const errors = await open(page, '?copies=3');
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

test('moves the caret to the page of a thumbnail', async ({page}) => {
  const errors = await open(page, '?copies=3');
  await page.getByRole('button', {name: 'Page 2', exact: true}).click();

  await expect(page.getByRole('contentinfo')).toContainText('Page 2 of');
  await expect(page.getByRole('button', {name: 'Page 2', exact: true})).toHaveAttribute('aria-current', 'page');
  expect(errors).toEqual([]);
});
