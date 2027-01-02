// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Interface tests of editing in the example, with a real mouse and keyboard: the caret, selections by
 * keyboard and mouse, paragraphs and lists, undo and redo, the clipboard and formatting from the toolbar, and the
 * theme switch.
 */
import {expect, test} from '@playwright/test';
import type {Page} from '@playwright/test';
import {clickAt, open, pointAt, texts} from './helpers.ts';

let errors: string[];

test.beforeEach(async ({page}) => {
  errors = await open(page);
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

/** Pastes the supplied formats through the editor input. */
async function paste(page: Page, entries: Record<string, string>) {
  await page.evaluate((entries) => {
    // Firefox gives a synthetic paste its own clipboard even when the constructor receives one.
    const event = new ClipboardEvent('paste', {clipboardData: new DataTransfer(), bubbles: true, cancelable: true});
    for (const [type, value] of Object.entries(entries)) {
      event.clipboardData!.setData(type, value);
    }
    document.querySelector('.itulau-input')!.dispatchEvent(event);
  }, entries);
}

/** Replaces the syllabus with one line in a font that covers Arabic, Hebrew and Latin. */
async function pasteMixedLine(page: Page, text: string) {
  await clickAt(page, 'Biology');
  await page.keyboard.press('ControlOrMeta+a');
  const font = {variation: 'DejaVu Sans:n4', size: 24, offsets: [{start: 0, end: [...text].length}]};
  await paste(page, {
    'application/vnd.itulau-document-slice': JSON.stringify([{
      nodeType: 'paragraph', content: {text, styles: {font: [font]}},
    }]),
    'text/plain': text,
  });
}

test.describe('paragraph direction', () => {
  test('changes reading order, keeps the caret with the text and restores the default on undo', async ({page}) => {
    await pasteMixedLine(page, 'אב 12!');
    const rtl = page.getByRole('button', {name: 'Right-to-left paragraph'});
    const paragraph = page.locator('.itulau-paragraph').first();
    await rtl.click();
    await expect(rtl).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', {name: 'Align right'})).toHaveAttribute('aria-pressed', 'true');
    await expect(paragraph).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('.itulau-input')).toHaveAttribute('dir', 'rtl');
    const first = await pointAt(page, 'אב 12!', 0);
    const last = await pointAt(page, 'אב 12!', 5);
    expect(first.x).toBeGreaterThan(last.x);
    await page.getByRole('button', {name: 'Undo', exact: true}).click();
    await expect(paragraph).toHaveAttribute('dir', 'ltr');
    await expect(page.getByRole('button', {name: 'Align left'})).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', {name: 'Redo', exact: true}).click();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('X');
    expect(await texts(page)).toEqual(['אXב 12!']);
  });

  test('drags past both edges of a centered RTL line and replaces exactly the highlighted text', async ({page}) => {
    const text = 'אב 123 cd';
    await pasteMixedLine(page, text);
    await page.getByRole('button', {name: 'Center', exact: true}).click();
    await page.getByRole('button', {name: 'Right-to-left paragraph'}).click();
    await expect(page.getByRole('button', {name: 'Center', exact: true})).toHaveAttribute('aria-pressed', 'true');
    const line = (await page.locator('.itulau-line').first().boundingBox())!;
    const y = line.y + line.height / 2;
    await page.mouse.move(line.x + line.width - 4, y);
    await page.mouse.down();
    await page.mouse.move(line.x + 4, y, {steps: 4});
    await page.mouse.up();
    await page.keyboard.type('Z');
    expect(await texts(page)).toEqual(['Z']);
    await page.getByRole('button', {name: 'Undo', exact: true}).click();
    expect(await texts(page)).toEqual([text]);
    await expect(page.locator('.itulau-paragraph').first()).toHaveAttribute('dir', 'rtl');
  });

  test('carries direction through Enter and multiline paste, and reads each paragraph in its own direction',
      async ({page}) => {
        await pasteMixedLine(page, 'שלום');
        await page.getByRole('button', {name: 'Right-to-left paragraph'}).click();
        await page.keyboard.press('End');
        await page.keyboard.press('Enter');
        await paste(page, {'text/plain': 'אב\nגד'});
        const paragraphs = page.locator('.itulau-paragraph');
        await expect(paragraphs).toHaveCount(3);
        await expect(page.locator('.itulau-paragraph[dir="rtl"]')).toHaveCount(3);
        await page.getByRole('button', {name: 'Left-to-right paragraph'}).click();
        expect(await texts(page)).toEqual(['שלום', 'אב', 'גד']);
        const inputRows = page.locator('.itulau-input > div');
        expect(await inputRows.evaluateAll(rows => rows.map(row => row.getAttribute('dir'))))
            .toEqual(['rtl', 'rtl', 'ltr']);
        await page.getByRole('button', {name: 'Read document'}).click();
        const rows = page.getByRole('article').locator('p');
        await expect(rows).toHaveCount(3);
        expect(await rows.evaluateAll(ps => ps.map(p => p.getAttribute('dir')))).toEqual(['rtl', 'rtl', 'ltr']);
      });

  test('puts the indent and bullet on the reading side of just the chosen list item', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 2);
    await page.getByRole('button', {name: 'Right-to-left paragraph'}).click();
    const item = page.locator('.itulau-list-item').filter({hasText: 'Labs: 30%'});
    await expect(item).toHaveCSS('direction', 'rtl');
    await expect(page.locator('.itulau-list-item[dir="rtl"]')).toHaveCount(1);
    await expect(item).toHaveCSS('margin-right', '30px');
    await expect(item).toHaveCSS('margin-left', '0px');
    const marker = item.locator('[data-first]').first();
    const edge = await marker.evaluate(span => {
      const bullet = getComputedStyle(span, '::before');
      return {content: bullet.content, x: parseFloat(bullet.left), width: span.getBoundingClientRect().width};
    });
    expect(edge.content).toBe('""');
    expect(Math.abs(edge.x - edge.width)).toBeLessThan(1);
    await page.getByRole('button', {name: 'Increase indent'}).click();
    await expect(item).toHaveCSS('margin-right', '80px');
    await page.getByRole('button', {name: 'Read document'}).click();
    await expect(page.getByRole('article').locator('li[dir="rtl"]')).toHaveText('Labs: 30%');
  });

  test('keeps the selected text when changing a mixed range and restores it on undo', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    const rtl = page.getByRole('button', {name: 'Right-to-left paragraph'});
    const ltr = page.getByRole('button', {name: 'Left-to-right paragraph'});
    await rtl.click();
    await page.keyboard.press('ControlOrMeta+a');
    await expect(rtl).toHaveAttribute('aria-pressed', 'false');
    await expect(ltr).toHaveAttribute('aria-pressed', 'false');
    await rtl.click();
    await expect(page.locator('.itulau-paragraph[dir="ltr"], .itulau-list-item[dir="ltr"]')).toHaveCount(0);
    await page.getByRole('button', {name: 'Undo', exact: true}).click();
    await expect(page.locator('.itulau-list-item[dir="rtl"]')).toHaveCount(1);
    await page.keyboard.type('Z');
    expect(await texts(page)).toEqual(['Z']);
  });
});

test.describe('the caret', () => {
  test('goes where the mouse clicks', async ({page}) => {
    await clickAt(page, 'Explain how cells', 0);
    await page.keyboard.type('Now: ');

    expect(await texts(page)).toContain('Now: Explain how cells are organized and how they divide.');
  });

  test('keeps either clicked edge at a Hebrew boundary and replaces only the letters selected by dragging',
      async ({page}) => {
        const text = 'ab אבג cd';
        await pasteMixedLine(page, text);
        const caret = page.locator('.itulau-caret');
        const {x, y} = await pointAt(page, text, 6);
        const otherEdge = await pointAt(page, text, 5);
        // Both points are offset 3. One is after the space and the other is before the alef.
        for (const edge of [otherEdge.x, x]) {
          await page.mouse.click(edge - 3, y);
          expect(Math.abs((await caret.boundingBox())!.x - (edge - 1))).toBeLessThan(1.5);
          await page.keyboard.type('X');
          expect((await texts(page))[0]).toBe('ab Xאבג cd');
          const after = await pointAt(page, 'ab X', 4);
          expect(Math.abs((await caret.boundingBox())!.x - (after.x + 1))).toBeLessThan(1.5);
          await page.keyboard.press('ControlOrMeta+z');
        }
        const start = await pointAt(page, text, 1);
        const end = await pointAt(page, text, 3);
        await page.mouse.move(start.x, y);
        await page.mouse.down();
        await page.mouse.move(end.x + 2, y, {steps: 8});
        await page.mouse.up();
        await expect(page.locator('.itulau-selection:visible')).toHaveCount(2);
        await page.keyboard.type('x');
        expect((await texts(page))[0]).toBe('axבג cd');
        await page.keyboard.press('ControlOrMeta+z');
        expect((await texts(page))[0]).toBe(text);
        await page.keyboard.press('ControlOrMeta+Shift+z');
        expect((await texts(page))[0]).toBe('axבג cd');
      });

  test('keeps an Arabic word joined when underlining and replacing its middle letter', async ({page}) => {
    await pasteMixedLine(page, 'كتب');
    await page.getByRole('button', {name: 'Right-to-left paragraph'}).click();
    const first = await pointAt(page, 'ك', 0);
    const last = await pointAt(page, 'ب', 0);
    await page.mouse.click(first.x, first.y);
    await page.keyboard.press('Shift+ArrowLeft');
    await page.getByRole('button', {name: 'Underline', exact: true}).click();
    const selected = page.locator('.itulau-selection:visible');
    await expect(selected).toHaveCount(1);
    expect(Math.abs((await pointAt(page, 'ب', 0)).x - last.x)).toBeLessThan(1.5);
    expect(Math.abs((await selected.boundingBox())!.x - (await pointAt(page, 'ت', 0)).x)).toBeLessThan(2);
    await page.keyboard.insertText('س');
    expect(await texts(page)).toEqual(['كسب']);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toEqual(['كتب']);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toEqual(['كسب']);
  });

  test('clicks between lam and alef and replaces only alef in an Arabic word', async ({page}) => {
    await pasteMixedLine(page, 'سلام');
    await page.getByRole('button', {name: 'Right-to-left paragraph'}).click();
    const {x, y} = await pointAt(page, 'ا', 0);
    const middle = (x + (await pointAt(page, 'ل', 1)).x) / 2;
    const caret = page.locator('.itulau-caret');
    await page.mouse.click(middle + 1, y);
    expect(Math.abs((await caret.boundingBox())!.x - middle)).toBeLessThan(1.5);
    await page.keyboard.press('ArrowLeft');
    expect((await caret.boundingBox())!.x).toBeLessThan(middle);
    await page.keyboard.press('ArrowRight');
    expect(Math.abs((await caret.boundingBox())!.x - middle)).toBeLessThan(1.5);
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.type('X');
    expect(await texts(page)).toEqual(['سلXم']);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toEqual(['سلام']);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toEqual(['سلXم']);
  });

  test('walks a centered Hebrew line from Home to End and back in screen order', async ({page}) => {
    await pasteMixedLine(page, 'אבג');
    await page.getByRole('button', {name: 'Center', exact: true}).click();
    const caret = page.locator('.itulau-caret');
    const x = async () => (await caret.boundingBox())!.x;
    const left = (await pointAt(page, 'ג', 0)).x - 1;
    const right = (await pointAt(page, 'א', 1)).x + 1;
    await page.keyboard.press('Home');
    const positions = [await x()];
    expect(Math.abs(positions[0] - left)).toBeLessThan(1.5);
    for (let i = 0; i < 3; ++i) {
      await page.keyboard.press('ArrowRight');
      positions.push(await x());
      expect(positions[i + 1]).toBeGreaterThan(positions[i]);
    }
    expect(Math.abs(positions[3] - right)).toBeLessThan(1.5);
    await page.keyboard.press('Home');
    await page.keyboard.press('End');
    expect(await x()).toBe(positions[3]);
    for (let i = 2; i >= 0; --i) {
      await page.keyboard.press('ArrowLeft');
      expect(await x()).toBe(positions[i]);
    }
  });

  test('moves from either clicked edge of a Hebrew word and replaces the Shift selection', async ({page}) => {
    const text = 'ab אבג cd';
    await pasteMixedLine(page, text);
    const left = await pointAt(page, 'ג', 0);
    const right = await pointAt(page, 'א', 1);
    // Both clicks are offset 3, on opposite sides of the word.
    await page.mouse.click(right.x, right.y);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('X');
    expect(await texts(page)).toEqual(['ab אבג Xcd']);
    await page.keyboard.press('ControlOrMeta+z');
    await page.mouse.click(left.x - 3, left.y);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.type('Y');
    expect(await texts(page)).toEqual(['ab אYג cd']);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toEqual([text]);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toEqual(['ab אYג cd']);
  });

  test('moves by Hebrew word in screen order and extends by word in document order', async ({page}) => {
    const agent = await page.evaluate(() => navigator.userAgent);
    const modifier = agent.includes('Macintosh') ? 'Alt' : 'Control';
    await pasteMixedLine(page, 'ab אבג דהו cd');
    await page.keyboard.press('Home');
    await page.keyboard.press(modifier + '+ArrowRight');
    await page.keyboard.press(modifier + '+ArrowRight');
    await page.keyboard.press(modifier + '+Shift+ArrowRight');
    await page.keyboard.type('X');
    expect(await texts(page)).toEqual([agent.includes('Windows NT') ? 'ab אבגXדהו cd' : 'ab אבג X cd']);
  });

  for (const side of ['left', 'right']) {
    test(`includes the Hebrew word when clicking or dragging past the ${side} end of a line`, async ({page}) => {
      const left = side === 'left';
      const text = left ? 'אבג abc' : 'abc אבג';
      await pasteMixedLine(page, text);
      const bounds = await page.locator('.itulau-line-content').first().evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const {left, right, top, height} = range.getBoundingClientRect();
        return {left, right, y: top + height / 2};
      });
      const edge = left ? bounds.left : bounds.right;
      const outside = edge + (left ? -10 : 10);
      await page.mouse.click(outside, bounds.y);
      const caret = (await page.locator('.itulau-caret').boundingBox())!;
      expect(Math.abs(caret.x - edge)).toBeLessThan(1.5);
      await page.keyboard.type('X');
      expect((await texts(page))[0]).toBe(left ? 'X' + text : text + 'X');
      await page.keyboard.press('ControlOrMeta+z');

      await page.mouse.move(left ? bounds.right + 10 : bounds.left - 10, bounds.y);
      await page.mouse.down();
      await page.mouse.move(outside, bounds.y, {steps: 6});
      await page.mouse.up();
      await page.keyboard.type('X');
      expect(await texts(page)).toEqual(['X']);
    });
  }

  test('shows the size of the next typed letter when clicking a larger letter after smaller text', async ({page}) => {
    await clickAt(page, 'Biology');
    await page.keyboard.press('ControlOrMeta+a');
    const font = [
      {variation: 'DejaVu Sans:n4', size: 12, offsets: [{start: 0, end: 3}]},
      {variation: 'DejaVu Sans:n4', size: 36, offsets: [{start: 3, end: 6}]},
    ];
    await paste(page, {
      'application/vnd.itulau-document-slice':
          JSON.stringify([{nodeType: 'paragraph', content: {text: 'aaaBBB', styles: {font}}}]),
      'text/plain': 'aaaBBB',
    });
    await clickAt(page, 'aaaBBB', 3);
    const caret = page.locator('.itulau-caret');
    const {height} = (await caret.boundingBox())!;
    await page.keyboard.type('x');
    expect((await texts(page))[0]).toBe('aaaxBBB');
    expect((await caret.boundingBox())!.height).toBe(height);
  });

  test('keeps the caret inside a line whose fonts reach different distances below the baseline', async ({page}) => {
    await clickAt(page, 'Biology');
    await page.keyboard.press('ControlOrMeta+a');
    await paste(page, {
      'application/vnd.itulau-document-slice': JSON.stringify([{
        nodeType: 'paragraph' as const,
        content: {
          text: 'fg',
          styles: {font: [
            {variation: 'Liberation Mono:n4', size: 8, offsets: [{start: 0, end: 1}]},
            {variation: 'Liberation Serif:n4', size: 8, offsets: [{start: 1, end: 2}]},
          ]},
        },
      }]),
      'text/plain': 'fg',
    });
    const line = page.locator('.itulau-line').filter({hasText: 'fg'});
    await expect(line).toBeVisible();
    await page.keyboard.press('Home');
    const box = (await line.boundingBox())!;
    const caret = (await page.locator('.itulau-caret').boundingBox())!;
    expect(caret.y).toBeGreaterThanOrEqual(box.y);
    expect(caret.y + caret.height).toBeLessThanOrEqual(box.y + box.height);
  });

  test('clicks between the two spaces at the end of a justified line', async ({page}) => {
    await clickAt(page, 'Biology');
    await page.keyboard.press('End');
    await page.keyboard.insertText('  Photosynthesis');
    await page.getByRole('button', {name: 'Justify', exact: true}).click();

    // End stops between the spaces because the second one wraps the line.
    await clickAt(page, 'Biology');
    await page.keyboard.press('End');
    const {x, y, height} = (await page.locator('.itulau-caret').boundingBox())!;
    await page.keyboard.press('Home');
    await page.mouse.click(x, y + height / 2);
    await page.keyboard.type('X');

    expect((await texts(page))[0]).toMatch(/Biology +X/);
  });

  test('keeps the caret aligned with right-aligned text after mixed trailing spaces', async ({page}) => {
    await clickAt(page, 'Biology');
    await page.getByRole('button', {name: 'Align right', exact: true}).click();
    await clickAt(page, 'Biology');
    const caret = page.locator('.itulau-caret');
    const start = (await caret.boundingBox())!;

    await page.keyboard.press('End');
    await page.keyboard.insertText(' \u00a0');
    await page.keyboard.press('Home');
    expect((await caret.boundingBox())!.x).toBe(start.x);
  });

  for (const style of ['Bold', 'Italic']) {
    test(`keeps the caret visible after switching to ${style} and typing a space`, async ({page}) => {
      await clickAt(page, 'Fall 2026');
      await page.keyboard.press('End');
      await page.keyboard.type(' lab');
      // Measure before the rotation that tilts the italic caret.
      const caret = () => page.locator('.itulau-caret').evaluate((element: HTMLElement) => ({
        x: element.offsetLeft, height: element.offsetHeight,
      }));
      const before = await caret();
      expect(before.height).toBeGreaterThan(0);

      await page.getByRole('button', {name: style, exact: true}).click();
      await page.keyboard.press('Space');
      const after = await caret();
      expect(after.height).toBe(before.height);
      expect(after.x).toBeGreaterThan(before.x);

      await page.keyboard.type('work');
      expect((await texts(page))[1]).toContain('lab work');
    });
  }

  test('highlights and replaces exactly the text between two clicks on a centered line', async ({page}) => {
    await clickAt(page, 'Grading');
    await page.getByRole('button', {name: 'Center', exact: true}).click();
    const line = page.locator('.itulau-line').filter({hasText: 'Grading'});
    await expect(line.locator('.itulau-line-content')).toHaveCSS('justify-content', 'center');

    const caret = page.locator('.itulau-caret');
    await clickAt(page, 'Grading', 5);
    const end = (await caret.boundingBox())!.x;
    await clickAt(page, 'Grading', 2);
    const start = (await caret.boundingBox())!.x;
    await clickAt(page, 'Grading', 5, {shift: true});
    const highlight = (await line.locator('.itulau-selection').boundingBox())!;
    expect(Math.abs(highlight.x - start)).toBeLessThan(1);
    expect(Math.abs(highlight.x + highlight.width - end)).toBeLessThan(1);

    await page.keyboard.type('X');
    expect(await texts(page)).toContain('GrXng');
  });

  test('keeps both letters after native forward movement in the input', async ({page}) => {
    await clickAt(page, 'Cells, membranes', 2);
    // Reproduce the native movement of macOS Control+F on every platform.
    await page.evaluate(() => window.getSelection()!.modify('move', 'forward', 'character'));
    await page.keyboard.type('XY');

    // Check the raw text because texts() strips zero-width spaces.
    const paragraph = page.locator('.itulau-paragraph', {hasText: 'membranes'});
    expect(await paragraph.textContent()).toMatch(/^CelXYls,/);
  });

  test('keeps both letters after a native forward deletion in the input', async ({page}) => {
    await clickAt(page, 'Cells, membranes', 2);
    await page.evaluate(() => document.execCommand('forwardDelete'));
    expect(await texts(page)).toContain('Cels, membranes and energy. The readings are chapters 1 to 5.');
    await page.keyboard.type('XY');

    const paragraph = page.locator('.itulau-paragraph', {hasText: 'membranes'});
    expect(await paragraph.textContent()).toMatch(/^CeXYls,/);
  });

  for (const [description, text, displayed = text] of [
    ['the England flag', '🏴\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}', '🏴'],
    ['a letter with stacked accents', 'e\u0301\u0301'],
    ['a flag and a skin-tone emoji', '🇺🇦👍🏻'],
    ['a word with a nonbreaking hyphen', 'well\u2011being', 'well-being'],
    ['a word with macrons', 'Tōkyō', 'To\u0304kyo\u0304'],
  ]) {
    test(`keeps the caret next to the following letter after typing ${description}`, async ({page}) => {
      await clickAt(page, 'Biology');
      await page.keyboard.insertText(text);

      // pointAt returns a point one pixel inside the B. WebKit rounds the text range to whole pixels.
      const start = (await pointAt(page, 'Biology', 0)).x - 1;
      const caret = (await page.locator('.itulau-caret').boundingBox())!;
      expect(Math.abs(caret.x - start)).toBeLessThanOrEqual(1);
      expect((await texts(page))[0]).toContain(displayed + 'Biology');
    });
  }

  test('moves with the arrows, Home and End', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.press('End');
    await page.keyboard.type('!');
    await page.keyboard.press('Home');
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('ArrowRight');
    }
    await page.keyboard.type('#');

    expect(await texts(page)).toContain('Labs#: 30%!');
  });

  test('moves between list items with the up and down arrows', async ({page}) => {
    await clickAt(page, 'Quizzes: 20%', 0);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Home');
    await page.keyboard.type('A');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Home');
    await page.keyboard.type('B');

    const all = await texts(page);
    expect(all).toContain('ALabs: 30%');
    expect(all).toContain('BMidterm exam: 20%');
  });

  test('moves into the next paragraph past the end of one', async ({page}) => {
    await clickAt(page, 'Weeks 1–5', 'Weeks 1–5'.length);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('>');

    expect(await texts(page)).toContain('>Cells, membranes and energy. The readings are chapters 1 to 5.');
  });
});

test.describe('graphemes', () => {
  test('steps over a decomposed letter and selects a whole emoji with Shift', async ({page}) => {
    await clickAt(page, 'Labs: 30%');
    await page.keyboard.insertText('і\u0308👩🏽‍💻');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Delete');
    expect(await texts(page)).toContain('і\u0308Labs: 30%');

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('і\u0308👩🏽‍💻Labs: 30%');
  });

  test('Backspace removes an emoji or the last mark, Delete removes the whole next letter', async ({page}) => {
    await clickAt(page, 'Explain how cells');
    await page.keyboard.insertText('e\u0301🇺🇦і\u0308');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Backspace');
    expect(await texts(page)).toContain('e\u0301і\u0308Explain how cells are organized and how they divide.');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Delete');
    expect(await texts(page)).toContain('eExplain how cells are organized and how they divide.');
  });

  test('dragging across the middle of a flag selects the entire flag', async ({page}) => {
    const flag = '🇺🇦';
    await clickAt(page, 'Labs: 30%');
    await page.keyboard.insertText(flag);
    const left = await pointAt(page, flag, 0);
    const right = await pointAt(page, flag, flag.length);
    const width = right.x - left.x;
    await page.mouse.move(left.x + width / 3, left.y);
    await page.mouse.down();
    await page.mouse.move(right.x - width / 3, left.y, {steps: 4});
    await page.mouse.up();
    await page.keyboard.press('Delete');
    expect(await texts(page)).toContain('Labs: 30%');
  });

  test('keeps a zero-width space at the end of composed text after a native deletion', async ({page}) => {
    await clickAt(page, 'Cells, membranes', 2);
    // Input methods anchor their candidate window to the native input.
    const gap = await page.evaluate(() => {
      const input = document.querySelector('.itulau-input')!.getBoundingClientRect();
      const caret = document.querySelector('.itulau-caret')!.getBoundingClientRect();
      return Math.abs(input.bottom - caret.bottom);
    });
    expect(gap).toBeLessThanOrEqual(1);

    await page.evaluate(() => document.execCommand('forwardDelete'));
    expect(await texts(page)).toContain('Cels, membranes and energy. The readings are chapters 1 to 5.');
    const session = await page.context().newCDPSession(page);
    const text = 'a\u200bb\u200b';
    await session.send('Input.imeSetComposition', {text, selectionStart: text.length, selectionEnd: text.length});
    await session.send('Input.insertText', {text});
    await session.detach();

    const paragraph = page.locator('.itulau-paragraph', {hasText: 'membranes'});
    expect(await paragraph.textContent()).toMatch(/^Cea\u200bb\u200bls,/);
  });

  test('keeps the IME draft separate from the surrounding paragraph', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 4);
    const session = await page.context().newCDPSession(page);
    await session.send('Input.imeSetComposition', {text: 'ka', selectionStart: 2, selectionEnd: 2});
    expect(await texts(page)).toContain('Labska: 30%');
    await session.send('Input.insertText', {text: 'か'});
    await session.detach();
    expect(await texts(page)).toContain('Labsか: 30%');
    expect(await page.evaluate(() => {
      const {focusNode, focusOffset} = window.getSelection()!;
      return [focusNode!.textContent, focusOffset];
    })).toEqual(['Labsか: 30%', 5]);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('Labs: 30%');
  });

  test('completing a composition replaces only the text actually inserted', async ({page}) => {
    await clickAt(page, 'Cells, membranes');
    const session = await page.context().newCDPSession(page);
    const text = '\u2764\ufe0f';
    await session.send('Input.imeSetComposition', {text, selectionStart: text.length, selectionEnd: text.length});
    await session.send('Input.insertText', {text});
    await session.detach();
    expect(await texts(page)).toContain('❤Cells, membranes and energy. The readings are chapters 1 to 5.');
  });

  test('undoes and redoes a replacement between two regional indicators at its original position', async ({page}) => {
    await clickAt(page, 'Labs: 30%');
    await page.keyboard.insertText('🇺x🇦');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.type('!');
    expect(await texts(page)).toContain('🇺!🇦Labs: 30%');

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('🇺x🇦Labs: 30%');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toContain('🇺!🇦Labs: 30%');
  });

  test('typing stays after a flag formed by cancelling a composition, including on redo', async ({page}) => {
    await clickAt(page, 'Labs: 30%');
    await page.keyboard.insertText('🇺x🇦');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    const session = await page.context().newCDPSession(page);
    await session.send('Input.imeSetComposition', {text: 'ab', selectionStart: 2, selectionEnd: 2});
    expect(await texts(page)).toContain('🇺ab🇦Labs: 30%');
    await session.send('Input.imeSetComposition', {text: '', selectionStart: 0, selectionEnd: 0});
    await session.detach();
    await page.keyboard.type('!');
    expect(await texts(page)).toContain('🇺🇦!Labs: 30%');

    await page.keyboard.press('ControlOrMeta+z');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('🇺x🇦Labs: 30%');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await page.keyboard.type('?');
    expect(await texts(page)).toContain('🇺🇦?Labs: 30%');
  });

  test('wraps before a date joined by a nonbreaking space', async ({page}) => {
    const date = '12\u00a0September';
    await clickAt(page, 'Biology');
    await page.keyboard.press('End');
    await page.keyboard.insertText(' ' + date);
    const lines = page.locator('.itulau-paragraph').first().locator('.itulau-line');
    expect(await lines.allTextContents()).toEqual(['Biology 101: Introduction to Biology', date]);
  });

  test('wraps a long word between graphemes and moves to the end of the first line', async ({page}) => {
    await clickAt(page, 'Cells, membranes');
    await page.keyboard.press('Shift+End');
    const family = '👨‍👩‍👧‍👦';
    const text = family.repeat(40);
    await page.keyboard.insertText(text);
    const lines = await page.locator('.itulau-paragraph').filter({hasText: family}).locator('.itulau-line')
        .allTextContents();
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe(text);
    for (const line of lines) {
      expect(line.length % family.length).toBe(0);
    }
    await clickAt(page, family);
    await page.keyboard.press('End');
    await page.keyboard.type('!');
    expect(await texts(page)).toContain(lines[0] + '!' + lines.slice(1).join(''));
  });
});

test('updates the word count after paste and undo, skipping punctuation and emoji', async ({page}) => {
  const status = page.getByRole('contentinfo');
  const before = (await status.textContent())!;
  await clickAt(page, 'Labs: 30%', 0);
  await page.keyboard.press('ControlOrMeta+a');
  await paste(page, {'text/plain': 'Київ — 🇺🇦 3.14'});
  await expect(status).toContainText(/\b2 words\b/);

  await page.keyboard.press('ControlOrMeta+z');
  await expect(status).toHaveText(before);
});

test.describe('selecting', () => {
  test('undo and redo treat typing a word over a keyboard selection as one edit', async ({page}) => {
    await clickAt(page, 'Final exam: 30%', 0);
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Shift+ArrowRight');
    }
    await page.keyboard.type('Last');
    expect(await texts(page)).toContain('Last exam: 30%');

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('Final exam: 30%');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toContain('Last exam: 30%');
  });

  test('moves by word past a decimal and selects the first part of a hyphenated word with Shift', async ({page}) => {
    const userAgent = await page.evaluate(() => navigator.userAgent);
    const modifier = userAgent.includes('Macintosh') ? 'Alt' : 'Control';
    await clickAt(page, 'Labs: 30%');
    await page.keyboard.insertText('3.14, co-op ');
    await page.keyboard.press('Home');
    await page.keyboard.press(modifier + '+ArrowRight');
    await page.keyboard.press(modifier + '+ArrowRight');
    await page.keyboard.press(modifier + '+Shift+ArrowLeft');
    await page.keyboard.type('pair');

    // On Windows the second step reaches the start of "op", so selecting back includes the hyphen.
    const expected = userAgent.includes('Windows NT') ? '3.14, pairop Labs: 30%' : '3.14, pair-op Labs: 30%';
    expect(await texts(page)).toContain(expected);
  });

  test('selects the whole decimal with a double click', async ({page}) => {
    await clickAt(page, 'Labs: 30%');
    await page.keyboard.insertText('3.14, ');
    const {x, y} = await pointAt(page, '3.14, ', 2);
    await page.mouse.dblclick(x, y);
    await page.keyboard.type('5');

    expect(await texts(page)).toContain('5, Labs: 30%');
  });

  test('returns the caret to its letter when a selection shrinks back after a change of alignment', async ({page}) => {
    await pasteMixedLine(page, 'The quick brown fox');
    const {x, y} = await pointAt(page, 'brown', 0);
    await page.mouse.click(x, y);
    await page.keyboard.press('Shift+ArrowRight');
    await page.getByRole('button', {name: 'Align right', exact: true}).click();
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('X');
    expect(await texts(page)).toEqual(['The quick bXrown fox']);
  });

  test('uses the new column after aligning a selection made with Shift+Up', async ({page}) => {
    await clickAt(page, 'Biology');
    await page.keyboard.press('ControlOrMeta+a');
    await paste(page, {'text/plain': '1 brown fox\n2 brown fox\n3 brown fox'});
    await clickAt(page, '1 brown fox');
    const right = page.getByRole('button', {name: 'Align right', exact: true});
    await right.click();
    await clickAt(page, '3 brown fox', 2);
    await page.keyboard.press('Shift+ArrowUp');
    await right.click();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.type('X');
    expect(await texts(page)).toEqual(['1 Xbrown fox', '2 brown fox', '3 brown fox']);
  });

  test('uses the new column after resizing a selection made with Shift+Down', async ({page}) => {
    await clickAt(page, 'Biology');
    await page.keyboard.press('ControlOrMeta+a');
    await paste(page, {'text/plain': '1 brown fox\n2 brown fox\n3 brown fox'});
    await clickAt(page, '1 brown fox', 8);
    // The first press stops at the end of the paragraph.
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowDown');
    const field = page.getByRole('combobox', {name: 'Font size'});
    await field.fill('36');
    await field.press('Enter');
    await expect(page.locator('.itulau-input')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.type('X');
    expect(await texts(page)).toEqual(['1 brown fox', '2 brown fox', '3 brown foxX']);
  });

  test('selects the Hebrew word on a double click inside either outer edge', async ({page}) => {
    await pasteMixedLine(page, 'ab אבג cd');
    // The first letter is on the right and the last is on the left.
    for (const {x, y} of [await pointAt(page, 'א', 1), await pointAt(page, 'ג', 0)]) {
      await page.mouse.dblclick(x, y);
      await page.keyboard.type('X');
      expect((await texts(page))[0]).toBe('ab X cd');
      await page.keyboard.press('ControlOrMeta+z');
    }
  });

  test('selects only the emoji between two words with a double click', async ({page}) => {
    await clickAt(page, 'Labs: 30%');
    await page.keyboard.insertText('one🌞two ');
    const {x, y} = await pointAt(page, '🌞', 0);
    await page.mouse.dblclick(x, y);
    await page.keyboard.type('#');

    expect(await texts(page)).toContain('one#two Labs: 30%');
  });

  test('a word with a double click', async ({page}) => {
    const {x, y} = await pointAt(page, 'Midterm exam', 2);
    await page.mouse.dblclick(x, y);
    await page.keyboard.type('Middle');

    expect(await texts(page)).toContain('Middle exam: 20%');
  });

  test('by dragging the mouse', async ({page}) => {
    const from = await pointAt(page, 'Quizzes: 20%', 0);
    const to = await pointAt(page, 'Quizzes: 20%', 7);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, to.y, {steps: 4});
    await page.mouse.move(to.x, to.y, {steps: 4});
    await page.mouse.up();
    await page.keyboard.type('Tests');

    expect(await texts(page)).toContain('Tests: 20%');
  });

  test('extended with Shift and a click', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await clickAt(page, 'Labs: 30%', 4, {shift: true});
    await page.keyboard.type('Work');

    expect(await texts(page)).toContain('Work: 30%');
  });

  test('across a paragraph and a list, then deleting it', async ({page}) => {
    const before = await texts(page);
    const from = await pointAt(page, 'Grading', 4);
    const to = await pointAt(page, 'Labs: 30%', 4);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, {steps: 6});
    await page.mouse.up();
    await page.keyboard.press('Backspace');

    const after = await texts(page);
    expect(after).toContain('Grad: 30%');
    expect(after.length).toBe(before.length - 1);
  });

  test('everything with the keyboard, then typing over it', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Fresh start');

    expect(await texts(page)).toEqual(['Fresh start']);
  });
});

test.describe('paragraphs and lists', () => {
  test('Enter splits a paragraph and Backspace joins it again', async ({page}) => {
    const whole = 'Cells, membranes and energy. The readings are chapters 1 to 5.';
    await clickAt(page, whole, 6);
    await page.keyboard.press('Enter');

    let all = await texts(page);
    expect(all).toContain('Cells,');
    expect(all).toContain(' membranes and energy. The readings are chapters 1 to 5.');

    await page.keyboard.press('Backspace');
    all = await texts(page);
    expect(all).toContain(whole);
  });

  test('Enter in a list adds an item, and on an empty item leaves the list', async ({page}) => {
    const items = await page.locator('.itulau-list-item').count();
    await clickAt(page, 'Final exam: 30%', 'Final exam: 30%'.length);
    await page.keyboard.press('Enter');
    await page.keyboard.type('Project: 0%');

    await expect(page.locator('.itulau-list-item')).toHaveCount(items + 1);
    await expect(page.locator('.itulau-list-item', {hasText: 'Project: 0%'})).toHaveCount(1);

    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('After the list');

    await expect(page.locator('.itulau-paragraph', {hasText: 'After the list'})).toHaveCount(1);
    await expect(page.locator('.itulau-list-item', {hasText: 'After the list'})).toHaveCount(0);
  });

  test('Tab inside a line inserts a tab, and undo takes it back', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 6);
    await page.keyboard.press('Tab');

    expect((await texts(page)).find((text) => text.startsWith('Labs:'))).not.toBe('Labs: 30%');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('Labs: 30%');
  });

  test('Tab nests a list item and Shift+Tab takes it back out', async ({page}) => {
    await clickAt(page, 'Quizzes: 20%', 0);
    await page.keyboard.press('Tab');

    await expect(page.locator('.itulau-list .itulau-list .itulau-list-item', {hasText: 'Quizzes'})).toHaveCount(1);

    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.itulau-list .itulau-list .itulau-list-item', {hasText: 'Quizzes'})).toHaveCount(0);
    expect(await texts(page)).toContain('Quizzes: 20%');
  });

  for (const key of ['Backspace', 'Delete']) {
    test(`${key} leaves a nested bullet in place after clearing its text`, async ({page}) => {
      const nested = page.locator('.itulau-list .itulau-list .itulau-list-item');
      await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      await page.keyboard.type('B');
      await expect(nested).toHaveText('B');

      if (key === 'Delete') {
        await page.keyboard.press('Shift+ArrowLeft');
      }
      await page.keyboard.press(key);
      await expect(nested).toHaveCount(1);
      await page.keyboard.press('ControlOrMeta+z');
      await expect(nested).toHaveText('B');
      await page.keyboard.press('ControlOrMeta+Shift+z');
      await page.keyboard.type('X');
      await expect(nested).toHaveText('X');
      expect(await texts(page)).toContain('Quizzes: 20%');
    });
  }

  test('Delete on an empty nested bullet leaves the next empty bullet ready for typing', async ({page}) => {
    const items = page.locator('.itulau-list-item');
    const nested = page.locator('.itulau-list .itulau-list .itulau-list-item');
    const count = await items.count();
    await clickAt(page, 'Final exam: 30%', 'Final exam: 30%'.length);
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(items).toHaveCount(count + 2);
    await expect(nested).toHaveCount(1);

    await page.keyboard.press('Delete');
    await page.keyboard.type('X');
    await expect(items.last()).toHaveText('X');
    await expect(items).toHaveCount(count + 1);
    await expect(nested).toHaveCount(0);
  });

  test('undoes outdent across paragraphs with different indents', async ({page}) => {
    const before = await texts(page);
    const first = page.locator('.itulau-paragraph', {hasText: 'Weeks 1–5'});
    const second = page.locator('.itulau-paragraph', {hasText: 'Cells, membranes'});
    await clickAt(page, 'Cells, membranes', 0);
    await page.keyboard.press('Tab');
    await expect(second).toHaveCSS('margin-left', '50px');

    await clickAt(page, 'Weeks 1–5', 1);
    await clickAt(page, 'Cells, membranes', 2, {shift: true});
    await page.keyboard.press('Shift+Tab');
    await expect(second).toHaveCSS('margin-left', '0px');

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toEqual(before);
    await expect(first).toHaveCSS('margin-left', '0px');
    await expect(second).toHaveCSS('margin-left', '50px');
  });

  test('the toolbar turns paragraphs into a list and back', async ({page}) => {
    const items = await page.locator('.itulau-list-item').count();
    await clickAt(page, 'Students must follow', 0);
    await page.getByRole('button', {name: 'Bulleted list', exact: true}).click();

    await expect(page.locator('.itulau-list-item', {hasText: 'Students must follow'})).toHaveCount(1);
    await expect(page.locator('.itulau-list-item')).toHaveCount(items + 1);

    await page.getByRole('button', {name: 'Bulleted list', exact: true}).click();
    await expect(page.locator('.itulau-list-item')).toHaveCount(items);
  });
});

test.describe('the keyboard', () => {
  test('leaves the document with Escape, then Tab, and Tab indents otherwise', async ({page}) => {
    const inEditor = () => page.evaluate(() => !!document.activeElement?.closest('.itulau-editor'));
    await clickAt(page, 'Quizzes: 20%', 0);
    await page.keyboard.press('Tab');
    expect(await inEditor()).toBe(true);
    await expect(page.locator('.itulau-list .itulau-list .itulau-list-item', {hasText: 'Quizzes'})).toHaveCount(1);

    await page.keyboard.press('Escape');
    await page.keyboard.press('Shift+Tab');
    expect(await inEditor()).toBe(false);

    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.press('Escape');
    await page.keyboard.type('x');
    await page.keyboard.press('Tab');
    expect(await inEditor()).toBe(true);
  });
});

test.describe('the toolbar', () => {
  /**
   * @return How far the middle of each shown control of the toolbar is from that of the first one, and whether the
   *     toolbar shows its folded menus in place of the alignment buttons.
   */
  const toolbarRow = (page: Page) => page.evaluate(() => {
    const toolbar = document.querySelector('[aria-label="Formatting"]')!;
    const middles = [...toolbar.children]
        .map((element) => element.getBoundingClientRect()).filter((box) => box.height > 0)
        .map((box) => box.top + box.height / 2);
    return {
      offsets: middles.map((middle) => Math.abs(middle - middles[0])),
      folded: toolbar.querySelector('[aria-label="Align left"]')!.getBoundingClientRect().width === 0,
    };
  });

  test('keeps the document and tools usable at 400% zoom', async ({page}) => {
    await page.setViewportSize({width: 320, height: 256});
    const caret = page.locator('.itulau-caret');
    await expect(caret).toBeInViewport({ratio: 1});
    await expect(page.locator('.itulau-line').nth(2)).toBeInViewport();
    const input = page.locator('.itulau-input');
    const tools = page.getByRole('button', {name: 'Tools', exact: true});

    await page.keyboard.press('Escape');
    await page.keyboard.press('Shift+Tab');
    // Firefox includes the document's scroll container in the tab order.
    if (await page.locator('#itulau-viewport:focus').count()) {
      await page.keyboard.press('Shift+Tab');
    }
    await expect(tools).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.getByRole('navigation', {name: 'Menu'})).toBeInViewport();
    await page.getByRole('button', {name: 'More formatting'}).press('Enter');
    await expect(page.getByRole('menu', {name: 'More formatting'})).toBeVisible();
    await page.keyboard.press('End');
    const indent = page.getByRole('menuitem', {name: 'Increase indent'});
    await expect(indent).toBeFocused();
    await expect(indent).toBeInViewport({ratio: 1});
    await page.keyboard.press('Escape');
    await page.getByRole('button', {name: 'Page 1', exact: true}).click();
    await expect(input).toBeFocused();
    await expect(caret).toBeInViewport({ratio: 1});
    await expect(tools).toHaveAttribute('aria-expanded', 'false');

    await tools.click();
    await page.getByRole('button', {name: 'Bold', exact: true}).click();
    await expect(input).toBeFocused();
    await page.keyboard.type('X');
    await expect(page.locator('.itulau-line').first()).toHaveText(/^XBiology/);
    await expect(caret).toBeInViewport({ratio: 1});
    await expect(page.getByRole('button', {name: 'Read document'})).toBeInViewport();
  });

  test('keeps the toolbar and the page list in a short laptop window', async ({page}) => {
    // A 1366x768 screen at 125% zoom.
    await page.setViewportSize({width: 1093, height: 500});
    await expect(page.getByRole('toolbar', {name: 'Formatting'})).toBeInViewport({ratio: 1});
    await expect(page.getByRole('button', {name: 'Tools', exact: true})).toBeHidden();
    const thumbnail = page.getByRole('button', {name: 'Page 1', exact: true});
    await thumbnail.scrollIntoViewIfNeeded();
    await expect(thumbnail).toBeInViewport({ratio: 0.7});
  });

  test('keeps the color bars visible against matching toolbar colors', async ({page}) => {
    for (const [theme, label, color] of [
      ['Light', 'Highlight color', '255, 255, 255'],
      ['Dark', 'Text color', '0, 0, 0'],
    ]) {
      await page.getByLabel(`${theme} theme`).click();
      const button = page.getByRole('button', {name: label});
      await button.click();
      const palette = page.getByRole('dialog', {name: label});
      await palette.getByRole('option', {name: theme === 'Light' ? /white/i : /black/i}).first().click();
      const bar = button.locator(':scope > span');
      await expect(bar).toHaveCSS('background-color', `rgb(${color})`);
      // The edge goes around the bar: inside, it would cover half of the color.
      await expect(bar).not.toHaveCSS('box-shadow', /none|inset/);
    }
  });

  test('can reach the last color control in a short window', async ({page}) => {
    await page.setViewportSize({width: 320, height: 256});
    await page.getByRole('button', {name: 'Tools', exact: true}).click();
    await page.getByRole('button', {name: 'Highlight color'}).click();
    const custom = page.getByRole('dialog', {name: 'Highlight color'}).locator('input[type="color"]');
    await custom.scrollIntoViewIfNeeded();
    await expect(custom).toBeInViewport({ratio: 1});
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('keeps all its controls on one row in a 1147 px window', async ({page}) => {
    await page.setViewportSize({width: 1147, height: 700});
    const {offsets, folded} = await toolbarRow(page);

    expect(folded).toBe(false);
    expect(offsets.length).toBeGreaterThan(20);
    expect(Math.max(...offsets)).toBeLessThan(4);
  });

  test('folds into menus when it is too narrow for its controls, and stays on one row', async ({page}) => {
    const rows: Array<{width: number, offsets: number[], folded: boolean}> = [];
    for (let width = 1200; width >= 880; width -= 4) {
      await page.setViewportSize({width, height: 700});
      rows.push({width, ...await toolbarRow(page)});
    }

    for (const {width, offsets, folded} of rows) {
      expect(Math.max(...offsets), `${width} px`).toBeLessThan(4);
      expect(folded, `${width} px`).toBe(width < 1147);
    }
  });

  test.describe('folded', () => {
    test.use({viewport: {width: 1000, height: 700}});

    test('sets paragraph direction with the keyboard and returns focus even on the current choice', async ({page}) => {
      await clickAt(page, 'Labs: 30%', 0);
      const more = page.getByRole('button', {name: 'More formatting'});
      const rtl = page.getByRole('menuitemradio', {name: 'Right-to-left paragraph'});
      for (const checked of ['false', 'true']) {
        await more.press('Enter');
        await expect(rtl).toHaveAttribute('aria-checked', checked);
        await rtl.press('Enter');
        await expect(page.locator('.itulau-input')).toBeFocused();
        await expect(page.getByRole('button', {name: 'Alignment: right'})).toBeVisible();
      }
      await page.keyboard.type('Z');
      expect(await texts(page)).toContain('ZLabs: 30%');
    });

    test('aligns a paragraph from the Alignment menu', async ({page}) => {
      await clickAt(page, 'Labs: 30%', 0);
      await page.getByRole('button', {name: 'Alignment: left'}).click();
      await page.getByRole('menuitemradio', {name: 'Center'}).click();
      await page.keyboard.type('Z');

      await expect(page.getByRole('button', {name: 'Alignment: center'})).toBeVisible();
      expect(await texts(page)).toContain('ZLabs: 30%');
    });

    test('returns focus after choosing the current alignment with Enter', async ({page}) => {
      await clickAt(page, 'Labs: 30%', 0);
      const alignment = page.getByRole('button', {name: 'Alignment: left'});
      await alignment.press('Enter');
      await page.getByRole('menuitemradio', {checked: true}).press('Enter');

      await expect(page.locator('.itulau-input')).toBeFocused();
      await expect(page.getByRole('button', {name: 'Undo', exact: true})).toBeDisabled();
      await page.keyboard.type('X');
      expect(await texts(page)).toContain('XLabs: 30%');
    });

    test('gives the keyboard back to the document when a clicked menu closes, and to its button otherwise',
        async ({page}) => {
          const more = page.getByRole('button', {name: 'More formatting'});
          await clickAt(page, 'Labs: 30%', 0);
          await more.click();
          await page.keyboard.press('Escape');
          await expect(page.locator('.itulau-input')).toBeFocused();
          await page.keyboard.type('Y');
          await more.focus();
          await page.keyboard.press('Enter');
          await page.keyboard.press('Escape');

          expect(await texts(page)).toContain('YLabs: 30%');
          await expect(more).toBeFocused();
        });

    test('lowers text and indents a paragraph from the More menu', async ({page}) => {
      const left = () => page.evaluate(() => {
        const line = [...document.querySelectorAll('.itulau-line')].find((element) =>
          element.textContent.includes('Labs: 30%'))!;
        const range = document.createRange();
        range.selectNodeContents(line);
        return range.getBoundingClientRect().left;
      });
      const more = page.getByRole('button', {name: 'More formatting'});
      await clickAt(page, 'Labs: 30%', 0);
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Shift+ArrowRight');
      }
      const before = await left();
      await more.click();
      await page.getByRole('menuitemcheckbox', {name: 'Subscript'}).click();
      await more.click();
      await page.getByRole('menuitem', {name: 'Increase indent'}).click();
      await more.click();

      await expect(page.getByRole('menuitemcheckbox', {name: 'Subscript'})).toHaveAttribute('aria-checked', 'true');
      expect(await left()).toBeGreaterThan(before + 20);
    });
  });
});

test.describe('history and the clipboard', () => {
  test('enables Undo after making the whole document bold', async ({page}) => {
    const undo = page.getByRole('button', {name: 'Undo', exact: true});
    const redo = page.getByRole('button', {name: 'Redo', exact: true});
    const labs = page.locator('.itulau-line').getByText('Labs: 30%', {exact: true});
    await clickAt(page, 'Explain how cells');
    await page.keyboard.press('ControlOrMeta+a');
    await page.getByRole('button', {name: 'Bold', exact: true}).click();
    await expect(labs).toHaveCSS('font-weight', '700');
    await expect(undo).toBeEnabled();

    await undo.click();
    await expect(labs).toHaveCSS('font-weight', '400');
    await expect(undo).toBeDisabled();
    await redo.click();
    await expect(labs).toHaveCSS('font-weight', '700');
    await expect(redo).toBeDisabled();
  });

  test('undoes Delete before a list without duplicating the remaining items', async ({page}) => {
    const before = await texts(page);
    await clickAt(page, 'Grading', 'Grading'.length);
    await page.keyboard.press('Delete');
    const joined = await texts(page);
    expect(joined).toContain('GradingLabs: 30%');

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toEqual(before);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toEqual(joined);
  });

  test('undoes underline across a backward selection without duplicating paragraphs', async ({page}) => {
    const before = await texts(page);
    const underline = page.getByRole('button', {name: 'Underline', exact: true});
    await clickAt(page, 'Cells, membranes', 3);
    await page.keyboard.press('Shift+ArrowUp');
    await underline.click();
    await expect(underline).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('ControlOrMeta+z');
    await expect(underline).toHaveAttribute('aria-pressed', 'false');
    expect(await texts(page)).toEqual(before);
  });

  test('keeps underline out of the empty paragraph above the selection after undo', async ({page}) => {
    await clickAt(page, 'Biology');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await clickAt(page, 'Biology', 3, {shift: true});
    await page.getByRole('button', {name: 'Underline', exact: true}).click();
    const word = page.locator('.itulau-line').getByText('Bio', {exact: true});
    await expect(word).toHaveCSS('text-decoration-line', 'underline');

    await page.keyboard.press('ControlOrMeta+z');
    await clickAt(page, 'Biology');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('X');
    expect((await texts(page)).slice(0, 2)).toEqual(['X', '']);
    await expect(page.locator('.itulau-line').getByText('X', {exact: true})).toHaveCSS('text-decoration-line', 'none');
  });

  test('undo and redo take one word at a time in a list item', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.type('First year ');
    expect(await texts(page)).toContain('First year Labs: 30%');

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('First Labs: 30%');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('Labs: 30%');

    const redo = page.getByRole('button', {name: 'Redo', exact: true});
    await redo.click();
    expect(await texts(page)).toContain('First Labs: 30%');
    await redo.click();
    expect(await texts(page)).toContain('First year Labs: 30%');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('First Labs: 30%');
  });

  test('undo and redo keep each composition separate from adjacent typing', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.type('ab');
    const session = await page.context().newCDPSession(page);
    for (const [draft, result] of [['k', 'か'], ['s', 'さ']]) {
      for (const text of [draft, result]) {
        await session.send('Input.imeSetComposition', {text, selectionStart: text.length, selectionEnd: text.length});
      }
      await session.send('Input.insertText', {text: result});
    }
    await session.detach();
    await page.keyboard.type('cd');
    expect(await texts(page)).toContain('abかさcdLabs: 30%');

    for (const prefix of ['abかさ', 'abか', 'ab', '']) {
      await page.keyboard.press('ControlOrMeta+z');
      expect(await texts(page)).toContain(prefix + 'Labs: 30%');
    }
    for (const prefix of ['ab', 'abか', 'abかさ', 'abかさcd']) {
      await page.keyboard.press('ControlOrMeta+Shift+z');
      expect(await texts(page)).toContain(prefix + 'Labs: 30%');
    }
  });

  test('typing after undoing a composition replaces the redo entry', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.type('ab');
    const session = await page.context().newCDPSession(page);
    await session.send('Input.imeSetComposition', {text: 'k', selectionStart: 1, selectionEnd: 1});
    await session.send('Input.insertText', {text: 'か'});
    await session.detach();
    expect(await texts(page)).toContain('abかLabs: 30%');

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('abLabs: 30%');
    await page.keyboard.type('x');
    expect(await texts(page)).toContain('abxLabs: 30%');
    await expect(page.getByRole('button', {name: 'Redo', exact: true})).toBeDisabled();
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('abLabs: 30%');
  });

  test('undo and redo keep a cancelled composition separate from the next edit', async ({page}) => {
    const original = await texts(page);
    await clickAt(page, 'Final exam: 30%', 5);
    await page.keyboard.press('Shift+Home');
    const session = await page.context().newCDPSession(page);
    await session.send('Input.imeSetComposition', {text: 'test', selectionStart: 4, selectionEnd: 4});
    expect(await texts(page)).toContain('test exam: 30%');
    await session.send('Input.imeSetComposition', {text: '', selectionStart: 0, selectionEnd: 0});
    await session.detach();
    const cancelled = await texts(page);
    expect(cancelled).toContain(' exam: 30%');

    await clickAt(page, 'Labs: 30%');
    await page.keyboard.type('Z');
    const edited = await texts(page);
    expect(edited).toContain('ZLabs: 30%');

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toEqual(cancelled);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toEqual(original);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toEqual(cancelled);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toEqual(edited);
  });

  test('undo and redo treat a completed composition over a selection as one edit', async ({page}) => {
    await clickAt(page, 'Final exam: 30%');
    await clickAt(page, 'Final exam: 30%', 5, {shift: true});
    const session = await page.context().newCDPSession(page);
    await session.send('Input.imeSetComposition', {text: 'test', selectionStart: 4, selectionEnd: 4});
    await session.send('Input.insertText', {text: 'Last'});
    await session.detach();
    expect(await texts(page)).toContain('Last exam: 30%');

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('Final exam: 30%');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toContain('Last exam: 30%');
  });

  test('redo replaces the same paragraphs after the caret moves', async ({page}) => {
    const original = await texts(page);
    await clickAt(page, 'Genetics, evolution', 8);
    await clickAt(page, 'Cells, membranes', 7, {shift: true});
    await page.keyboard.type('genetics');
    const replaced = await texts(page);
    expect(replaced).toContain('Cells, genetics, evolution and ecosystems. The midterm exam is in week 8.');
    expect(replaced).toHaveLength(original.length - 2);

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toEqual(original);
    await clickAt(page, 'Course description', 0);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toEqual(replaced);
  });

  test('takes Enter over a selection back and forth as one step, with undo, redo and undo pressed at once',
      async ({page}) => {
    const whole = 'Cells, membranes and energy. The readings are chapters 1 to 5.';
    const split = ['Cells,', ' and energy. The readings are chapters 1 to 5.'];
    await clickAt(page, whole, 6);
    await clickAt(page, whole, 16, {shift: true});
    await page.keyboard.press('Enter');
    expect(await texts(page)).toEqual(expect.arrayContaining(split));

    // Enter records the removal of the selection chained to the split. The three shortcuts arrive in one task, so
    // the last undo waits in the queue while the redo puts the pair back.
    await page.evaluate(() => {
      const isMac = navigator.userAgent.includes('Macintosh');
      const press = (shiftKey: boolean) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', {
        key: shiftKey ? 'Z' : 'z', code: 'KeyZ', keyCode: 90, shiftKey, metaKey: isMac, ctrlKey: !isMac,
        bubbles: true, cancelable: true,
      }));
      press(false);
      press(true);
      press(false);
    });
    expect(await texts(page)).toContain(whole);

    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toEqual(expect.arrayContaining(split));
  });

  test('pastes text from another app, which comes with HTML, as paragraphs', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
    await paste(page, {
      'text/html': '<p>One <b>bold</b></p><p>Two</p>',
      'text/plain': ' One bold\nTwo',
    });

    const all = await texts(page);
    const first = all.indexOf('Labs: 30% One bold');
    expect(all.slice(first, first + 3)).toEqual(['Labs: 30% One bold', 'Two', 'Quizzes: 20%']);
  });

  test('uses the chosen family only for missing fonts on paste, through redo and a layout change', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.getByRole('button', {name: /Font$/}).first().click();
    await page.getByRole('option', {name: 'Liberation Serif', exact: true}).click();
    await expect(page.locator('.itulau-input')).toBeFocused();
    await paste(page, {
      'application/vnd.itulau-document-slice': JSON.stringify([{
        nodeType: 'paragraph' as const,
        content: {
          text: 'BookCode',
          styles: {
            font: [
              {variation: 'Guest Serif:i7', size: 18, offsets: [{start: 0, end: 4}]},
              {variation: 'Liberation Mono:n4', size: 12, offsets: [{start: 4, end: 8}]},
            ],
            color: [{color: '#123456', offsets: [{start: 0, end: 4}]}],
          },
        },
      }]),
      'text/plain': 'BookCode',
    });

    const line = page.locator('.itulau-line', {hasText: 'BookCodeLabs: 30%'});
    const book = line.getByText('Book', {exact: true});
    const code = line.getByText('Code', {exact: true});
    await expect(book).toHaveCSS('font-family', /Liberation Serif/);
    await expect(book).toHaveCSS('font-size', '24px');
    await expect(book).toHaveCSS('font-style', 'italic');
    await expect(book).toHaveCSS('font-weight', '700');
    await expect(book).toHaveCSS('color', 'rgb(18, 52, 86)');
    await expect(code).toHaveCSS('font-family', /Liberation Mono/);

    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('Labs: 30%');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(book).toHaveCSS('font-family', /Liberation Serif/);
    await page.getByText('Flow', {exact: true}).click();
    await expect(page.getByRole('contentinfo')).toContainText('Flow');
    await expect(book).toHaveCSS('font-family', /Liberation Serif/);
    await expect(code).toHaveCSS('font-family', /Liberation Mono/);
  });

  test('keeps the text after the caret when a pasted paragraph lacks a font', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 4);
    const font = [{variation: 'Liberation Mono:n4', size: 12, offsets: [{start: 0, end: 3}]}];
    const line = {nodeType: 'paragraph' as const, content: {text: 'one', styles: {font}}};
    const middle = {nodeType: 'paragraph' as const, content: {text: 'two', styles: {}}};
    await paste(page, {
      'application/vnd.itulau-document-slice': JSON.stringify([line, middle, line]),
      'text/plain': 'one\ntwo\none',
    });
    const checkPaste = async () => {
      const all = await texts(page);
      const first = all.indexOf('Labsone');
      expect(all.slice(first, first + 3)).toEqual(['Labsone', 'two', 'one: 30%']);
    };
    await checkPaste();
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('Labs: 30%');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await checkPaste();
  });

  test('replaces a mixed-font selection with plain text in one undo step', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await page.getByRole('button', {name: /Font$/}).first().click();
    await page.getByRole('option', {name: 'Liberation Serif', exact: true}).click();
    await clickAt(page, 'Labs: 30%', 1);
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await paste(page, {'text/plain': 'Z'});
    expect(await texts(page)).toContain('LZs: 30%');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('Labs: 30%');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toContain('LZs: 30%');
  });

  test('joins the last pasted line to the rest of a list item and keeps empty lines through redo', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 4);
    await paste(page, {
      'text/plain': ' first\n\nlast',
    });
    const lines = async () => {
      const all = await texts(page);
      const first = all.indexOf('Labs first');
      return all.slice(first, first + 3);
    };
    const expected = ['Labs first', '', 'last: 30%'];
    expect(await lines()).toEqual(expected);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toContain('Labs: 30%');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await lines()).toEqual(expected);
    await page.keyboard.type('!');
    expect(await texts(page)).toContain('last!: 30%');
  });

  test('keeps a trailing newline when pasting over a backward selection', async ({page}) => {
    const before = await texts(page);
    const index = before.indexOf('Course description');
    await clickAt(page, 'Course description', 7);
    await clickAt(page, 'Course description', 6, {shift: true});
    await paste(page, {'text/plain': 'work\r\nNotes\r\n'});
    const expected = [...before];
    expected.splice(index, 1, 'Coursework', 'Notes', 'description');
    expect(await texts(page)).toEqual(expected);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toEqual(before);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toEqual(expected);
    await page.keyboard.type('!');
    expect(await texts(page)).toContain('!description');
  });

  /** Copies the selection and reads the requested format and its plain text. */
  function copy(page: Page, type: string) {
    return page.evaluate((type) => {
      const event = new ClipboardEvent('copy', {clipboardData: new DataTransfer(), bubbles: true, cancelable: true});
      document.querySelector('.itulau-input')!.dispatchEvent(event);
      const data = event.clipboardData!;
      return {[type]: data.getData(type), 'text/plain': data.getData('text/plain')};
    }, type);
  }

  test('copies the document font without extra space around paragraphs and lists', async ({page}) => {
    await clickAt(page, 'Biology');
    await page.keyboard.press('ControlOrMeta+a');
    const html = (await copy(page, 'text/html'))['text/html'];
    const margins = await page.evaluate(html => {
      const root = document.createElement('div');
      root.innerHTML = html;
      return [...root.querySelectorAll<HTMLElement>('p, ul, li')].map(block =>
        [block.style.marginTop, block.style.marginBottom]);
    }, html);
    expect(html).toContain('<p ');
    expect(html).toContain('<ul ');
    expect(html).toContain('<li ');
    expect(margins.every(([top, bottom]) => top === '0px' && bottom === '0px')).toBe(true);
    expect(html).toContain('Atkinson Hyperlegible Next');
    expect(html).not.toContain('Adobe NotDef');
  });

  test('copies the extra indent after turning a twice-indented paragraph into a nested list', async ({page}) => {
    await pasteMixedLine(page, 'אחד');
    await page.getByRole('button', {name: 'Right-to-left paragraph'}).click();
    const indent = page.getByRole('button', {name: 'Increase indent'});
    await indent.click();
    await indent.click();
    await page.getByRole('button', {name: 'Bulleted list', exact: true}).click();
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('שתיים');
    await indent.click();
    await page.keyboard.press('ControlOrMeta+a');
    const html = (await copy(page, 'text/html'))['text/html'];
    const margins = await page.evaluate(html => {
      const root = document.createElement('div');
      root.innerHTML = html;
      return [...root.querySelectorAll('ul')].map(list => list.style.marginRight);
    }, html);
    expect(margins).toEqual(['100px', '50px']);
  });

  test('keeps direction marks and isolates in logical order through paste, copy and undo', async ({page}) => {
    const text = 'a\u200f 12 אב\u200e \u2067abc אבג\u2069 \u2066x\u2069 \u2068גד 3\u2069 z';
    await clickAt(page, 'Biology');
    await page.keyboard.press('ControlOrMeta+a');
    await paste(page, {'text/plain': text});
    await page.keyboard.press('ControlOrMeta+a');
    const type = 'application/vnd.itulau-document-slice';
    const entries = await copy(page, type);
    expect(entries['text/plain']).toBe(text);
    expect(JSON.parse(entries[type])[0].content.text).toBe(text);
    await page.keyboard.press('ControlOrMeta+z');
    expect((await texts(page))[0]).toContain('Biology');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect((await texts(page))[0]).toBe(text);
  });

  test.describe('editing whole list items', () => {
    const labs = 'Labs: 30%';
    const quizzes = 'Quizzes: 20%';
    const midterm = 'Midterm exam: 20%';
    const final = 'Final exam: 30%';

    /** Copies the first two grading items as a document slice. */
    async function copyList(page: Page) {
      await clickAt(page, labs, 0);
      await clickAt(page, quizzes, quizzes.length, {shift: true});
      return copy(page, 'application/vnd.itulau-document-slice');
    }

    /** Checks the replaced items, undo, redo and the final typing position. */
    async function checkReplacement(page: Page, before: string[], count: number, ...inserted: string[]) {
      const expected = [...before];
      const index = before.indexOf(quizzes);
      expected.splice(index, count, ...inserted);
      expect(await texts(page)).toEqual(expected);
      await page.keyboard.press('ControlOrMeta+z');
      expect(await texts(page)).toEqual(before);
      await page.keyboard.press('ControlOrMeta+Shift+z');
      expect(await texts(page)).toEqual(expected);
      await page.keyboard.type('!');
      expected[index + inserted.length - 1] += '!';
      expect(await texts(page)).toEqual(expected);
    }

    test('keeps typed text separate from the next item', async ({page}) => {
      const before = await texts(page);
      await clickAt(page, quizzes, 0);
      await clickAt(page, midterm, midterm.length, {shift: true});
      await page.keyboard.type('X');
      await checkReplacement(page, before, 2, 'X');
    });

    test('pastes from a paragraph into a list without taking the next bullet', async ({page}) => {
      const before = await texts(page);
      const expected = [...before];
      expected.splice(before.indexOf('Grading'), 3, 'X');
      await clickAt(page, 'Grading', 0);
      await clickAt(page, quizzes, quizzes.length, {shift: true});
      await paste(page, {'text/plain': 'X'});
      expect(await texts(page)).toEqual(expected);
      await expect(page.locator('.itulau-list-item', {hasText: midterm})).toHaveCount(1);
      await page.keyboard.press('ControlOrMeta+z');
      expect(await texts(page)).toEqual(before);
      await page.keyboard.press('ControlOrMeta+Shift+z');
      expect(await texts(page)).toEqual(expected);
      await page.keyboard.type('!');
      await expect(page.locator('.itulau-paragraph', {hasText: 'X!'})).toHaveCount(1);
    });

    test('keeps plain text separate from the previous item after a backward selection', async ({page}) => {
      const before = await texts(page);
      await clickAt(page, final, final.length);
      await clickAt(page, quizzes, 0, {shift: true});
      await paste(page, {'text/plain': 'X'});
      await checkReplacement(page, before, 3, 'X');
    });

    test('keeps an empty item after a pasted list', async ({page}) => {
      const entries = await copyList(page);
      await clickAt(page, midterm, midterm.length);
      await page.keyboard.press('Enter');
      const before = await texts(page);
      await clickAt(page, quizzes, 0);
      await clickAt(page, midterm, midterm.length, {shift: true});
      await paste(page, entries);
      await checkReplacement(page, before, 2, labs, quizzes);
    });

    /** Selects across a pasted list and returns the text before replacement. */
    async function selectAcrossList(page: Page) {
      const entries = await copyList(page);
      await clickAt(page, quizzes, quizzes.length);
      await paste(page, entries);
      const before = await texts(page);
      await clickAt(page, quizzes, 0);
      await clickAt(page, midterm, midterm.length, {shift: true});
      return before;
    }

    test('keeps both neighbours when the selection crosses a pasted list', async ({page}) => {
      const before = await selectAcrossList(page);
      await page.keyboard.type('X');
      await checkReplacement(page, before, 4, 'X');
    });

    for (const key of ['Delete', 'Backspace', 'Cut', 'Enter']) {
      test(`${key} keeps the bullets on either side of a selected range across lists`, async ({page}) => {
        const before = await selectAcrossList(page);
        const expected = [...before];
        expected.splice(before.indexOf(quizzes), 4, ...(key === 'Enter' ? ['', ''] : []));
        if (key === 'Cut') {
          const cut = await page.evaluate(() => {
            const event = new ClipboardEvent('cut', {
              clipboardData: new DataTransfer(), bubbles: true, cancelable: true,
            });
            document.querySelector('.itulau-input')!.dispatchEvent(event);
            return event.clipboardData!.getData('text/plain');
          });
          expect(cut).toBe([quizzes, labs, quizzes, midterm].join('\n'));
        } else {
          await page.keyboard.press(key);
        }
        expect(await texts(page)).toEqual(expected);
        await page.keyboard.press('ControlOrMeta+z');
        expect(await texts(page)).toEqual(before);
        await page.keyboard.press('ControlOrMeta+Shift+z');
        expect(await texts(page)).toEqual(expected);
      });
    }

    test('Backspace from a paragraph into a list leaves the next item in the list', async ({page}) => {
      const before = await texts(page);
      await clickAt(page, quizzes, quizzes.length);
      await clickAt(page, 'Grading', 4, {shift: true});
      await page.keyboard.press('Backspace');
      const expected = [...before];
      expected.splice(before.indexOf('Grading'), 3, 'Grad');
      expect(await texts(page)).toEqual(expected);
      await expect(page.locator('.itulau-list-item', {hasText: midterm})).toHaveCount(1);
      await page.keyboard.press('ControlOrMeta+z');
      expect(await texts(page)).toEqual(before);
      await page.keyboard.press('ControlOrMeta+Shift+z');
      expect(await texts(page)).toEqual(expected);
    });

    for (const [what, count, last] of [['one whole item', 1, quizzes], ['two whole items', 2, midterm]] as const) {
      test(`Enter over ${what} puts the caret in the second empty bullet`, async ({page}) => {
        const items = page.locator('.itulau-list-item');
        const initialCount = await items.count();
        const before = await texts(page);
        await clickAt(page, quizzes, 0);
        await clickAt(page, last, last.length, {shift: true});
        await page.keyboard.press('Enter');
        await checkReplacement(page, before, count, '', '');
        await expect(items).toHaveCount(initialCount - count + 2);
      });
    }

    test('Enter over a list selection leaves the following empty bullet alone', async ({page}) => {
      await clickAt(page, midterm, midterm.length);
      await page.keyboard.press('Enter');
      const before = await texts(page);
      const items = page.locator('.itulau-list-item');
      const count = await items.count();
      await clickAt(page, quizzes, 0);
      await clickAt(page, midterm, midterm.length, {shift: true});
      await page.keyboard.press('Enter');
      await checkReplacement(page, before, 2, '', '');
      await expect(items).toHaveCount(count);
    });
  });

  test('copies just the break between list items as plain text and HTML', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
    await page.keyboard.press('Shift+ArrowRight');
    const entries = await copy(page, 'text/html');
    expect(entries['text/plain']).toBe('\n');
    expect(entries['text/html'].match(/<li\b/g)).toHaveLength(2);
  });

  for (const [where, pressEnter] of [['between items', false], ['into an empty item after Enter', true]]) {
    test(`pastes a list ${where} and types in the last pasted item`, async ({page}) => {
      const before = await texts(page);
      const index = before.indexOf('Labs: 30%');
      await clickAt(page, 'Midterm exam: 20%', 0);
      await clickAt(page, 'Final exam: 30%', 'Final exam: 30%'.length, {shift: true});
      const entries = await copy(page, 'application/vnd.itulau-document-slice');
      await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
      const expected = [...before];
      expected.splice(index + 1, 0, 'Midterm exam: 20%', 'Final exam: 30%');
      if (pressEnter) {
        await page.keyboard.press('Enter');
        before.splice(index + 1, 0, '');
        expect(await texts(page)).toEqual(before);
      }
      await paste(page, entries);
      expect(await texts(page)).toEqual(expected);
      await page.keyboard.press('ControlOrMeta+z');
      expect(await texts(page)).toEqual(before);
      await page.keyboard.press('ControlOrMeta+Shift+z');
      expect(await texts(page)).toEqual(expected);
      await page.keyboard.type('!');
      expected[index + 2] += '!';
      expect(await texts(page)).toEqual(expected);
    });
  }

  test('keeps the paragraphs around a copied list when pasting inside another list', async ({page}) => {
    const before = await texts(page);
    const index = before.indexOf('Labs: 30%');
    await clickAt(page, 'Grading', 4);
    await clickAt(page, 'Lab safety rules', 3, {shift: true});
    const entries = await copy(page, 'application/vnd.itulau-document-slice');
    await clickAt(page, 'Labs: 30%', 4);
    await paste(page, entries);

    const expected = [...before];
    expected.splice(index, 1, 'Labsing', ...before.slice(index, index + 4), 'Lab: 30%');
    expect(await texts(page)).toEqual(expected);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await texts(page)).toEqual(before);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await texts(page)).toEqual(expected);
    await page.keyboard.type('!');
    expect(await texts(page)).toContain('Lab!: 30%');
  });

  test('keeps bold on the same letters when redoing a list paste after typing', async ({page}) => {
    await clickAt(page, 'Quizzes: 20%', 'Quizzes: '.length);
    await clickAt(page, 'Quizzes: 20%', 'Quizzes: 20%'.length, {shift: true});
    await page.keyboard.press('ControlOrMeta+b');
    await clickAt(page, 'Labs: 30%', 0);
    await clickAt(page, 'Quizzes: 20%', 'Quizzes: 20%'.length, {shift: true});
    const type = 'application/vnd.itulau-document-slice';
    const entries = await copy(page, type);
    const [list] = JSON.parse(entries[type]);
    expect(list.childNodes[1].content.styles.font).toMatchObject([
      {offsets: [{start: 0, end: 9}]},
      {offsets: [{start: 9, end: 12}]},
    ]);
    await clickAt(page, 'Cells, membranes', 5);
    await paste(page, entries);
    const items = page.locator('.itulau-line').filter({hasText: 'Quizzes: 20%'});
    await expect(items).toHaveCount(2);
    const bold = items.first().getByText('20%', {exact: true});
    await expect(bold).toHaveCSS('font-weight', '700');

    await clickAt(page, 'Quizzes: 20%', 1);
    await page.keyboard.type('X');
    expect(await texts(page)).toContain('QXuizzes: 20%');
    await page.keyboard.press('ControlOrMeta+z');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(items).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(items).toHaveCount(2);
    await expect(bold).toHaveCSS('font-weight', '700');
  });

  test('keeps bold text copied from after the last list item through undo and redo', async ({page}) => {
    await clickAt(page, 'Final exam: 30%', 'Final exam: 30%'.length);
    await clickAt(page, 'Lab safety rules', 'Lab safety'.length, {shift: true});
    // Without HTML, the paste has to use the copied nodes instead of recognizing the last local copy.
    const entries = await copy(page, 'application/vnd.itulau-document-slice');
    expect(entries['text/plain']).toBe('\nLab safety');
    await clickAt(page, 'Cells, membranes', 5);
    await paste(page, entries);
    const pasted = page.locator('.itulau-paragraph').getByText('Lab safety', {exact: true});
    await expect(pasted).toHaveCSS('font-weight', '700');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(pasted).toHaveCount(0);
    expect(await texts(page)).toContain('Cells, membranes and energy. The readings are chapters 1 to 5.');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(pasted).toHaveCSS('font-weight', '700');
  });

  test('copies and pastes within the document', async ({page, context}) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await clickAt(page, 'Quizzes: 20%', 0);
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press('Shift+ArrowRight');
    }
    await page.keyboard.press('ControlOrMeta+c');
    await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
    await page.keyboard.press('ControlOrMeta+v');

    expect(await texts(page)).toContain('Labs: 30%Quizzes');
  });
});

test.describe('formatting', () => {
  for (const [button, property, value] of [
    ['Underline', 'text-decoration-line', 'underline'],
    ['Bold', 'font-weight', '700'],
  ]) {
    test(`${button} includes the empty bullet at the start of a selection through redo`, async ({page}) => {
      await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
      await page.keyboard.press('Enter');
      await clickAt(page, 'Quizzes', 3, {shift: true});
      await page.getByRole('button', {name: button, exact: true}).click();
      const selected = page.locator('.itulau-line').getByText('Qui', {exact: true});
      await expect(selected).toHaveCSS(property, value);
      await page.keyboard.press('ControlOrMeta+z');
      await expect(page.locator('.itulau-line').getByText('Quizzes: 20%', {exact: true})).toBeVisible();
      await page.keyboard.press('ControlOrMeta+Shift+z');
      await expect(selected).toHaveCSS(property, value);

      await clickAt(page, 'Quizzes');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.type('X');
      const items = await texts(page);
      expect(items[items.indexOf('Quizzes: 20%') - 1]).toBe('X');
      await expect(page.locator('.itulau-line').getByText('X', {exact: true})).toHaveCSS(property, value);
    });
  }

  test('reports mixed sizes with an empty bullet at the start of a selection', async ({page}) => {
    const field = page.getByRole('combobox', {name: 'Font size'});
    await clickAt(page, 'Quizzes');
    await page.keyboard.press('Shift+End');
    await field.fill('24');
    await field.press('Enter');
    await expect(field).toHaveValue('24');

    await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
    await page.keyboard.press('Enter');
    await expect(field).toHaveValue('12');
    await clickAt(page, 'Quizzes', 3, {shift: true});
    await expect(field).toHaveValue('');
    await field.fill('24');
    await field.press('Enter');
    await clickAt(page, 'Quizzes');
    await page.keyboard.press('ArrowLeft');
    await expect(field).toHaveValue('24');
  });

  test('toggles underline on an empty bullet selected between two breaks', async ({page}) => {
    const underline = page.getByRole('button', {name: 'Underline', exact: true});
    await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
    await page.keyboard.press('Enter');
    await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
    await clickAt(page, 'Quizzes', 0, {shift: true});
    await underline.click();
    await expect(underline).toHaveAttribute('aria-pressed', 'true');
    await underline.click();
    await expect(underline).toHaveAttribute('aria-pressed', 'false');

    await clickAt(page, 'Quizzes');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('X');
    await expect(page.locator('.itulau-line').getByText('X', {exact: true})).toHaveCSS('text-decoration-line', 'none');
  });

  test('resizes an empty bullet selected between two breaks to match the preceding text', async ({page}) => {
    const field = page.getByRole('combobox', {name: 'Font size'});
    await clickAt(page, 'Quizzes');
    await page.keyboard.press('Shift+End');
    await field.fill('18');
    await field.press('Enter');
    await clickAt(page, 'Quizzes');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowLeft');
    await expect(field).toHaveValue('18');

    await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
    await expect(field).toHaveValue('12');
    await clickAt(page, 'Quizzes', 0, {shift: true});
    await expect(field).toHaveValue('18');
    await field.fill('12');
    await field.press('Enter');
    await clickAt(page, 'Quizzes');
    await page.keyboard.press('ArrowLeft');
    await expect(field).toHaveValue('12');
  });

  test('keeps the highlight continuous across lines with bold words', async ({page}) => {
    await clickAt(page, 'Biology');
    await page.keyboard.press('ControlOrMeta+a');
    const run = (weight: string, start: number, end: number) =>
      ({variation: `Atkinson Hyperlegible Next:${weight}`, size: 12, offsets: [{start, end}]});
    const paragraph = {
      nodeType: 'paragraph' as const,
      content: {
        text: 'a bold word',
        styles: {
          font: [run('n4', 0, 2), run('n7', 2, 6), run('n4', 6, 11)],
          backgroundColor: [{color: '#ffe066', offsets: [{start: 0, end: 11}]}],
        },
      },
    };
    await paste(page, {
      'application/vnd.itulau-document-slice': JSON.stringify([paragraph, paragraph]),
      'text/plain': 'a bold word\na bold word',
    });
    const lines = page.locator('.itulau-line-content').filter({hasText: 'a bold word'});
    await expect(lines).toHaveCount(2);
    const [first, second] = await lines.evaluateAll((lines) => lines.map((line) =>
      [...line.children].filter((run) => getComputedStyle(run).backgroundColor === 'rgb(255, 224, 102)')
          .map((run) => {
            const {top, bottom} = run.getBoundingClientRect();
            return {top, bottom};
          })));
    expect(first).toHaveLength(3);
    expect(second).toHaveLength(3);
    for (let i = 0; i < first.length; i++) {
      expect(first[i].bottom).toBeCloseTo(second[i].top, 1);
    }
  });

  test('makes the selection bold from the toolbar, and only the selection', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Shift+ArrowRight');
    }
    await page.getByRole('button', {name: 'Bold', exact: true}).click();

    const weights = await page.evaluate(() => {
      const line = [...document.querySelectorAll('.itulau-line')].find((element) =>
        element.textContent.includes('Labs: 30%'))!;
      const weightOf = (text: string) => {
        const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.textContent!.includes(text)) {
            return getComputedStyle(node.parentElement!).fontWeight;
          }
        }
        return null;
      };
      return [weightOf('Labs'), weightOf('30%')];
    });
    expect(weights).toEqual(['700', '400']);
    await expect(page.getByRole('button', {name: 'Bold', exact: true})).toHaveAttribute('aria-pressed', 'true');
  });

  test('raises and lowers the selection from the toolbar, one at a time', async ({page}) => {
    // How far the text of "30%" is moved up (negative) or down from the line, by the wrap of a script style.
    const shift = () => page.evaluate(() => {
      const line = [...document.querySelectorAll('.itulau-line')].find((element) =>
        element.textContent.includes('Labs: 30%'))!;
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.textContent!.includes('30%')) {
          for (let element = node.parentElement!; element !== line; element = element.parentElement!) {
            const transform = getComputedStyle(element).transform;
            if (transform !== 'none') {
              return new DOMMatrix(transform).f;
            }
          }
          return 0;
        }
      }
      return null;
    });
    const superscript = page.getByRole('button', {name: 'Superscript', exact: true});
    const subscript = page.getByRole('button', {name: 'Subscript', exact: true});
    await clickAt(page, 'Labs: 30%', 6);
    await page.keyboard.press('Shift+End');

    await superscript.click();
    await expect(superscript).toHaveAttribute('aria-pressed', 'true');
    expect(await shift()).toBeLessThan(0);

    await subscript.click();
    await expect(subscript).toHaveAttribute('aria-pressed', 'true');
    await expect(superscript).toHaveAttribute('aria-pressed', 'false');
    expect(await shift()).toBeGreaterThan(0);

    await subscript.click();
    await expect(subscript).toHaveAttribute('aria-pressed', 'false');
    expect(await shift()).toBe(0);
    expect(await texts(page)).toContain('Labs: 30%');
  });

  test('undo restores the different alignments of two paragraphs centered together', async ({page}) => {
    // Lines use flex alignment. Justified lines leave justify-content at its default.
    const first = page.locator('.itulau-line-content', {hasText: 'Weeks 1–5'});
    const second = page.locator('.itulau-line-content', {hasText: 'Cells, membranes'});
    const right = /^(flex|flow)-end$/;
    await clickAt(page, 'Weeks 1–5', 1);
    await page.getByRole('button', {name: 'Justify', exact: true}).click();
    await clickAt(page, 'Cells, membranes', 2);
    await page.getByRole('button', {name: 'Align right', exact: true}).click();
    await expect(first).toHaveCSS('justify-content', 'normal');
    await expect(second).toHaveCSS('justify-content', right);

    await clickAt(page, 'Weeks 1–5', 1);
    await clickAt(page, 'Cells, membranes', 2, {shift: true});
    await page.getByRole('button', {name: 'Center', exact: true}).click();
    await expect(first).toHaveCSS('justify-content', 'center');
    await expect(second).toHaveCSS('justify-content', 'center');

    await page.keyboard.press('ControlOrMeta+z');
    await expect(first).toHaveCSS('justify-content', 'normal');
    await expect(second).toHaveCSS('justify-content', right);
  });

  test('justifies a paragraph from the toolbar, stretching its wrapped lines to the right edge', async ({page}) => {
    // How far the text of each line that wraps stops short of the line's right edge, keyed by the line's start, with
    // runs of spaces as one: justified text widens each space with a span of several.
    const gaps = () => page.evaluate(() => {
      const result: Record<string, number> = {};
      for (const paragraph of document.querySelectorAll('.itulau-paragraph')) {
        const lines = [...paragraph.querySelectorAll('.itulau-line')].slice(0, -1);
        for (const line of lines) {
          const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
          let right = -Infinity;
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            right = Math.max(right, ...[...range.getClientRects()].map((box) => box.right));
          }
          result[line.textContent.replace(/[ \u00a0]+/g, ' ').slice(0, 30)] =
              line.getBoundingClientRect().right - right;
        }
      }
      return result;
    });
    const before = await gaps();
    const [start, gap] = Object.entries(before).sort((a, b) => b[1] - a[1])[0];
    const justify = page.getByRole('button', {name: 'Justify', exact: true});
    await clickAt(page, start, 5);
    await justify.click();

    await expect(justify).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', {name: 'Align left', exact: true})).toHaveAttribute('aria-pressed', 'false');
    expect(gap).toBeGreaterThan(10);
    expect((await gaps())[start]).toBeLessThan(2);
  });

  test('sets the weight from the Weight picker, and italic text stays italic', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Shift+ArrowRight');
    }
    const italic = page.getByRole('button', {name: 'Italic', exact: true});
    await italic.click();
    const weight = page.getByRole('button', {name: 'Weight'});
    await weight.click();
    await page.getByRole('option', {name: 'Light', exact: true}).click();

    await expect(weight).toContainText('Light');
    await expect(italic).toHaveAttribute('aria-pressed', 'true');
    const style = await page.evaluate(() => {
      const line = [...document.querySelectorAll('.itulau-line')].find((element) =>
        element.textContent.includes('Labs: 30%'))!;
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.textContent!.includes('Labs')) {
          const {fontStyle, fontWeight} = getComputedStyle(node.parentElement!);
          return `${fontStyle} ${fontWeight}`;
        }
      }
      return null;
    });
    expect(style).toBe('italic 300');
  });

  test('types italic over normal and italic text made italic', async ({page}) => {
    const italic = page.getByRole('button', {name: 'Italic', exact: true});
    await clickAt(page, 'Labs: 30%', 6);
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Shift+ArrowRight');
    }
    await italic.click();
    // 'bs: 30': normal, then italic, after a normal 'a'.
    await clickAt(page, 'Labs: 30%', 2);
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Shift+ArrowRight');
    }
    await italic.click();
    await page.keyboard.type('x');

    const style = await page.evaluate(() => {
      const line = [...document.querySelectorAll('.itulau-line')].find((element) =>
        element.textContent.includes('Lax%'))!;
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.textContent!.includes('x')) {
          return getComputedStyle(node.parentElement!).fontStyle;
        }
      }
      return null;
    });
    expect(style).toBe('italic');
  });

  test('makes pasted text in a variation it can\'t read italic at weight 400', async ({page}) => {
    // The style, weight and family of the pasted word.
    const style = () => page.evaluate(() => {
      const line = [...document.querySelectorAll('.itulau-line')].find((element) =>
        element.textContent.includes('Pasted'))!;
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.textContent!.includes('Pasted')) {
          const {fontStyle, fontWeight, fontFamily} = getComputedStyle(node.parentElement!);
          return `${fontStyle} ${fontWeight} ${fontFamily}`;
        }
      }
      return null;
    });
    await clickAt(page, 'Labs: 30%', 'Labs: 30%'.length);
    // A paste of the editor's own nodes keeps their fonts.
    await paste(page, {
      'application/vnd.itulau-document-slice': JSON.stringify([{
        'nodeType': 'paragraph' as const,
        'content': {
          'text': 'Pasted',
          'styles': {
            'font': [{'variation': 'Liberation Mono:n7:extra', 'size': 12, 'offsets': [{'start': 0, 'end': 6}]}],
          },
        },
      }]),
      'text/plain': 'Pasted',
    });
    expect(await style()).toMatch(/^normal 400 "?Liberation Mono/);

    for (let i = 0; i < 'Pasted'.length; i++) {
      await page.keyboard.press('Shift+ArrowLeft');
    }
    const italic = page.getByRole('button', {name: 'Italic', exact: true});
    await italic.click();

    await expect(italic).toHaveAttribute('aria-pressed', 'true');
    expect(await style()).toMatch(/^italic 400 "?Liberation Mono/);
  });

  test('returns to typing after clicking the current font', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.getByRole('button', {name: /Font$/}).first().click();
    await page.getByRole('option', {name: 'Atkinson Hyperlegible Next', exact: true}).click();
    await expect(page.locator('.itulau-input')).toBeFocused();
    await expect(page.getByRole('button', {name: 'Undo', exact: true})).toBeDisabled();
    await page.keyboard.type('X');
    expect(await texts(page)).toContain('XLabs: 30%');
  });

  test('returns to typing after confirming the current weight with Enter', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    await page.getByRole('button', {name: 'Weight'}).press('Enter');
    await expect(page.getByRole('option', {name: 'Regular', exact: true})).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.itulau-input')).toBeFocused();
    await expect(page.getByRole('button', {name: 'Undo', exact: true})).toBeDisabled();
    await page.keyboard.type('X');
    expect(await texts(page)).toContain('XLabs: 30%');
  });

  test('draws the first letter in the chosen font without another download', async ({page}) => {
    const requests: string[] = [];
    page.on('request', (request) => {
      if (/\.(ttf|otf)(\?|$)/i.test(request.url())) {
        requests.push(request.url());
      }
    });
    await clickAt(page, 'Labs: 30%', 0);
    await page.getByRole('button', {name: /Font$/}).first().click();
    await page.getByRole('option', {name: 'Liberation Serif', exact: true}).click();
    await expect(page.locator('.itulau-input')).toBeFocused();
    await page.keyboard.type('X');

    const line = page.locator('.itulau-line', {hasText: 'XLabs: 30%'});
    await expect(line.getByText('X', {exact: true})).toHaveCSS('font-family', /Liberation Serif/);
    expect(requests).toEqual([]);
  });

  test('gives the full width of the closed pickers to the font and weight names', async ({page}) => {
    const font = page.getByRole('button', {name: /Font$/}).first();
    const weight = page.getByRole('button', {name: /Weight$/});
    for (const [picker, name] of [[weight, 'Extra Light'], [font, 'Liberation Sans']] as const) {
      await picker.click();
      await page.getByRole('option', {name, exact: true}).click();
      await expect(picker).toContainText(name);
      const value = picker.locator(':scope > span');
      expect(await value.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await picker.click();
      await expect(page.getByRole('option', {name, exact: true}).locator('svg')).toBeVisible();
      await page.keyboard.press('Escape');
    }
  });

  test('names a weight the font family lacks, kept from the family before', async ({page}) => {
    await clickAt(page, 'Labs: 30%', 0);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Shift+ArrowRight');
    }
    const weight = page.getByRole('button', {name: 'Weight'});
    await weight.click();
    await page.getByRole('option', {name: 'Extra Light', exact: true}).click();
    await page.getByRole('button', {name: 'Font', exact: false}).first().click();
    await page.getByRole('option', {name: 'Liberation Sans', exact: true}).click();

    await expect(weight).toContainText('Extra Light');
  });

  test('uses the paragraph size when selecting from the end of a heading into the paragraph', async ({page}) => {
    const field = page.getByRole('combobox', {name: 'Font size'});
    await clickAt(page, 'Course description');
    await page.keyboard.press('End');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(field).toHaveValue('16');

    await page.keyboard.press('Shift+ArrowRight');
    await expect(field).toHaveValue('12');

    await page.keyboard.type('x');
    const paragraph = page.locator('.itulau-paragraph', {hasText: 'Course descriptionxhis course'});
    await expect(paragraph.getByText('x')).toHaveCSS('font-size', '16px');
  });

  test('keeps the size selected for replacement as the caret enters another paragraph', async ({page}) => {
    const field = page.getByRole('combobox', {name: 'Font size'});
    await clickAt(page, 'Course description', 'Course description'.length);
    await expect(field).toHaveValue('16');

    // Move into the 12 pt paragraph and select the size in the same browser task. A delayed write to
    // the field would put the cursor after the digits and turn the typed 24 into 1224.
    await field.evaluate(async (input) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, bubbles: true, cancelable: true,
      }));
      await Promise.resolve();
      (input as HTMLInputElement).select();
    });
    await page.keyboard.insertText('24');
    await expect(field).toHaveValue('24');

    await field.blur();
    await expect(field).toHaveValue('12');
  });

  test('chooses the same size from the list with the mouse and then the keyboard', async ({page}) => {
    const field = page.getByRole('combobox', {name: 'Font size'});
    const option = page.getByRole('option', {name: '24', exact: true});
    const input = page.locator('.itulau-input');

    await clickAt(page, 'Labs: 30%', 0);
    await page.keyboard.press('Shift+End');
    await page.getByRole('button', {name: 'Font sizes'}).click();
    await option.click();
    await expect(input).toBeFocused();
    await expect(page.locator('.itulau-line').getByText('Labs: 30%', {exact: true})).toHaveCSS('font-size', '32px');

    await clickAt(page, 'Quizzes: 20%', 0);
    await page.keyboard.press('Shift+End');
    await field.press('ArrowDown');
    await expect(option).toBeVisible();
    const id = await option.getAttribute('id');
    const count = await page.getByRole('option').count();
    for (let i = 0; i < count && await field.getAttribute('aria-activedescendant') !== id; i++) {
      await field.press('ArrowDown');
    }
    await expect(field).toHaveAttribute('aria-activedescendant', id!);
    await field.press('Enter');
    await expect(input).toBeFocused();
    await expect(page.locator('.itulau-line').getByText('Quizzes: 20%', {exact: true})).toHaveCSS('font-size', '32px');
  });
});
