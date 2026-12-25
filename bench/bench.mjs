// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Times the editor on long documents, in Chrome through Playwright. For each site and document size
 * it opens the example; then, in a paragraph in the middle, it types, presses Enter, types until a line wraps and
 * pastes paragraphs; then it selects all, makes everything bold and scrolls. It reports the main thread's busy time
 * for each, from Chrome's own task metrics, as the median of a few runs. `--layout flow` opens the documents in the
 * flow layout. By default it builds the example site and serves it on a free port while it runs; pass sites with
 * `--url name=http://...` instead to compare them, such as a build of an earlier revision.
 *
 *     npm run bench -- [--copies 1,10,55] [--runs 3] [--layout pages|flow] [--url name=http://host:port/ ...]
 */
import {chromium} from 'playwright';
import {build, preview} from 'vite';

const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const copiesList = option('--copies', '1,10,55').split(',').map(Number);
const runs = Number(option('--runs', '3'));
const layout = option('--layout', 'pages');
const sites = args.flatMap((arg, i) => args[i - 1] === '--url' ? [arg.split(/=(.*)/s).slice(0, 2)] : []);
let server = null;
if (sites.length === 0) {
  await build({root: 'example', logLevel: 'warn'});
  server = await preview({root: 'example', preview: {port: 0, strictPort: false}, logLevel: 'warn'});
  sites.push(['build', server.resolvedUrls.local[0]]);
}

const PASTE_PARAGRAPHS = 200;
const TYPED = 'The quick brown fox jumps over the lazy dog. ';
const ENTERS = 10;
/** Keys typed one at a time until a line wraps. */
const WRAPPING = 'lorem ipsum ';

/** Waits until the change and the frames it causes are done. */
const settle = (page) => page.evaluate(() => new Promise((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 30)));
}));

/** @return {Promise<number>} The main thread's busy time so far, in milliseconds. */
async function busy(cdp) {
  const {metrics} = await cdp.send('Performance.getMetrics');
  return metrics.find((metric) => metric.name === 'TaskDuration').value * 1000;
}

/** @return {Promise<number>} The main thread's busy time for an action, once it settles. */
async function measure(page, cdp, action) {
  await settle(page);
  const before = await busy(cdp);
  await action();
  await settle(page);
  return await busy(cdp) - before;
}

/**
 * Clicks a line of a paragraph near the middle of the document, near the line's start or, with `atEnd`, at the end
 * of the paragraph's last line. The paragraph's element becomes `window.benchParagraph`.
 */
async function clickMiddle(page, atEnd = false) {
  // A page break or the blank lines from Enter can leave no suitable target at the midpoint.
  for (let step = 0; step <= 4; step++) {
    await page.evaluate((offset) => {
      const viewport = document.getElementById('itulau-viewport');
      viewport.scrollTop = viewport.scrollHeight / 2 + offset;
    }, step * 400);
    await settle(page);
    const point = await paragraphPoint(page, atEnd);
    if (point) {
      await page.mouse.click(point.x, point.y);
      return;
    }
  }
  throw new Error('No suitable paragraph near the middle of the document');
}

/** Finds a visible line long enough to edit and remembers its paragraph for the wrapping check. */
function paragraphPoint(page, atEnd) {
  return page.evaluate((end) => {
    const view = document.getElementById('itulau-viewport').getBoundingClientRect();
    const line = [...document.querySelectorAll('.itulau-paragraph')]
        .map((paragraph) => [...paragraph.querySelectorAll('.itulau-line')])
        .flatMap((lines) => end ? lines.slice(-1) : lines)
        .find((element) => {
          const box = element.getBoundingClientRect();
          return box.top > view.top + 100 && box.bottom < view.bottom - 100 && element.textContent.length > 30;
        });
    if (!line) {
      return null;
    }
    window.benchParagraph = line.closest('.itulau-paragraph');
    const box = line.getBoundingClientRect();
    return {x: end ? box.right - 1 : box.left + 40, y: box.top + box.height / 2};
  }, atEnd);
}

/** @return {Promise<!Object<string, number>>} The time of each action, for one run on one document. */
async function runOnce(browser, url, copies) {
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const result = {};

  const start = Date.now();
  await page.goto(`${url}?doc=syllabus&copies=${copies}${layout === 'flow' ? '&layout=flow' : ''}`);
  await page.waitForFunction(() => /word/.test(document.querySelector('footer')?.textContent ?? ''), null,
      {timeout: 300000});
  await settle(page);
  result['open (wall)'] = Date.now() - start;
  result.open = await busy(cdp);
  const pages = (await page.textContent('footer')).match(/of ([\d,]+)/)?.[1];
  if (pages) {
    result.pages = Number(pages.replace(/,/g, ''));
  }

  await clickMiddle(page);
  result['type, per key'] = await measure(page, cdp, () => page.keyboard.type(TYPED)) / TYPED.length;

  await clickMiddle(page);
  result['Enter, per key'] = await measure(page, cdp, async () => {
    for (let i = 0; i < ENTERS; i++) {
      await page.keyboard.press('Enter');
    }
  }) / ENTERS;

  await clickMiddle(page, true);
  const lineCount = () => page.evaluate(() => window.benchParagraph.querySelectorAll('.itulau-line').length);
  const lines = await lineCount();
  for (let i = 0; !('key that wraps a line' in result); i++) {
    if (i === 200) {
      throw new Error(`No line wrapped in 200 keys, on ${copies} copies in the ${layout} layout`);
    }
    const time = await measure(page, cdp, () => page.keyboard.type(WRAPPING[i % WRAPPING.length]));
    if (await lineCount() > lines) {
      result['key that wraps a line'] = time;
    }
  }

  await clickMiddle(page);
  const text = Array.from({length: PASTE_PARAGRAPHS}, (_, i) =>
    `Pasted paragraph ${i + 1}. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod.`).join('\n');
  result[`paste ${PASTE_PARAGRAPHS} paragraphs`] = await measure(page, cdp, () => page.evaluate((pasted) => {
    const data = new DataTransfer();
    data.setData('text/plain', pasted);
    document.querySelector('.itulau-input').dispatchEvent(
        new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true}));
  }, text));

  result['select all'] = await measure(page, cdp, () => page.keyboard.press('ControlOrMeta+a'));
  result['bold everything'] = await measure(page, cdp,
      () => page.getByRole('button', {name: 'Bold', exact: true}).click());
  result['undo bold'] = await measure(page, cdp, () => page.keyboard.press('ControlOrMeta+z'));

  await page.evaluate(() => {
    document.getElementById('itulau-viewport').scrollTop = 0;
  });
  result['scroll, per frame'] = await measure(page, cdp, () => page.evaluate(() => new Promise((resolve) => {
    const viewport = document.getElementById('itulau-viewport');
    let frames = 0;
    const step = () => {
      viewport.scrollTop += 400;
      if (++frames < 40) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(step);
  }))) / 40;

  if (errors.length > 0) {
    result.errors = errors.length;
    console.error(`  errors: ${errors.slice(0, 3).join(' | ')}`);
  }
  await page.close();
  return result;
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

const browser = await chromium.launch({channel: process.env.CI ? undefined : 'chrome'});
for (const copies of copiesList) {
  const table = {};
  for (const [name, url] of sites) {
    const results = [];
    for (let run = 0; run < runs; run++) {
      results.push(await runOnce(browser, url, copies));
    }
    for (const key of Object.keys(results[0])) {
      table[key] ??= {};
      const value = median(results.map((result) => result[key]));
      table[key][name] = key === 'pages' || key === 'errors' ? value : Number(value.toFixed(1));
    }
  }
  const what = `${copies} ${copies === 1 ? 'copy' : 'copies'} of the syllabus, ` +
      `${layout === 'flow' ? 'in the flow layout' : 'on pages'}`;
  console.log(`\n${what} (ms of main-thread work, median of ${runs})`);
  console.table(table);
}
await browser.close();
await server?.close();
