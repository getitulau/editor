// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Playwright Test runs the interface tests in e2e/ against the example site, built as it ships and
 * served on a port of its own (15110), in the installed Google Chrome locally and in Playwright's Chromium on CI
 * (`CI` set). Run them with `npm run test:e2e`.
 */
import {defineConfig} from '@playwright/test';

const PORT = 15110;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/output',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    channel: process.env.CI ? undefined : 'chrome',
    viewport: {width: 1440, height: 900},
    trace: 'retain-on-failure',
  },
  projects: [
    {name: 'desktop'},
    // A smaller window at twice the pixel density, where the toolbar and the page are tightest: how the view follows
    // the caret is checked there too.
    {
      name: 'small window',
      testMatch: 'scrolling.spec.js',
      use: {viewport: {width: 1076, height: 700}, deviceScaleFactor: 2},
    },
  ],
  webServer: {
    command: `npx vite build example --logLevel warn && npx vite preview example --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 120000,
  },
});
