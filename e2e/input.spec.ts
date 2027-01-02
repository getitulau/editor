// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Compares the native selection and text with what editing changes in the document.
 * The tests also replay input method events and corrections that arrive without keyboard events.
 */
import {expect, test} from '@playwright/test';
import type {Page} from '@playwright/test';
import {clickAt, open, syllabusLines, texts} from './helpers.ts';

const grades = ['Labs: 30%', 'Quizzes: 20%', 'Midterm exam: 20%', 'Final exam: 30%'];
const chosen = grades.slice(0, 3).join('\n');

let errors: string[];

test.afterEach(() => expect(errors).toEqual([]));

/** Opens the syllabus at a known caret and returns the platform's paragraph movement modifier. */
async function startAt(page: Page, line?: string, offset = 0) {
  errors = await open(page, line ? '' : '?copies=12');
  if (line) {
    await clickAt(page, line, offset);
  }
  await expect(page.getByRole('textbox', {name: 'Document text'})).toBeFocused();
  return await isMac(page) ? 'Alt' : 'Control';
}

/** WebKit can present a Mac to the editor even when Playwright runs on Linux. */
function isMac(page: Page) {
  return page.evaluate(() => navigator.userAgent.includes('Macintosh'));
}

/** Sends the shortcut for the platform the browser reports. */
async function shortcut(page: Page, keys: string) {
  await page.keyboard.press((await isMac(page) ? 'Meta+' : 'Control+') + keys);
}

/** Moves into the middle of the excerpt, away from the field's default focus position. */
async function moveToWeeks(page: Page) {
  const modifier = await startAt(page);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press(modifier + '+ArrowDown');
  }
  expect(await selection(page)).toMatchObject({focus: 'Weeks 6–10', end: 10, text: ''});
}

/** Reads the platform's selection independently of the editor's own range and clipboard. */
function selection(page: Page) {
  return page.evaluate(() => {
    const native = window.getSelection()!;
    return {
      anchor: native.anchorNode!.textContent,
      start: native.anchorOffset,
      focus: native.focusNode!.textContent,
      end: native.focusOffset,
      text: native.toString(),
    };
  });
}

/** Reads what the editor would copy, so a native selection it has not followed does not count. */
function copiedText(page: Page) {
  return page.evaluate(() => {
    const copy = new ClipboardEvent('copy', {clipboardData: new DataTransfer(), bubbles: true, cancelable: true});
    document.activeElement!.dispatchEvent(copy);
    return copy.clipboardData!.getData('text/plain');
  });
}

/** Keeps the identity of a text node so removing and recreating the same text fails the check. */
function row(page: Page, text: string) {
  return page.evaluateHandle(value => [...document.querySelectorAll('.itulau-input > div')]
      .find(node => node.textContent === value)!.firstChild!, text);
}

test('exposes the visible page beyond the field and focuses the current row on entry', async ({page}) => {
  await page.addInitScript(() => {
    document.addEventListener('focusin', event => {
      if (event.target instanceof HTMLElement && event.target.matches('.itulau-input') &&
          !window.getSelection()?.focusNode?.textContent?.startsWith('Biology 101:')) {
        throw new Error('The field received focus outside the starting paragraph.');
      }
    });
  });
  await startAt(page);
  const input = page.getByRole('textbox', {name: 'Document text'});
  await expect(input).toHaveAttribute('aria-multiline', 'true');
  await expect(input).not.toContainText('Grading');
  expect(await page.locator('.itulau-column').ariaSnapshot()).toContain('Grading');
  expect(await selection(page)).toMatchObject({focus: 'Biology 101: Introduction to Biology', end: 0, text: ''});
});

test('shows keyboard focus on the tab stop before the editing field', async ({page}) => {
  await startAt(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+Tab');
  // Firefox stops on the scrolling area. Other browsers go straight to the last page button.
  await expect(page.locator(':focus-visible')).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', {name: 'Document text'})).toBeFocused();
});

test('Skip to the document returns to the same caret', async ({page}) => {
  await moveToWeeks(page);
  const before = await selection(page);
  const skip = page.getByRole('button', {name: 'Skip to the document'});
  await skip.focus();
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Space');

  await expect(page.getByRole('textbox', {name: 'Document text'})).toBeFocused();
  expect(await selection(page)).toEqual(before);
  await page.keyboard.press('x');
  expect(await texts(page)).toContain('Weeks 6–10x');
});

test('keeps the page in place when Escape closes a menu away from the caret', async ({page}) => {
  await startAt(page);
  const view = page.locator('#itulau-viewport');
  await view.evaluate((element) => element.scrollTop = 2500);
  await page.getByRole('button', {name: 'View', exact: true}).click();
  await expect(page.getByRole('menu', {name: 'View'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', {name: 'Document text'})).toBeFocused();
  expect(await view.evaluate((element) => element.scrollTop)).toBe(2500);
});

for (const from of ['the document', 'a host text field']) {
  test('returns to the same caret by keyboard from ' + from, async ({page}) => {
    await moveToWeeks(page);
    const before = await selection(page);
    if (from === 'a host text field') {
      await page.evaluate(() => {
        const field = document.createElement('textarea');
        field.value = 'Notes';
        field.style.cssText = 'position:fixed;right:0;bottom:0;z-index:1';
        document.body.append(field);
      });
      await page.locator('body > textarea').click();
      await page.keyboard.press('Shift+Tab');
    } else {
      await page.keyboard.press('Escape');
      await page.keyboard.press('Tab');
    }
    await expect(page.getByRole('button', {name: 'Read document'})).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('textbox', {name: 'Document text'})).toBeFocused();
    expect(await selection(page)).toEqual(before);
    await page.keyboard.press('x');
    expect(await texts(page)).toContain('Weeks 6–10x');
  });
}

test('browser Select All highlights and replaces the entire document', async ({page}) => {
  await moveToWeeks(page);
  const all = syllabusLines(12);
  const viewport = page.locator('#itulau-viewport');
  await page.evaluate(() => document.execCommand('selectAll'));
  await expect(page.locator('.itulau-input > div')).toHaveCount(all.length);
  expect(await viewport.evaluate(view => view.scrollTop)).toBe(0);
  expect((await selection(page)).text).toBe(all.join('\n'));
  await page.keyboard.press('x');
  expect(await texts(page)).toEqual(['x']);
  await shortcut(page, 'z');
  expect((await selection(page)).text).toBe(all.join('\n'));
  expect(await viewport.evaluate(view => view.scrollTop)).toBe(0);
});

test('undo returns to the start of a deleted selection outside the view', async ({page}) => {
  await startAt(page);
  const viewport = page.locator('#itulau-viewport');
  const titleTop = await viewport.evaluate(view =>
    view.querySelector('.itulau-paragraph')!.getBoundingClientRect().top - view.getBoundingClientRect().top);
  const firstCopy = syllabusLines(1);
  await shortcut(page, 'a');
  await page.evaluate(count => {
    const rows = document.activeElement!.children;
    const last = rows[count - 1].firstChild!;
    window.getSelection()!.setBaseAndExtent(rows[0].firstChild!, 0, last, last.textContent!.length);
  }, firstCopy.length);
  await expect.poll(() => copiedText(page)).toBe(firstCopy.join('\n'));
  await page.keyboard.press('Delete');
  await viewport.evaluate(view => view.scrollTop = 6000);
  expect(await viewport.evaluate(view => view.scrollTop)).toBe(6000);
  await shortcut(page, 'z');
  expect((await selection(page)).text).toBe(firstCopy.join('\n'));
  await expect.poll(() => viewport.evaluate(view => view.scrollTop)).toBeLessThanOrEqual(titleTop);
});

for (const replacement of ['x', 'first\nsecond', 'first\n']) {
  test('a script replaces just the exposed rows with ' + JSON.stringify(replacement), async ({page}) => {
    await moveToWeeks(page);
    const all = syllabusLines(12);
    const rows = await page.locator('.itulau-input > div').allTextContents();
    await page.evaluate(text => {
      document.execCommand('selectAll');
      document.execCommand('insertText', false, text);
    }, replacement);
    const lines = replacement.split('\n');
    expect(await texts(page)).toContain(lines[0]);
    const expected = [...all];
    expected.splice(all.indexOf(rows[0]), rows.length, ...lines);
    await shortcut(page, 'a');
    expect((await selection(page)).text).toBe(expected.join('\n'));
    await shortcut(page, 'z');
    await shortcut(page, 'a');
    expect((await selection(page)).text).toBe(all.join('\n'));
  });
}

for (const from of ['start', 'end']) {
  test('a native selection grows one paragraph at a time from the ' + from + ' of the document', async ({page}) => {
    await startAt(page);
    const all = syllabusLines(12);
    await shortcut(page, 'a');
    await page.keyboard.press(from === 'start' ? 'ArrowLeft' : 'ArrowRight');
    for (let count = 1; count <= 20; count++) {
      const chosen = from === 'start' ? all.slice(0, count) : all.slice(-count);
      await page.evaluate(({from, count}) => {
        const rows = document.activeElement!.children;
        const native = window.getSelection()!;
        const first = rows[0].firstChild!;
        const last = rows[rows.length - 1].firstChild!;
        const end = rows[count - 1].firstChild!;
        if (from === 'start') {
          native.setBaseAndExtent(first, 0, end, end.textContent!.length);
        } else {
          native.setBaseAndExtent(last, last.textContent!.length, rows[rows.length - count].firstChild!, 0);
        }
      }, {from, count});
      await expect.poll(() => copiedText(page)).toBe(chosen.join('\n'));
    }
  });
}

test('a script inserts separate list items including an empty line in one undo step', async ({page}) => {
  await startAt(page, grades[0], 4);
  const before = await texts(page);
  const after = [...before];
  after.splice(after.indexOf(grades[0]), 1, 'Labs first', '', 'second: 30%');
  await page.evaluate(() => document.execCommand('insertText', false, ' first\n\nsecond'));
  expect(await texts(page)).toEqual(after);
  expect(await selection(page)).toMatchObject({focus: 'second: 30%', end: 6, text: ''});
  await shortcut(page, 'z');
  expect(await texts(page)).toEqual(before);
  await shortcut(page, 'Shift+z');
  expect(await texts(page)).toEqual(after);
});

test('a text service inserts paragraphs after typing in one undo step', async ({page}) => {
  await startAt(page, 'Weeks 6–10', 10);
  await page.keyboard.press('x');
  const before = await texts(page);
  const after = [...before];
  after.splice(after.indexOf('Weeks 6–10x'), 1, 'Weeks 6–10xone', '', 'two');
  await page.keyboard.insertText('one\n\ntwo');
  expect(await texts(page)).toEqual(after);
  expect(await selection(page)).toMatchObject({focus: 'two', end: 3, text: ''});
  await shortcut(page, 'z');
  expect(await texts(page)).toEqual(before);
  await shortcut(page, 'Shift+z');
  expect(await texts(page)).toEqual(after);
});

test('a text service replaces a selection across list items in one undo step', async ({page}) => {
  await startAt(page, grades[0], 4);
  const before = await texts(page);
  const after = [...before];
  after.splice(after.indexOf(grades[0]), 2, 'Labs first', 'second: 20%');
  await page.evaluate(() => {
    const native = window.getSelection()!;
    const first = native.focusNode!;
    native.setBaseAndExtent(first, 4, first.parentNode!.nextSibling!.firstChild!, 7);
  });
  await expect.poll(() => copiedText(page)).toBe(': 30%\nQuizzes');
  await page.keyboard.insertText(' first\nsecond');
  expect(await texts(page)).toEqual(after);
  expect(await selection(page)).toMatchObject({focus: 'second: 20%', end: 6, text: ''});
  await shortcut(page, 'z');
  expect(await texts(page)).toEqual(before);
  expect(await copiedText(page)).toBe(': 30%\nQuizzes');
  await shortcut(page, 'Shift+z');
  expect(await texts(page)).toEqual(after);
});

test('a script inserts a line at a time after typing', async ({page}) => {
  await startAt(page, grades[0], 4);
  const after = await texts(page);
  after.splice(after.indexOf(grades[0]), 1, 'Labsx one', 'two', 'three: 30%');
  await page.keyboard.press('x');
  await page.evaluate(() => {
    for (const line of [' one\n', 'two\n', 'three']) {
      document.execCommand('insertText', false, line);
    }
  });
  expect(await texts(page)).toEqual(after);
  expect(await selection(page)).toMatchObject({focus: 'three: 30%', end: 5, text: ''});
});

test('a script replaces text across paragraphs before selectionchange', async ({page}) => {
  await startAt(page, 'Weeks 6–10');
  const before = await texts(page);
  const after = [...before];
  const index = before.indexOf('Weeks 6–10');
  after.splice(index, 2, 'Weeks first', 'second' + before[index + 1].slice(8));
  await page.evaluate(() => {
    const native = window.getSelection()!;
    const title = native.focusNode!;
    native.setBaseAndExtent(title, 6, title.parentNode!.nextSibling!.firstChild!, 8);
    document.execCommand('insertText', false, 'first\nsecond');
  });
  expect(await texts(page)).toEqual(after);
  await shortcut(page, 'z');
  expect(await copiedText(page)).toBe('6–10\nGenetics');
  expect(await texts(page)).toEqual(before);
  await shortcut(page, 'Shift+z');
  expect(await texts(page)).toEqual(after);
});

test('crosses the break between Grading and Labs without rewriting either paragraph', async ({page}) => {
  const modifier = await startAt(page, 'Cells, membranes');
  const grading = await row(page, 'Grading');
  const labs = await row(page, grades[0]);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press(modifier + '+ArrowDown');
  }
  expect(await selection(page)).toMatchObject({focus: 'Grading', end: 7, text: ''});
  for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowRight']) {
    await page.keyboard.press(key);
    const target = key === 'ArrowRight' ? labs : grading;
    expect(await target.evaluate(node => node === window.getSelection()!.focusNode)).toBe(true);
    expect((await selection(page)).end).toBe(key === 'ArrowRight' ? 0 : 7);
  }
});

for (const backward of [false, true]) {
  test('selects and replaces exactly three grades ' + (backward ? 'backwards' : 'forwards'), async ({page}) => {
    const modifier = backward ? await startAt(page, grades[2], grades[2].length) : await startAt(page, grades[0]);
    const final = await row(page, grades[3]);
    const anchor = await row(page, grades[backward ? 2 : 0]);
    for (let step = 1; step <= 3; step++) {
      await page.keyboard.press(modifier + '+Shift+' + (backward ? 'ArrowUp' : 'ArrowDown'));
      const items = backward ? grades.slice(3 - step, 3) : grades.slice(0, step);
      expect(await anchor.evaluate(node => node === window.getSelection()!.anchorNode)).toBe(true);
      expect(await selection(page)).toMatchObject({
        text: items.join('\n'),
        focus: backward ? items[0] : items.at(-1),
        end: backward ? 0 : items.at(-1)!.length,
      });
    }
    await page.keyboard.press('x');
    expect(await selection(page)).toMatchObject({focus: 'x', end: 1, text: ''});
    expect(await texts(page)).toContain('x');
    expect(await texts(page)).not.toContain(grades[1]);
    expect(await texts(page)).toContain(grades[3]);
    await shortcut(page, 'z');
    expect((await selection(page)).text).toBe(chosen);
    expect(await texts(page)).toEqual(expect.arrayContaining(grades));
    expect(await final.evaluate(node => node.isConnected)).toBe(true);
    await shortcut(page, 'Shift+z');
    expect(await selection(page)).toMatchObject({focus: 'x', end: 1, text: ''});
  });
}

test('keeps unrelated text in place through typing, Backspace, undo and a paste', async ({page}) => {
  await startAt(page, grades[0], 4);
  const neighbor = await row(page, grades[1]);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Shift+ArrowLeft');
  }
  expect(await selection(page)).toMatchObject({text: 'Labs', start: 4, end: 0});
  await page.keyboard.press('x');
  const edited = await row(page, 'x: 30%');
  await page.keyboard.press('Backspace');
  expect(await edited.evaluate(node => node.isConnected && node.textContent)).toBe(': 30%');
  await shortcut(page, 'z');
  expect(await selection(page)).toMatchObject({focus: 'x: 30%', end: 1});
  await page.evaluate(() => {
    const paste = new ClipboardEvent('paste', {clipboardData: new DataTransfer(), bubbles: true, cancelable: true});
    paste.clipboardData!.setData('text/plain', 'abc');
    document.activeElement!.dispatchEvent(paste);
  });
  expect(await selection(page)).toMatchObject({focus: 'xabc: 30%', end: 4});
  expect(await texts(page)).toContain('xabc: 30%');
  expect(await neighbor.evaluate(node => node.isConnected)).toBe(true);
});

test('moves through the excerpt both ways and exposes the entire selection', async ({page}) => {
  const all = syllabusLines(12);
  expect(all).toHaveLength(264);
  const modifier = await startAt(page);
  const rows = page.locator('.itulau-input > div');
  await expect(rows).toHaveCount(9);
  for (let i = 0; i < 26; i++) {
    await page.keyboard.press(modifier + '+ArrowDown');
    expect(await selection(page)).toMatchObject({focus: all[i], end: all[i].length, text: ''});
  }
  for (let i = 25; i >= 0; i--) {
    await page.keyboard.press(modifier + '+ArrowUp');
    expect(await selection(page)).toMatchObject({focus: all[i], end: 0, text: ''});
  }
  const anchor = await row(page, all[0]);
  for (let i = 0; i < 26; i++) {
    await page.keyboard.press(modifier + '+Shift+ArrowDown');
    expect((await selection(page)).text).toBe(all.slice(0, i + 1).join('\n'));
    expect(await anchor.evaluate(node => node === window.getSelection()!.anchorNode)).toBe(true);
  }
  await shortcut(page, 'a');
  expect((await selection(page)).text).toBe(all.join('\n'));
  await expect(rows).toHaveCount(all.length);
  await page.keyboard.press('Shift+ArrowLeft');
  expect((await selection(page)).text).toBe(all.join('\n').slice(0, -1));
  expect(await anchor.evaluate(node => node === window.getSelection()!.anchorNode)).toBe(true);
  await page.keyboard.press('Shift+ArrowRight');
  expect((await selection(page)).text).toBe(all.join('\n'));
  await page.keyboard.press('ArrowRight');
  expect(await rows.count()).toBeLessThan(26);
});

test('keeps native corrections in document order as a backward selection adds earlier rows', async ({page}) => {
  const modifier = await startAt(page);
  await shortcut(page, 'a');
  await page.keyboard.press('ArrowRight');
  const anchor = await page.evaluateHandle(() => window.getSelection()!.anchorNode!);
  const rows = page.locator('.itulau-input > div');
  await expect(rows).toHaveCount(9);
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press(modifier + '+Shift+ArrowUp');
  }
  await expect(rows).toHaveCount(16);
  expect(await anchor.evaluate(node => node === window.getSelection()!.anchorNode)).toBe(true);
  expect((await selection(page)).text.startsWith('Grading\n' + chosen)).toBe(true);

  // A service can replace text in the newly exposed rows before selectionchange arrives.
  await page.evaluate(() => {
    const title = [...document.querySelectorAll('.itulau-input > div')].find(node => node.textContent === 'Schedule')!;
    window.getSelection()!.setBaseAndExtent(title.firstChild!, 0, title.firstChild!, 8);
    document.execCommand('insertText', false, 'Calendar');
  });
  expect(await selection(page)).toMatchObject({focus: 'Calendar', end: 8, text: ''});
  await shortcut(page, 'z');
  expect((await selection(page)).text).toBe('Schedule');
  await shortcut(page, 'Shift+z');
  expect(await selection(page)).toMatchObject({focus: 'Calendar', end: 8, text: ''});
});

for (const [parts, emoji] of [['👩💻', '👩‍💻'], ['👨👩‍👧', '👨‍👩‍👧'], ['👩👨\u200d', '👩‍👨\u200d']]) {
  test('keeps the caret after joining ' + parts + ' into ' + emoji, async ({page}) => {
    await startAt(page, 'Cells, membranes');
    await page.keyboard.insertText(parts);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.insertText('\u200d');
    await page.keyboard.type('!');
    expect(await texts(page)).toContain(emoji + '!Cells, membranes and energy. The readings are chapters 1 to 5.');
  });
}

test('sets the size typed in the size field', async ({page}) => {
  await startAt(page, 'Labs: 30%', 0);
  await page.keyboard.press('Shift+End');
  const field = page.getByRole('combobox', {name: 'Font size'});
  await field.fill('24');
  await field.press('Enter');

  await expect(field).toHaveValue('24');
  await expect(page.locator('.itulau-input')).toBeFocused();
  expect((await selection(page)).text).toBe(grades[0]);
  const size = await page.evaluate(() => {
    const line = [...document.querySelectorAll('.itulau-line')].find((element) =>
      element.textContent.includes('Labs: 30%'))!;
    return getComputedStyle(line.querySelector('span span') ?? line).fontSize;
  });
  expect(size).toBe('32px');
});

test('applies a native correction even when it arrives before selectionchange', async ({page}) => {
  await startAt(page, 'Cells, membranes');
  await page.evaluate(() => {
    const native = window.getSelection()!;
    native.setBaseAndExtent(native.focusNode!, 1, native.focusNode!, 4);
    if (!document.execCommand('insertText', false, 'o')) {
      throw new Error('The browser did not insert the replacement.');
    }
  });
  const changed = 'Cos, membranes and energy. The readings are chapters 1 to 5.';
  expect(await selection(page)).toMatchObject({focus: changed, end: 2});
  expect(await texts(page)).toContain(changed);
  await shortcut(page, 'z');
  expect((await selection(page)).text).toBe('ell');
});

test('handles a native deletion without a keydown and undoes it once', async ({page}) => {
  await startAt(page, grades[0], 4);
  await page.evaluate(() => document.execCommand('delete'));
  expect(await texts(page)).toContain('Lab: 30%');
  expect(await selection(page)).toMatchObject({focus: 'Lab: 30%', end: 3});
  await shortcut(page, 'z');
  expect(await texts(page)).toContain(grades[0]);
  await page.evaluate(() => {
    const native = window.getSelection()!;
    native.setBaseAndExtent(native.focusNode!, 0, native.focusNode!, 3);
    document.execCommand('delete');
  });
  expect(await selection(page)).toMatchObject({focus: 's: 30%', end: 0});
  expect(await texts(page)).toContain('s: 30%');
  await shortcut(page, 'z');
  expect((await selection(page)).text).toBe('Lab');
  await page.evaluate(() => {
    const native = window.getSelection()!;
    native.setBaseAndExtent(native.focusNode!, 0, native.focusNode!, 9);
    document.execCommand('delete');
  });
  expect(await selection(page)).toMatchObject({focus: '', end: 0});
  await page.keyboard.press('x');
  expect(await texts(page)).toContain('x');
  await shortcut(page, 'z');
  await shortcut(page, 'z');
  expect((await selection(page)).text).toBe(grades[0]);
});

test('rejects an unsupported native edit and puts subsequent typing at the original caret', async ({page}) => {
  await startAt(page, grades[0], 4);
  const cancelled = await page.evaluate(() => {
    const input = document.activeElement!;
    const options = {inputType: 'deleteSoftLineForward', bubbles: true};
    const accepted = input.dispatchEvent(new InputEvent('beforeinput', {...options, cancelable: true}));
    // A service can still change the field without a cancelable beforeinput.
    const native = window.getSelection()!;
    (native.focusNode as Text).deleteData(native.focusOffset, 5);
    input.dispatchEvent(new InputEvent('input', options));
    return !accepted;
  });
  expect(cancelled).toBe(true);
  expect(await selection(page)).toMatchObject({focus: grades[0], end: 4});
  await page.keyboard.type('XY');
  expect(await texts(page)).toContain('LabsXY: 30%');
});

test('distinguishes a native deletion across three items from one Backspace at the same end', async ({page}) => {
  await startAt(page, grades[2], grades[2].length);
  await page.evaluate(() => {
    const first = [...document.querySelectorAll('.itulau-input > div')].find(node => node.textContent === 'Labs: 30%')!;
    const native = window.getSelection()!;
    native.setBaseAndExtent(first.firstChild!, 0, native.focusNode!, native.focusOffset);
    document.execCommand('delete');
  });
  expect(await selection(page)).toMatchObject({focus: grades[3], end: 0, text: ''});
  const remaining = await texts(page);
  expect(remaining.slice(remaining.indexOf('Grading') + 1, remaining.indexOf('Lab safety rules'))).toEqual([grades[3]]);
  await shortcut(page, 'z');
  expect((await selection(page)).text).toBe(chosen);
});

test('uses a native backward selection across nested items and an empty paragraph', async ({page}) => {
  // Start between the two list items so both ends are in the native excerpt.
  await startAt(page, 'Cells, membranes');
  await clickAt(page, grades[1]);
  await page.keyboard.press('Tab');
  await clickAt(page, 'Weeks 1–5');
  await page.keyboard.press('Enter');
  const selected = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.itulau-input > div')];
    const first = rows.find(node => node.textContent.startsWith('Explain '))!;
    const last = rows.find(node => node.textContent.startsWith('Midterm '))!;
    window.getSelection()!.setBaseAndExtent(last.firstChild!, 7, first.firstChild!, 8);
    return window.getSelection()!.toString();
  });
  expect(selected).toContain('Schedule\n\nWeeks 1–5');
  expect(selected.endsWith('Grading\nLabs: 30%\nQuizzes: 20%\nMidterm')).toBe(true);
  await page.keyboard.press('x');
  expect(await texts(page)).toContain('Explain x exam: 20%');
  await shortcut(page, 'z');
  expect((await selection(page)).text).toBe(selected);
});

test('maps native UTF-16 positions in a list item to complete characters', async ({page}) => {
  await startAt(page, grades[0], 4);
  await page.keyboard.insertText('🇺🇦e\u0301');
  expect(await selection(page)).toMatchObject({focus: 'Labs🇺🇦e\u0301: 30%', end: 10});
  await page.evaluate(() => {
    const native = window.getSelection()!;
    native.setBaseAndExtent(native.focusNode!, 9, native.focusNode!, 5);
  });
  await expect.poll(async () => (await selection(page)).text).toBe('🇺🇦e\u0301');
  await page.keyboard.press('x');
  expect(await texts(page)).toContain('Labsx: 30%');
});

/** Replays a native draft in a single text node. An empty result cancels the draft. */
async function compose(page: Page, draft: string, result: string, initial = '') {
  await page.evaluate(async ({draft, result, initial}) => {
    const input = document.activeElement!;
    const native = window.getSelection()!;
    const range = native.getRangeAt(0);
    const row = range.startContainer as Text;
    const start = range.startOffset;
    let length = range.endOffset - start;
    input.dispatchEvent(new CompositionEvent('compositionstart', {data: initial}));
    for (const data of draft === result ? [draft] : [draft, result]) {
      input.dispatchEvent(new CompositionEvent('compositionupdate', {data}));
      row.replaceData(start, length, data);
      length = data.length;
      native.collapse(row, start + length);
      input.dispatchEvent(new InputEvent('input', {inputType: 'insertCompositionText', isComposing: true, data}));
      await new Promise(requestAnimationFrame);
    }
    input.dispatchEvent(new CompositionEvent('compositionend', {data: result}));
  }, {draft, result, initial});
}

/** Safari deletes the letter before the draft. Firefox selects it for the next composition. */
async function takePrecedingLetter(page: Page, source: string, letter: string) {
  await page.evaluate(deleteFirst => {
    const native = window.getSelection()!;
    const row = native.focusNode as Text;
    const start = native.focusOffset - 1;
    native.setBaseAndExtent(row, start, row, start + 1);
    if (deleteFirst) {
      // Chromium clears this input type in constructed events. Replay the exact WebKit value.
      const deletion = (type: string) => Object.defineProperty(new InputEvent(type, {isComposing: true}),
          'inputType', {value: 'deleteByComposition'});
      document.activeElement!.dispatchEvent(deletion('beforeinput'));
      row.deleteData(start, 1);
      native.collapse(row, start);
      document.activeElement!.dispatchEvent(deletion('input'));
    }
  }, source === 'Safari');
  // Both input methods briefly replace the letter with a space before restarting the draft.
  await compose(page, ' ', '', letter);
}

for (const source of ['Safari', 'Firefox']) {
  for (const letters of ['s', 'bs', 'abs']) {
    test(`undoes Japanese conversion that takes in "${letters}" in ${source}`, async ({page}) => {
      await startAt(page, grades[0], 4);
      const phrase = '今日はいい天気です';
      let draft = phrase;
      for (const letter of [...letters].reverse()) {
        await compose(page, draft, '');
        await takePrecedingLetter(page, source, letter);
        draft = letter + draft;
      }
      await compose(page, draft, draft);
      const committed = {focus: 'Labs' + phrase + ': 30%', end: 13, text: ''};
      expect(await selection(page)).toMatchObject(committed);
      await shortcut(page, 'z');
      expect((await selection(page)).focus).toBe(grades[0]);
      expect(await texts(page)).toContain(grades[0]);
      await shortcut(page, 'Shift+z');
      expect(await selection(page)).toMatchObject(committed);
    });
  }
}

test('undoes and redoes a composition over a selection in one step', async ({page}) => {
  await startAt(page, grades[0], 4);
  await page.keyboard.press('Shift+ArrowLeft');
  await compose(page, 'きょう', '今日');
  expect(await selection(page)).toMatchObject({focus: 'Lab今日: 30%', end: 5});
  await shortcut(page, 'z');
  expect(await selection(page)).toMatchObject({focus: grades[0], text: 's'});
  await shortcut(page, 'Shift+z');
  expect(await selection(page)).toMatchObject({focus: 'Lab今日: 30%', end: 5});
});

for (const next of ['at the same position', 'after moving the caret', 'after another edit']) {
  test('keeps a cancelled replacement separate from a new composition ' + next, async ({page}) => {
    await startAt(page, grades[0], 4);
    if (next !== 'at the same position') {
      await compose(page, '今日は', '');
    }
    await page.keyboard.press('Shift+ArrowLeft');
    await compose(page, next === 'at the same position' ? 'きょう' : ' ', '', 's');
    expect(await selection(page)).toMatchObject({focus: 'Lab: 30%', end: 3});
    if (next === 'after moving the caret') {
      await page.keyboard.press('ArrowLeft');
    } else if (next === 'after another edit') {
      await page.keyboard.press('x');
      await page.keyboard.press('Backspace');
    }
    // An unrelated draft can start with the removed letter too, as when typing さ in Romaji.
    const result = next === 'at the same position' ? 'さ' : 'sあ';
    await compose(page, 's', result);
    const text = next === 'after moving the caret' ? 'La' + result + 'b: 30%' : 'Lab' + result + ': 30%';
    expect((await selection(page)).focus).toBe(text);
    await shortcut(page, 'z');
    expect(await texts(page)).toContain('Lab: 30%');
    await shortcut(page, 'z');
    if (next === 'after another edit') {
      expect(await texts(page)).toContain('Labx: 30%');
      await shortcut(page, 'z');
      expect(await texts(page)).toContain('Lab: 30%');
      await shortcut(page, 'z');
    }
    expect(await texts(page)).toContain(grades[0]);
  });
}
