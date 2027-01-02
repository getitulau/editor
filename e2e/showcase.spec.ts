// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Check editing and word movement in the showcase, and how its lines fit on each paper size and in
 * the flow layout.
 */
import {devices, expect, test} from '@playwright/test';
import type {Page} from '@playwright/test';
import {clickAt, linesOutsidePages, open, texts} from './helpers.ts';

test.describe('Windows word navigation', () => {
  test.use({userAgent: devices['Desktop Chrome'].userAgent});

  test('Ctrl+Right stops before 12 and Ctrl+Shift+Right selects up to 16', async ({page}) => {
    const errors = await open(page, '?doc=showcase');
    await page.getByText('10', {exact: true}).scrollIntoViewIfNeeded();
    await clickAt(page, '10 · 12', 2);
    await page.keyboard.press('Control+ArrowRight');
    await page.keyboard.press('Control+Shift+ArrowRight');
    await page.keyboard.type('X');

    expect(await texts(page)).toContainEqual(expect.stringContaining('10 · X16'));
    expect(errors).toEqual([]);
  });
});

test('Backspace removes the first ї and just the dots of the second in the Kyiv example', async ({page}) => {
  const errors = await open(page, '?doc=showcase');
  await page.getByText('Київ', {exact: true}).scrollIntoViewIfNeeded();
  for (const word of ['Київ', 'Киі\u0308в']) {
    await clickAt(page, word);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Backspace');
  }
  expect(await texts(page)).toContain('Кив  ·  Киів');
  expect(errors).toEqual([]);
});

/**
 * Scrolls through the whole document and checks that no text reaches past the sides of its column.
 * The lines that do, with how far.
 */
function linesPastColumns(page: Page) {
  return page.evaluate(async () => {
    const viewport = document.getElementById('itulau-viewport')!;
    const outside = new Set();
    for (let y = 0; y <= viewport.scrollHeight; y += viewport.clientHeight / 2) {
      viewport.scrollTop = y;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      for (const line of document.querySelectorAll('.itulau-line')) {
        const column = line.closest('.itulau-column')!.getBoundingClientRect();
        const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const box of range.getClientRects()) {
            if (box.width > 0 && (box.left < column.left - 1 || box.right > column.right + 1)) {
              outside.add(`${line.textContent.slice(0, 40)} by ${Math.round(box.right - column.right)}px`);
            }
          }
        }
      }
    }
    return [...outside];
  });
}

for (const paper of ['Letter', 'A4', 'Legal', 'Pocket Book', 'A3', 'A5']) {
  test(`the showcase keeps every line inside its ${paper} pages`, async ({page}) => {
    const errors = await open(page, `?doc=showcase&paper=${encodeURIComponent(paper)}`);

    await expect(page.getByRole('contentinfo')).toContainText(paper);
    expect(await linesOutsidePages(page)).toEqual([]);
    expect(await linesPastColumns(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('the showcase keeps every line inside its column in the flow layout', async ({page}) => {
  const errors = await open(page, '?doc=showcase&layout=flow');

  await expect(page.getByRole('contentinfo')).toContainText('Flow');
  expect(await linesPastColumns(page)).toEqual([]);
  expect(errors).toEqual([]);
});
