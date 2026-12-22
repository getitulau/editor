// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Interface tests of moving the caret and selecting in the example: wrapped lines, the column the caret
 * keeps going up and down, selections that grow and shrink, clicks off the text, page breaks, and the view during a
 * mouse selection and undo.
 */
import {expect, test} from '@playwright/test';
import type {Page} from '@playwright/test';
import {clickAt, open, pointAt, texts} from './helpers.ts';

const WRAPPED = 'This course introduces how living things are built and how they work, from single cells to';
const WRAPPED_NEXT = 'whole ecosystems.';

/** The caret's position in the viewport. */
function caretPoint(page: Page) {
  return page.evaluate(() => {
    const box = document.querySelector('.itulau-caret')!.getBoundingClientRect();
    return {x: box.left, y: box.top};
  });
}

test.describe('the caret on wrapped lines', () => {
  let errors: string[];

  test.beforeEach(async ({page}) => {
    errors = await open(page);
  });

  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test('goes from the end of a line to the start of the next one with the right arrow', async ({page}) => {
    await clickAt(page, WRAPPED, WRAPPED.length - 3);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('ArrowRight');
    }
    await page.keyboard.type('#');

    expect((await texts(page)).find((text) => text.includes('#'))).toContain('to#whole ecosystems.');
  });

  test('End and Home go to the ends of the line it is on, not of the paragraph', async ({page}) => {
    await clickAt(page, WRAPPED_NEXT, 3);
    await page.keyboard.press('Home');
    await page.keyboard.type('[');
    await page.keyboard.press('End');
    await page.keyboard.type(']');

    const paragraph = (await texts(page)).find((text) => text.includes('['))!;
    expect(paragraph).toContain('cells to[whole');
    expect(paragraph.endsWith('grade.]')).toBe(true);
  });

  test('keeps its column going down through a shorter line and back up', async ({page}) => {
    await clickAt(page, 'Explain how cells are organized', 30);
    const start = await caretPoint(page);
    // "Describe how energy…" is longer and "Design and run…" longer still; the item after is "Schedule", short.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    const onShortLine = await caretPoint(page);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    const back = await caretPoint(page);

    expect(onShortLine.x).toBeLessThan(start.x);
    expect(Math.abs(back.x - start.x)).toBeLessThan(2);
    expect(Math.abs(back.y - start.y)).toBeLessThan(2);
  });
});

test.describe('selections', () => {
  let errors: string[];

  test.beforeEach(async ({page}) => {
    errors = await open(page);
  });

  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test('of whole lines grow with Shift and a down arrow and shrink with Shift and an up arrow', async ({page}) => {
    // From the start of a line, Shift and the arrows select whole lines, without the break after the last one.
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowUp');
    await page.keyboard.type('Graded work');

    const all = await texts(page);
    expect(all).toContain('Graded work');
    expect(all).not.toContain('Labs: 30%');
    expect(all).toContain('Quizzes: 20%');
  });

  test('from inside a line grow to the same place on the lines below and back', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 2);
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowUp');
    await page.keyboard.type('#');

    const all = await texts(page);
    expect(all.find((text) => text.includes('#'))).toMatch(/^La#.*: 20%$/);
    expect(all).toContain('Midterm exam: 20%');
  });

  test('collapse to their end with the right arrow and to their start with the left arrow', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.press('Shift+End');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('>');
    await clickAt(page, 'Quizzes: 20%', 0);
    await page.keyboard.press('Shift+End');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('<');

    const all = await texts(page);
    expect(all).toContain('Labs: 30%>');
    expect(all).toContain('<Quizzes: 20%');
  });

  test('are replaced by Enter, which splits where the selection was', async ({page}) => {
    await clickAt(page, 'Midterm exam: 20%', 0);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Shift+ArrowRight');
    }
    await page.keyboard.press('Enter');

    const all = await texts(page);
    expect(all).not.toContain('Midterm exam: 20%');
    expect(all).toContain('exam: 20%');
  });
});

test.describe('clicks off the text', () => {
  let errors: string[];

  test.beforeEach(async ({page}) => {
    errors = await open(page, '?copies=3');
  });

  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test('after the end of a line put the caret at its end', async ({page}) => {
    const {y} = await pointAt(page, 'Labs: 30%', 0);
    const lineRight = await page.evaluate(() => {
      const line = [...document.querySelectorAll('.itulau-line')].find((element) =>
        element.textContent.includes('Labs: 30%'))!;
      return line.getBoundingClientRect().right;
    });
    await page.mouse.click(lineRight - 5, y);
    await page.keyboard.type('!');

    expect(await texts(page)).toContain('Labs: 30%!');
  });

  test('between two pages put the caret on a line next to the gap', async ({page}) => {
    const gap = await page.evaluate(() => {
      const [first, second] = [...document.querySelectorAll('.itulau-page')].map((frame) =>
        frame.getBoundingClientRect());
      return {x: first.left + first.width / 2, y: (first.bottom + second.top) / 2};
    });
    await page.evaluate((y) => {
      const viewport = document.getElementById('itulau-viewport')!;
      viewport.scrollTop += y - viewport.getBoundingClientRect().top - 300;
    }, gap.y);
    const target = await page.evaluate(() => {
      const [first, second] = [...document.querySelectorAll('.itulau-page')].map((frame) =>
        frame.getBoundingClientRect());
      return {x: first.left + first.width / 2, y: (first.bottom + second.top) / 2};
    });
    await page.mouse.click(target.x, target.y);
    const caret = await caretPoint(page);

    // The last line of the first page or the first line of the second, never the gap itself.
    expect(Math.abs(caret.y - target.y)).toBeGreaterThan(20);
    expect(Math.abs(caret.y - target.y)).toBeLessThan(250);
    await page.keyboard.type('x');
    expect((await texts(page)).some((text) => text.includes('x'))).toBe(true);
  });
});

test.describe('the view during selection and undo', () => {
  let errors: string[];

  test.beforeEach(async ({page}) => {
    errors = await open(page, '?copies=10');
  });

  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test('scrolls while the mouse holds a selection past the bottom of the view', async ({page}) => {
    const view = await page.evaluate(() => {
      const box = document.getElementById('itulau-viewport')!.getBoundingClientRect();
      return {left: box.left, right: box.right, top: box.top, bottom: box.bottom};
    });
    const from = await pointAt(page, 'This course introduces', 0);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, view.bottom - 4, {steps: 5});
    await page.waitForTimeout(600);
    await page.mouse.up();

    const scrollTop = await page.evaluate(() => document.getElementById('itulau-viewport')!.scrollTop);
    expect(scrollTop).toBeGreaterThan(50);
    await page.keyboard.type('Replaced');
    // Only the nodes near the view are in the DOM: go back to the start of the selection.
    await page.evaluate(() => {
      document.getElementById('itulau-viewport')!.scrollTop = 0;
    });
    await expect.poll(async () => (await texts(page))[3]).toMatch(/^Replaced/);
    expect((await texts(page)).slice(0, 3)).toEqual([
      'Biology 101: Introduction to Biology', 'Fall 2026 · Instructor: Maya Chen · Room S-204', 'Course description',
    ]);
  });

  test('stays when undo puts back a change in view', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.type('abc');
    const scrollTop = await page.evaluate(() => document.getElementById('itulau-viewport')!.scrollTop);
    await page.keyboard.press('ControlOrMeta+z');

    expect(await page.evaluate(() => document.getElementById('itulau-viewport')!.scrollTop)).toBe(scrollTop);
    expect(await texts(page)).toContain('Labs: 30%');
  });

  test('goes back to a change out of view that undo puts back', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.type('abc');
    await page.evaluate(() => {
      document.getElementById('itulau-viewport')!.scrollTop = 6000;
    });
    await page.keyboard.press('ControlOrMeta+z');

    // The last part of a long jump scrolls smoothly.
    const caretInView = () => page.evaluate(() => {
      const view = document.getElementById('itulau-viewport')!.getBoundingClientRect();
      const caret = document.querySelector('.itulau-caret')!.getBoundingClientRect();
      return caret.top >= view.top && caret.bottom <= view.bottom;
    });
    await expect.poll(caretInView).toBe(true);
    expect(await texts(page)).toContain('Labs: 30%');
  });
});
