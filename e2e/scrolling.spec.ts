// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview How the document follows the caret in the page and flow layouts, including after Enter
 * and while typing or navigating across a line wider than the view.
 */
import {expect, test} from '@playwright/test';
import type {Page} from '@playwright/test';
import {clickAt, open, pointAt, texts} from './helpers.ts';

/** Where the document is scrolled to before each test: the middle of the second page. */
const START = 1500;

/** The scroll position and caret bounds relative to the viewport. */
function viewState(page: Page) {
  return page.evaluate(() => {
    const viewport = document.getElementById('itulau-viewport')!;
    const view = viewport.getBoundingClientRect();
    const caret = document.querySelector('.itulau-caret')!.getBoundingClientRect();
    return {
      scrollTop: viewport.scrollTop,
      caretTop: caret.top - view.top,
      caretBottom: caret.bottom - view.top,
      viewHeight: view.height,
    };
  });
}

/** Clicks the first line in view below a distance from the top of the view, or the last line in view. */
async function clickLine(page: Page, where: number | 'last') {
  const point = await page.evaluate((from) => {
    const view = document.getElementById('itulau-viewport')!.getBoundingClientRect();
    const visible = [...document.querySelectorAll('.itulau-line')].filter((line) => {
      const box = line.getBoundingClientRect();
      return box.top > view.top + 2 && box.bottom < view.bottom - 2 && line.textContent.length > 3;
    });
    const line = from === 'last' ? visible.at(-1) : visible.find((element) =>
      element.getBoundingClientRect().top > view.top + from);
    const box = line!.getBoundingClientRect();
    return {x: box.left + 20, y: box.top + box.height / 2};
  }, where);
  await page.mouse.click(point.x, point.y);
}

/** Repeats a key press to move the caret through the document. */
async function pressTimes(page: Page, key: string, times: number) {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key);
  }
}

/** Scrolls the view and waits until the column puts the lines in view into the DOM. */
async function scrollTo(page: Page, top: number) {
  await page.evaluate((scrollTop) => {
    document.getElementById('itulau-viewport')!.scrollTop = scrollTop;
  }, top);
  await page.waitForFunction(() => {
    const view = document.getElementById('itulau-viewport')!.getBoundingClientRect();
    return [...document.querySelectorAll('.itulau-line')].some((line) => {
      const box = line.getBoundingClientRect();
      return box.top > view.top + 300 && box.bottom < view.bottom;
    });
  });
}

/**
 * The first line in view that overlaps the line before it or, in the flow layout,
 *     stands apart from it; '' when each line follows the one before.
 */
function lineOutOfPlace(page: Page, layout: string) {
  return page.evaluate((flow) => {
    const view = document.getElementById('itulau-viewport')!.getBoundingClientRect();
    const lines = [...document.querySelectorAll('.itulau-line')]
        .map((line) => ({text: line.textContent, box: line.getBoundingClientRect()}))
        .filter(({box}) => box.bottom > view.top && box.top < view.bottom)
        .sort((a, b) => a.box.top - b.box.top);
    for (let i = 1; i < lines.length; i++) {
      const gap = lines[i].box.top - lines[i - 1].box.bottom;
      if (gap < -0.5 || (flow && gap > 0.5)) {
        return `${gap}px before "${lines[i].text.slice(0, 40)}"`;
      }
    }
    return '';
  }, layout === 'flow');
}

test('keeps the caret on screen across a wide line and back to the start after Enter', async ({page}) => {
  await page.setViewportSize({width: 320, height: 256});
  const errors = await open(page);
  const caret = page.locator('.itulau-caret');
  await pressTimes(page, 'ArrowRight', 24);
  await expect(caret).toBeInViewport({ratio: 1});
  await page.keyboard.press('Home');
  await expect(caret).toBeInViewport({ratio: 1});
  await page.keyboard.press('End');
  await expect(caret).toBeInViewport({ratio: 1});
  await page.keyboard.press('Enter');
  await expect(caret).toBeInViewport({ratio: 1});
  await page.keyboard.type('Notes for the first week');
  await expect(caret).toBeInViewport({ratio: 1});
  expect(errors).toEqual([]);
});

test('keeps the caret in view after realigning an empty line in Tools', async ({page}) => {
  await page.setViewportSize({width: 320, height: 256});
  const errors = await open(page);
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await texts(page))[1]).toBe('');
  const top = (await viewState(page)).scrollTop;
  for (const side of ['right', 'left']) {
    await page.getByRole('button', {name: 'Tools', exact: true}).click();
    await page.getByRole('button', {name: /^Alignment:/}).click();
    await page.getByRole('menuitemradio', {name: `Align ${side}`}).click();
    await expect(page.locator('.itulau-input')).toBeFocused();
    await expect(page.locator('.itulau-caret')).toBeInViewport({ratio: 1});
    expect((await viewState(page)).scrollTop).toBe(top);
  }
  expect(errors).toEqual([]);
});

test('selects the rest of a wide line by holding the mouse at the right edge', async ({page}) => {
  await page.setViewportSize({width: 320, height: 256});
  const errors = await open(page);
  const start = await pointAt(page, 'Biology 101', 8);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(319, start.y);
  await expect.poll(() => page.locator('#itulau-viewport').evaluate(
      view => view.scrollWidth - view.clientWidth - view.scrollLeft)).toBeLessThan(1);
  await page.mouse.up();
  await page.keyboard.type('II');
  expect((await texts(page))[0]).toBe('Biology II');
  expect(errors).toEqual([]);
});

test('keeps earlier lines during two scroll steps and releases them on typing', async ({page}) => {
  const errors = await open(page, '?copies=10');
  const lines = page.locator('.itulau-column .itulau-line');
  const kept = await page.evaluate(async () => {
    const view = document.getElementById('itulau-viewport')!;
    const earlier = document.querySelectorAll('.itulau-column .itulau-line')[5];
    for (let i = 0; i < 2; i++) {
      await new Promise<void>((done) => {
        view.addEventListener('scroll', () => done(), {once: true});
        view.scrollTop += view.clientHeight;
      });
    }
    return earlier.isConnected;
  });
  expect(kept).toBe(true);
  const before = await lines.count();

  // The first letter scrolls back to the caret. That single scroll can keep the lines until the next edit.
  await page.keyboard.type('xy');
  await expect(lines.first()).toHaveText(/^xyBiology/);
  await expect.poll(() => lines.count()).toBeLessThan(before);
  expect(errors).toEqual([]);
});

for (const layout of ['pages', 'flow']) {
  test.describe(`the view, ${layout === 'pages' ? 'on pages' : 'in the flow layout'}`, () => {
    let errors: string[];

    test.beforeEach(async ({page}) => {
      errors = await open(page, `?copies=10${layout === 'flow' ? '&layout=flow' : ''}`);
      await scrollTo(page, START);
    });

    test.afterEach(() => {
      expect(errors).toEqual([]);
    });

    test('stays when a click places the caret', async ({page}) => {
      await clickLine(page, 300);

      expect((await viewState(page)).scrollTop).toBe(START);
    });

    test('stays while the down arrow moves the caret inside it', async ({page}) => {
      await clickLine(page, 20);
      await pressTimes(page, 'ArrowDown', 8);

      const state = await viewState(page);
      expect(state.scrollTop).toBe(START);
      expect(state.caretTop).toBeGreaterThan(100);
    });

    test('stays while the up arrow moves the caret inside it', async ({page}) => {
      await clickLine(page, 'last');
      await pressTimes(page, 'ArrowUp', 8);

      expect((await viewState(page)).scrollTop).toBe(START);
    });

    test('follows the caret past the top after the host page scrolls', async ({page}) => {
      await clickLine(page, 20);
      // Keep the editor in the same spot in the window while the page around it scrolls.
      const pageScroll = await page.evaluate(() => {
        document.body.style.paddingTop = '200px';
        window.scrollTo(0, 200);
        return window.scrollY;
      });
      expect(pageScroll).toBe(200);

      await pressTimes(page, 'ArrowUp', 6);

      const {scrollTop, caretTop} = await viewState(page);
      expect(caretTop).toBeGreaterThanOrEqual(0);
      expect(scrollTop).toBeLessThan(START);
    });

    test('scrolls a little at a time when the down arrow goes past its bottom', async ({page}) => {
      await clickLine(page, 'last');
      for (let i = 0; i < 12; i++) {
        const before = await viewState(page);
        await page.keyboard.press('ArrowDown');
        const after = await viewState(page);

        // The caret stays inside the view; when the view moves, it stops with the caret a line above its bottom.
        const line = after.caretBottom - after.caretTop;
        expect(after.caretBottom).toBeLessThanOrEqual(after.viewHeight);
        expect(after.caretTop).toBeGreaterThan(after.viewHeight / 2);
        if (after.scrollTop > before.scrollTop) {
          expect(Math.abs(after.viewHeight - line - after.caretBottom)).toBeLessThan(4);
        }
      }
      expect((await viewState(page)).scrollTop).toBeGreaterThan(START);
    });

    test('scrolls a little at a time when the up arrow goes past its top', async ({page}) => {
      await clickLine(page, 20);
      for (let i = 0; i < 12; i++) {
        const before = await viewState(page);
        await page.keyboard.press('ArrowUp');
        const after = await viewState(page);

        const line = after.caretBottom - after.caretTop;
        expect(after.caretTop).toBeGreaterThanOrEqual(0);
        expect(after.caretTop).toBeLessThan(after.viewHeight / 2);
        if (after.scrollTop < before.scrollTop) {
          expect(Math.abs(after.caretTop - line)).toBeLessThan(4);
        }
      }
      expect((await viewState(page)).scrollTop).toBeLessThan(START);
    });

    test('stays while a selection grows with Shift inside it', async ({page}) => {
      // Leave a full line above the start, even when the first line in view is the 39px title.
      await clickLine(page, 50);
      await pressTimes(page, 'Shift+ArrowDown', 8);

      expect((await viewState(page)).scrollTop).toBe(START);
      const highlighted = await page.evaluate(() => [...document.querySelectorAll('.itulau-selection')]
          .filter((element) => element.getBoundingClientRect().width > 0).length);
      expect(highlighted).toBeGreaterThan(3);
    });

    for (const side of ['above', 'below']) {
      test(`brings the caret back on the first letter after scrolling it ${side} the view`, async ({page}) => {
        const above = side === 'above';
        await clickLine(page, 250);
        // A short scroll and a jump longer than the view must both finish on the first key.
        for (const gap of [50, 1000]) {
          const {scrollTop, caretTop, caretBottom, viewHeight} = await viewState(page);
          await scrollTo(page, scrollTop + (above ? caretBottom + gap : caretTop - viewHeight - gap));
          const away = await viewState(page);
          expect(above ? away.caretBottom < 0 : away.caretTop > viewHeight).toBe(true);

          await page.keyboard.type('x');

          const back = await viewState(page);
          expect(back.caretTop).toBeGreaterThanOrEqual(0);
          expect(back.caretBottom).toBeLessThanOrEqual(viewHeight);
        }
        await expect(page.locator('.itulau-input')).toContainText('xx');
      });
    }

    test('stays while typing in the middle of it', async ({page}) => {
      await clickLine(page, 300);
      await page.keyboard.type('Typing here keeps the view where it is. ');

      expect((await viewState(page)).scrollTop).toBe(START);
    });

    test('stays while typing below an empty list item at the top of the view', async ({page}) => {
      await scrollTo(page, 0);
      await clickAt(page, 'Explain how cells');
      await page.keyboard.press('End');
      await page.keyboard.press('Enter');
      await expect(page.locator('.itulau-list-item .itulau-zwsp')).toHaveCount(1);

      const {scrollTop, caretTop} = await viewState(page);
      await scrollTo(page, scrollTop + caretTop - 4);
      await clickAt(page, 'Cells, membranes');
      const before = await viewState(page);
      await page.keyboard.type('x');

      await expect(page.locator('.itulau-paragraph', {hasText: 'xCells, membranes'})).toHaveCount(1);
      expect((await viewState(page)).scrollTop).toBe(before.scrollTop);
    });

    test('keeps the text below Enter in place, and stays while typing in it', async ({page}) => {
      await clickLine(page, 300);
      await pressTimes(page, 'Enter', 3);
      const top = START + 3000;
      await scrollTo(page, top);
      expect(await lineOutOfPlace(page, layout)).toBe('');

      await clickLine(page, 300);
      await page.keyboard.type('Typing here keeps the view where it is. ');

      expect((await viewState(page)).scrollTop).toBe(top);
      expect(await lineOutOfPlace(page, layout)).toBe('');
    });

    test('follows Enter at its bottom a line at a time', async ({page}) => {
      await clickLine(page, 'last');
      await page.keyboard.press('End');
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Enter');
        const state = await viewState(page);
        expect(state.caretBottom).toBeLessThanOrEqual(state.viewHeight);
        expect(state.caretTop).toBeGreaterThan(state.viewHeight / 2);
      }
    });
  });
}
