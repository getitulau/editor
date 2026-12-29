// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Helpers for the interface tests: opening the example, reading the document's text from the page,
 * and finding the screen point of a character, to click or drag there.
 */
import {expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import {documentModel} from '../example/example_document.ts';
import {syllabus} from '../example/syllabus_document.ts';
import type {BranchNodeModel, LeafNodeModel} from '../src/typedefs.ts';

/**
 * Opens the example and waits until the document can be edited. Fails the test on any page error. The document is
 * the syllabus, whose text and layout the tests' expectations follow, unless the query names another with `doc`.
 * @param query Such as '?copies=3&paper=A4'.
 */
export async function open(page: Page, query = '') {
  const params = new URLSearchParams(query);
  if (!params.has('doc')) {
    params.set('doc', 'syllabus');
  }
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await page.goto(`?${params}`);
  await expect(page.getByRole('contentinfo')).toContainText('word', {timeout: 30000});
  return errors;
}

/** Reads the source paragraphs and list items independently of the rendered pages. */
function lines(node: BranchNodeModel | LeafNodeModel): string[] {
  return 'content' in node ? [node.content.text] : node.childNodes.flatMap(lines);
}

/** The full syllabus in reading order, including the pages outside the view. */
export function syllabusLines(copies: number): string[] {
  const model = documentModel(syllabus, {copies, pageless: false, paperSize: 'Letter'});
  return model.content.flatMap(lines);
}

/** The text of each paragraph and list item in the DOM, in order. */
export function texts(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('.itulau-paragraph, .itulau-list-item')].map((node) =>
    [...node.querySelectorAll('.itulau-line')].map((line) => line.textContent).join('')
        .replace(/​/g, '').replace(/ /g, ' ')));
}

/**
 * Finds a click point before a character on the first matching line. An index equal to the length of the text
 * gives the right edge of the last character.
 */
export async function pointAt(page: Page, lineText: string, index: number) {
  const point = await page.evaluate(([needle, at]) => {
    const line = [...document.querySelectorAll('.itulau-line')].find((element) =>
      element.textContent.replace(/ /g, ' ').includes(needle));
    if (!line) {
      return null;
    }
    const start = line.textContent.replace(/ /g, ' ').indexOf(needle) + Math.min(at, needle.length - 1);
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let seen = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const length = (node as Text).length;
      if (seen + length > start) {
        const range = document.createRange();
        range.setStart(node, start - seen);
        range.setEnd(node, start - seen + 1);
        const box = range.getBoundingClientRect();
        const lineBox = line.getBoundingClientRect();
        return {x: at >= needle.length ? box.right - 1 : box.left + 1, y: lineBox.top + lineBox.height / 2};
      }
      seen += length;
    }
    return null;
  }, [lineText, index] as const);
  if (!point) {
    throw new Error(`No line contains "${lineText}"`);
  }
  return point;
}

/**
 * Clicks before a character of the first line that contains some text.
 * Hold Shift to extend the selection.
 */
export async function clickAt(page: Page, lineText: string, index = 0, {shift = false} = {}) {
  const {x, y} = await pointAt(page, lineText, index);
  if (shift) {
    await page.keyboard.down('Shift');
  }
  await page.mouse.click(x, y);
  if (shift) {
    await page.keyboard.up('Shift');
  }
}

/**
 * Checks that every line in the DOM lies inside the text area of a page, scrolling through the whole document.
 * The lines that don't, with where they are.
 */
export function linesOutsidePages(page: Page) {
  return page.evaluate(async () => {
    const viewport = document.getElementById('itulau-viewport')!;
    const pages = document.querySelector('.itulau-pages')!;
    const frames = [...document.querySelectorAll<HTMLElement>('.itulau-page')];
    const pageHeight = parseFloat(frames[0].style.height);
    // The DOM holds the pages near the view, not always in page order.
    const tops = frames.map((frame) => parseFloat(frame.style.top)).sort((a, b) => a - b);
    const pitch = tops.length > 1 ? tops[1] - tops[0] : pageHeight + 16;
    const marginTop = document.querySelector('.itulau-line')!.getBoundingClientRect().top -
        pages.getBoundingClientRect().top;
    const outside = new Set();
    for (let y = 0; y <= viewport.scrollHeight; y += viewport.clientHeight / 2) {
      viewport.scrollTop = y;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const origin = pages.getBoundingClientRect().top;
      for (const line of document.querySelectorAll('.itulau-line')) {
        const box = line.getBoundingClientRect();
        const top = box.top - origin;
        const offset = top - Math.floor(top / pitch) * pitch;
        // The example documents' margins are the same on every side.
        if (box.height > 0 && (offset < marginTop - 1 || offset + box.height > pageHeight - marginTop + 1)) {
          outside.add(`${line.textContent.slice(0, 40)} at ${Math.round(top)}`);
        }
      }
    }
    return [...outside];
  });
}
