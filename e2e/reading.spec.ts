// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Checks that the reader includes offscreen text and returns to the editing selection.
 */
import {expect, test} from '@playwright/test';
import {documentModel} from '../example/example_document.ts';
import {syllabus} from '../example/syllabus_document.ts';
import type {BranchNodeModel, LeafNodeModel} from '../src/typedefs.ts';
import {open} from './helpers.ts';

/** Reads the source paragraphs and list items independently of the rendered pages. */
function lines(node: BranchNodeModel | LeafNodeModel): string[] {
  return 'content' in node ? [node.content.text] : node.childNodes.flatMap(lines);
}

test('reads every paragraph and item in order, including those outside the viewport', async ({page}) => {
  const errors = await open(page, '?copies=12');
  const model = documentModel(syllabus, {copies: 12, pageless: false, paperSize: 'Letter'});
  await page.getByRole('button', {name: 'Read document'}).click();
  const dialog = page.getByRole('dialog', {name: syllabus.title});
  await expect(dialog.getByRole('heading', {name: syllabus.title})).toBeFocused();
  await expect(dialog.getByRole('list')).toHaveCount(24);
  expect(await dialog.locator('article p, article li').allTextContents()).toEqual(model.content.flatMap(lines));

  const article = dialog.getByRole('article');
  const back = dialog.getByRole('button', {name: 'Back to editing'});
  const scrollTop = () => article.evaluate(element => element.scrollTop);

  /** Waits for the scroll to finish because Chromium can drop the next Page Down while scrolling. */
  const pageDown = async () => {
    const scroll = await article.evaluateHandle(element => ({
      ended: new Promise<void>(resolve => {
        element.addEventListener('scrollend', () => resolve(), {once: true});
      }),
    }));
    try {
      await page.keyboard.press('PageDown');
      await scroll.evaluate(state => state.ended);
    } finally {
      await scroll.dispose();
    }
  };

  await pageDown();
  expect(await scrollTop()).toBeGreaterThan(0);
  await expect(back).toBeInViewport();

  await page.keyboard.press('Tab');
  await expect(back).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(article).toBeFocused();
  const height = await article.evaluate(element => element.clientHeight);
  await pageDown();
  await expect.poll(scrollTop).toBeGreaterThan(height);

  await page.keyboard.press('Tab');
  await expect(back).toBeFocused();
  await article.getByRole('paragraph').first().click();
  await expect(article).toBeFocused();
  const top = await scrollTop();
  await page.keyboard.press('PageDown');
  await expect.poll(scrollTop).toBeGreaterThan(top);
  expect(errors).toEqual([]);
});

test('keeps nested lists inside their parent items', async ({page}) => {
  const errors = await open(page, '?doc=showcase');
  await page.getByRole('button', {name: 'Read document'}).click();
  const packing = page.getByRole('dialog').locator('li').filter({hasText: 'Pack for the trip'});
  const jacket = packing.locator('li').filter({hasText: 'A rain jacket'});
  await expect(jacket.getByRole('listitem')).toHaveText(['A charger for the phone', 'An adapter for the outlets']);
  await expect(packing).not.toContainText('Book the train');
  expect(errors).toEqual([]);
});

for (const close of ['Escape', 'Back to editing']) {
  test('restores the scroll position and backward selection after ' + close, async ({page}) => {
    const errors = await open(page, '?copies=12');
    await page.getByRole('button', {name: 'Page 2', exact: true}).click();
    await expect(page.locator('.itulau-input')).toBeFocused();
    await page.keyboard.type('Before');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    const viewport = page.locator('#itulau-viewport');
    const top = await viewport.evaluate(element => element.scrollTop);
    expect(top).toBeGreaterThan(0);

    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', {name: 'Read document'})).toBeFocused();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading')).toBeFocused();
    await expect(dialog.locator('article')).toContainText('Before');
    await dialog.locator('article p').last().scrollIntoViewIfNeeded();
    if (close === 'Escape') {
      await page.keyboard.press('Escape');
    } else {
      await dialog.getByRole('button', {name: close}).click();
    }

    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.itulau-input')).toBeFocused();
    expect(await viewport.evaluate(element => element.scrollTop)).toBe(top);
    // Extending backwards selects the f as well as re. A reversed direction would leave it in place.
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.type('X');
    await expect(page.locator('.itulau-line').filter({hasText: 'BefX'})).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}
