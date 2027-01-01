// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Vite builds the editor as a library, dist/editor.js from src/index.ts and dist/react.js from
 * src/react/index.ts, and runs the specs in Vitest browser mode through Playwright. It uses the installed
 * Google Chrome locally and Chromium, Firefox and WebKit on CI. The example has its own config in example/.
 */
import {defineConfig} from 'vitest/config';
import {playwright} from '@vitest/browser-playwright';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Packaged font URLs resolve next to the module, even when the host serves it below the site root.
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: true,
    lib: {entry: {editor: 'src/index.ts', react: 'src/react/index.ts'}, formats: ['es']},
    rolldownOptions: {
      // Leave the HarfBuzz module beside its WebAssembly file and use the host's React and React Aria.
      external: ['harfbuzzjs', /^react($|\/)/, /^react-dom($|\/)/, /^react-aria-components($|\/)/],
    },
  },
  test: {
    globals: true,
    restoreMocks: true,
    testTimeout: 20000,
    hookTimeout: 60000,
    // Spec files open at once in each browser. With many more, a click in Firefox takes seconds.
    maxWorkers: 3,
    // `npm run test:coverage`: which lines of the engine the specs run, as text and as HTML in coverage/.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/react/**'],
      reporter: ['text-summary', 'html'],
    },
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({launchOptions: process.env.CI ? {} : {channel: 'chrome'}}),
      instances: process.env.CI ?
          [{browser: 'chromium'}, {browser: 'firefox'}, {browser: 'webkit'}] : [{browser: 'chromium'}],
      viewport: {width: 1920, height: 1080},
      screenshotFailures: false,
    },
    projects: [
      {
        extends: true,
        // Discover the React controls before a browser opens its first spec. Optimizing them mid-run reloads the page.
        optimizeDeps: {include: ['react-aria-components', 'react-dom/client']},
        test: {
          name: 'unit',
          include: ['spec/**/*_spec.ts'],
          exclude: ['spec/release/**'],
          setupFiles: ['spec/setup.ts'],
        },
      },
      // Specs that run with DEBUG off, as in production builds. No setup file, so
      // nothing has loaded debug.ts before the spec mocks it.
      {extends: true, test: {name: 'release', include: ['spec/release/*_spec.ts']}},
    ],
  },
});
